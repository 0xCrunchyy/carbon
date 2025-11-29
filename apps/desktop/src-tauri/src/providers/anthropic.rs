use super::{
    CompletionRequest, ContentBlock, Message, MessageContent, ModelInfo, ModelProvider,
    ProviderError, StreamEvent, ToolDefinition,
};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;

const ANTHROPIC_API_URL: &str = "https://api.anthropic.com/v1/messages";
const API_VERSION: &str = "2023-06-01";

pub struct AnthropicProvider {
    api_key: String,
    client: reqwest::Client,
}

impl AnthropicProvider {
    pub fn new(api_key: String) -> Self {
        Self {
            api_key,
            client: reqwest::Client::new(),
        }
    }
}

#[derive(Debug, Serialize)]
struct AnthropicRequest {
    model: String,
    max_tokens: usize,
    messages: Vec<AnthropicMessage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tools: Option<Vec<AnthropicTool>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f64>,
    stream: bool,
}

#[derive(Debug, Serialize, Deserialize)]
struct AnthropicMessage {
    role: String,
    content: serde_json::Value,
}

#[derive(Debug, Serialize)]
struct AnthropicTool {
    name: String,
    description: String,
    input_schema: serde_json::Value,
}

#[derive(Debug, Deserialize)]
struct AnthropicResponse {
    id: String,
    content: Vec<AnthropicContentBlock>,
    usage: AnthropicUsage,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type")]
enum AnthropicContentBlock {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "tool_use")]
    ToolUse {
        id: String,
        name: String,
        input: serde_json::Value,
    },
}

#[derive(Debug, Deserialize)]
struct AnthropicUsage {
    input_tokens: usize,
    output_tokens: usize,
}

#[derive(Debug, Deserialize)]
struct StreamEventData {
    #[serde(rename = "type")]
    event_type: String,
    #[serde(default)]
    index: usize,
    #[serde(default)]
    delta: Option<serde_json::Value>,
    #[serde(default)]
    content_block: Option<serde_json::Value>,
    #[serde(default)]
    message: Option<serde_json::Value>,
    #[serde(default)]
    usage: Option<AnthropicUsage>,
}

#[async_trait]
impl ModelProvider for AnthropicProvider {
    fn name(&self) -> &str {
        "anthropic"
    }

    fn models(&self) -> Vec<ModelInfo> {
        vec![
            ModelInfo {
                id: "claude-3-5-sonnet-20241022".to_string(),
                name: "claude-3-5-sonnet-20241022".to_string(),
                display_name: "Claude 3.5 Sonnet".to_string(),
                context_window: 200000,
                max_output_tokens: 8192,
                supports_tools: true,
                supports_vision: true,
                supports_streaming: true,
                input_cost_per_1k: 0.003,
                output_cost_per_1k: 0.015,
            },
            ModelInfo {
                id: "claude-3-opus-20240229".to_string(),
                name: "claude-3-opus-20240229".to_string(),
                display_name: "Claude 3 Opus".to_string(),
                context_window: 200000,
                max_output_tokens: 4096,
                supports_tools: true,
                supports_vision: true,
                supports_streaming: true,
                input_cost_per_1k: 0.015,
                output_cost_per_1k: 0.075,
            },
            ModelInfo {
                id: "claude-3-haiku-20240307".to_string(),
                name: "claude-3-haiku-20240307".to_string(),
                display_name: "Claude 3 Haiku".to_string(),
                context_window: 200000,
                max_output_tokens: 4096,
                supports_tools: true,
                supports_vision: true,
                supports_streaming: true,
                input_cost_per_1k: 0.00025,
                output_cost_per_1k: 0.00125,
            },
        ]
    }

    async fn complete(
        &self,
        request: CompletionRequest,
        event_tx: mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        // Convert messages to Anthropic format
        let (system_prompt, messages) = self.convert_messages(&request.messages);

        // Convert tools to Anthropic format
        let tools = request.tools.map(|t| {
            t.into_iter()
                .map(|tool| AnthropicTool {
                    name: tool.name,
                    description: tool.description,
                    input_schema: tool.input_schema,
                })
                .collect()
        });

        let anthropic_request = AnthropicRequest {
            model: request.model,
            max_tokens: request.max_tokens.unwrap_or(4096),
            messages,
            system: system_prompt,
            tools,
            temperature: request.temperature,
            stream: request.stream,
        };

        let response = self
            .client
            .post(ANTHROPIC_API_URL)
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", API_VERSION)
            .header("content-type", "application/json")
            .json(&anthropic_request)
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

        if request.stream {
            // Handle streaming response
            self.handle_streaming_response(response, event_tx).await?;
        } else {
            // Handle non-streaming response
            let anthropic_response: AnthropicResponse = response
                .json()
                .await
                .map_err(|e| ProviderError::ApiError(e.to_string()))?;

            // Emit message start
            let _ = event_tx
                .send(StreamEvent::MessageStart {
                    id: anthropic_response.id.clone(),
                })
                .await;

            // Emit content
            for block in anthropic_response.content {
                match block {
                    AnthropicContentBlock::Text { text } => {
                        let _ = event_tx.send(StreamEvent::TextDelta { text }).await;
                    }
                    AnthropicContentBlock::ToolUse { id, name, input } => {
                        let _ = event_tx
                            .send(StreamEvent::ToolUseStart {
                                id: id.clone(),
                                name,
                            })
                            .await;
                        let _ = event_tx
                            .send(StreamEvent::ToolUseInput {
                                delta: input.to_string(),
                            })
                            .await;
                        let _ = event_tx.send(StreamEvent::ToolUseDone).await;
                    }
                }
            }

            // Emit done
            let _ = event_tx
                .send(StreamEvent::MessageDone {
                    tokens_in: anthropic_response.usage.input_tokens,
                    tokens_out: anthropic_response.usage.output_tokens,
                })
                .await;
        }

        Ok(())
    }

