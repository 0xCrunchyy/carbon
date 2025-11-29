pub mod store;
pub mod file_store;

use serde::{Deserialize, Serialize};
use sqlx::sqlite::{SqlitePool, SqlitePoolOptions};
use tauri::AppHandle;
use tauri::Manager;

/// Initialize the SQLite database
pub async fn init_database(app: &AppHandle) -> Result<SqlitePool, DatabaseError> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| DatabaseError::PathError(e.to_string()))?;

    std::fs::create_dir_all(&app_data_dir)
        .map_err(|e| DatabaseError::IoError(e.to_string()))?;

    let db_path = app_data_dir.join("carbon.db");
    let db_url = format!("sqlite:{}?mode=rwc", db_path.display());

    tracing::info!("Initializing database at: {}", db_path.display());

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&db_url)
        .await
        .map_err(|e| DatabaseError::ConnectionError(e.to_string()))?;

    // Run migrations
    run_migrations(&pool).await?;

    // Ensure default local user exists
    ensure_local_user(&pool).await?;

    Ok(pool)
}

/// Default local user ID (matches the frontend)
pub const LOCAL_USER_ID: &str = "00000000-0000-0000-0000-000000000000";

async fn ensure_local_user(pool: &SqlitePool) -> Result<(), DatabaseError> {
    sqlx::query(
        r#"
        INSERT OR IGNORE INTO users (id, email, name, preferences, created_at, updated_at)
        VALUES (?1, 'local@carbon.app', 'Local User', '{}', datetime('now'), datetime('now'))
        "#,
    )
    .bind(LOCAL_USER_ID)
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

    Ok(())
}

