use super::{AgentConfig, AgentEvent};
use crate::providers::ModelProvider;
use std::sync::Arc;
use tokio::sync::{mpsc, Mutex, RwLock};

/// Decision made by user for tool approval
#[derive(Debug, Clone)]
pub enum ApprovalDecision {
    Approved { remember: bool },
    Rejected,
}

/// Global agent state managed by Tauri
pub struct GlobalAgentState {
    /// Current agent configuration
    pub config: RwLock<AgentConfig>,
    /// Current model provider (if set)
    pub provider: RwLock<Option<Arc<dyn ModelProvider>>>,
    /// Channel to send approval decisions to the executor
    pub approval_tx: Mutex<Option<mpsc::Sender<ApprovalDecision>>>,
    /// Flag indicating if agent is currently running
    pub is_running: Mutex<bool>,
    /// Event channel for forwarding events to frontend
    pub event_tx: Mutex<Option<mpsc::Sender<AgentEvent>>>,
    /// Current pending tool approval (tool_id, tool_name, args)
    pub pending_approval: RwLock<Option<PendingApproval>>,
}

#[derive(Debug, Clone)]
pub struct PendingApproval {
    pub tool_id: String,
    pub tool_name: String,
    pub args: serde_json::Value,
    pub description: String,
}

impl GlobalAgentState {
    pub fn new() -> Self {
        Self {
            config: RwLock::new(AgentConfig::default()),
            provider: RwLock::new(None),
            approval_tx: Mutex::new(None),
            is_running: Mutex::new(false),
            event_tx: Mutex::new(None),
            pending_approval: RwLock::new(None),
        }
    }

    /// Set the model provider
    pub async fn set_provider(&self, provider: Arc<dyn ModelProvider>) {
        let mut p = self.provider.write().await;
        *p = Some(provider);
    }

    /// Get the current provider
    pub async fn get_provider(&self) -> Option<Arc<dyn ModelProvider>> {
        self.provider.read().await.clone()
    }

    /// Check if agent is running
    pub async fn is_running(&self) -> bool {
        *self.is_running.lock().await
    }

    /// Set running state
    pub async fn set_running(&self, running: bool) {
        let mut r = self.is_running.lock().await;
        *r = running;
    }

    /// Set the approval channel
    pub async fn set_approval_channel(&self, tx: mpsc::Sender<ApprovalDecision>) {
        let mut approval = self.approval_tx.lock().await;
        *approval = Some(tx);
    }

    /// Clear the approval channel
    pub async fn clear_approval_channel(&self) {
        let mut approval = self.approval_tx.lock().await;
        *approval = None;
    }

    /// Send an approval decision
    pub async fn send_approval(&self, decision: ApprovalDecision) -> Result<(), String> {
        let approval = self.approval_tx.lock().await;
        if let Some(tx) = approval.as_ref() {
            tx.send(decision)
                .await
                .map_err(|e| format!("Failed to send approval: {}", e))?;
            Ok(())
        } else {
            Err("No pending approval".to_string())
        }
    }

    /// Set pending approval
    pub async fn set_pending_approval(&self, approval: Option<PendingApproval>) {
        let mut pending = self.pending_approval.write().await;
        *pending = approval;
    }

    /// Get pending approval
    pub async fn get_pending_approval(&self) -> Option<PendingApproval> {
        self.pending_approval.read().await.clone()
    }

    /// Update configuration
    pub async fn update_config(&self, config: AgentConfig) {
        let mut c = self.config.write().await;
        *c = config;
    }

    /// Get current configuration
    pub async fn get_config(&self) -> AgentConfig {
        self.config.read().await.clone()
    }
}

impl Default for GlobalAgentState {
    fn default() -> Self {
        Self::new()
    }
}
