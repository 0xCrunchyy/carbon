use super::state::{ApprovalDecision, PendingApproval};
use super::tools::{Tool, ToolRegistry};
use super::{AgentConfig, AgentEvent};
use crate::providers::{
    CompletionRequest, ContentBlock, Message, MessageContent, ModelProvider, ProviderError,
    StreamEvent, ToolDefinition as ProviderToolDef,
};
use serde_json::{json, Value};
use std::sync::Arc;
use tokio::sync::{mpsc, Mutex};

/// Parsed tool call from model response
#[derive(Debug, Clone)]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub args: Value,
}

/// The agent executor manages the agent loop
pub struct AgentExecutor {
    config: AgentConfig,
    provider: Arc<dyn ModelProvider>,
    event_tx: mpsc::Sender<AgentEvent>,
    approval_rx: Arc<Mutex<mpsc::Receiver<ApprovalDecision>>>,
    tool_registry: ToolRegistry,
    is_running: Arc<Mutex<bool>>,
}

impl AgentExecutor {
    pub fn new(
        config: AgentConfig,
        provider: Arc<dyn ModelProvider>,
        event_tx: mpsc::Sender<AgentEvent>,
        approval_rx: mpsc::Receiver<ApprovalDecision>,
    ) -> Self {
        Self {
            config,
            provider,
            event_tx,
            approval_rx: Arc::new(Mutex::new(approval_rx)),
            tool_registry: ToolRegistry::new(),
            is_running: Arc::new(Mutex::new(false)),
        }
    }

    /// Execute a user request
    pub async fn execute(
        &self,
        messages: Vec<crate::commands::chat::Message>,
        context: ExecutionContext,
    ) -> Result<ExecutionResult, ExecutorError> {
        // Mark as running
        {
            let mut running = self.is_running.lock().await;
            if *running {
                return Err(ExecutorError::AlreadyRunning);
            }
            *running = true;
        }

        let result = self.run_agent_loop(messages, context).await;

        // Mark as not running
        {
            let mut running = self.is_running.lock().await;
            *running = false;
        }

        result
    }

    /// Stop the current execution
    pub async fn stop(&self) {
        let mut running = self.is_running.lock().await;
        *running = false;
    }

    /// Check if still running
    async fn should_continue(&self) -> bool {
        *self.is_running.lock().await
    }

