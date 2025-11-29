use super::{Tool, ToolDefinition, ToolError, ToolResult};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::process::Stdio;
use tokio::process::Command;
use tokio::time::{timeout, Duration};

pub struct BashTool {
    timeout_secs: u64,
}

impl BashTool {
    pub fn new() -> Self {
        Self { timeout_secs: 120 }
    }
}

#[async_trait]
impl Tool for BashTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "bash".to_string(),
            description: "Execute a bash command. Use for running scripts, git operations, npm commands, etc.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "command": {
                        "type": "string",
                        "description": "The bash command to execute"
                    },
                    "working_directory": {
                        "type": "string",
                        "description": "The directory to run the command in"
                    },
                    "timeout": {
                        "type": "integer",
                        "description": "Timeout in seconds (default: 120)"
                    }
                },
                "required": ["command"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let command = args["command"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("command is required".to_string()))?;

        let working_dir = args["working_directory"].as_str();
        let timeout_secs = args["timeout"].as_u64().unwrap_or(self.timeout_secs);

        let mut cmd = Command::new("bash");
        cmd.arg("-c").arg(command);
        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());

        if let Some(dir) = working_dir {
            cmd.current_dir(dir);
        }

        let output = timeout(Duration::from_secs(timeout_secs), cmd.output())
            .await
            .map_err(|_| ToolError::ExecutionFailed(format!("Command timed out after {}s", timeout_secs)))?
            .map_err(|e| ToolError::ExecutionFailed(format!("Failed to execute command: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let exit_code = output.status.code().unwrap_or(-1);

        Ok(ToolResult {
            success: output.status.success(),
            output: json!({
                "stdout": stdout,
                "stderr": stderr,
                "exit_code": exit_code
            }),
            error: if !output.status.success() {
                Some(format!("Command exited with code {}", exit_code))
            } else {
                None
            },
        })
    }

    fn requires_approval(&self) -> bool {
        true // Bash commands always need approval (unless auto-approved)
    }

    fn describe_action(&self, args: &Value) -> String {
        let command = args["command"].as_str().unwrap_or("unknown");
        // Truncate long commands
        if command.len() > 80 {
            format!("Run: {}...", &command[..80])
        } else {
            format!("Run: {}", command)
        }
    }
}
