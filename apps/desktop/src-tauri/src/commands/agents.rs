use crate::agent::{AgentConfig, AgentEvent, AgentExecutor, ExecutionContext, ModelConfig, ToolsConfig, SandboxConfig, AutoApproveConfig};
use crate::providers::{create_provider, ProviderConfig};
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::mpsc;
use uuid::Uuid;

/// Parse a cron expression and return the next run time
/// Supports standard cron format: minute hour day month weekday
/// Examples: "0 9 * * *" (9am daily), "*/15 * * * *" (every 15 min)
fn parse_next_cron_run(cron_expr: &str) -> Option<chrono::DateTime<chrono::Utc>> {
    let parts: Vec<&str> = cron_expr.split_whitespace().collect();
    if parts.len() != 5 {
        return None;
    }

    let now = chrono::Utc::now();

    // Parse each field
    let minute = parse_cron_field(parts[0], 0, 59)?;
    let hour = parse_cron_field(parts[1], 0, 23)?;
    let _day = parse_cron_field(parts[2], 1, 31)?;
    let _month = parse_cron_field(parts[3], 1, 12)?;
    let _weekday = parse_cron_field(parts[4], 0, 6)?;

    // Simple implementation: find next occurrence based on hour/minute
    use chrono::{Datelike, Timelike};

    let mut next = now;

    // If specific minute/hour, find next occurrence
    if let CronValue::Specific(m) = minute {
        if let CronValue::Specific(h) = hour {
            // Set to specific time
            next = next.with_hour(h as u32).unwrap_or(next);
            next = next.with_minute(m as u32).unwrap_or(next);
            next = next.with_second(0).unwrap_or(next);

            // If this time has passed today, move to tomorrow
            if next <= now {
                next = next + chrono::Duration::days(1);
            }
            return Some(next);
        }
    }

    // For interval patterns like */15, calculate next interval
    if let CronValue::Interval(interval) = minute {
        let current_minute = now.minute() as i32;
        let next_minute = ((current_minute / interval) + 1) * interval;

        if next_minute >= 60 {
            // Move to next hour
            next = next + chrono::Duration::hours(1);
            next = next.with_minute(0).unwrap_or(next);
        } else {
            next = next.with_minute(next_minute as u32).unwrap_or(next);
        }
        next = next.with_second(0).unwrap_or(next);
        return Some(next);
    }

    // Default: 1 hour from now
    Some(now + chrono::Duration::hours(1))
}

#[derive(Debug)]
enum CronValue {
    Any,
    Specific(i32),
    Interval(i32),
    Range(i32, i32),
}

fn parse_cron_field(field: &str, min: i32, max: i32) -> Option<CronValue> {
    if field == "*" {
        return Some(CronValue::Any);
    }

    // Handle */n (every n)
    if field.starts_with("*/") {
        let n: i32 = field[2..].parse().ok()?;
        if n > 0 && n <= max {
            return Some(CronValue::Interval(n));
        }
        return None;
    }

    // Handle n-m (range)
    if field.contains('-') {
        let parts: Vec<&str> = field.split('-').collect();
        if parts.len() == 2 {
            let start: i32 = parts[0].parse().ok()?;
            let end: i32 = parts[1].parse().ok()?;
            if start >= min && end <= max && start <= end {
                return Some(CronValue::Range(start, end));
            }
        }
        return None;
    }

    // Handle specific value
    let n: i32 = field.parse().ok()?;
    if n >= min && n <= max {
        return Some(CronValue::Specific(n));
    }

    None
}

// ============================================================================
// Types
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentProvider {
    Carbon,
    ClaudeSdk,
    Codex,
}

