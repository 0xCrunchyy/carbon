use super::{Tool, ToolDefinition, ToolError, ToolResult};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::process::Stdio;
use tokio::process::Command;

pub struct GitTool;

impl GitTool {
    pub fn new() -> Self {
        Self
    }

    async fn run_git_command(&self, args: &[&str], working_dir: Option<&str>) -> Result<(String, String, i32), ToolError> {
        let mut cmd = Command::new("git");
        cmd.args(args);
        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());

        if let Some(dir) = working_dir {
            cmd.current_dir(dir);
        }

        let output = cmd
            .output()
            .await
            .map_err(|e| ToolError::ExecutionFailed(format!("Failed to execute git: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let exit_code = output.status.code().unwrap_or(-1);

        Ok((stdout, stderr, exit_code))
    }
}

#[async_trait]
impl Tool for GitTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "git".to_string(),
            description: "Execute git operations. Supports status, diff, log, add, commit, branch, checkout, etc.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "operation": {
                        "type": "string",
                        "description": "The git operation to perform",
                        "enum": ["status", "diff", "log", "add", "commit", "branch", "checkout", "pull", "push", "stash", "reset"]
                    },
                    "args": {
                        "type": "array",
                        "items": { "type": "string" },
                        "description": "Additional arguments for the git command"
                    },
                    "working_directory": {
                        "type": "string",
                        "description": "The repository directory"
                    }
                },
                "required": ["operation"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let operation = args["operation"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("operation is required".to_string()))?;

        let extra_args: Vec<&str> = args["args"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str())
                    .collect()
            })
            .unwrap_or_default();

        let working_dir = args["working_directory"].as_str();

        // Build git command
        let mut git_args = vec![operation];
        git_args.extend(extra_args.iter());

        let (stdout, stderr, exit_code) = self.run_git_command(&git_args, working_dir).await?;

        Ok(ToolResult {
            success: exit_code == 0,
            output: json!({
                "operation": operation,
                "stdout": stdout,
                "stderr": stderr,
                "exit_code": exit_code
            }),
            error: if exit_code != 0 {
                Some(stderr.clone())
            } else {
                None
            },
        })
    }

    fn requires_approval(&self) -> bool {
        true // Git operations (especially writes) need approval
    }

    fn describe_action(&self, args: &Value) -> String {
        let operation = args["operation"].as_str().unwrap_or("unknown");
        let extra_args: Vec<&str> = args["args"]
            .as_array()
            .map(|arr| arr.iter().filter_map(|v| v.as_str()).collect())
            .unwrap_or_default();

        if extra_args.is_empty() {
            format!("git {}", operation)
        } else {
            format!("git {} {}", operation, extra_args.join(" "))
        }
    }
}