    async fn run_agent_loop(
        &self,
        initial_messages: Vec<crate::commands::chat::Message>,
        context: ExecutionContext,
    ) -> Result<ExecutionResult, ExecutorError> {
        // Build the system prompt
        let system_prompt = self.build_system_prompt(&context);

        // Convert initial messages to provider format
        let mut conversation: Vec<Message> = vec![Message {
            role: "system".to_string(),
            content: MessageContent::Text(system_prompt),
        }];

        for msg in &initial_messages {
            conversation.push(Message {
                role: msg.role.clone(),
                content: MessageContent::Text(msg.content.clone()),
            });
        }

        // Build tool definitions for the provider
        let tool_defs: Vec<ProviderToolDef> = self
            .tool_registry
            .definitions()
            .into_iter()
            .filter(|t| self.config.tools.enabled.contains(&t.name))
            .map(|t| ProviderToolDef {
                name: t.name,
                description: t.description,
                input_schema: t.parameters,
            })
            .collect();

        let mut total_tokens_in: usize = 0;
        let mut total_tokens_out: usize = 0;
        let mut final_response = String::new();
        let max_iterations = 20; // Prevent infinite loops
        let mut iteration = 0;

        // Agent loop
        loop {
            if !self.should_continue().await {
                return Err(ExecutorError::Cancelled);
            }

            iteration += 1;
            if iteration > max_iterations {
                let _ = self
                    .event_tx
                    .send(AgentEvent::Error {
                        message: "Maximum iterations reached".to_string(),
                    })
                    .await;
                break;
            }

            // Emit thinking start
            let _ = self
                .event_tx
                .send(AgentEvent::ThinkingStart {
                    content: "Processing...".to_string(),
                })
                .await;

            // Create completion request
            let request = CompletionRequest {
                model: self.config.model.model.clone(),
                messages: conversation.clone(),
                tools: Some(tool_defs.clone()),
                max_tokens: self.config.model.max_tokens.map(|t| t as usize),
                temperature: self.config.model.temperature,
                stream: true,
            };

            // Create channel for stream events
            let (stream_tx, mut stream_rx) = mpsc::channel::<StreamEvent>(100);

            // Spawn the provider call
            let provider = self.provider.clone();
            let stream_handle = tokio::spawn(async move {
                provider.complete(request, stream_tx).await
            });

            // Process stream events
            let mut text_content = String::new();
            let mut tool_calls: Vec<ToolCall> = Vec::new();
            let mut current_tool_id = String::new();
            let mut current_tool_name = String::new();
            let mut current_tool_args = String::new();
            let mut tokens_in: usize = 0;
            let mut tokens_out: usize = 0;

            while let Some(event) = stream_rx.recv().await {
                if !self.should_continue().await {
                    return Err(ExecutorError::Cancelled);
                }

                match event {
                    StreamEvent::MessageStart { id: _ } => {
                        // Message started
                    }
                    StreamEvent::TextDelta { text } => {
                        text_content.push_str(&text);
                        // Forward to frontend
                        let _ = self
                            .event_tx
                            .send(AgentEvent::TextDelta {
                                content: text.clone(),
                            })
                            .await;
                    }
                    StreamEvent::ToolUseStart { id, name } => {
                        current_tool_id = id.clone();
                        current_tool_name = name.clone();
                        current_tool_args.clear();
                        // Emit tool start (args not yet known)
                        let _ = self
                            .event_tx
                            .send(AgentEvent::ToolStart {
                                tool_id: id,
                                tool_name: name,
                                args: json!({}),
                            })
                            .await;
                    }
                    StreamEvent::ToolUseInput { delta } => {
                        current_tool_args.push_str(&delta);
                    }
                    StreamEvent::ToolUseDone => {
                        // Parse accumulated args
                        let args: Value = serde_json::from_str(&current_tool_args)
                            .unwrap_or_else(|_| json!({}));

                        tool_calls.push(ToolCall {
                            id: current_tool_id.clone(),
                            name: current_tool_name.clone(),
                            args: args.clone(),
                        });

                        // Update tool start event with actual args
                        let _ = self
                            .event_tx
                            .send(AgentEvent::ToolStart {
                                tool_id: current_tool_id.clone(),
                                tool_name: current_tool_name.clone(),
                                args,
                            })
                            .await;
                    }
                    StreamEvent::MessageDone {
                        tokens_in: ti,
                        tokens_out: to,
                    } => {
                        tokens_in = ti;
                        tokens_out = to;
                    }
                    StreamEvent::Error { message } => {
                        let _ = self
                            .event_tx
                            .send(AgentEvent::Error {
                                message: message.clone(),
                            })
                            .await;
                        return Err(ExecutorError::ProviderError(message));
                    }
                }
            }

            // Wait for the provider call to complete
            match stream_handle.await {
                Ok(Ok(())) => {}
                Ok(Err(e)) => {
                    let _ = self
                        .event_tx
                        .send(AgentEvent::Error {
                            message: e.to_string(),
                        })
                        .await;
                    return Err(ExecutorError::ProviderError(e.to_string()));
                }
                Err(e) => {
                    let _ = self
                        .event_tx
                        .send(AgentEvent::Error {
                            message: e.to_string(),
                        })
                        .await;
                    return Err(ExecutorError::ProviderError(e.to_string()));
                }
            }

            total_tokens_in += tokens_in;
            total_tokens_out += tokens_out;

            // If no tool calls, we're done
            if tool_calls.is_empty() {
                final_response = text_content;
                break;
            }

            // Add assistant message with tool calls to conversation
            let tool_use_blocks: Vec<ContentBlock> = tool_calls
                .iter()
                .map(|tc| ContentBlock::ToolUse {
                    id: tc.id.clone(),
                    name: tc.name.clone(),
                    input: tc.args.clone(),
                })
                .collect();

            let mut assistant_blocks = vec![];
            if !text_content.is_empty() {
                assistant_blocks.push(ContentBlock::Text {
                    text: text_content.clone(),
                });
            }
            assistant_blocks.extend(tool_use_blocks);

            conversation.push(Message {
                role: "assistant".to_string(),
                content: MessageContent::Blocks(assistant_blocks),
            });

            // Execute each tool
            let mut tool_results: Vec<ContentBlock> = Vec::new();

            for tool_call in &tool_calls {
                if !self.should_continue().await {
                    return Err(ExecutorError::Cancelled);
                }

                match self.execute_tool_with_approval(tool_call).await {
                    Ok(result) => {
                        let _ = self
                            .event_tx
                            .send(AgentEvent::ToolComplete {
                                tool_id: tool_call.id.clone(),
                                result: result.output.clone(),
                            })
                            .await;

                        tool_results.push(ContentBlock::ToolResult {
                            tool_use_id: tool_call.id.clone(),
                            content: serde_json::to_string(&result.output)
                                .unwrap_or_else(|_| "{}".to_string()),
                        });
                    }
                    Err(e) => {
                        let error_msg = e.to_string();
                        let _ = self
                            .event_tx
                            .send(AgentEvent::ToolError {
                                tool_id: tool_call.id.clone(),
                                error: error_msg.clone(),
                            })
                            .await;

                        tool_results.push(ContentBlock::ToolResult {
                            tool_use_id: tool_call.id.clone(),
                            content: json!({ "error": error_msg }).to_string(),
                        });
                    }
                }
            }

            // Add tool results as user message
            conversation.push(Message {
                role: "user".to_string(),
                content: MessageContent::Blocks(tool_results),
            });

            // Keep text for potential final response
            if !text_content.is_empty() {
                final_response.push_str(&text_content);
            }
        }

        // Calculate cost
        let model_info = self
            .provider
            .models()
            .into_iter()
            .find(|m| m.id == self.config.model.model);

        let cost_usd = model_info
            .map(|m| {
                (total_tokens_in as f64 * m.input_cost_per_1k / 1000.0)
                    + (total_tokens_out as f64 * m.output_cost_per_1k / 1000.0)
            })
            .unwrap_or(0.0);

        // Emit complete
        let _ = self
            .event_tx
            .send(AgentEvent::Complete {
                tokens_in: total_tokens_in as u32,
                tokens_out: total_tokens_out as u32,
                cost_usd,
            })
            .await;

        Ok(ExecutionResult {
            response: final_response,
            tokens_in: total_tokens_in,
            tokens_out: total_tokens_out,
            cost_usd,
        })
    }

