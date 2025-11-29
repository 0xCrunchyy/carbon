use super::{
    anthropic::AnthropicProvider, ollama::OllamaProvider, openai::OpenAIProvider, ModelProvider,
    ProviderError,
};
use std::sync::Arc;

/// Configuration for creating a provider
#[derive(Debug, Clone)]
pub struct ProviderConfig {
    pub provider: String,
    pub api_key: Option<String>,
    pub base_url: Option<String>,
}

/// Create a model provider based on configuration
pub fn create_provider(config: ProviderConfig) -> Result<Arc<dyn ModelProvider>, ProviderError> {
    match config.provider.to_lowercase().as_str() {
        "anthropic" => {
            let api_key = config
                .api_key
                .ok_or_else(|| ProviderError::AuthenticationFailed)?;
            Ok(Arc::new(AnthropicProvider::new(api_key)))
        }
        "openai" => {
            let api_key = config
                .api_key
                .ok_or_else(|| ProviderError::AuthenticationFailed)?;
            Ok(Arc::new(OpenAIProvider::new(api_key)))
        }
        "ollama" => {
            // Ollama doesn't require an API key
            Ok(Arc::new(OllamaProvider::new(config.base_url)))
        }
        _ => Err(ProviderError::InvalidRequest(format!(
            "Unknown provider: {}",
            config.provider
        ))),
    }
}

/// Get provider by name with API key from keychain
pub async fn get_provider_from_keychain(
    provider_name: &str,
    base_url: Option<String>,
) -> Result<Arc<dyn ModelProvider>, ProviderError> {
    // Try to get API key from keychain
    let api_key = match provider_name.to_lowercase().as_str() {
        "ollama" => None, // Ollama doesn't need an API key
        _ => {
            let key_name = format!("{}_api_key", provider_name.to_lowercase());
            crate::utils::keychain::get_secure(&key_name)
                .map_err(|e| ProviderError::AuthenticationFailed)?
        }
    };

    create_provider(ProviderConfig {
        provider: provider_name.to_string(),
        api_key,
        base_url,
    })
}

/// List available providers
pub fn available_providers() -> Vec<&'static str> {
    vec!["anthropic", "openai", "ollama"]
}