impl Default for AgentProvider {
    fn default() -> Self {
        Self::Carbon
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDefinition {
    pub id: String,
    pub user_id: Option<String>,
    pub project_id: Option<String>,

    // Identity
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,

    // Provider
    pub provider: AgentProvider,
    pub provider_config: serde_json::Value,

    // Behavior
    pub system_prompt: Option<String>,
    pub model_provider: Option<String>,
    pub model_name: Option<String>,
    pub temperature: Option<f32>,
    pub max_tokens: Option<i32>,

    // Tools
    pub enabled_tools: Vec<String>,
    pub tool_approval_mode: String,
    pub custom_tools: serde_json::Value,

    // Sandbox
    pub sandbox_enabled: bool,
    pub allowed_paths: Vec<String>,
    pub network_access: bool,

    // Metadata
    pub is_template: bool,
    pub is_public: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDefinitionCreate {
    pub name: String,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub provider: Option<AgentProvider>,
    pub provider_config: Option<serde_json::Value>,
    pub system_prompt: Option<String>,
    pub model_provider: Option<String>,
    pub model_name: Option<String>,
    pub temperature: Option<f32>,
    pub max_tokens: Option<i32>,
    pub enabled_tools: Option<Vec<String>>,
    pub tool_approval_mode: Option<String>,
    pub custom_tools: Option<serde_json::Value>,
    pub sandbox_enabled: Option<bool>,
    pub allowed_paths: Option<Vec<String>>,
    pub network_access: Option<bool>,
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDefinitionUpdate {
    pub name: Option<String>,
    pub description: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub provider: Option<AgentProvider>,
    pub provider_config: Option<serde_json::Value>,
    pub system_prompt: Option<String>,
    pub model_provider: Option<String>,
    pub model_name: Option<String>,
    pub temperature: Option<f32>,
    pub max_tokens: Option<i32>,
    pub enabled_tools: Option<Vec<String>>,
    pub tool_approval_mode: Option<String>,
    pub custom_tools: Option<serde_json::Value>,
    pub sandbox_enabled: Option<bool>,
    pub allowed_paths: Option<Vec<String>>,
    pub network_access: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentRunStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
    AwaitingApproval,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRun {
    pub id: String,
    pub agent_id: String,
    pub user_id: Option<String>,
    pub project_id: Option<String>,
    pub schedule_id: Option<String>,

    // Agent info (denormalized)
    pub agent_name: Option<String>,
    pub agent_icon: Option<String>,
    pub agent_color: Option<String>,

    pub prompt: String,
    pub working_directory: Option<String>,

    pub provider: AgentProvider,
    pub thread_id: Option<String>,

    pub status: AgentRunStatus,

    pub output: Option<String>,
    pub error: Option<String>,
    pub exit_code: Option<i32>,
    pub events: serde_json::Value,

    pub tokens_in: i32,
    pub tokens_out: i32,
    pub cost_usd: f64,
    pub duration_ms: Option<i32>,

    pub created_at: String,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRunCreate {
    pub agent_id: String,
    pub prompt: String,
    pub working_directory: Option<String>,
    pub project_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSchedule {
    pub id: String,
    pub agent_id: String,
    pub user_id: Option<String>,

    // Agent info (denormalized)
    pub agent_name: Option<String>,
    pub agent_icon: Option<String>,
    pub agent_color: Option<String>,

    pub name: String,
    pub prompt: String,
    pub working_directory: Option<String>,

    pub cron_expression: String,
    pub timezone: String,
    pub approval_mode: String,
    pub enabled: bool,

    pub last_run_id: Option<String>,
    pub last_run_at: Option<String>,
    pub last_run_status: Option<String>,
    pub next_run_at: Option<String>,
    pub run_count: i32,
    pub failure_count: i32,

    pub pending_approval_run_id: Option<String>,

    pub max_consecutive_failures: i32,
    pub timeout_ms: i32,

    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentScheduleCreate {
    pub agent_id: String,
    pub name: String,
    pub prompt: String,
    pub working_directory: Option<String>,
    pub cron_expression: String,
    pub timezone: Option<String>,
    pub approval_mode: Option<String>,
    pub enabled: Option<bool>,
    pub max_consecutive_failures: Option<i32>,
    pub timeout_ms: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentScheduleUpdate {
    pub name: Option<String>,
    pub prompt: Option<String>,
    pub working_directory: Option<String>,
    pub cron_expression: Option<String>,
    pub timezone: Option<String>,
    pub approval_mode: Option<String>,
    pub enabled: Option<bool>,
    pub max_consecutive_failures: Option<i32>,
    pub timeout_ms: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentRunEvent {
    pub event_type: String,
    pub timestamp: String,
    pub data: serde_json::Value,
}

// ============================================================================
// Agent Definition Commands
// ============================================================================

/// Create a new agent definition
#[tauri::command]
pub async fn create_agent(
    state: State<'_, Arc<AppState>>,
    definition: AgentDefinitionCreate,
) -> Result<AgentDefinition, String> {
    tracing::info!("Creating agent: {}", definition.name);

    let now = chrono::Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();

    let agent = AgentDefinition {
        id: id.clone(),
        user_id: Some(crate::memory::LOCAL_USER_ID.to_string()),
        project_id: definition.project_id,
        name: definition.name,
        description: definition.description,
        icon: definition.icon,
        color: definition.color,
        provider: definition.provider.unwrap_or_default(),
        provider_config: definition.provider_config.unwrap_or(serde_json::json!({"type": "carbon"})),
        system_prompt: definition.system_prompt,
        model_provider: definition.model_provider,
        model_name: definition.model_name,
        temperature: definition.temperature,
        max_tokens: definition.max_tokens,
        enabled_tools: definition.enabled_tools.unwrap_or_default(),
        tool_approval_mode: definition.tool_approval_mode.unwrap_or_else(|| "ask".to_string()),
        custom_tools: definition.custom_tools.unwrap_or(serde_json::json!([])),
        sandbox_enabled: definition.sandbox_enabled.unwrap_or(true),
        allowed_paths: definition.allowed_paths.unwrap_or_default(),
        network_access: definition.network_access.unwrap_or(true),
        is_template: false,
        is_public: false,
        created_at: now.clone(),
        updated_at: now,
    };

    // Save to database
    if let Some(pool) = state.get_db_pool().await {
        let provider_str = match &agent.provider {
            AgentProvider::Carbon => "carbon",
            AgentProvider::ClaudeSdk => "claude_sdk",
            AgentProvider::Codex => "codex",
        };

        sqlx::query(
            r#"
            INSERT INTO agent_definitions (
                id, user_id, project_id, name, description, icon, color,
                provider, provider_config, system_prompt, model_provider, model_name,
                temperature, max_tokens, enabled_tools, tool_approval_mode, custom_tools,
                sandbox_enabled, allowed_paths, network_access, is_template, is_public,
                created_at, updated_at
            ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14,
                ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24
            )
            "#,
        )
        .bind(&agent.id)
        .bind(&agent.user_id)
        .bind(&agent.project_id)
        .bind(&agent.name)
        .bind(&agent.description)
        .bind(&agent.icon)
        .bind(&agent.color)
        .bind(provider_str)
        .bind(agent.provider_config.to_string())
        .bind(&agent.system_prompt)
        .bind(&agent.model_provider)
        .bind(&agent.model_name)
        .bind(agent.temperature)
        .bind(agent.max_tokens)
        .bind(serde_json::to_string(&agent.enabled_tools).unwrap_or_default())
        .bind(&agent.tool_approval_mode)
        .bind(agent.custom_tools.to_string())
        .bind(agent.sandbox_enabled)
        .bind(serde_json::to_string(&agent.allowed_paths).unwrap_or_default())
        .bind(agent.network_access)
        .bind(agent.is_template)
        .bind(agent.is_public)
        .bind(&agent.created_at)
        .bind(&agent.updated_at)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to create agent: {}", e))?;
    }

    Ok(agent)
}

/// Get all agents (optionally filtered by project)
#[tauri::command]
pub async fn get_agents(
    state: State<'_, Arc<AppState>>,
    project_id: Option<String>,
) -> Result<Vec<AgentDefinition>, String> {
    tracing::info!("Getting agents for project: {:?}", project_id);

    if let Some(pool) = state.get_db_pool().await {
        let agents: Vec<AgentDefinitionRow> = if let Some(pid) = project_id {
            sqlx::query_as(
                r#"
                SELECT * FROM agent_definitions
                WHERE (project_id = ?1 OR project_id IS NULL OR is_template = TRUE)
                ORDER BY is_template DESC, name ASC
                "#,
            )
            .bind(&pid)
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get agents: {}", e))?
        } else {
            sqlx::query_as(
                r#"
                SELECT * FROM agent_definitions
                ORDER BY is_template DESC, name ASC
                "#,
            )
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get agents: {}", e))?
        };

        Ok(agents.into_iter().map(|r| r.into()).collect())
    } else {
        Ok(vec![])
    }
}

/// Get a single agent by ID
#[tauri::command]
pub async fn get_agent(
    state: State<'_, Arc<AppState>>,
    id: String,
) -> Result<AgentDefinition, String> {
    tracing::info!("Getting agent: {}", id);

    if let Some(pool) = state.get_db_pool().await {
        let row: AgentDefinitionRow = sqlx::query_as(
            "SELECT * FROM agent_definitions WHERE id = ?1",
        )
        .bind(&id)
        .fetch_one(&pool)
        .await
        .map_err(|e| format!("Agent not found: {}", e))?;

        Ok(row.into())
    } else {
        Err("Database not available".to_string())
    }
}

/// Update an agent definition
#[tauri::command]
pub async fn update_agent(
    state: State<'_, Arc<AppState>>,
    id: String,
    updates: AgentDefinitionUpdate,
) -> Result<AgentDefinition, String> {
    tracing::info!("Updating agent: {}", id);

    // First get existing agent
    let mut agent = get_agent(state.clone(), id.clone()).await?;

    // Apply updates
    if let Some(name) = updates.name {
        agent.name = name;
    }
    if let Some(description) = updates.description {
        agent.description = Some(description);
    }
    if let Some(icon) = updates.icon {
        agent.icon = Some(icon);
    }
    if let Some(color) = updates.color {
        agent.color = Some(color);
    }
    if let Some(provider) = updates.provider {
        agent.provider = provider;
    }
    if let Some(provider_config) = updates.provider_config {
        agent.provider_config = provider_config;
    }
    if let Some(system_prompt) = updates.system_prompt {
        agent.system_prompt = Some(system_prompt);
    }
    if let Some(model_provider) = updates.model_provider {
        agent.model_provider = Some(model_provider);
    }
    if let Some(model_name) = updates.model_name {
        agent.model_name = Some(model_name);
    }
    if let Some(temperature) = updates.temperature {
        agent.temperature = Some(temperature);
    }
    if let Some(max_tokens) = updates.max_tokens {
        agent.max_tokens = Some(max_tokens);
    }
    if let Some(enabled_tools) = updates.enabled_tools {
        agent.enabled_tools = enabled_tools;
    }
    if let Some(tool_approval_mode) = updates.tool_approval_mode {
        agent.tool_approval_mode = tool_approval_mode;
    }
    if let Some(custom_tools) = updates.custom_tools {
        agent.custom_tools = custom_tools;
    }
    if let Some(sandbox_enabled) = updates.sandbox_enabled {
        agent.sandbox_enabled = sandbox_enabled;
    }
    if let Some(allowed_paths) = updates.allowed_paths {
        agent.allowed_paths = allowed_paths;
    }
    if let Some(network_access) = updates.network_access {
        agent.network_access = network_access;
    }

    agent.updated_at = chrono::Utc::now().to_rfc3339();

    // Save to database
    if let Some(pool) = state.get_db_pool().await {
        let provider_str = match &agent.provider {
            AgentProvider::Carbon => "carbon",
            AgentProvider::ClaudeSdk => "claude_sdk",
            AgentProvider::Codex => "codex",
        };

        sqlx::query(
            r#"
            UPDATE agent_definitions SET
                name = ?1, description = ?2, icon = ?3, color = ?4,
                provider = ?5, provider_config = ?6, system_prompt = ?7,
                model_provider = ?8, model_name = ?9, temperature = ?10,
                max_tokens = ?11, enabled_tools = ?12, tool_approval_mode = ?13,
                custom_tools = ?14, sandbox_enabled = ?15, allowed_paths = ?16,
                network_access = ?17, updated_at = ?18
            WHERE id = ?19
            "#,
        )
        .bind(&agent.name)
        .bind(&agent.description)
        .bind(&agent.icon)
        .bind(&agent.color)
        .bind(provider_str)
        .bind(agent.provider_config.to_string())
        .bind(&agent.system_prompt)
        .bind(&agent.model_provider)
        .bind(&agent.model_name)
        .bind(agent.temperature)
        .bind(agent.max_tokens)
        .bind(serde_json::to_string(&agent.enabled_tools).unwrap_or_default())
        .bind(&agent.tool_approval_mode)
        .bind(agent.custom_tools.to_string())
        .bind(agent.sandbox_enabled)
        .bind(serde_json::to_string(&agent.allowed_paths).unwrap_or_default())
        .bind(agent.network_access)
        .bind(&agent.updated_at)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to update agent: {}", e))?;
    }

    Ok(agent)
}

/// Delete an agent definition
#[tauri::command]
pub async fn delete_agent(
    state: State<'_, Arc<AppState>>,
    id: String,
) -> Result<(), String> {
    tracing::info!("Deleting agent: {}", id);

    if let Some(pool) = state.get_db_pool().await {
        sqlx::query("DELETE FROM agent_definitions WHERE id = ?1 AND is_template = FALSE")
            .bind(&id)
            .execute(&pool)
            .await
            .map_err(|e| format!("Failed to delete agent: {}", e))?;
    }

    Ok(())
}

// ============================================================================
// Agent Run Commands
// ============================================================================

/// Start a new agent run
#[tauri::command]
pub async fn start_agent_run(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    request: AgentRunCreate,
) -> Result<AgentRun, String> {
    tracing::info!("Starting agent run for agent: {}", request.agent_id);

    // Get the agent definition
    let agent = get_agent(state.clone(), request.agent_id.clone()).await?;

    let now = chrono::Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();

    let run = AgentRun {
        id: id.clone(),
        agent_id: request.agent_id.clone(),
        user_id: Some(crate::memory::LOCAL_USER_ID.to_string()),
        project_id: request.project_id,
        schedule_id: None,
        agent_name: Some(agent.name.clone()),
        agent_icon: agent.icon.clone(),
        agent_color: agent.color.clone(),
        prompt: request.prompt.clone(),
        working_directory: request.working_directory.clone(),
        provider: agent.provider.clone(),
        thread_id: None,
        status: AgentRunStatus::Pending,
        output: None,
        error: None,
        exit_code: None,
        events: serde_json::json!([]),
        tokens_in: 0,
        tokens_out: 0,
        cost_usd: 0.0,
        duration_ms: None,
        created_at: now.clone(),
        started_at: None,
        completed_at: None,
    };

    // Save to database
    if let Some(pool) = state.get_db_pool().await {
        let provider_str = match &run.provider {
            AgentProvider::Carbon => "carbon",
            AgentProvider::ClaudeSdk => "claude_sdk",
            AgentProvider::Codex => "codex",
        };

        sqlx::query(
            r#"
            INSERT INTO agent_runs (
                id, agent_id, user_id, project_id, prompt, working_directory,
                provider, status, events, tokens_in, tokens_out, cost_usd,
                created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
            "#,
        )
        .bind(&run.id)
        .bind(&run.agent_id)
        .bind(&run.user_id)
        .bind(&run.project_id)
        .bind(&run.prompt)
        .bind(&run.working_directory)
        .bind(provider_str)
        .bind("pending")
        .bind("[]")
        .bind(run.tokens_in)
        .bind(run.tokens_out)
        .bind(run.cost_usd)
        .bind(&run.created_at)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to create agent run: {}", e))?;
    }

    // Emit start event
    app.emit(
        "agent_run:start",
        serde_json::json!({
            "run_id": run.id,
            "agent_id": run.agent_id,
        }),
    )
    .map_err(|e| e.to_string())?;

    // Spawn the agent execution in a background task
    let run_id = run.id.clone();
    let agent_clone = agent.clone();
    let prompt_clone = request.prompt.clone();
    let working_dir = request.working_directory.clone();
    let app_clone = app.clone();
    let state_clone = Arc::clone(&state);

    tokio::spawn(async move {
        execute_agent_run(
            app_clone,
            state_clone,
            run_id,
            agent_clone,
            prompt_clone,
            working_dir,
        )
        .await
    });

    Ok(run)
}

/// Execute an agent run in the background
async fn execute_agent_run(
    app: AppHandle,
    state: Arc<AppState>,
    run_id: String,
    agent: AgentDefinition,
    prompt: String,
    working_dir: Option<String>,
) {
    tracing::info!("Executing agent run: {} for agent: {}", run_id, agent.name);

    // Update status to running
    if let Some(pool) = state.get_db_pool().await {
        let now = chrono::Utc::now().to_rfc3339();
        let _ = sqlx::query(
            "UPDATE agent_runs SET status = 'running', started_at = ?1 WHERE id = ?2",
        )
        .bind(&now)
        .bind(&run_id)
        .execute(&pool)
        .await;
    }

    // Emit running status
    let _ = app.emit(
        "agent_run:status",
        serde_json::json!({
            "run_id": run_id,
            "status": "running",
        }),
    );

    // Determine model provider from agent config
    let model_provider = agent.model_provider.clone().unwrap_or_else(|| "anthropic".to_string());
    let model_name = agent.model_name.clone().unwrap_or_else(|| "claude-sonnet-4-20250514".to_string());

    // Get API key from keychain
    let api_key = match crate::utils::keychain::get_secure(&format!("{}_api_key", model_provider)) {
        Ok(Some(key)) => key,
        Ok(None) => {
            let error_msg = format!("No API key found for provider '{}'. Please add your API key in Settings → API Keys.", model_provider);
            tracing::error!("{}", error_msg);
            update_run_failed(&app, &state, &run_id, &error_msg).await;
            return;
        }
        Err(e) => {
            let error_msg = format!("Failed to get API key: {}", e);
            tracing::error!("{}", error_msg);
            update_run_failed(&app, &state, &run_id, &error_msg).await;
            return;
        }
    };

    // Create the provider
    let provider = match create_provider(ProviderConfig {
        provider: model_provider.clone(),
        api_key: Some(api_key),
        base_url: None,
    }) {
        Ok(p) => p,
        Err(e) => {
            let error_msg = format!("Failed to create provider: {}", e);
            tracing::error!("{}", error_msg);
            update_run_failed(&app, &state, &run_id, &error_msg).await;
            return;
        }
    };

    // Build agent config from definition
    let config = AgentConfig {
        model: ModelConfig {
            provider: model_provider,
            model: model_name,
            temperature: agent.temperature.map(|t| t as f64),
            max_tokens: agent.max_tokens.map(|t| t as u32),
        },
        tools: ToolsConfig {
            enabled: agent.enabled_tools.clone(),
            require_approval: if agent.tool_approval_mode == "ask" {
                vec!["write_file".to_string(), "edit_file".to_string(), "bash".to_string()]
            } else {
                vec![]
            },
            denied: vec![],
        },
        sandbox: SandboxConfig {
            enabled: agent.sandbox_enabled,
            allowed_paths: agent.allowed_paths.clone(),
            allowed_commands: vec![],
            network_access: agent.network_access,
        },
        auto_approve: AutoApproveConfig {
            reads: true,
            writes: agent.tool_approval_mode == "auto",
            commands: vec![],
        },
        max_context_tokens: 100000,
        memory_enabled: true,
    };

    // Create event channels
    let (event_tx, mut event_rx) = mpsc::channel::<AgentEvent>(100);
    let (approval_tx, approval_rx) = mpsc::channel(10);

    // Store approval_tx in state for UI to send approvals
    // (For now, auto-approve or deny based on config)

    // Create executor
    let executor = AgentExecutor::new(config, provider, event_tx, approval_rx);

    // Create execution context
    let context = ExecutionContext {
        project_path: working_dir.clone(),
        project_context: agent.system_prompt.clone(),
        memories: vec![],
    };

    // Build initial message
    let messages = vec![crate::commands::chat::Message {
        id: Uuid::new_v4().to_string(),
        conversation_id: run_id.clone(),
        role: "user".to_string(),
        content: prompt.clone(),
        created_at: chrono::Utc::now().to_rfc3339(),
        thinking: None,
        model_name: None,
        model_provider: None,
        tokens_in: None,
        tokens_out: None,
        cost_usd: None,
        latency_ms: None,
        sequence_number: 0,
    }];

    // Spawn event forwarder
    let app_for_events = app.clone();
    let run_id_for_events = run_id.clone();
    let events_handle = tokio::spawn(async move {
        let mut total_tokens_in = 0u32;
        let mut total_tokens_out = 0u32;
        let mut output_text = String::new();

        while let Some(event) = event_rx.recv().await {
            // Forward event to frontend
            let _ = app_for_events.emit(
                "agent_run:event",
                serde_json::json!({
                    "run_id": run_id_for_events,
                    "event": event,
                }),
            );

            // Track output
            match &event {
                AgentEvent::TextDelta { content } => {
                    output_text.push_str(content);
                }
                AgentEvent::Complete { tokens_in, tokens_out, .. } => {
                    total_tokens_in += tokens_in;
                    total_tokens_out += tokens_out;
                }
                _ => {}
            }
        }

        (total_tokens_in, total_tokens_out, output_text)
    });

    // Execute
    let result = executor.execute(messages, context).await;

    // Wait for events to finish
    let (tokens_in, tokens_out, output) = events_handle.await.unwrap_or((0, 0, String::new()));

    // Update run with result
    let now = chrono::Utc::now().to_rfc3339();
    if let Some(pool) = state.get_db_pool().await {
        match result {
            Ok(exec_result) => {
                let _ = sqlx::query(
                    r#"
                    UPDATE agent_runs SET
                        status = 'completed',
                        output = ?1,
                        tokens_in = ?2,
                        tokens_out = ?3,
                        completed_at = ?4
                    WHERE id = ?5
                    "#,
                )
                .bind(&output)
                .bind(tokens_in as i64)
                .bind(tokens_out as i64)
                .bind(&now)
                .bind(&run_id)
                .execute(&pool)
                .await;

                let _ = app.emit(
                    "agent_run:complete",
                    serde_json::json!({
                        "run_id": run_id,
                        "status": "completed",
                        "output": output,
                        "tokens_in": tokens_in,
                        "tokens_out": tokens_out,
                    }),
                );
            }
            Err(e) => {
                let error_msg = format!("{:?}", e);
                let _ = sqlx::query(
                    r#"
                    UPDATE agent_runs SET
                        status = 'failed',
                        error = ?1,
                        completed_at = ?2
                    WHERE id = ?3
                    "#,
                )
                .bind(&error_msg)
                .bind(&now)
                .bind(&run_id)
                .execute(&pool)
                .await;

                let _ = app.emit(
                    "agent_run:complete",
                    serde_json::json!({
                        "run_id": run_id,
                        "status": "failed",
                        "error": error_msg,
                    }),
                );
            }
        }
    }
}

/// Helper to update a run as failed
async fn update_run_failed(app: &AppHandle, state: &Arc<AppState>, run_id: &str, error: &str) {
    let now = chrono::Utc::now().to_rfc3339();
    if let Some(pool) = state.get_db_pool().await {
        let _ = sqlx::query(
            "UPDATE agent_runs SET status = 'failed', error = ?1, completed_at = ?2 WHERE id = ?3",
        )
        .bind(error)
        .bind(&now)
        .bind(run_id)
        .execute(&pool)
        .await;
    }

    let _ = app.emit(
        "agent_run:complete",
        serde_json::json!({
            "run_id": run_id,
            "status": "failed",
            "error": error,
        }),
    );
}

/// Stop a running agent
#[tauri::command]
pub async fn stop_agent_run(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    run_id: String,
) -> Result<(), String> {
    tracing::info!("Stopping agent run: {}", run_id);

    let now = chrono::Utc::now().to_rfc3339();

    if let Some(pool) = state.get_db_pool().await {
        sqlx::query(
            r#"
            UPDATE agent_runs SET
                status = 'cancelled',
                completed_at = ?1
            WHERE id = ?2 AND status IN ('pending', 'running', 'awaiting_approval')
            "#,
        )
        .bind(&now)
        .bind(&run_id)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to stop agent run: {}", e))?;
    }

    app.emit(
        "agent_run:stopped",
        serde_json::json!({ "run_id": run_id }),
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Get agent runs (optionally filtered by agent)
#[tauri::command]
pub async fn get_agent_runs(
    state: State<'_, Arc<AppState>>,
    agent_id: Option<String>,
    limit: Option<i32>,
) -> Result<Vec<AgentRun>, String> {
    tracing::info!("Getting agent runs for agent: {:?}", agent_id);

    let limit = limit.unwrap_or(50);

    if let Some(pool) = state.get_db_pool().await {
        let runs: Vec<AgentRunRow> = if let Some(aid) = agent_id {
            sqlx::query_as(
                r#"
                SELECT r.*, a.name as agent_name, a.icon as agent_icon, a.color as agent_color
                FROM agent_runs r
                LEFT JOIN agent_definitions a ON r.agent_id = a.id
                WHERE r.agent_id = ?1
                ORDER BY r.created_at DESC
                LIMIT ?2
                "#,
            )
            .bind(&aid)
            .bind(limit)
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get agent runs: {}", e))?
        } else {
            sqlx::query_as(
                r#"
                SELECT r.*, a.name as agent_name, a.icon as agent_icon, a.color as agent_color
                FROM agent_runs r
                LEFT JOIN agent_definitions a ON r.agent_id = a.id
                ORDER BY r.created_at DESC
                LIMIT ?1
                "#,
            )
            .bind(limit)
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get agent runs: {}", e))?
        };

        Ok(runs.into_iter().map(|r| r.into()).collect())
    } else {
        Ok(vec![])
    }
}

/// Get a single agent run by ID
#[tauri::command]
pub async fn get_agent_run(
    state: State<'_, Arc<AppState>>,
    run_id: String,
) -> Result<AgentRun, String> {
    tracing::info!("Getting agent run: {}", run_id);

    if let Some(pool) = state.get_db_pool().await {
        let row: AgentRunRow = sqlx::query_as(
            r#"
            SELECT r.*, a.name as agent_name, a.icon as agent_icon, a.color as agent_color
            FROM agent_runs r
            LEFT JOIN agent_definitions a ON r.agent_id = a.id
            WHERE r.id = ?1
            "#,
        )
        .bind(&run_id)
        .fetch_one(&pool)
        .await
        .map_err(|e| format!("Agent run not found: {}", e))?;

        Ok(row.into())
    } else {
        Err("Database not available".to_string())
    }
}

// ============================================================================
// Agent Schedule Commands
// ============================================================================

/// Create a new schedule
#[tauri::command]
pub async fn create_schedule(
    state: State<'_, Arc<AppState>>,
    schedule: AgentScheduleCreate,
) -> Result<AgentSchedule, String> {
    tracing::info!("Creating schedule for agent: {}", schedule.agent_id);

    // Get the agent to verify it exists
    let agent = get_agent(state.clone(), schedule.agent_id.clone()).await?;

    let now = chrono::Utc::now().to_rfc3339();
    let id = Uuid::new_v4().to_string();

    // Calculate next run time from cron expression
    let next_run = parse_next_cron_run(&schedule.cron_expression)
        .unwrap_or_else(|| chrono::Utc::now() + chrono::Duration::hours(1));

    let sched = AgentSchedule {
        id: id.clone(),
        agent_id: schedule.agent_id.clone(),
        user_id: Some(crate::memory::LOCAL_USER_ID.to_string()),
        agent_name: Some(agent.name.clone()),
        agent_icon: agent.icon.clone(),
        agent_color: agent.color.clone(),
        name: schedule.name,
        prompt: schedule.prompt,
        working_directory: schedule.working_directory,
        cron_expression: schedule.cron_expression,
        timezone: schedule.timezone.unwrap_or_else(|| "UTC".to_string()),
        approval_mode: schedule.approval_mode.unwrap_or_else(|| "queue".to_string()),
        enabled: schedule.enabled.unwrap_or(true),
        last_run_id: None,
        last_run_at: None,
        last_run_status: None,
        next_run_at: Some(next_run.to_rfc3339()),
        run_count: 0,
        failure_count: 0,
        pending_approval_run_id: None,
        max_consecutive_failures: schedule.max_consecutive_failures.unwrap_or(3),
        timeout_ms: schedule.timeout_ms.unwrap_or(300000),
        created_at: now.clone(),
        updated_at: now,
    };

    // Save to database
    if let Some(pool) = state.get_db_pool().await {
        sqlx::query(
            r#"
            INSERT INTO agent_schedules (
                id, agent_id, user_id, name, prompt, working_directory,
                cron_expression, timezone, approval_mode, enabled,
                next_run_at, run_count, failure_count, max_consecutive_failures,
                timeout_ms, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
            "#,
        )
        .bind(&sched.id)
        .bind(&sched.agent_id)
        .bind(&sched.user_id)
        .bind(&sched.name)
        .bind(&sched.prompt)
        .bind(&sched.working_directory)
        .bind(&sched.cron_expression)
        .bind(&sched.timezone)
        .bind(&sched.approval_mode)
        .bind(sched.enabled)
        .bind(&sched.next_run_at)
        .bind(sched.run_count)
        .bind(sched.failure_count)
        .bind(sched.max_consecutive_failures)
        .bind(sched.timeout_ms)
        .bind(&sched.created_at)
        .bind(&sched.updated_at)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to create schedule: {}", e))?;
    }

    Ok(sched)
}

/// Get schedules (optionally filtered by agent)
#[tauri::command]
pub async fn get_schedules(
    state: State<'_, Arc<AppState>>,
    agent_id: Option<String>,
) -> Result<Vec<AgentSchedule>, String> {
    tracing::info!("Getting schedules for agent: {:?}", agent_id);

    if let Some(pool) = state.get_db_pool().await {
        let schedules: Vec<AgentScheduleRow> = if let Some(aid) = agent_id {
            sqlx::query_as(
                r#"
                SELECT s.*, a.name as agent_name, a.icon as agent_icon, a.color as agent_color
                FROM agent_schedules s
                LEFT JOIN agent_definitions a ON s.agent_id = a.id
                WHERE s.agent_id = ?1
                ORDER BY s.name ASC
                "#,
            )
            .bind(&aid)
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get schedules: {}", e))?
        } else {
            sqlx::query_as(
                r#"
                SELECT s.*, a.name as agent_name, a.icon as agent_icon, a.color as agent_color
                FROM agent_schedules s
                LEFT JOIN agent_definitions a ON s.agent_id = a.id
                ORDER BY s.name ASC
                "#,
            )
            .fetch_all(&pool)
            .await
            .map_err(|e| format!("Failed to get schedules: {}", e))?
        };

        Ok(schedules.into_iter().map(|r| r.into()).collect())
    } else {
        Ok(vec![])
    }
}

/// Update a schedule
#[tauri::command]
pub async fn update_schedule(
    state: State<'_, Arc<AppState>>,
    id: String,
    updates: AgentScheduleUpdate,
) -> Result<AgentSchedule, String> {
    tracing::info!("Updating schedule: {}", id);

    // Get existing schedule first
    let schedules = get_schedules(state.clone(), None).await?;
    let mut schedule = schedules
        .into_iter()
        .find(|s| s.id == id)
        .ok_or_else(|| "Schedule not found".to_string())?;

    // Apply updates
    if let Some(name) = updates.name {
        schedule.name = name;
    }
    if let Some(prompt) = updates.prompt {
        schedule.prompt = prompt;
    }
    if let Some(working_directory) = updates.working_directory {
        schedule.working_directory = Some(working_directory);
    }
    if let Some(cron_expression) = updates.cron_expression {
        schedule.cron_expression = cron_expression.clone();
        // Recalculate next_run_at based on new cron expression
        if let Some(next_run) = parse_next_cron_run(&cron_expression) {
            schedule.next_run_at = Some(next_run.to_rfc3339());
        }
    }
    if let Some(timezone) = updates.timezone {
        schedule.timezone = timezone;
    }
    if let Some(approval_mode) = updates.approval_mode {
        schedule.approval_mode = approval_mode;
    }
    if let Some(enabled) = updates.enabled {
        schedule.enabled = enabled;
    }
    if let Some(max_consecutive_failures) = updates.max_consecutive_failures {
        schedule.max_consecutive_failures = max_consecutive_failures;
    }
    if let Some(timeout_ms) = updates.timeout_ms {
        schedule.timeout_ms = timeout_ms;
    }

    schedule.updated_at = chrono::Utc::now().to_rfc3339();

    // Save to database
    if let Some(pool) = state.get_db_pool().await {
        sqlx::query(
            r#"
            UPDATE agent_schedules SET
                name = ?1, prompt = ?2, working_directory = ?3,
                cron_expression = ?4, timezone = ?5, approval_mode = ?6,
                enabled = ?7, max_consecutive_failures = ?8, timeout_ms = ?9,
                updated_at = ?10
            WHERE id = ?11
            "#,
        )
        .bind(&schedule.name)
        .bind(&schedule.prompt)
        .bind(&schedule.working_directory)
        .bind(&schedule.cron_expression)
        .bind(&schedule.timezone)
        .bind(&schedule.approval_mode)
        .bind(schedule.enabled)
        .bind(schedule.max_consecutive_failures)
        .bind(schedule.timeout_ms)
        .bind(&schedule.updated_at)
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|e| format!("Failed to update schedule: {}", e))?;
    }

    Ok(schedule)
}

/// Delete a schedule
#[tauri::command]
pub async fn delete_schedule(
    state: State<'_, Arc<AppState>>,
    id: String,
) -> Result<(), String> {
    tracing::info!("Deleting schedule: {}", id);

    if let Some(pool) = state.get_db_pool().await {
        sqlx::query("DELETE FROM agent_schedules WHERE id = ?1")
            .bind(&id)
            .execute(&pool)
            .await
            .map_err(|e| format!("Failed to delete schedule: {}", e))?;
    }

    Ok(())
}

/// Toggle schedule enabled state
#[tauri::command]
pub async fn toggle_schedule(
    state: State<'_, Arc<AppState>>,
    id: String,
    enabled: bool,
) -> Result<AgentSchedule, String> {
    tracing::info!("Toggling schedule {}: enabled={}", id, enabled);

    update_schedule(
        state,
        id,
        AgentScheduleUpdate {
            enabled: Some(enabled),
            ..Default::default()
        },
    )
    .await
}

// ============================================================================
// Database Row Types (for sqlx)
// ============================================================================

#[derive(Debug, sqlx::FromRow)]
struct AgentDefinitionRow {
    id: String,
    user_id: Option<String>,
    project_id: Option<String>,
    name: String,
    description: Option<String>,
    icon: Option<String>,
    color: Option<String>,
    provider: String,
    provider_config: String,
    system_prompt: Option<String>,
    model_provider: Option<String>,
    model_name: Option<String>,
    temperature: Option<f32>,
    max_tokens: Option<i32>,
    enabled_tools: String,
    tool_approval_mode: String,
    custom_tools: String,
    sandbox_enabled: bool,
    allowed_paths: String,
    network_access: bool,
    is_template: bool,
    is_public: bool,
    created_at: String,
    updated_at: String,
}

impl From<AgentDefinitionRow> for AgentDefinition {
    fn from(row: AgentDefinitionRow) -> Self {
        let provider = match row.provider.as_str() {
            "claude_sdk" => AgentProvider::ClaudeSdk,
            "codex" => AgentProvider::Codex,
            _ => AgentProvider::Carbon,
        };

        Self {
            id: row.id,
            user_id: row.user_id,
            project_id: row.project_id,
            name: row.name,
            description: row.description,
            icon: row.icon,
            color: row.color,
            provider,
            provider_config: serde_json::from_str(&row.provider_config).unwrap_or(serde_json::json!({})),
            system_prompt: row.system_prompt,
            model_provider: row.model_provider,
            model_name: row.model_name,
            temperature: row.temperature,
            max_tokens: row.max_tokens,
            enabled_tools: serde_json::from_str(&row.enabled_tools).unwrap_or_default(),
            tool_approval_mode: row.tool_approval_mode,
            custom_tools: serde_json::from_str(&row.custom_tools).unwrap_or(serde_json::json!([])),
            sandbox_enabled: row.sandbox_enabled,
            allowed_paths: serde_json::from_str(&row.allowed_paths).unwrap_or_default(),
            network_access: row.network_access,
            is_template: row.is_template,
            is_public: row.is_public,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

#[derive(Debug, sqlx::FromRow)]
struct AgentRunRow {
    id: String,
    agent_id: String,
    user_id: Option<String>,
    project_id: Option<String>,
    schedule_id: Option<String>,
    agent_name: Option<String>,
    agent_icon: Option<String>,
    agent_color: Option<String>,
    prompt: String,
    working_directory: Option<String>,
    provider: String,
    thread_id: Option<String>,
    status: String,
    output: Option<String>,
    error: Option<String>,
    exit_code: Option<i32>,
    events: String,
    tokens_in: i32,
    tokens_out: i32,
    cost_usd: f64,
    duration_ms: Option<i32>,
    created_at: String,
    started_at: Option<String>,
    completed_at: Option<String>,
}

impl From<AgentRunRow> for AgentRun {
    fn from(row: AgentRunRow) -> Self {
        let provider = match row.provider.as_str() {
            "claude_sdk" => AgentProvider::ClaudeSdk,
            "codex" => AgentProvider::Codex,
            _ => AgentProvider::Carbon,
        };

        let status = match row.status.as_str() {
            "running" => AgentRunStatus::Running,
            "completed" => AgentRunStatus::Completed,
            "failed" => AgentRunStatus::Failed,
            "cancelled" => AgentRunStatus::Cancelled,
            "awaiting_approval" => AgentRunStatus::AwaitingApproval,
            _ => AgentRunStatus::Pending,
        };

        Self {
            id: row.id,
            agent_id: row.agent_id,
            user_id: row.user_id,
            project_id: row.project_id,
            schedule_id: row.schedule_id,
            agent_name: row.agent_name,
            agent_icon: row.agent_icon,
            agent_color: row.agent_color,
            prompt: row.prompt,
            working_directory: row.working_directory,
            provider,
            thread_id: row.thread_id,
            status,
            output: row.output,
            error: row.error,
            exit_code: row.exit_code,
            events: serde_json::from_str(&row.events).unwrap_or(serde_json::json!([])),
            tokens_in: row.tokens_in,
            tokens_out: row.tokens_out,
            cost_usd: row.cost_usd,
            duration_ms: row.duration_ms,
            created_at: row.created_at,
            started_at: row.started_at,
            completed_at: row.completed_at,
        }
    }
}

#[derive(Debug, sqlx::FromRow)]
struct AgentScheduleRow {
    id: String,
    agent_id: String,
    user_id: Option<String>,
    agent_name: Option<String>,
    agent_icon: Option<String>,
    agent_color: Option<String>,
    name: String,
    prompt: String,
    working_directory: Option<String>,
    cron_expression: String,
    timezone: String,
    approval_mode: String,
    enabled: bool,
    last_run_id: Option<String>,
    last_run_at: Option<String>,
    last_run_status: Option<String>,
    next_run_at: Option<String>,
    run_count: i32,
    failure_count: i32,
    pending_approval_run_id: Option<String>,
    max_consecutive_failures: i32,
    timeout_ms: i32,
    created_at: String,
    updated_at: String,
}

impl From<AgentScheduleRow> for AgentSchedule {
    fn from(row: AgentScheduleRow) -> Self {
        Self {
            id: row.id,
            agent_id: row.agent_id,
            user_id: row.user_id,
            agent_name: row.agent_name,
            agent_icon: row.agent_icon,
            agent_color: row.agent_color,
            name: row.name,
            prompt: row.prompt,
            working_directory: row.working_directory,
            cron_expression: row.cron_expression,
            timezone: row.timezone,
            approval_mode: row.approval_mode,
            enabled: row.enabled,
            last_run_id: row.last_run_id,
            last_run_at: row.last_run_at,
            last_run_status: row.last_run_status,
            next_run_at: row.next_run_at,
            run_count: row.run_count,
            failure_count: row.failure_count,
            pending_approval_run_id: row.pending_approval_run_id,
            max_consecutive_failures: row.max_consecutive_failures,
            timeout_ms: row.timeout_ms,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

// Default implementation for AgentScheduleUpdate
impl Default for AgentScheduleUpdate {
    fn default() -> Self {
        Self {
            name: None,
            prompt: None,
            working_directory: None,
            cron_expression: None,
            timezone: None,
            approval_mode: None,
            enabled: None,
            max_consecutive_failures: None,
            timeout_ms: None,
        }
    }
}
