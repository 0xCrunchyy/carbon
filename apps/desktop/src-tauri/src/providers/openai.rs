use super::{
    CompletionRequest, ContentBlock, Message, MessageContent, ModelInfo, ModelProvider,
    ProviderError, StreamEvent,
};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;

/// Convert MessageContent to a string, handling both text and blocks
fn content_to_string(content: &MessageContent) -> String {
    match content {
        MessageContent::Text(text) => text.clone(),
        MessageContent::Blocks(blocks) => {
            blocks
                .iter()
                .filter_map(|block| match block {
                    ContentBlock::Text { text } => Some(text.clone()),
                    ContentBlock::ToolUse { name, input, .. } => {
                        Some(format!("[Tool: {} with input: {}]", name, input))
                    }
                    ContentBlock::ToolResult { content, .. } => Some(content.clone()),
                })
                .collect::<Vec<_>>()
                .join("\n")
        }
    }
}

const OPENAI_API_URL: &str = "https://api.openai.com/v1/chat/completions";

pub struct OpenAIProvider {
    api_key: String,
    client: reqwest::Client,
}

impl OpenAIProvider {
    pub fn new(api_key: String) -> Self {
        Self {
            api_key,
            client: reqwest::Client::new(),
        }
    }
}

#[derive(Debug, Serialize)]
struct OpenAIRequest {
    model: String,
    messages: Vec<OpenAIMessage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    max_tokens: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tools: Option<Vec<OpenAITool>>,
    stream: bool,
}

#[derive(Debug, Serialize, Deserialize)]
struct OpenAIMessage {
    role: String,
    content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    tool_calls: Option<Vec<OpenAIToolCall>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tool_call_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct OpenAITool {
    #[serde(rename = "type")]
    tool_type: String,
    function: OpenAIFunction,
}

#[derive(Debug, Serialize, Deserialize)]
struct OpenAIFunction {
    name: String,
    description: String,
    parameters: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct OpenAIToolCall {
    id: String,
    #[serde(rename = "type")]
    call_type: String,
    function: OpenAIFunctionCall,
}

#[derive(Debug, Serialize, Deserialize)]
struct OpenAIFunctionCall {
    name: String,
    arguments: String,
}

#[derive(Debug, Deserialize)]
struct OpenAIResponse {
    id: String,
    choices: Vec<OpenAIChoice>,
    usage: OpenAIUsage,
}

#[derive(Debug, Deserialize)]
struct OpenAIChoice {
    message: OpenAIMessage,
    finish_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OpenAIUsage {
    prompt_tokens: usize,
    completion_tokens: usize,
}

#[async_trait]
impl ModelProvider for OpenAIProvider {
    fn name(&self) -> &str {
        "openai"
    }

    fn models(&self) -> Vec<ModelInfo> {
        vec![
            ModelInfo {
                id: "gpt-4o".to_string(),
                name: "gpt-4o".to_string(),
                display_name: "GPT-4o".to_string(),
                context_window: 128000,
                max_output_tokens: 4096,
                supports_tools: true,
                supports_vision: true,
                supports_streaming: true,
                input_cost_per_1k: 0.005,
                output_cost_per_1k: 0.015,
            },
            ModelInfo {
                id: "gpt-4-turbo".to_string(),
                name: "gpt-4-turbo".to_string(),
                display_name: "GPT-4 Turbo".to_string(),
                context_window: 128000,
                max_output_tokens: 4096,
                supports_tools: true,
                supports_vision: true,
                supports_streaming: true,
                input_cost_per_1k: 0.01,
                output_cost_per_1k: 0.03,
            },
            ModelInfo {
                id: "gpt-3.5-turbo".to_string(),
                name: "gpt-3.5-turbo".to_string(),
                display_name: "GPT-3.5 Turbo".to_string(),
                context_window: 16385,
                max_output_tokens: 4096,
                supports_tools: true,
                supports_vision: false,
                supports_streaming: true,
                input_cost_per_1k: 0.0005,
                output_cost_per_1k: 0.0015,
            },
        ]
    }

    async fn complete(
        &self,
        request: CompletionRequest,
        event_tx: mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        // Convert messages to OpenAI format
        let messages: Vec<OpenAIMessage> = request
            .messages
            .iter()
            .map(|m| OpenAIMessage {
                role: m.role.clone(),
                content: content_to_string(&m.content),
                tool_calls: None,
                tool_call_id: None,
            })
            .collect();

        // Convert tools to OpenAI format
        let tools = request.tools.map(|t| {
            t.into_iter()
                .map(|tool| OpenAITool {
                    tool_type: "function".to_string(),
                    function: OpenAIFunction {
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.input_schema,
                    },
                })
                .collect()
        });

        let openai_request = OpenAIRequest {
            model: request.model,
            messages,
            max_tokens: request.max_tokens,
            temperature: request.temperature,
            tools,
            stream: request.stream,
        };

        let response = self
            .client
            .post(OPENAI_API_URL)
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&openai_request)
            .send()
            .await
            .map_err(|e| ProviderError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();

            if status.as_u16() == 429 {
                return Err(ProviderError::RateLimited(60));
            } else if status.as_u16() == 401 {
                return Err(ProviderError::AuthenticationFailed);
            }

            return Err(ProviderError::ApiError(format!(
                "Status {}: {}",
                status, error_text
            )));
        }

        // For now, handle non-streaming only
        let openai_response: OpenAIResponse = response
            .json()
            .await
            .map_err(|e| ProviderError::ApiError(e.to_string()))?;

        // Emit message start
        let _ = event_tx
            .send(StreamEvent::MessageStart {
                id: openai_response.id.clone(),
            })
            .await;

        // Emit content
        if let Some(choice) = openai_response.choices.first() {
            let _ = event_tx
                .send(StreamEvent::TextDelta {
                    text: choice.message.content.clone(),
                })
                .await;

            // Handle tool calls
            if let Some(tool_calls) = &choice.message.tool_calls {
                for tool_call in tool_calls {
                    let _ = event_tx
                        .send(StreamEvent::ToolUseStart {
                            id: tool_call.id.clone(),
                            name: tool_call.function.name.clone(),
                        })
                        .await;
                    let _ = event_tx
                        .send(StreamEvent::ToolUseInput {
                            delta: tool_call.function.arguments.clone(),
                        })
                        .await;
                    let _ = event_tx.send(StreamEvent::ToolUseDone).await;
                }
            }
        }

        // Emit done
        let _ = event_tx
            .send(StreamEvent::MessageDone {
                tokens_in: openai_response.usage.prompt_tokens,
                tokens_out: openai_response.usage.completion_tokens,
            })
            .await;

        Ok(())
    }

    async fn count_tokens(&self, text: &str) -> Result<usize, ProviderError> {
        // Approximate token count (GPT uses ~4 chars per token on average)
        Ok(text.len() / 4)
    }
}
