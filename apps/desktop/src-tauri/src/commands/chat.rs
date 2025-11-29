use crate::agent::{AgentEvent, AgentExecutor, ApprovalDecision, ExecutionContext};
use crate::memory::file_store::{FileMessage, FileToolCall};
use crate::providers::{create_provider, ProviderConfig};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::mpsc;
use uuid::Uuid;

/// Message struct for API responses (matches frontend expectations)
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thinking: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_provider: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tokens_in: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tokens_out: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cost_usd: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latency_ms: Option<u32>,
    pub sequence_number: i32,
    pub created_at: String,
}

/// Conversation struct for API responses
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Conversation {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    pub archived: bool,
    pub pinned: bool,
    pub message_count: i32,
    pub total_tokens_in: i32,
    pub total_tokens_out: i32,
    pub total_cost_usd: f64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SendMessageRequest {
    pub conversation_id: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project_path: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StreamEvent {
    pub event_type: String,
    pub data: serde_json::Value,
}

/// Send a message and stream the response
#[tauri::command]
pub async fn send_message(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    request: SendMessageRequest,
) -> Result<Message, String> {
    tracing::info!("Sending message: {:?}", request.content);

    // Check if agent is already running
    if state.agent.is_running().await {
        return Err("Agent is already processing a request".to_string());
    }

    let message_id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    // Create user message
    let user_message = Message {
        id: message_id.clone(),
        conversation_id: request.conversation_id.clone(),
        role: "user".to_string(),
        content: request.content.clone(),
        thinking: None,
        model_provider: None,
        model_name: None,
        tokens_in: None,
        tokens_out: None,
        cost_usd: None,
        latency_ms: None,
        sequence_number: 0, // Will be set by store
        created_at: now.clone(),
    };

    // Save user message to database
    if let Some(store) = state.get_memory_store().await {
        let db_message = crate::memory::Message {
            id: user_message.id.clone(),
            conversation_id: user_message.conversation_id.clone(),
            role: user_message.role.clone(),
            content: user_message.content.clone(),
            thinking: None,
            model_provider: None,
            model_name: None,
            tokens_in: None,
            tokens_out: None,
            cost_usd: None,
            latency_ms: None,
            parent_id: None,
            sequence_number: 0, // Will be set by store
            created_at: now.clone(),
        };

        // Try to save, but don't fail if DB isn't ready
        if let Err(e) = store.add_message(&db_message).await {
            tracing::warn!("Failed to save user message: {}", e);
        }
    }

    // Also save user message to file store
    if let Some(project_path) = &request.project_path {
        if let Some(file_store) = state.get_file_store().await {
            let file_message = FileMessage {
                id: user_message.id.clone(),
                role: user_message.role.clone(),
                content: user_message.content.clone(),
                thinking: None,
                model: None,
                timestamp: chrono::Utc::now(),
                tokens_in: None,
                tokens_out: None,
                cost_usd: None,
                tool_calls: vec![],
            };
            if let Err(e) = file_store
                .append_message(project_path, &request.conversation_id, &file_message)
                .await
            {
                tracing::warn!("Failed to save user message to file: {}", e);
            }
        }
    }

    // Get API key from keychain
    let config = state.agent.get_config().await;
    let default_provider = config.model.provider.clone();
    let provider_name: String = request
        .model
        .as_ref()
        .and_then(|m| {
            if m.starts_with("claude") {
                Some("anthropic".to_string())
            } else if m.starts_with("gpt") {
                Some("openai".to_string())
            } else {
                Some("ollama".to_string())
            }
        })
        .unwrap_or(default_provider);

    let api_key = if provider_name != "ollama" {
        let key_name = format!("{}_api_key", provider_name);
        crate::utils::keychain::get_secure(&key_name)
            .map_err(|e| format!("Failed to get API key: {:?}", e))?
    } else {
        None
    };

    // Create provider
    let provider = create_provider(ProviderConfig {
        provider: provider_name.clone(),
        api_key,
        base_url: None,
    })
    .map_err(|e| format!("Failed to create provider: {}", e))?;

    // Create channels
    let (event_tx, mut event_rx) = mpsc::channel::<AgentEvent>(100);
    let (approval_tx, approval_rx) = mpsc::channel::<ApprovalDecision>(1);

    // Store approval channel in state
    state.agent.set_approval_channel(approval_tx).await;
    state.agent.set_running(true).await;

    // Load conversation history
    let messages = if let Some(store) = state.get_memory_store().await {
        match store.get_messages(&request.conversation_id).await {
            Ok(msgs) => msgs
                .into_iter()
                .map(|m| Message {
                    id: m.id,
                    conversation_id: m.conversation_id,
                    role: m.role,
                    content: m.content,
                    thinking: m.thinking,
                    model_provider: m.model_provider,
                    model_name: m.model_name,
                    tokens_in: m.tokens_in.map(|t| t as u32),
                    tokens_out: m.tokens_out.map(|t| t as u32),
                    cost_usd: m.cost_usd,
                    latency_ms: m.latency_ms.map(|t| t as u32),
                    sequence_number: m.sequence_number,
                    created_at: m.created_at,
                })
                .collect(),
            Err(_) => vec![user_message.clone()],
        }
    } else {
        vec![user_message.clone()]
    };

    // Clone project_path before moving it into context
    let project_path_for_file_store = request.project_path.clone();

    // Create execution context
    let context = ExecutionContext {
        project_path: request.project_path,
        project_context: None,
        memories: Vec::new(),
    };

    // Create executor
    let executor = AgentExecutor::new(config, provider, event_tx, approval_rx);

    // Spawn event forwarder
    let app_clone = app.clone();
    let conv_id = request.conversation_id.clone();
    let state_clone = state.inner().clone();
    let project_path_clone = project_path_for_file_store.clone();
    let model_name_clone = request.model.clone();
    let provider_name_clone = provider_name.clone();
    tokio::spawn(async move {
        let mut assistant_content = String::new();
        let mut thinking_content = String::new();
        let mut tokens_in = 0u32;
        let mut tokens_out = 0u32;
        let mut cost_usd = 0.0f64;
        let mut tool_calls: Vec<FileToolCall> = Vec::new();
        let mut current_tool_id: Option<String> = None;
        let mut current_tool_name: Option<String> = None;
        let mut current_tool_args = serde_json::Value::Null;

        while let Some(event) = event_rx.recv().await {
            // Forward event to frontend
            let stream_event = match &event {
                AgentEvent::ThinkingStart { content } => {
                    thinking_content.push_str(content);
                    StreamEvent {
                        event_type: "thinking".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "content": content,
                        }),
                    }
                }
                AgentEvent::TextDelta { content } => {
                    assistant_content.push_str(content);
                    StreamEvent {
                        event_type: "delta".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "content": content,
                        }),
                    }
                }
                AgentEvent::ToolStart {
                    tool_id,
                    tool_name,
                    args,
                } => {
                    // Track current tool being executed
                    current_tool_id = Some(tool_id.clone());
                    current_tool_name = Some(tool_name.clone());
                    current_tool_args = args.clone();
                    StreamEvent {
                        event_type: "tool_start".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "tool_id": tool_id,
                            "tool_name": tool_name,
                            "args": args,
                        }),
                    }
                }
                AgentEvent::ToolComplete { tool_id, result } => {
                    // Save completed tool call
                    if let (Some(id), Some(name)) = (current_tool_id.take(), current_tool_name.take()) {
                        tool_calls.push(FileToolCall {
                            id,
                            name,
                            arguments: current_tool_args.clone(),
                            result: Some(result.clone()),
                            error: None,
                            duration_ms: None,
                        });
                    }
                    current_tool_args = serde_json::Value::Null;
                    StreamEvent {
                        event_type: "tool_complete".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "tool_id": tool_id,
                            "result": result,
                        }),
                    }
                }
                AgentEvent::ToolError { tool_id, error } => {
                    // Save failed tool call
                    if let (Some(id), Some(name)) = (current_tool_id.take(), current_tool_name.take()) {
                        tool_calls.push(FileToolCall {
                            id,
                            name,
                            arguments: current_tool_args.clone(),
                            result: None,
                            error: Some(error.clone()),
                            duration_ms: None,
                        });
                    }
                    current_tool_args = serde_json::Value::Null;
                    StreamEvent {
                        event_type: "tool_error".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "tool_id": tool_id,
                            "error": error,
                        }),
                    }
                }
                AgentEvent::ToolApprovalRequired {
                    tool_id,
                    tool_name,
                    args,
                } => {
                    // Store pending approval
                    state_clone
                        .agent
                        .set_pending_approval(Some(crate::agent::PendingApproval {
                            tool_id: tool_id.clone(),
                            tool_name: tool_name.clone(),
                            args: args.clone(),
                            description: String::new(),
                        }))
                        .await;

                    StreamEvent {
                        event_type: "approval_required".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "tool_id": tool_id,
                            "tool_name": tool_name,
                            "args": args,
                        }),
                    }
                }
                AgentEvent::Complete {
                    tokens_in: ti,
                    tokens_out: to,
                    cost_usd: cost,
                } => {
                    tokens_in = *ti;
                    tokens_out = *to;
                    cost_usd = *cost;

                    StreamEvent {
                        event_type: "complete".to_string(),
                        data: serde_json::json!({
                            "conversation_id": conv_id,
                            "tokens_in": ti,
                            "tokens_out": to,
                            "cost_usd": cost,
                        }),
                    }
                }
                AgentEvent::Error { message } => StreamEvent {
                    event_type: "error".to_string(),
                    data: serde_json::json!({
                        "conversation_id": conv_id,
                        "error": message,
                    }),
                },
                _ => continue,
            };

            let _ = app_clone.emit("agent:event", &stream_event);
        }

        // Save assistant message to database and file
        if !assistant_content.is_empty() {
            let message_id = Uuid::new_v4().to_string();
            let thinking = if thinking_content.is_empty() { None } else { Some(thinking_content.clone()) };

            // Save to SQLite database
            if let Some(store) = state_clone.get_memory_store().await {
                let assistant_message = crate::memory::Message {
                    id: message_id.clone(),
                    conversation_id: conv_id.clone(),
                    role: "assistant".to_string(),
                    content: assistant_content.clone(),
                    thinking: thinking.clone(),
                    model_provider: Some(provider_name_clone.clone()),
                    model_name: model_name_clone.clone(),
                    tokens_in: Some(tokens_in as i32),
                    tokens_out: Some(tokens_out as i32),
                    cost_usd: Some(cost_usd),
                    latency_ms: None,
                    parent_id: None,
                    sequence_number: 0, // Will be set by store
                    created_at: chrono::Utc::now().to_rfc3339(),
                };

                if let Err(e) = store.add_message(&assistant_message).await {
                    tracing::warn!("Failed to save assistant message: {}", e);
                }
            }

            // Save to file store (includes tool calls for grep-searchable history)
            if let Some(project_path) = &project_path_clone {
                if let Some(file_store) = state_clone.get_file_store().await {
                    let file_message = FileMessage {
                        id: message_id,
                        role: "assistant".to_string(),
                        content: assistant_content,
                        thinking,
                        model: model_name_clone.clone(),
                        timestamp: chrono::Utc::now(),
                        tokens_in: Some(tokens_in),
                        tokens_out: Some(tokens_out),
                        cost_usd: Some(cost_usd),
                        tool_calls: tool_calls.clone(),
                    };
                    if let Err(e) = file_store
                        .append_message(project_path, &conv_id, &file_message)
                        .await
                    {
                        tracing::warn!("Failed to save assistant message to file: {}", e);
                    }
                }
            }
        }

        // Clear running state
        state_clone.agent.set_running(false).await;
        state_clone.agent.clear_approval_channel().await;
        state_clone.agent.set_pending_approval(None).await;
    });

    // Spawn executor
    tokio::spawn(async move {
        if let Err(e) = executor.execute(messages, context).await {
            tracing::error!("Agent execution error: {}", e);
        }
    });

    // Emit start event
    app.emit(
        "agent:event",
        StreamEvent {
            event_type: "start".to_string(),
            data: serde_json::json!({
                "conversation_id": request.conversation_id,
                "message_id": message_id,
            }),
        },
    )
    .map_err(|e| e.to_string())?;

    Ok(user_message)
}