    async fn count_tokens(&self, text: &str) -> Result<usize, ProviderError> {
        // Approximate token count (Claude uses ~4 chars per token on average)
        Ok(text.len() / 4)
    }
}

impl AnthropicProvider {
    fn convert_messages(
        &self,
        messages: &[Message],
    ) -> (Option<String>, Vec<AnthropicMessage>) {
        let mut system_prompt = None;
        let mut converted = Vec::new();

        for msg in messages {
            if msg.role == "system" {
                if let MessageContent::Text(text) = &msg.content {
                    system_prompt = Some(text.clone());
                }
                continue;
            }

            let content = match &msg.content {
                MessageContent::Text(text) => serde_json::json!(text),
                MessageContent::Blocks(blocks) => {
                    let converted_blocks: Vec<serde_json::Value> = blocks
                        .iter()
                        .map(|b| match b {
                            ContentBlock::Text { text } => {
                                serde_json::json!({"type": "text", "text": text})
                            }
                            ContentBlock::ToolUse { id, name, input } => {
                                serde_json::json!({
                                    "type": "tool_use",
                                    "id": id,
                                    "name": name,
                                    "input": input
                                })
                            }
                            ContentBlock::ToolResult {
                                tool_use_id,
                                content,
                            } => {
                                serde_json::json!({
                                    "type": "tool_result",
                                    "tool_use_id": tool_use_id,
                                    "content": content
                                })
                            }
                        })
                        .collect();
                    serde_json::json!(converted_blocks)
                }
            };

            converted.push(AnthropicMessage {
                role: msg.role.clone(),
                content,
            });
        }

        (system_prompt, converted)
    }

    async fn handle_streaming_response(
        &self,
        response: reqwest::Response,
        event_tx: mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        use futures::StreamExt;

        let mut stream = response.bytes_stream();
        let mut buffer = String::new();

        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|e| ProviderError::NetworkError(e.to_string()))?;
            let text = String::from_utf8_lossy(&chunk);
            buffer.push_str(&text);

            // Parse SSE events from buffer
            while let Some(event_end) = buffer.find("\n\n") {
                let event_str = buffer[..event_end].to_string();
                buffer = buffer[event_end + 2..].to_string();

                // Parse the SSE event
                if let Some(data_line) = event_str.lines().find(|l| l.starts_with("data: ")) {
                    let data = &data_line[6..];
                    if data == "[DONE]" {
                        continue;
                    }

                    if let Ok(event_data) = serde_json::from_str::<StreamEventData>(data) {
                        self.handle_stream_event(&event_data, &event_tx).await?;
                    }
                }
            }
        }

        Ok(())
    }

    async fn handle_stream_event(
        &self,
        event: &StreamEventData,
        event_tx: &mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        match event.event_type.as_str() {
            "message_start" => {
                if let Some(msg) = &event.message {
                    if let Some(id) = msg.get("id").and_then(|v| v.as_str()) {
                        let _ = event_tx
                            .send(StreamEvent::MessageStart { id: id.to_string() })
                            .await;
                    }
                }
            }
            "content_block_start" => {
                if let Some(block) = &event.content_block {
                    if let Some(block_type) = block.get("type").and_then(|v| v.as_str()) {
                        if block_type == "tool_use" {
                            let id = block.get("id").and_then(|v| v.as_str()).unwrap_or("");
                            let name = block.get("name").and_then(|v| v.as_str()).unwrap_or("");
                            let _ = event_tx
                                .send(StreamEvent::ToolUseStart {
                                    id: id.to_string(),
                                    name: name.to_string(),
                                })
                                .await;
                        }
                    }
                }
            }
            "content_block_delta" => {
                if let Some(delta) = &event.delta {
                    if let Some(delta_type) = delta.get("type").and_then(|v| v.as_str()) {
                        match delta_type {
                            "text_delta" => {
                                if let Some(text) = delta.get("text").and_then(|v| v.as_str()) {
                                    let _ = event_tx
                                        .send(StreamEvent::TextDelta {
                                            text: text.to_string(),
                                        })
                                        .await;
                                }
                            }
                            "input_json_delta" => {
                                if let Some(json) =
                                    delta.get("partial_json").and_then(|v| v.as_str())
                                {
                                    let _ = event_tx
                                        .send(StreamEvent::ToolUseInput {
                                            delta: json.to_string(),
                                        })
                                        .await;
                                }
                            }
                            _ => {}
                        }
                    }
                }
            }
            "content_block_stop" => {
                let _ = event_tx.send(StreamEvent::ToolUseDone).await;
            }
            "message_delta" => {
                if let Some(usage) = &event.usage {
                    let _ = event_tx
                        .send(StreamEvent::MessageDone {
                            tokens_in: usage.input_tokens,
                            tokens_out: usage.output_tokens,
                        })
                        .await;
                }
            }
            _ => {}
        }

        Ok(())
    }
}
