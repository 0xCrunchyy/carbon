use super::{
    CompletionRequest, ContentBlock, Message, MessageContent, ModelInfo, ModelProvider,
    ProviderError, StreamEvent,
};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;

const DEFAULT_OLLAMA_URL: &str = "http://localhost:11434";

pub struct OllamaProvider {
    base_url: String,
    client: reqwest::Client,
    cached_models: tokio::sync::RwLock<Vec<ModelInfo>>,
}

impl OllamaProvider {
    pub fn new(base_url: Option<String>) -> Self {
        Self {
            base_url: base_url.unwrap_or_else(|| DEFAULT_OLLAMA_URL.to_string()),
            client: reqwest::Client::new(),
            cached_models: tokio::sync::RwLock::new(Vec::new()),
        }
    }

    /// Fetch available models from Ollama API
    pub async fn refresh_models(&self) -> Result<Vec<ModelInfo>, ProviderError> {
        let url = format!("{}/api/tags", self.base_url);

        let response = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| ProviderError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            return Err(ProviderError::ApiError(format!(
                "Failed to fetch models: {}",
                response.status()
            )));
        }

        let tags: OllamaTagsResponse = response
            .json()
            .await
            .map_err(|e| ProviderError::ApiError(e.to_string()))?;

        let models: Vec<ModelInfo> = tags
            .models
            .into_iter()
            .map(|m| {
                // Determine capabilities based on model name
                let supports_tools = m.name.contains("llama3")
                    || m.name.contains("mistral")
                    || m.name.contains("mixtral");
                let supports_vision = m.name.contains("llava") || m.name.contains("vision");

                ModelInfo {
                    id: m.name.clone(),
                    name: m.name.clone(),
                    display_name: m.name.clone(),
                    context_window: 8192, // Default, actual varies by model
                    max_output_tokens: 4096,
                    supports_tools,
                    supports_vision,
                    supports_streaming: true,
                    input_cost_per_1k: 0.0,  // Local models are free
                    output_cost_per_1k: 0.0,
                }
            })
            .collect();

        // Cache the models
        let mut cache = self.cached_models.write().await;
        *cache = models.clone();

        Ok(models)
    }
}

#[derive(Debug, Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaModel>,
}

#[derive(Debug, Deserialize)]
struct OllamaModel {
    name: String,
    #[allow(dead_code)]
    modified_at: Option<String>,
    #[allow(dead_code)]
    size: Option<u64>,
}

#[derive(Debug, Serialize)]
struct OllamaChatRequest {
    model: String,
    messages: Vec<OllamaMessage>,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    tools: Option<Vec<OllamaTool>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    options: Option<OllamaOptions>,
}

#[derive(Debug, Serialize, Deserialize)]
struct OllamaMessage {
    role: String,
    content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    tool_calls: Option<Vec<OllamaToolCall>>,
}

#[derive(Debug, Serialize, Deserialize)]
struct OllamaTool {
    #[serde(rename = "type")]
    tool_type: String,
    function: OllamaFunction,
}

#[derive(Debug, Serialize, Deserialize)]
struct OllamaFunction {
    name: String,
    description: String,
    parameters: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct OllamaToolCall {
    function: OllamaFunctionCall,
}

#[derive(Debug, Serialize, Deserialize)]
struct OllamaFunctionCall {
    name: String,
    arguments: serde_json::Value,
}

#[derive(Debug, Serialize)]
struct OllamaOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    num_predict: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct OllamaChatResponse {
    message: OllamaMessage,
    done: bool,
    #[serde(default)]
    prompt_eval_count: Option<usize>,
    #[serde(default)]
    eval_count: Option<usize>,
}

#[async_trait]
impl ModelProvider for OllamaProvider {
    fn name(&self) -> &str {
        "ollama"
    }

    fn models(&self) -> Vec<ModelInfo> {
        // Return cached models, or empty if not yet fetched
        // In practice, call refresh_models() first
        tokio::task::block_in_place(|| {
            tokio::runtime::Handle::current().block_on(async {
                self.cached_models.read().await.clone()
            })
        })
    }

