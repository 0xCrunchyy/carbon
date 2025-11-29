use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;

#[derive(Debug, Serialize, Clone)]
pub struct TerminalOutput {
    pub id: String,
    pub data: String,
}

pub struct TerminalSession {
    writer: Box<dyn Write + Send>,
    // We keep the pair alive to maintain the PTY
    _pair: portable_pty::PtyPair,
}

pub struct TerminalManager {
    sessions: HashMap<String, TerminalSession>,
}

impl TerminalManager {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
        }
    }

    pub fn get_session_mut(&mut self, id: &str) -> Option<&mut TerminalSession> {
        self.sessions.get_mut(id)
    }

    pub fn remove_session(&mut self, id: &str) -> Option<TerminalSession> {
        self.sessions.remove(id)
    }

    pub fn insert_session(&mut self, id: String, session: TerminalSession) {
        self.sessions.insert(id, session);
    }
}

pub type TerminalState = Arc<Mutex<TerminalManager>>;

/// Initialize the terminal state
pub fn init_terminal_state() -> TerminalState {
    Arc::new(Mutex::new(TerminalManager::new()))
}

/// Create a new terminal session
#[tauri::command]
pub async fn create_terminal(
    id: String,
    cwd: String,
    cols: u16,
    rows: u16,
    app_handle: AppHandle,
    state: tauri::State<'_, TerminalState>,
) -> Result<(), String> {
    tracing::info!("Creating terminal {} in {}", id, cwd);

    let pty_system = native_pty_system();

    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Failed to open PTY: {}", e))?;

    // Get the user's default shell
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string());

    let mut cmd = CommandBuilder::new(&shell);
    cmd.cwd(&cwd);

    // Set up environment
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    // Spawn the child process
    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn shell: {}", e))?;

    // Get reader and writer
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Failed to clone reader: {}", e))?;

    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Failed to get writer: {}", e))?;

    // Store session
    {
        let mut manager = state.lock().await;
        manager.insert_session(
            id.clone(),
            TerminalSession {
                writer,
                _pair: pair,
            },
        );
    }

    // Spawn reader task
    let terminal_id = id.clone();
    let app = app_handle.clone();
    tokio::task::spawn_blocking(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    // EOF - terminal closed
                    tracing::info!("Terminal {} reader EOF", terminal_id);
                    break;
                }
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app.emit(
                        "terminal-output",
                        TerminalOutput {
                            id: terminal_id.clone(),
                            data,
                        },
                    );
                }
                Err(e) => {
                    tracing::error!("Terminal {} read error: {}", terminal_id, e);
                    break;
                }
            }
        }
    });

    // Spawn child watcher (optional - for cleanup)
    let terminal_id = id.clone();
    tokio::task::spawn_blocking(move || {
        let _ = child.wait();
        tracing::info!("Terminal {} child process exited", terminal_id);
    });

    Ok(())
}

/// Write data to terminal
#[tauri::command]
pub async fn write_terminal(
    id: String,
    data: String,
    state: tauri::State<'_, TerminalState>,
) -> Result<(), String> {
    let mut manager = state.lock().await;
    let session = manager
        .get_session_mut(&id)
        .ok_or_else(|| format!("Terminal {} not found", id))?;

    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("Failed to write to terminal: {}", e))?;

    session
        .writer
        .flush()
        .map_err(|e| format!("Failed to flush terminal: {}", e))?;

    Ok(())
}

/// Resize terminal
#[tauri::command]
pub async fn resize_terminal(
    id: String,
    cols: u16,
    rows: u16,
    _state: tauri::State<'_, TerminalState>,
) -> Result<(), String> {
    tracing::info!("Resizing terminal {} to {}x{}", id, cols, rows);

    // Note: portable-pty doesn't have a direct resize method on the session
    // The resize should be handled through the PTY pair, which we'd need to store
    // For now, this is a placeholder - the terminal will work but resize might not

    Ok(())
}

/// Close terminal
#[tauri::command]
pub async fn close_terminal(
    id: String,
    state: tauri::State<'_, TerminalState>,
) -> Result<(), String> {
    tracing::info!("Closing terminal {}", id);

    let mut manager = state.lock().await;
    manager.remove_session(&id);

    Ok(())
}