/// Stop the current generation
#[tauri::command]
pub async fn stop_generation(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    conversation_id: String,
) -> Result<(), String> {
    tracing::info!("Stopping generation for conversation: {}", conversation_id);

    // Set running to false - executor will check this and stop
    state.agent.set_running(false).await;

    app.emit(
        "agent:event",
        StreamEvent {
            event_type: "stopped".to_string(),
            data: serde_json::json!({
                "conversation_id": conversation_id,
            }),
        },
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Get all conversations
#[tauri::command]
pub async fn get_conversations(
    state: State<'_, Arc<AppState>>,
    project_id: Option<String>,
) -> Result<Vec<Conversation>, String> {
    tracing::info!("Getting conversations for project: {:?}", project_id);

    if let Some(store) = state.get_memory_store().await {
        let conversations = store
            .get_conversations(project_id.as_deref())
            .await
            .map_err(|e| e.to_string())?;

        Ok(conversations
            .into_iter()
            .map(|c| Conversation {
                id: c.id,
                project_id: c.project_id,
                title: c.title,
                summary: c.summary,
                archived: c.archived,
                pinned: c.pinned,
                message_count: c.message_count,
                total_tokens_in: c.total_tokens_in,
                total_tokens_out: c.total_tokens_out,
                total_cost_usd: c.total_cost_usd,
                created_at: c.created_at,
                updated_at: c.updated_at,
            })
            .collect())
    } else {
        Ok(vec![])
    }
}

/// Get messages for a conversation
#[tauri::command]
pub async fn get_messages(
    state: State<'_, Arc<AppState>>,
    conversation_id: String,
) -> Result<Vec<Message>, String> {
    tracing::info!("Getting messages for conversation: {}", conversation_id);

    if let Some(store) = state.get_memory_store().await {
        let messages = store
            .get_messages(&conversation_id)
            .await
            .map_err(|e| e.to_string())?;

        Ok(messages
            .into_iter()
            .map(|m| Message {
                id: m.id,
                conversation_id: m.conversation_id,
                role: m.role,
                content: m.content,
                thinking: m.thinking,
                model_provider: m.model_provider,
                model_name: m.model_name,
                tokens_in: m.tokens_in.map(|t| t as u32),
                tokens_out: m.tokens_out.map(|t| t as u32),
                cost_usd: m.cost_usd,
                latency_ms: m.latency_ms.map(|t| t as u32),
                sequence_number: m.sequence_number,
                created_at: m.created_at,
            })
            .collect())
    } else {
        Ok(vec![])
    }
}

/// Create a new conversation
#[derive(Debug, Serialize, Deserialize)]
pub struct CreateConversationRequest {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
}

#[tauri::command]
pub async fn create_conversation(
    state: State<'_, Arc<AppState>>,
    conversation: CreateConversationRequest,
) -> Result<Conversation, String> {
    tracing::info!("Creating conversation: {}", conversation.id);

    let now = chrono::Utc::now().to_rfc3339();
    let conv = Conversation {
        id: conversation.id.clone(),
        project_id: conversation.project_id,
        title: conversation.title,
        summary: None,
        archived: false,
        pinned: false,
        message_count: 0,
        total_tokens_in: 0,
        total_tokens_out: 0,
        total_cost_usd: 0.0,
        created_at: now.clone(),
        updated_at: now,
    };

    if let Some(store) = state.get_memory_store().await {
        let db_conv = crate::memory::Conversation {
            id: conv.id.clone(),
            user_id: Some(crate::memory::LOCAL_USER_ID.to_string()),
            project_id: conv.project_id.clone(),
            title: conv.title.clone(),
            summary: None,
            archived: false,
            pinned: false,
            message_count: 0,
            total_tokens_in: 0,
            total_tokens_out: 0,
            total_cost_usd: 0.0,
            created_at: conv.created_at.clone(),
            updated_at: conv.updated_at.clone(),
        };

        store
            .create_conversation(&db_conv)
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(conv)
}

/// Delete a conversation
#[tauri::command]
pub async fn delete_conversation(
    state: State<'_, Arc<AppState>>,
    conversation_id: String,
) -> Result<(), String> {
    tracing::info!("Deleting conversation: {}", conversation_id);

    if let Some(store) = state.get_memory_store().await {
        store
            .delete_conversation(&conversation_id)
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}
