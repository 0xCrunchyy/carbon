use crate::memory::file_store::{
    FileStore, FileMessage, FileToolCall, MemoryEntry, ParsedMemoryItem, SearchResult, SearchScope, FileType,
};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Memory {
    pub id: String,
    pub memory_type: String,
    pub scope: String,
    pub content: String,
    pub importance: f64,
    pub created_at: String,
    pub last_accessed_at: String,
    pub access_count: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StoreMemoryRequest {
    pub memory_type: String,
    pub scope: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RecallMemoryRequest {
    pub query: String,
    pub scope: String,
    #[serde(default = "default_limit")]
    pub limit: usize,
}

fn default_limit() -> usize {
    10
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MemorySearchResult {
    pub memory: Memory,
    pub similarity: f64,
}

/// Store a new memory
#[tauri::command]
pub async fn store_memory(request: StoreMemoryRequest) -> Result<Memory, String> {
    tracing::info!("Storing memory: {}", request.content);

    // TODO: Generate embedding
    // TODO: Store in database

    let memory = Memory {
        id: uuid::Uuid::new_v4().to_string(),
        memory_type: request.memory_type,
        scope: request.scope,
        content: request.content,
        importance: 1.0,
        created_at: chrono::Utc::now().to_rfc3339(),
        last_accessed_at: chrono::Utc::now().to_rfc3339(),
        access_count: 0,
        tags: request.tags,
    };

    Ok(memory)
}

/// Recall memories using semantic search
#[tauri::command]
pub async fn recall_memory(
    request: RecallMemoryRequest,
) -> Result<Vec<MemorySearchResult>, String> {
    tracing::info!("Recalling memory: {} (limit: {})", request.query, request.limit);

    // TODO: Generate query embedding
    // TODO: Vector similarity search
    // TODO: Update access counts

    Ok(vec![])
}

/// Get all memories for a scope
#[tauri::command]
pub async fn get_memories(scope: String) -> Result<Vec<Memory>, String> {
    tracing::info!("Getting memories for scope: {}", scope);

    // TODO: Query database

    Ok(vec![])
}

/// Delete a memory
#[tauri::command]
pub async fn delete_memory(memory_id: String) -> Result<(), String> {
    tracing::info!("Deleting memory: {}", memory_id);

    // TODO: Delete from database

    Ok(())
}

// ============================================================================
// File-based Memory Commands (grep-searchable)
// ============================================================================

/// Initialize the file-based memory system
#[tauri::command]
pub async fn init_file_memory(
    state: State<'_, Arc<AppState>>,
) -> Result<(), String> {
    tracing::info!("Initializing file-based memory system");

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.init().await.map_err(|e| e.to_string())
}

/// Initialize a project's file-based memory
#[tauri::command]
pub async fn init_project_memory(
    state: State<'_, Arc<AppState>>,
    project_path: String,
    project_name: String,
) -> Result<(), String> {
    tracing::info!("Initializing project memory for: {}", project_path);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.init_project(&project_path, &project_name)
        .await
        .map_err(|e| e.to_string())
}

/// Initialize a conversation's file storage
#[derive(Debug, Serialize, Deserialize)]
pub struct InitConversationRequest {
    pub project_path: String,
    pub conversation_id: String,
    pub title: String,
    pub model: Option<String>,
}

#[tauri::command]
pub async fn init_conversation_memory(
    state: State<'_, Arc<AppState>>,
    request: InitConversationRequest,
) -> Result<(), String> {
    tracing::info!("Initializing conversation memory for: {}", request.conversation_id);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.init_conversation(
        &request.project_path,
        &request.conversation_id,
        &request.title,
        request.model.as_deref(),
    )
    .await
    .map_err(|e| e.to_string())
}

/// Append a message to a conversation's file
#[derive(Debug, Serialize, Deserialize)]
pub struct AppendMessageRequest {
    pub project_path: String,
    pub conversation_id: String,
    pub message: FileMessageRequest,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileMessageRequest {
    pub id: String,
    pub role: String,
    pub content: String,
    pub thinking: Option<String>,
    pub model: Option<String>,
    pub tokens_in: Option<u32>,
    pub tokens_out: Option<u32>,
    pub cost_usd: Option<f64>,
    pub tool_calls: Option<Vec<FileToolCallRequest>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileToolCallRequest {
    pub id: String,
    pub name: String,
    pub arguments: serde_json::Value,
    pub result: Option<serde_json::Value>,
    pub error: Option<String>,
    pub duration_ms: Option<u32>,
}

#[tauri::command]
pub async fn append_message_to_file(
    state: State<'_, Arc<AppState>>,
    request: AppendMessageRequest,
) -> Result<(), String> {
    tracing::info!("Appending message to file: {}", request.message.id);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    let message = FileMessage {
        id: request.message.id,
        role: request.message.role,
        content: request.message.content,
        thinking: request.message.thinking,
        model: request.message.model,
        timestamp: chrono::Utc::now(),
        tokens_in: request.message.tokens_in,
        tokens_out: request.message.tokens_out,
        cost_usd: request.message.cost_usd,
        tool_calls: request.message.tool_calls
            .unwrap_or_default()
            .into_iter()
            .map(|tc| FileToolCall {
                id: tc.id,
                name: tc.name,
                arguments: tc.arguments,
                result: tc.result,
                error: tc.error,
                duration_ms: tc.duration_ms,
            })
            .collect(),
    };

    file_store.append_message(&request.project_path, &request.conversation_id, &message)
        .await
        .map_err(|e| e.to_string())
}

/// Append a memory entry to a memory file
#[derive(Debug, Serialize, Deserialize)]
pub struct AppendMemoryRequest {
    pub id: String,
    pub scope: String,
    pub memory_type: String,
    pub project_path: Option<String>,
    pub content: String,
    pub source: Option<String>,
    pub importance: Option<f64>,
}

#[tauri::command]
pub async fn append_memory_to_file(
    state: State<'_, Arc<AppState>>,
    request: AppendMemoryRequest,
) -> Result<(), String> {
    tracing::info!("Appending memory to file: {} / {}", request.scope, request.memory_type);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    let entry = MemoryEntry {
        id: request.id,
        content: request.content,
        source: request.source,
        timestamp: chrono::Utc::now(),
        importance: request.importance.unwrap_or(1.0),
    };

    file_store.append_memory(
        &request.scope,
        &request.memory_type,
        request.project_path.as_deref(),
        &entry,
    )
    .await
    .map_err(|e| e.to_string())
}

/// Get all memories for a scope
#[derive(Debug, Serialize, Deserialize)]
pub struct GetMemoriesRequest {
    pub scope: String,
    pub project_path: Option<String>,
}

#[tauri::command]
pub async fn get_file_memories(
    state: State<'_, Arc<AppState>>,
    request: GetMemoriesRequest,
) -> Result<Vec<ParsedMemoryItem>, String> {
    tracing::info!("Getting file memories for scope: {}", request.scope);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.get_memories(&request.scope, request.project_path.as_deref())
        .await
        .map_err(|e| e.to_string())
}

/// Delete a memory by ID
#[derive(Debug, Serialize, Deserialize)]
pub struct DeleteMemoryRequest {
    pub scope: String,
    pub memory_id: String,
    pub project_path: Option<String>,
}

#[tauri::command]
pub async fn delete_file_memory(
    state: State<'_, Arc<AppState>>,
    request: DeleteMemoryRequest,
) -> Result<(), String> {
    tracing::info!("Deleting file memory: {}", request.memory_id);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.delete_memory(&request.scope, &request.memory_id, request.project_path.as_deref())
        .await
        .map_err(|e| e.to_string())
}

/// Search through memory files using grep
#[derive(Debug, Serialize, Deserialize)]
pub struct SearchMemoryRequest {
    pub query: String,
    pub scope: Option<String>,
    pub project_path: Option<String>,
    pub conversation_id: Option<String>,
    pub file_type: Option<String>,
    pub context_lines: Option<usize>,
    pub max_results: Option<usize>,
}

#[tauri::command]
pub async fn search_memory_files(
    state: State<'_, Arc<AppState>>,
    request: SearchMemoryRequest,
) -> Result<Vec<SearchResult>, String> {
    tracing::info!("Searching memory files: {}", request.query);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    let scope = match (request.scope.as_deref(), &request.project_path, &request.conversation_id) {
        (Some("global"), _, _) => SearchScope::Global,
        (Some("project"), Some(path), _) => SearchScope::Project { path: path.clone() },
        (Some("conversation"), Some(path), Some(conv_id)) => SearchScope::Conversation {
            project_path: path.clone(),
            conversation_id: conv_id.clone(),
        },
        _ => SearchScope::All,
    };

    let file_type = match request.file_type.as_deref() {
        Some("conversations") => FileType::Conversations,
        Some("memories") => FileType::Memories,
        _ => FileType::All,
    };

    file_store.search(
        &request.query,
        scope,
        file_type,
        request.context_lines.unwrap_or(3),
        request.max_results.unwrap_or(50),
    )
    .await
    .map_err(|e| e.to_string())
}

/// Read a conversation file
#[tauri::command]
pub async fn read_conversation_file(
    state: State<'_, Arc<AppState>>,
    project_path: String,
    conversation_id: String,
) -> Result<String, String> {
    tracing::info!("Reading conversation file: {}", conversation_id);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.read_conversation(&project_path, &conversation_id)
        .await
        .map_err(|e| e.to_string())
}

/// Read a memory file
#[tauri::command]
pub async fn read_memory_file(
    state: State<'_, Arc<AppState>>,
    scope: String,
    memory_type: String,
    project_path: Option<String>,
) -> Result<String, String> {
    tracing::info!("Reading memory file: {} / {}", scope, memory_type);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.read_memory(&scope, &memory_type, project_path.as_deref())
        .await
        .map_err(|e| e.to_string())
}

/// Get all projects from file storage
#[tauri::command]
pub async fn get_file_projects(
    state: State<'_, Arc<AppState>>,
) -> Result<Vec<(String, String)>, String> {
    tracing::info!("Getting file projects");

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.get_projects()
        .await
        .map_err(|e| e.to_string())
}

/// Get conversations for a project from file storage
#[tauri::command]
pub async fn get_file_conversations(
    state: State<'_, Arc<AppState>>,
    project_path: String,
) -> Result<Vec<crate::memory::file_store::ConversationMetadata>, String> {
    tracing::info!("Getting file conversations for: {}", project_path);

    let file_store = state.get_file_store().await
        .ok_or_else(|| "File store not initialized".to_string())?;

    file_store.get_conversations(&project_path)
        .await
        .map_err(|e| e.to_string())
}