    async fn complete(
        &self,
        request: CompletionRequest,
        event_tx: mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        // Convert messages to Ollama format
        let messages = convert_messages(&request.messages);

        // Convert tools to Ollama format
        let tools = request.tools.map(|t| {
            t.into_iter()
                .map(|tool| OllamaTool {
                    tool_type: "function".to_string(),
                    function: OllamaFunction {
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.input_schema,
                    },
                })
                .collect()
        });

        let ollama_request = OllamaChatRequest {
            model: request.model,
            messages,
            stream: request.stream,
            tools,
            options: Some(OllamaOptions {
                temperature: request.temperature,
                num_predict: request.max_tokens,
            }),
        };

        let url = format!("{}/api/chat", self.base_url);

        let response = self
            .client
            .post(&url)
            .json(&ollama_request)
            .send()
            .await
            .map_err(|e| ProviderError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(ProviderError::ApiError(error_text));
        }

        // Emit message start
        let _ = event_tx
            .send(StreamEvent::MessageStart {
                id: uuid::Uuid::new_v4().to_string(),
            })
            .await;

        if request.stream {
            // Handle streaming response
            self.handle_streaming_response(response, event_tx).await?;
        } else {
            // Handle non-streaming response
            let chat_response: OllamaChatResponse = response
                .json()
                .await
                .map_err(|e| ProviderError::ApiError(e.to_string()))?;

            // Emit text content
            if !chat_response.message.content.is_empty() {
                let _ = event_tx
                    .send(StreamEvent::TextDelta {
                        text: chat_response.message.content,
                    })
                    .await;
            }

            // Emit tool calls
            if let Some(tool_calls) = chat_response.message.tool_calls {
                for tc in tool_calls {
                    let id = uuid::Uuid::new_v4().to_string();
                    let _ = event_tx
                        .send(StreamEvent::ToolUseStart {
                            id: id.clone(),
                            name: tc.function.name,
                        })
                        .await;
                    let _ = event_tx
                        .send(StreamEvent::ToolUseInput {
                            delta: tc.function.arguments.to_string(),
                        })
                        .await;
                    let _ = event_tx.send(StreamEvent::ToolUseDone).await;
                }
            }

            // Emit done
            let _ = event_tx
                .send(StreamEvent::MessageDone {
                    tokens_in: chat_response.prompt_eval_count.unwrap_or(0),
                    tokens_out: chat_response.eval_count.unwrap_or(0),
                })
                .await;
        }

        Ok(())
    }

    async fn count_tokens(&self, text: &str) -> Result<usize, ProviderError> {
        // Approximate token count
        Ok(text.len() / 4)
    }
}

impl OllamaProvider {
    async fn handle_streaming_response(
        &self,
        response: reqwest::Response,
        event_tx: mpsc::Sender<StreamEvent>,
    ) -> Result<(), ProviderError> {
        use futures::StreamExt;

        let mut stream = response.bytes_stream();
        let mut buffer = String::new();
        let mut total_tokens_in = 0;
        let mut total_tokens_out = 0;

        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|e| ProviderError::NetworkError(e.to_string()))?;
            let text = String::from_utf8_lossy(&chunk);
            buffer.push_str(&text);

            // Ollama streams JSON objects separated by newlines
            while let Some(newline_pos) = buffer.find('\n') {
                let line = buffer[..newline_pos].trim().to_string();
                buffer = buffer[newline_pos + 1..].to_string();

                if line.is_empty() {
                    continue;
                }

                if let Ok(response) = serde_json::from_str::<OllamaChatResponse>(&line) {
                    // Emit text delta
                    if !response.message.content.is_empty() {
                        let _ = event_tx
                            .send(StreamEvent::TextDelta {
                                text: response.message.content,
                            })
                            .await;
                    }

                    // Emit tool calls
                    if let Some(tool_calls) = response.message.tool_calls {
                        for tc in tool_calls {
                            let id = uuid::Uuid::new_v4().to_string();
                            let _ = event_tx
                                .send(StreamEvent::ToolUseStart {
                                    id: id.clone(),
                                    name: tc.function.name,
                                })
                                .await;
                            let _ = event_tx
                                .send(StreamEvent::ToolUseInput {
                                    delta: tc.function.arguments.to_string(),
                                })
                                .await;
                            let _ = event_tx.send(StreamEvent::ToolUseDone).await;
                        }
                    }

                    // Track tokens
                    if let Some(tokens) = response.prompt_eval_count {
                        total_tokens_in = tokens;
                    }
                    if let Some(tokens) = response.eval_count {
                        total_tokens_out = tokens;
                    }

                    // Check if done
                    if response.done {
                        let _ = event_tx
                            .send(StreamEvent::MessageDone {
                                tokens_in: total_tokens_in,
                                tokens_out: total_tokens_out,
                            })
                            .await;
                    }
                }
            }
        }

        Ok(())
    }
}

fn convert_messages(messages: &[Message]) -> Vec<OllamaMessage> {
    messages
        .iter()
        .filter_map(|msg| {
            let content = match &msg.content {
                MessageContent::Text(text) => text.clone(),
                MessageContent::Blocks(blocks) => {
                    // Concatenate text blocks, format tool results
                    blocks
                        .iter()
                        .filter_map(|b| match b {
                            ContentBlock::Text { text } => Some(text.clone()),
                            ContentBlock::ToolResult { tool_use_id, content } => {
                                Some(format!("[Tool {} result]: {}", tool_use_id, content))
                            }
                            ContentBlock::ToolUse { .. } => None,
                        })
                        .collect::<Vec<_>>()
                        .join("\n")
                }
            };

            if content.is_empty() && msg.role != "system" {
                return None;
            }

            Some(OllamaMessage {
                role: msg.role.clone(),
                content,
                tool_calls: None,
            })
        })
        .collect()
}