    async fn execute_tool_with_approval(
        &self,
        tool_call: &ToolCall,
    ) -> Result<super::tools::ToolResult, ExecutorError> {
        let tool = self
            .tool_registry
            .get(&tool_call.name)
            .ok_or_else(|| ExecutorError::ToolError(format!("Unknown tool: {}", tool_call.name)))?;

        // Check if approval is required
        let needs_approval = tool.requires_approval()
            && self
                .config
                .tools
                .require_approval
                .contains(&tool_call.name)
            && !self.is_auto_approved(tool_call);

        if needs_approval {
            // Get action description
            let description = tool.describe_action(&tool_call.args);

            // Emit approval request
            let _ = self
                .event_tx
                .send(AgentEvent::ToolApprovalRequired {
                    tool_id: tool_call.id.clone(),
                    tool_name: tool_call.name.clone(),
                    args: tool_call.args.clone(),
                })
                .await;

            // Wait for approval
            let mut approval_rx = self.approval_rx.lock().await;
            let decision = approval_rx.recv().await.ok_or(ExecutorError::Cancelled)?;

            match decision {
                ApprovalDecision::Approved { remember } => {
                    if remember {
                        // TODO: Store approval preference in database
                        tracing::info!(
                            "User approved {} with remember=true",
                            tool_call.name
                        );
                    }
                }
                ApprovalDecision::Rejected => {
                    return Err(ExecutorError::ToolRejected(tool_call.name.clone()));
                }
            }
        }

        // Execute the tool
        tool.execute(tool_call.args.clone())
            .await
            .map_err(|e| ExecutorError::ToolError(e.to_string()))
    }

