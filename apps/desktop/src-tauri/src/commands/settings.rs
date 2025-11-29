use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::fs;

/// Get the settings file path
fn get_settings_path() -> Result<PathBuf, String> {
    let data_dir = dirs::data_local_dir()
        .ok_or_else(|| "Could not find local data directory".to_string())?;
    Ok(data_dir.join("carbon").join("settings.json"))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Settings {
    pub default_model: ModelSelection,
    pub privacy_mode: String,
    pub encrypt_database: bool,
    pub clear_history_on_close: bool,
    pub disable_persistence: bool,
    pub theme: String,
    pub font_size: u32,
    pub font_family: String,
    pub auto_approve_reads: bool,
    pub auto_approve_writes: bool,
    pub show_thinking: bool,
    pub stream_responses: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelSelection {
    pub provider: String,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub temperature: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_tokens: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProviderInfo {
    pub provider: String,
    pub is_active: bool,
    pub has_key: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    pub models: Vec<ModelInfo>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub context_window: u32,
    pub supports_tools: bool,
    pub supports_vision: bool,
}

/// Get default settings
fn default_settings() -> Settings {
    Settings {
        default_model: ModelSelection {
            provider: "anthropic".to_string(),
            model: "claude-3-5-sonnet-20241022".to_string(),
            temperature: Some(0.7),
            max_tokens: None,
        },
        privacy_mode: "standard".to_string(),
        encrypt_database: false,
        clear_history_on_close: false,
        disable_persistence: false,
        theme: "dark".to_string(),
        font_size: 14,
        font_family: "mono".to_string(),
        auto_approve_reads: true,
        auto_approve_writes: false,
        show_thinking: true,
        stream_responses: true,
    }
}

/// Get current settings
#[tauri::command]
pub async fn get_settings() -> Result<Settings, String> {
    let settings_path = get_settings_path()?;

    // If file doesn't exist, return defaults
    if !settings_path.exists() {
        return Ok(default_settings());
    }

    // Read and parse settings
    let content = fs::read_to_string(&settings_path)
        .await
        .map_err(|e| format!("Failed to read settings: {}", e))?;

    serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse settings: {}", e))
}

/// Update settings
#[tauri::command]
pub async fn update_settings(settings: Settings) -> Result<(), String> {
    tracing::info!("Updating settings");

    let settings_path = get_settings_path()?;

    // Ensure parent directory exists
    if let Some(parent) = settings_path.parent() {
        fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create settings directory: {}", e))?;
    }

    // Serialize and save
    let content = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Failed to serialize settings: {}", e))?;

    fs::write(&settings_path, content)
        .await
        .map_err(|e| format!("Failed to write settings: {}", e))?;

    Ok(())
}

/// Store API key securely in system keychain
#[tauri::command]
pub async fn store_api_key(provider: String, api_key: String) -> Result<(), String> {
    tracing::info!("Storing API key for provider: {}", provider);

    let entry = keyring::Entry::new("carbon", &provider)
        .map_err(|e| format!("Failed to create keyring entry: {}", e))?;

    entry
        .set_password(&api_key)
        .map_err(|e| format!("Failed to store API key: {}", e))?;

    Ok(())
}

/// Delete API key from system keychain
#[tauri::command]
pub async fn delete_api_key(provider: String) -> Result<(), String> {
    tracing::info!("Deleting API key for provider: {}", provider);

    let entry = keyring::Entry::new("carbon", &provider)
        .map_err(|e| format!("Failed to create keyring entry: {}", e))?;

    entry
        .delete_credential()
        .map_err(|e| format!("Failed to delete API key: {}", e))?;

    Ok(())
}

/// Test a provider connection
#[tauri::command]
pub async fn test_provider(provider: String) -> Result<ProviderInfo, String> {
    tracing::info!("Testing provider: {}", provider);

    // Get API key from keychain
    let entry = keyring::Entry::new("carbon", &provider)
        .map_err(|e| format!("Failed to access keyring: {}", e))?;

    let api_key = entry.get_password().ok();
    let has_key = api_key.is_some();

    // Test the provider API if we have a key
    let (is_active, models) = if let Some(key) = api_key {
        match provider.as_str() {
            "anthropic" => {
                // Test Anthropic API with a simple request
                let client = reqwest::Client::new();
                let response = client
                    .get("https://api.anthropic.com/v1/models")
                    .header("x-api-key", &key)
                    .header("anthropic-version", "2023-06-01")
                    .send()
                    .await;

                match response {
                    Ok(resp) if resp.status().is_success() => (true, vec![
                        ModelInfo {
                            id: "claude-3-5-sonnet-20241022".to_string(),
                            name: "claude-3-5-sonnet-20241022".to_string(),
                            display_name: "Claude 3.5 Sonnet".to_string(),
                            context_window: 200000,
                            supports_tools: true,
                            supports_vision: true,
                        },
                        ModelInfo {
                            id: "claude-3-5-haiku-20241022".to_string(),
                            name: "claude-3-5-haiku-20241022".to_string(),
                            display_name: "Claude 3.5 Haiku".to_string(),
                            context_window: 200000,
                            supports_tools: true,
                            supports_vision: true,
                        },
                    ]),
                    _ => (false, vec![]),
                }
            }
            "openai" => {
                // Test OpenAI API
                let client = reqwest::Client::new();
                let response = client
                    .get("https://api.openai.com/v1/models")
                    .header("Authorization", format!("Bearer {}", key))
                    .send()
                    .await;

                match response {
                    Ok(resp) if resp.status().is_success() => (true, vec![
                        ModelInfo {
                            id: "gpt-4o".to_string(),
                            name: "gpt-4o".to_string(),
                            display_name: "GPT-4o".to_string(),
                            context_window: 128000,
                            supports_tools: true,
                            supports_vision: true,
                        },
                        ModelInfo {
                            id: "gpt-4-turbo".to_string(),
                            name: "gpt-4-turbo".to_string(),
                            display_name: "GPT-4 Turbo".to_string(),
                            context_window: 128000,
                            supports_tools: true,
                            supports_vision: true,
                        },
                    ]),
                    _ => (false, vec![]),
                }
            }
            "ollama" => {
                // Test Ollama API (local)
                let client = reqwest::Client::new();
                let response = client
                    .get("http://localhost:11434/api/tags")
                    .send()
                    .await;

                match response {
                    Ok(resp) if resp.status().is_success() => (true, vec![]),
                    _ => (false, vec![]),
                }
            }
            _ => (false, vec![]),
        }
    } else {
        (false, vec![])
    };

    Ok(ProviderInfo {
        provider: provider.clone(),
        is_active,
        has_key,
        endpoint: None,
        models,
    })
}
