#![allow(dead_code)]

pub mod executor;
pub mod state;
pub mod tools;

pub use executor::{AgentExecutor, ExecutionContext, ExecutionResult, ExecutorError};
pub use state::{ApprovalDecision, GlobalAgentState, PendingApproval};

use serde::{Deserialize, Serialize};

/// Agent configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentConfig {
    pub model: ModelConfig,
    pub tools: ToolsConfig,
    pub sandbox: SandboxConfig,
    pub auto_approve: AutoApproveConfig,
    pub max_context_tokens: usize,
    pub memory_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelConfig {
    pub provider: String,
    pub model: String,
    pub temperature: Option<f64>,
    pub max_tokens: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolsConfig {
    pub enabled: Vec<String>,
    pub require_approval: Vec<String>,
    pub denied: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SandboxConfig {
    pub enabled: bool,
    pub allowed_paths: Vec<String>,
    pub allowed_commands: Vec<String>,
    pub network_access: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoApproveConfig {
    pub reads: bool,
    pub writes: bool,
    pub commands: Vec<String>,
}

/// Events emitted by the agent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AgentEvent {
    /// Agent started thinking
    ThinkingStart { content: String },
    /// Thinking content updated
    ThinkingUpdate { content: String },
    /// Agent started executing a tool
    ToolStart {
        tool_id: String,
        tool_name: String,
        args: serde_json::Value,
    },
    /// Tool execution completed
    ToolComplete {
        tool_id: String,
        result: serde_json::Value,
    },
    /// Tool execution failed
    ToolError { tool_id: String, error: String },
    /// Tool requires user approval
    ToolApprovalRequired {
        tool_id: String,
        tool_name: String,
        args: serde_json::Value,
    },
    /// Text content being streamed
    TextDelta { content: String },
    /// Response completed
    Complete {
        tokens_in: u32,
        tokens_out: u32,
        cost_usd: f64,
    },
    /// Error occurred
    Error { message: String },
}

impl Default for AgentConfig {
    fn default() -> Self {
        Self {
            model: ModelConfig {
                provider: "anthropic".to_string(),
                model: "claude-3-5-sonnet-20241022".to_string(),
                temperature: Some(0.7),
                max_tokens: None,
            },
            tools: ToolsConfig {
                enabled: vec![
                    "read_file".to_string(),
                    "write_file".to_string(),
                    "edit_file".to_string(),
                    "glob".to_string(),
                    "grep".to_string(),
                    "bash".to_string(),
                    "git".to_string(),
                ],
                require_approval: vec![
                    "write_file".to_string(),
                    "edit_file".to_string(),
                    "bash".to_string(),
                ],
                denied: vec![],
            },
            sandbox: SandboxConfig {
                enabled: true,
                allowed_paths: vec![],
                allowed_commands: vec![],
                network_access: true,
            },
            auto_approve: AutoApproveConfig {
                reads: true,
                writes: false,
                commands: vec![
                    "npm install".to_string(),
                    "npm run".to_string(),
                    "git status".to_string(),
                ],
            },
            max_context_tokens: 100000,
            memory_enabled: true,
        }
    }
}
