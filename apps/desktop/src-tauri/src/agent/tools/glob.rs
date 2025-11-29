use super::{Tool, ToolDefinition, ToolError, ToolResult};
use async_trait::async_trait;
use glob::glob;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use std::time::SystemTime;

pub struct GlobTool;

impl GlobTool {
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl Tool for GlobTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "glob".to_string(),
            description: "Find files matching a glob pattern. Returns a list of matching file paths with metadata.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "pattern": {
                        "type": "string",
                        "description": "The glob pattern to match files against (e.g., '**/*.ts', 'src/**/*.rs')"
                    },
                    "path": {
                        "type": "string",
                        "description": "The directory to search in. Defaults to current working directory."
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Maximum number of results to return. Defaults to 100."
                    }
                },
                "required": ["pattern"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let pattern = args["pattern"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("pattern is required".to_string()))?;

        let base_path = args["path"].as_str().unwrap_or(".");
        let limit = args["limit"].as_u64().unwrap_or(100) as usize;

        // Construct the full glob pattern
        let full_pattern = if pattern.starts_with('/') || pattern.starts_with("./") {
            pattern.to_string()
        } else {
            let base = Path::new(base_path);
            base.join(pattern).to_string_lossy().to_string()
        };

        let mut matches: Vec<Value> = Vec::new();
        let mut truncated = false;

        match glob(&full_pattern) {
            Ok(paths) => {
                for entry in paths {
                    if matches.len() >= limit {
                        truncated = true;
                        break;
                    }

                    match entry {
                        Ok(path) => {
                            // Get file metadata
                            let metadata = fs::metadata(&path).ok();
                            let is_dir = metadata.as_ref().map(|m| m.is_dir()).unwrap_or(false);
                            let size = metadata.as_ref().map(|m| m.len()).unwrap_or(0);
                            let modified = metadata
                                .as_ref()
                                .and_then(|m| m.modified().ok())
                                .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
                                .map(|d| d.as_secs());

                            matches.push(json!({
                                "path": path.to_string_lossy(),
                                "is_directory": is_dir,
                                "size": size,
                                "modified_unix": modified
                            }));
                        }
                        Err(e) => {
                            tracing::warn!("Glob entry error: {}", e);
                        }
                    }
                }
            }
            Err(e) => {
                return Err(ToolError::ExecutionFailed(format!(
                    "Invalid glob pattern '{}': {}",
                    pattern, e
                )));
            }
        }

        let count = matches.len();

        Ok(ToolResult {
            success: true,
            output: json!({
                "pattern": pattern,
                "base_path": base_path,
                "matches": matches,
                "count": count,
                "truncated": truncated,
                "limit": limit
            }),
            error: None,
        })
    }

    fn requires_approval(&self) -> bool {
        false // Searching files doesn't need approval
    }

    fn describe_action(&self, args: &Value) -> String {
        let pattern = args["pattern"].as_str().unwrap_or("*");
        let path = args["path"].as_str().unwrap_or(".");
        format!("Search for files matching '{}' in {}", pattern, path)
    }
}
