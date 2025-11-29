use super::{Tool, ToolDefinition, ToolError, ToolResult};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::PathBuf;

pub struct EditFileTool;

impl EditFileTool {
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl Tool for EditFileTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "edit_file".to_string(),
            description: "Edit a file by replacing a specific string with another. The old_string must be unique in the file.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "path": {
                        "type": "string",
                        "description": "The absolute path to the file to edit"
                    },
                    "old_string": {
                        "type": "string",
                        "description": "The exact string to find and replace"
                    },
                    "new_string": {
                        "type": "string",
                        "description": "The string to replace it with"
                    },
                    "replace_all": {
                        "type": "boolean",
                        "description": "If true, replace all occurrences. If false (default), the old_string must be unique."
                    }
                },
                "required": ["path", "old_string", "new_string"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let path = args["path"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("path is required".to_string()))?;

        let old_string = args["old_string"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("old_string is required".to_string()))?;

        let new_string = args["new_string"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("new_string is required".to_string()))?;

        let replace_all = args["replace_all"].as_bool().unwrap_or(false);

        let file_path = PathBuf::from(path);

        if !file_path.exists() {
            return Err(ToolError::NotFound(format!("File not found: {}", path)));
        }

        let content = tokio::fs::read_to_string(&file_path)
            .await
            .map_err(|e| ToolError::ExecutionFailed(format!("Failed to read file: {}", e)))?;

        // Count occurrences
        let occurrences = content.matches(old_string).count();

        if occurrences == 0 {
            return Err(ToolError::ExecutionFailed(
                "old_string not found in file".to_string(),
            ));
        }

        if !replace_all && occurrences > 1 {
            return Err(ToolError::ExecutionFailed(format!(
                "old_string is not unique in file (found {} occurrences). Either provide more context or use replace_all: true",
                occurrences
            )));
        }

        let new_content = if replace_all {
            content.replace(old_string, new_string)
        } else {
            content.replacen(old_string, new_string, 1)
        };

        tokio::fs::write(&file_path, &new_content)
            .await
            .map_err(|e| ToolError::ExecutionFailed(format!("Failed to write file: {}", e)))?;

        Ok(ToolResult {
            success: true,
            output: json!({
                "path": path,
                "replacements": if replace_all { occurrences } else { 1 },
                "old_string_preview": if old_string.len() > 50 {
                    format!("{}...", &old_string[..50])
                } else {
                    old_string.to_string()
                },
                "new_string_preview": if new_string.len() > 50 {
                    format!("{}...", &new_string[..50])
                } else {
                    new_string.to_string()
                }
            }),
            error: None,
        })
    }

    fn requires_approval(&self) -> bool {
        true // Editing files always needs approval
    }

    fn describe_action(&self, args: &Value) -> String {
        let path = args["path"].as_str().unwrap_or("unknown");
        let replace_all = args["replace_all"].as_bool().unwrap_or(false);
        if replace_all {
            format!("Edit file (replace all occurrences): {}", path)
        } else {
            format!("Edit file: {}", path)
        }
    }
}
