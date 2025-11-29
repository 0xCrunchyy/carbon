//! Memory search tool for searching through past conversations and memories
//!
//! This tool enables the agent to search through file-based memory using grep patterns.

use super::{Tool, ToolDefinition, ToolError, ToolResult};
use crate::memory::file_store::{FileStore, FileType, SearchScope};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::sync::Arc;

/// Tool for searching through memory files
pub struct MemorySearchTool {
    file_store: Option<Arc<FileStore>>,
}

impl MemorySearchTool {
    pub fn new() -> Self {
        Self { file_store: None }
    }

    pub fn with_file_store(file_store: Arc<FileStore>) -> Self {
        Self {
            file_store: Some(file_store),
        }
    }

    pub fn set_file_store(&mut self, file_store: Arc<FileStore>) {
        self.file_store = Some(file_store);
    }
}

#[async_trait]
impl Tool for MemorySearchTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "memory_search".to_string(),
            description: r#"Search through past conversations and memories using grep patterns.
Use this to find relevant context from previous interactions, code patterns learned,
architectural decisions, and stored facts.

Returns matching lines with surrounding context.

Examples:
- Search for authentication discussions: query="authentication|login|auth"
- Search for specific function: query="function handleSubmit"
- Search for error handling patterns: query="try.*catch|error handling"
- Search in project memories only: scope="project", query="API design""#
                .to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Regex pattern to search for (case-insensitive)"
                    },
                    "scope": {
                        "type": "string",
                        "enum": ["all", "global", "project", "conversation"],
                        "description": "Search scope: 'all' searches everything, 'global' searches global memories, 'project' searches current project, 'conversation' searches current conversation"
                    },
                    "file_type": {
                        "type": "string",
                        "enum": ["all", "conversations", "memories"],
                        "description": "Filter by file type: 'conversations' for past chats, 'memories' for stored knowledge"
                    },
                    "context_lines": {
                        "type": "integer",
                        "description": "Number of lines of context around each match (default: 3)"
                    },
                    "max_results": {
                        "type": "integer",
                        "description": "Maximum number of results to return (default: 20)"
                    },
                    "project_path": {
                        "type": "string",
                        "description": "Project path (required when scope is 'project' or 'conversation')"
                    },
                    "conversation_id": {
                        "type": "string",
                        "description": "Conversation ID (required when scope is 'conversation')"
                    }
                },
                "required": ["query"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let file_store = self.file_store.as_ref().ok_or_else(|| {
            ToolError::ExecutionFailed("File store not initialized".to_string())
        })?;

        let query = args
            .get("query")
            .and_then(|v| v.as_str())
            .ok_or_else(|| ToolError::InvalidArguments("query is required".to_string()))?;

        let scope_str = args
            .get("scope")
            .and_then(|v| v.as_str())
            .unwrap_or("all");

        let file_type_str = args
            .get("file_type")
            .and_then(|v| v.as_str())
            .unwrap_or("all");

        let context_lines = args
            .get("context_lines")
            .and_then(|v| v.as_u64())
            .unwrap_or(3) as usize;

        let max_results = args
            .get("max_results")
            .and_then(|v| v.as_u64())
            .unwrap_or(20) as usize;

        let project_path = args.get("project_path").and_then(|v| v.as_str());
        let conversation_id = args.get("conversation_id").and_then(|v| v.as_str());

        // Build search scope
        let scope = match scope_str {
            "global" => SearchScope::Global,
            "project" => {
                let path = project_path.ok_or_else(|| {
                    ToolError::InvalidArguments(
                        "project_path is required when scope is 'project'".to_string(),
                    )
                })?;
                SearchScope::Project {
                    path: path.to_string(),
                }
            }
            "conversation" => {
                let path = project_path.ok_or_else(|| {
                    ToolError::InvalidArguments(
                        "project_path is required when scope is 'conversation'".to_string(),
                    )
                })?;
                let conv_id = conversation_id.ok_or_else(|| {
                    ToolError::InvalidArguments(
                        "conversation_id is required when scope is 'conversation'".to_string(),
                    )
                })?;
                SearchScope::Conversation {
                    project_path: path.to_string(),
                    conversation_id: conv_id.to_string(),
                }
            }
            _ => SearchScope::All,
        };

        // Build file type filter
        let file_type = match file_type_str {
            "conversations" => FileType::Conversations,
            "memories" => FileType::Memories,
            _ => FileType::All,
        };

        // Execute search
        let results = file_store
            .search(query, scope, file_type, context_lines, max_results)
            .await
            .map_err(|e| ToolError::ExecutionFailed(e.to_string()))?;

        // Format results
        let formatted_results: Vec<Value> = results
            .iter()
            .map(|r| {
                json!({
                    "file": r.file_path,
                    "line": r.line_number,
                    "content": r.line_content,
                    "project": r.project_path,
                    "conversation": r.conversation_id,
                    "memory_type": r.memory_type,
                })
            })
            .collect();

        let summary = if results.is_empty() {
            format!("No results found for query: {}", query)
        } else {
            format!(
                "Found {} matches for query: {}",
                results.len(),
                query
            )
        };

        Ok(ToolResult {
            success: true,
            output: json!({
                "summary": summary,
                "count": results.len(),
                "results": formatted_results,
            }),
            error: None,
        })
    }

    fn requires_approval(&self) -> bool {
        false // Memory search is read-only and safe
    }

    fn describe_action(&self, args: &Value) -> String {
        let query = args
            .get("query")
            .and_then(|v| v.as_str())
            .unwrap_or("...");
        let scope = args
            .get("scope")
            .and_then(|v| v.as_str())
            .unwrap_or("all");
        format!("Search {} memories for: {}", scope, query)
    }
}

impl Default for MemorySearchTool {
    fn default() -> Self {
        Self::new()
    }
}
