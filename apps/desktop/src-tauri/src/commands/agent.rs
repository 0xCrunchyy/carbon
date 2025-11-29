use crate::agent::ApprovalDecision;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
pub struct AgentState {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_tool: Option<ToolCallInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thinking: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ToolCallInfo {
    pub id: String,
    pub name: String,
    pub args: serde_json::Value,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApprovalRequest {
    pub tool_id: String,
    pub remember: bool,
}

/// Approve a pending tool call
#[tauri::command]
pub async fn approve_tool(
    state: State<'_, Arc<AppState>>,
    request: ApprovalRequest,
) -> Result<(), String> {
    tracing::info!("Approving tool: {}", request.tool_id);

    // Send approval decision through the channel
    state
        .agent
        .send_approval(ApprovalDecision::Approved {
            remember: request.remember,
        })
        .await?;

    // Clear pending approval
    state.agent.set_pending_approval(None).await;

    Ok(())
}

/// Reject a pending tool call
#[tauri::command]
pub async fn reject_tool(
    state: State<'_, Arc<AppState>>,
    tool_id: String,
) -> Result<(), String> {
    tracing::info!("Rejecting tool: {}", tool_id);

    // Send rejection decision through the channel
    state
        .agent
        .send_approval(ApprovalDecision::Rejected)
        .await?;

    // Clear pending approval
    state.agent.set_pending_approval(None).await;

    Ok(())
}

/// Get current agent state
#[tauri::command]
pub async fn get_agent_state(state: State<'_, Arc<AppState>>) -> Result<AgentState, String> {
    let is_running = state.agent.is_running().await;
    let pending = state.agent.get_pending_approval().await;

    let status = if pending.is_some() {
        "waiting".to_string()
    } else if is_running {
        "running".to_string()
    } else {
        "idle".to_string()
    };

    let current_tool = pending.map(|p| ToolCallInfo {
        id: p.tool_id,
        name: p.tool_name,
        args: p.args,
        status: "pending_approval".to_string(),
    });

    Ok(AgentState {
        status,
        current_tool,
        thinking: None,
        error: None,
    })
}