async fn run_migrations(pool: &SqlitePool) -> Result<(), DatabaseError> {
    // Enable WAL mode and foreign keys
    sqlx::query("PRAGMA journal_mode = WAL")
        .execute(pool)
        .await
        .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    sqlx::query("PRAGMA foreign_keys = ON")
        .execute(pool)
        .await
        .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Create tables - matches Drizzle schema exactly
    // Users
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE,
            name TEXT,
            avatar_url TEXT,
            preferences TEXT DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Projects
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            path TEXT NOT NULL,
            name TEXT NOT NULL,
            summary TEXT,
            tech_stack TEXT DEFAULT '[]',
            file_count INTEGER,
            total_lines INTEGER,
            settings TEXT DEFAULT '{}',
            last_opened_at TEXT NOT NULL DEFAULT (datetime('now')),
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Conversations
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS conversations (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
            title TEXT NOT NULL DEFAULT 'New conversation',
            summary TEXT,
            archived INTEGER NOT NULL DEFAULT 0,
            pinned INTEGER NOT NULL DEFAULT 0,
            message_count INTEGER NOT NULL DEFAULT 0,
            total_tokens_in INTEGER NOT NULL DEFAULT 0,
            total_tokens_out INTEGER NOT NULL DEFAULT 0,
            total_cost_usd REAL NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Messages
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS messages (
            id TEXT PRIMARY KEY,
            conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            thinking TEXT,
            model_provider TEXT,
            model_name TEXT,
            tokens_in INTEGER,
            tokens_out INTEGER,
            cost_usd REAL,
            latency_ms INTEGER,
            parent_id TEXT,
            sequence_number INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Tool Calls
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS tool_calls (
            id TEXT PRIMARY KEY,
            message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            tool_name TEXT NOT NULL,
            arguments TEXT NOT NULL DEFAULT '{}',
            status TEXT NOT NULL DEFAULT 'pending',
            result TEXT,
            error TEXT,
            started_at TEXT,
            completed_at TEXT,
            duration_ms INTEGER,
            required_approval INTEGER NOT NULL DEFAULT 0,
            approved_at TEXT,
            approved_by TEXT REFERENCES users(id),
            sequence_number INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Attachments
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            path TEXT,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            content TEXT,
            checksum TEXT,
            storage_key TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Memories
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS memories (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
            conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
            memory_type TEXT NOT NULL,
            scope TEXT NOT NULL DEFAULT 'global',
            content TEXT NOT NULL,
            summary TEXT,
            embedding TEXT,
            importance REAL NOT NULL DEFAULT 1.0,
            confidence REAL NOT NULL DEFAULT 1.0,
            access_count INTEGER NOT NULL DEFAULT 0,
            last_accessed_at TEXT,
            source_message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
            expires_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Tool Approvals
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS tool_approvals (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
            tool_name TEXT NOT NULL,
            pattern TEXT NOT NULL,
            decision TEXT NOT NULL,
            is_global INTEGER NOT NULL DEFAULT 0,
            reason TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            expires_at TEXT
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Agent Tasks
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS agent_tasks (
            id TEXT PRIMARY KEY,
            conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
            message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
            content TEXT NOT NULL,
            active_form TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            sequence_number INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            started_at TEXT,
            completed_at TEXT
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Code Changes
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS code_changes (
            id TEXT PRIMARY KEY,
            message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            tool_call_id TEXT REFERENCES tool_calls(id) ON DELETE SET NULL,
            file_path TEXT NOT NULL,
            language TEXT,
            change_type TEXT NOT NULL,
            original_content TEXT,
            new_content TEXT,
            diff TEXT,
            applied INTEGER NOT NULL DEFAULT 0,
            applied_at TEXT,
            rejected INTEGER NOT NULL DEFAULT 0,
            rejected_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // API Keys
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS api_keys (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            provider TEXT NOT NULL,
            name TEXT NOT NULL,
            encrypted_key TEXT,
            key_hint TEXT,
            is_valid INTEGER NOT NULL DEFAULT 1,
            last_validated_at TEXT,
            last_error TEXT,
            total_requests INTEGER NOT NULL DEFAULT 0,
            total_tokens INTEGER NOT NULL DEFAULT 0,
            total_cost_usd REAL NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Usage Logs
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS usage_logs (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            api_key_id TEXT REFERENCES api_keys(id) ON DELETE SET NULL,
            message_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
            provider TEXT NOT NULL,
            model_name TEXT NOT NULL,
            tokens_in INTEGER NOT NULL,
            tokens_out INTEGER NOT NULL,
            cost_usd REAL NOT NULL,
            latency_ms INTEGER,
            request_type TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Usage Daily
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS usage_daily (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            date TEXT NOT NULL,
            provider TEXT NOT NULL,
            model_name TEXT NOT NULL,
            request_count INTEGER NOT NULL DEFAULT 0,
            tokens_in INTEGER NOT NULL DEFAULT 0,
            tokens_out INTEGER NOT NULL DEFAULT 0,
            cost_usd REAL NOT NULL DEFAULT 0
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Agent definitions table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS agent_definitions (
            id TEXT PRIMARY KEY,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            description TEXT,
            icon TEXT,
            color TEXT,
            provider TEXT NOT NULL DEFAULT 'carbon',
            provider_config TEXT NOT NULL DEFAULT '{}',
            system_prompt TEXT,
            model_provider TEXT,
            model_name TEXT,
            temperature REAL,
            max_tokens INTEGER,
            enabled_tools TEXT DEFAULT '[]',
            tool_approval_mode TEXT DEFAULT 'ask',
            custom_tools TEXT DEFAULT '[]',
            sandbox_enabled INTEGER DEFAULT 1,
            allowed_paths TEXT DEFAULT '[]',
            network_access INTEGER DEFAULT 1,
            is_template INTEGER DEFAULT 0,
            is_public INTEGER DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Agent runs table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS agent_runs (
            id TEXT PRIMARY KEY,
            agent_id TEXT REFERENCES agent_definitions(id) ON DELETE CASCADE,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
            prompt TEXT NOT NULL,
            working_directory TEXT,
            provider TEXT NOT NULL DEFAULT 'carbon',
            status TEXT NOT NULL DEFAULT 'pending',
            events TEXT DEFAULT '[]',
            tokens_in INTEGER DEFAULT 0,
            tokens_out INTEGER DEFAULT 0,
            cost_usd REAL DEFAULT 0,
            error TEXT,
            started_at TEXT,
            completed_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Agent schedules table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS agent_schedules (
            id TEXT PRIMARY KEY,
            agent_id TEXT REFERENCES agent_definitions(id) ON DELETE CASCADE,
            user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            prompt TEXT NOT NULL,
            working_directory TEXT,
            cron_expression TEXT NOT NULL,
            timezone TEXT DEFAULT 'UTC',
            approval_mode TEXT DEFAULT 'ask',
            enabled INTEGER DEFAULT 1,
            last_run_at TEXT,
            next_run_at TEXT,
            run_count INTEGER DEFAULT 0,
            failure_count INTEGER DEFAULT 0,
            max_consecutive_failures INTEGER DEFAULT 3,
            timeout_ms INTEGER DEFAULT 300000,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await
    .map_err(|e| DatabaseError::MigrationError(e.to_string()))?;

    // Create indexes
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_projects_path ON projects(path)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_conversations_project ON conversations(project_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations(updated_at)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_messages_conversation_seq ON messages(conversation_id, sequence_number)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_tool_calls_message ON tool_calls(message_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_memories_user ON memories(user_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_memories_scope ON memories(scope)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_agent_definitions_user ON agent_definitions(user_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_agent_definitions_project ON agent_definitions(project_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_agent_runs_agent ON agent_runs(agent_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_agent_runs_user ON agent_runs(user_id)")
        .execute(pool)
        .await
        .ok();
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_agent_schedules_agent ON agent_schedules(agent_id)")
        .execute(pool)
        .await
        .ok();

    tracing::info!("Database migrations completed");

    Ok(())
}

#[derive(Debug, thiserror::Error)]
pub enum DatabaseError {
    #[error("Path error: {0}")]
    PathError(String),

    #[error("IO error: {0}")]
    IoError(String),

    #[error("Connection error: {0}")]
    ConnectionError(String),

    #[error("Migration error: {0}")]
    MigrationError(String),

    #[error("Query error: {0}")]
    QueryError(String),
}

// ============================================================================
// Data structures matching the schema
// ============================================================================

/// User record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: String,
    pub email: Option<String>,
    pub name: Option<String>,
    pub avatar_url: Option<String>,
    pub preferences: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// Project record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Project {
    pub id: String,
    pub user_id: Option<String>,
    pub path: String,
    pub name: String,
    pub summary: Option<String>,
    pub tech_stack: Option<String>,
    pub file_count: Option<i32>,
    pub total_lines: Option<i32>,
    pub settings: Option<String>,
    pub last_opened_at: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Conversation record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Conversation {
    pub id: String,
    pub user_id: Option<String>,
    pub project_id: Option<String>,
    pub title: String,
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

/// Message record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub thinking: Option<String>,
    pub model_provider: Option<String>,
    pub model_name: Option<String>,
    pub tokens_in: Option<i32>,
    pub tokens_out: Option<i32>,
    pub cost_usd: Option<f64>,
    pub latency_ms: Option<i32>,
    pub parent_id: Option<String>,
    pub sequence_number: i32,
    pub created_at: String,
}

/// Tool call record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ToolCall {
    pub id: String,
    pub message_id: String,
    pub tool_name: String,
    pub arguments: String,
    pub status: String,
    pub result: Option<String>,
    pub error: Option<String>,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub duration_ms: Option<i32>,
    pub required_approval: bool,
    pub approved_at: Option<String>,
    pub approved_by: Option<String>,
    pub sequence_number: i32,
    pub created_at: String,
}

/// Memory record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Memory {
    pub id: String,
    pub user_id: Option<String>,
    pub project_id: Option<String>,
    pub conversation_id: Option<String>,
    pub memory_type: String,
    pub scope: String,
    pub content: String,
    pub summary: Option<String>,
    pub embedding: Option<String>,
    pub importance: f64,
    pub confidence: f64,
    pub access_count: i32,
    pub last_accessed_at: Option<String>,
    pub source_message_id: Option<String>,
    pub expires_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// Tool approval record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ToolApproval {
    pub id: String,
    pub user_id: Option<String>,
    pub project_id: Option<String>,
    pub tool_name: String,
    pub pattern: String,
    pub decision: String,
    pub is_global: bool,
    pub reason: Option<String>,
    pub created_at: String,
    pub expires_at: Option<String>,
}

/// Agent task record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AgentTask {
    pub id: String,
    pub conversation_id: String,
    pub message_id: Option<String>,
    pub content: String,
    pub active_form: Option<String>,
    pub status: String,
    pub sequence_number: i32,
    pub created_at: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
}

/// Code change record
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct CodeChange {
    pub id: String,
    pub message_id: String,
    pub tool_call_id: Option<String>,
    pub file_path: String,
    pub language: Option<String>,
    pub change_type: String,
    pub original_content: Option<String>,
    pub new_content: Option<String>,
    pub diff: Option<String>,
    pub applied: bool,
    pub applied_at: Option<String>,
    pub rejected: bool,
    pub rejected_at: Option<String>,
    pub created_at: String,
}