    fn is_auto_approved(&self, tool_call: &ToolCall) -> bool {
        // Check auto-approve rules
        match tool_call.name.as_str() {
            "read_file" | "glob" | "grep" => self.config.auto_approve.reads,
            "write_file" | "edit_file" => self.config.auto_approve.writes,
            "bash" => {
                // Check if command is in auto-approve list
                if let Some(cmd) = tool_call.args["command"].as_str() {
                    self.config
                        .auto_approve
                        .commands
                        .iter()
                        .any(|allowed| cmd.starts_with(allowed))
                } else {
                    false
                }
            }
            "git" => {
                // Auto-approve read-only git commands
                if let Some(subcmd) = tool_call.args["subcommand"].as_str() {
                    matches!(subcmd, "status" | "diff" | "log" | "branch")
                } else {
                    false
                }
            }
            _ => false,
        }
    }

    fn build_system_prompt(&self, context: &ExecutionContext) -> String {
        let mut prompt = String::from(
            r#"You are Carbon, an intelligent coding assistant. You help users with software engineering tasks.

You have access to the following tools:
"#,
        );

        // Add tool descriptions
        for tool_def in self.tool_registry.definitions() {
            if self.config.tools.enabled.contains(&tool_def.name) {
                prompt.push_str(&format!("- {}: {}\n", tool_def.name, tool_def.description));
            }
        }

        prompt.push_str(
            r#"
## Guidelines
- Use tools to explore and modify the codebase
- Read files before modifying them to understand context
- Use glob and grep to find relevant files
- Prefer editing existing files over creating new ones
- Run tests after making changes when possible
- Be concise in responses

"#,
        );

        if let Some(ref project_path) = context.project_path {
            prompt.push_str(&format!("## Working Directory\n{}\n\n", project_path));
        }

        if let Some(ref project_context) = context.project_context {
            prompt.push_str("## Project Context\n");
            prompt.push_str(project_context);
            prompt.push_str("\n\n");
        }

        if !context.memories.is_empty() {
            prompt.push_str("## Relevant Memories\n");
            for memory in &context.memories {
                prompt.push_str(&format!("- {}\n", memory));
            }
            prompt.push('\n');
        }

        prompt
    }
}

#[derive(Debug)]
pub struct ExecutionContext {
    pub project_path: Option<String>,
    pub project_context: Option<String>,
    pub memories: Vec<String>,
}

impl Default for ExecutionContext {
    fn default() -> Self {
        Self {
            project_path: None,
            project_context: None,
            memories: Vec::new(),
        }
    }
}

#[derive(Debug)]
pub struct ExecutionResult {
    pub response: String,
    pub tokens_in: usize,
    pub tokens_out: usize,
    pub cost_usd: f64,
}

#[derive(Debug, thiserror::Error)]
pub enum ExecutorError {
    #[error("Agent is already running")]
    AlreadyRunning,

    #[error("Model provider error: {0}")]
    ProviderError(String),

    #[error("Tool execution error: {0}")]
    ToolError(String),

    #[error("Tool rejected by user: {0}")]
    ToolRejected(String),

    #[error("User cancelled")]
    Cancelled,
}
