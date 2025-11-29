pub mod read_file;
pub mod write_file;
pub mod edit_file;
pub mod glob;
pub mod grep;
pub mod bash;
pub mod git;
pub mod memory_search;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Tool result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolResult {
    pub success: bool,
    pub output: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Tool definition for the model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub parameters: Value,
}

/// Trait for implementing tools
#[async_trait]
pub trait Tool: Send + Sync {
    /// Get the tool definition
    fn definition(&self) -> ToolDefinition;

    /// Execute the tool with given arguments
    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError>;

    /// Check if this tool requires approval
    fn requires_approval(&self) -> bool {
        true
    }

    /// Get a human-readable description of what this call will do
    fn describe_action(&self, args: &Value) -> String;
}

#[derive(Debug, thiserror::Error)]
pub enum ToolError {
    #[error("Invalid arguments: {0}")]
    InvalidArguments(String),

    #[error("Execution failed: {0}")]
    ExecutionFailed(String),

    #[error("Permission denied: {0}")]
    PermissionDenied(String),

    #[error("Not found: {0}")]
    NotFound(String),
}

/// Registry of all available tools
pub struct ToolRegistry {
    tools: std::collections::HashMap<String, Box<dyn Tool>>,
}

impl ToolRegistry {
    pub fn new() -> Self {
        let mut registry = Self {
            tools: std::collections::HashMap::new(),
        };

        // Register built-in tools
        registry.register(Box::new(read_file::ReadFileTool::new()));
        registry.register(Box::new(write_file::WriteFileTool::new()));
        registry.register(Box::new(edit_file::EditFileTool::new()));
        registry.register(Box::new(glob::GlobTool::new()));
        registry.register(Box::new(grep::GrepTool::new()));
        registry.register(Box::new(bash::BashTool::new()));
        registry.register(Box::new(git::GitTool::new()));
        registry.register(Box::new(memory_search::MemorySearchTool::new()));

        registry
    }

    pub fn register(&mut self, tool: Box<dyn Tool>) {
        let def = tool.definition();
        self.tools.insert(def.name, tool);
    }

    pub fn get(&self, name: &str) -> Option<&dyn Tool> {
        self.tools.get(name).map(|t| t.as_ref())
    }

    pub fn definitions(&self) -> Vec<ToolDefinition> {
        self.tools.values().map(|t| t.definition()).collect()
    }
}

impl Default for ToolRegistry {
    fn default() -> Self {
        Self::new()
    }
}
