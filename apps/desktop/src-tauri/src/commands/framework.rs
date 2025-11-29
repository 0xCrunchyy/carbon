use portable_pty::{native_pty_system, CommandBuilder, PtyPair, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

/// Check if a framework CLI is installed
#[tauri::command]
pub async fn check_framework_installed(command: String) -> Result<bool, String> {
    tracing::info!("Checking if framework is installed: {}", command);

    // Use 'which' on Unix or 'where' on Windows to check if command exists
    let check_cmd = if cfg!(windows) { "where" } else { "which" };

    let output = Command::new(check_cmd)
        .arg(&command)
        .output()
        .await
        .map_err(|e| format!("Failed to check command: {}", e))?;

    Ok(output.status.success())
}

/// Framework process state
pub struct FrameworkProcess {
    child: Option<Child>,
    stdin_tx: Option<tokio::sync::mpsc::Sender<String>>,
}

impl Default for FrameworkProcess {
    fn default() -> Self {
        Self {
            child: None,
            stdin_tx: None,
        }
    }
}

/// State for managing framework processes
pub struct FrameworkState {
    pub process: Mutex<FrameworkProcess>,
}

impl Default for FrameworkState {
    fn default() -> Self {
        Self {
            process: Mutex::new(FrameworkProcess::default()),
        }
    }
}

pub fn init_framework_state() -> FrameworkState {
    FrameworkState::default()
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FrameworkEvent {
    pub event_type: String,
    pub data: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StartFrameworkRequest {
    pub framework: String,
    pub project_path: Option<String>,
    pub api_key: Option<String>,
}

/// Start a framework process (e.g., Claude Code)
#[tauri::command]
pub async fn start_framework(
    app: AppHandle,
    state: State<'_, FrameworkState>,
    request: StartFrameworkRequest,
) -> Result<(), String> {
    tracing::info!("Starting framework: {}", request.framework);

    let mut framework_state = state.process.lock().await;

    // Kill any existing process
    if let Some(mut child) = framework_state.child.take() {
        let _ = child.kill().await;
    }

    // Determine the command based on framework
    let (cmd, args) = match request.framework.as_str() {
        "claude-code" => {
            // Claude Code CLI - run in interactive mode with print mode for streaming
            let mut args = vec!["--print".to_string()];
            if let Some(path) = &request.project_path {
                args.push("--cwd".to_string());
                args.push(path.clone());
            }
            ("claude".to_string(), args)
        }
        "gemini-cli" => {
            // Gemini CLI - Google's AI agent
            let args: Vec<String> = vec![];
            ("gemini".to_string(), args)
        }
        _ => {
            return Err(format!("Unknown framework: {}", request.framework));
        }
    };

    // Build command with environment
    let mut command = Command::new(&cmd);
    command
        .args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // Set API key in environment if provided
    if let Some(api_key) = &request.api_key {
        match request.framework.as_str() {
            "claude-code" => {
                command.env("ANTHROPIC_API_KEY", api_key);
            }
            "gemini-cli" => {
                command.env("GEMINI_API_KEY", api_key);
            }
            _ => {}
        }
    }

    let mut child = command
        .spawn()
        .map_err(|e| format!("Failed to start {}: {}", cmd, e))?;

    // Get stdin for sending messages
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Failed to get stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to get stdout".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Failed to get stderr".to_string())?;

    // Create channel for stdin
    let (stdin_tx, mut stdin_rx) = tokio::sync::mpsc::channel::<String>(100);

    // Spawn stdin writer
    let mut stdin_writer = stdin;
    tokio::spawn(async move {
        while let Some(msg) = stdin_rx.recv().await {
            if stdin_writer.write_all(msg.as_bytes()).await.is_err() {
                break;
            }
            if stdin_writer.write_all(b"\n").await.is_err() {
                break;
            }
            let _ = stdin_writer.flush().await;
        }
    });

    // Spawn stdout reader
    let app_clone = app.clone();
    let framework_name = request.framework.clone();
    tokio::spawn(async move {
        let reader = BufReader::new(stdout);
        let mut lines = reader.lines();

        while let Ok(Some(line)) = lines.next_line().await {
            // Emit output as delta events
            let _ = app_clone.emit(
                "framework:event",
                FrameworkEvent {
                    event_type: "delta".to_string(),
                    data: serde_json::json!({
                        "framework": framework_name,
                        "content": line,
                    }),
                },
            );
        }

        // Emit completion
        let _ = app_clone.emit(
            "framework:event",
            FrameworkEvent {
                event_type: "complete".to_string(),
                data: serde_json::json!({
                    "framework": framework_name,
                }),
            },
        );
    });

    // Spawn stderr reader
    let app_clone = app.clone();
    let framework_name = request.framework.clone();
    tokio::spawn(async move {
        let reader = BufReader::new(stderr);
        let mut lines = reader.lines();

        while let Ok(Some(line)) = lines.next_line().await {
            // Emit stderr as error events
            let _ = app_clone.emit(
                "framework:event",
                FrameworkEvent {
                    event_type: "stderr".to_string(),
                    data: serde_json::json!({
                        "framework": framework_name,
                        "content": line,
                    }),
                },
            );
        }
    });

    // Store process state
    framework_state.child = Some(child);
    framework_state.stdin_tx = Some(stdin_tx);

    // Emit start event
    app.emit(
        "framework:event",
        FrameworkEvent {
            event_type: "start".to_string(),
            data: serde_json::json!({
                "framework": request.framework,
            }),
        },
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SendToFrameworkRequest {
    pub message: String,
}

/// Send a message to the running framework process
#[tauri::command]
pub async fn send_to_framework(
    _app: AppHandle,
    state: State<'_, FrameworkState>,
    request: SendToFrameworkRequest,
) -> Result<(), String> {
    tracing::info!("Sending to framework: {}", request.message);

    let framework_state = state.process.lock().await;

    if let Some(ref stdin_tx) = framework_state.stdin_tx {
        stdin_tx
            .send(request.message)
            .await
            .map_err(|e| format!("Failed to send message: {}", e))?;
        Ok(())
    } else {
        Err("No framework process running".to_string())
    }
}

/// Stop the running framework process
#[tauri::command]
pub async fn stop_framework(
    app: AppHandle,
    state: State<'_, FrameworkState>,
) -> Result<(), String> {
    tracing::info!("Stopping framework");

    let mut framework_state = state.process.lock().await;

    if let Some(mut child) = framework_state.child.take() {
        child
            .kill()
            .await
            .map_err(|e| format!("Failed to kill process: {}", e))?;
    }

    framework_state.stdin_tx = None;

    app.emit(
        "framework:event",
        FrameworkEvent {
            event_type: "stopped".to_string(),
            data: serde_json::json!({}),
        },
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Send a single message to Claude Code and stream the response
/// This is the main function for using Claude Code as a framework
#[tauri::command]
pub async fn send_to_claude_code(
    app: AppHandle,
    conversation_id: String,
    message: String,
    project_path: Option<String>,
) -> Result<(), String> {
    tracing::info!(
        "Sending to Claude Code: {} (project: {:?})",
        message,
        project_path
    );

    // Get API key from keychain
    let api_key = crate::utils::keychain::get_secure("anthropic_api_key")
        .map_err(|e| format!("Failed to get API key: {:?}", e))?
        .ok_or_else(|| "Anthropic API key not configured".to_string())?;

    // Build claude command
    let mut args = vec!["--print".to_string()];

    // Add project path if provided
    if let Some(ref path) = project_path {
        args.push("--cwd".to_string());
        args.push(path.clone());
    }

    // Add the message as the prompt
    args.push(message.clone());

    // Emit start event
    app.emit(
        "agent:event",
        serde_json::json!({
            "event_type": "start",
            "data": {
                "conversation_id": conversation_id,
                "framework": "claude-code",
            }
        }),
    )
    .map_err(|e| e.to_string())?;

    // Spawn claude process
    let mut child = Command::new("claude")
        .args(&args)
        .env("ANTHROPIC_API_KEY", &api_key)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start claude: {}", e))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to get stdout".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Failed to get stderr".to_string())?;

    // Stream stdout
    let app_clone = app.clone();
    let conv_id = conversation_id.clone();
    let stdout_handle = tokio::spawn(async move {
        let reader = BufReader::new(stdout);
        let mut lines = reader.lines();
        let mut accumulated_content = String::new();

        while let Ok(Some(line)) = lines.next_line().await {
            accumulated_content.push_str(&line);
            accumulated_content.push('\n');

            // Emit delta event
            let _ = app_clone.emit(
                "agent:event",
                serde_json::json!({
                    "event_type": "delta",
                    "data": {
                        "conversation_id": conv_id,
                        "content": format!("{}\n", line),
                    }
                }),
            );
        }
        accumulated_content
    });

    // Stream stderr for errors/progress
    let app_clone = app.clone();
    let conv_id = conversation_id.clone();
    let stderr_handle = tokio::spawn(async move {
        let reader = BufReader::new(stderr);
        let mut lines = reader.lines();

        while let Ok(Some(line)) = lines.next_line().await {
            // Claude Code outputs progress to stderr
            // We can emit this as thinking or just log it
            tracing::debug!("Claude Code stderr: {}", line);

            // If it looks like a progress message, emit as thinking
            if line.contains("⠋") || line.contains("⠙") || line.contains("⠹") ||
               line.contains("⠸") || line.contains("⠼") || line.contains("⠴") ||
               line.contains("⠦") || line.contains("⠧") || line.contains("⠇") ||
               line.contains("⠏") || line.contains("Reading") || line.contains("Writing") ||
               line.contains("Analyzing") {
                let _ = app_clone.emit(
                    "agent:event",
                    serde_json::json!({
                        "event_type": "thinking",
                        "data": {
                            "conversation_id": conv_id,
                            "content": line,
                        }
                    }),
                );
            }
        }
    });

    // Wait for process to complete
    let status = child.wait().await.map_err(|e| format!("Process error: {}", e))?;

    // Wait for stream handlers
    let _content = stdout_handle.await.map_err(|e| format!("Stream error: {}", e))?;
    let _ = stderr_handle.await;

    // Emit completion event
    app.emit(
        "agent:event",
        serde_json::json!({
            "event_type": "complete",
            "data": {
                "conversation_id": conversation_id,
                "framework": "claude-code",
                "success": status.success(),
            }
        }),
    )
    .map_err(|e| e.to_string())?;

    if !status.success() {
        return Err("Claude Code process failed".to_string());
    }

    Ok(())
}

/// Send a single message to Gemini CLI and stream the response
#[tauri::command]
pub async fn send_to_gemini_cli(
    app: AppHandle,
    conversation_id: String,
    message: String,
    project_path: Option<String>,
) -> Result<(), String> {
    tracing::info!(
        "Sending to Gemini CLI: {} (project: {:?})",
        message,
        project_path
    );

    // Gemini CLI can work with Google account login (free tier) or API key
    // Try to get API key from keychain, but it's optional
    let api_key = crate::utils::keychain::get_secure("google_api_key")
        .ok()
        .flatten();

    // Build gemini command - use prompt mode for non-interactive execution
    let args = vec![
        "--prompt".to_string(),
        message.clone(),
    ];

    // Emit start event
    app.emit(
        "agent:event",
        serde_json::json!({
            "event_type": "start",
            "data": {
                "conversation_id": conversation_id,
                "framework": "gemini-cli",
            }
        }),
    )
    .map_err(|e| e.to_string())?;

    // Spawn gemini process
    let mut command = Command::new("gemini");
    command
        .args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    // Set working directory if provided
    if let Some(ref path) = project_path {
        command.current_dir(path);
    }

    // Set API key if available
    if let Some(key) = &api_key {
        command.env("GEMINI_API_KEY", key);
    }

    let mut child = command
        .spawn()
        .map_err(|e| format!("Failed to start gemini: {}", e))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to get stdout".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Failed to get stderr".to_string())?;

    // Stream stdout
    let app_clone = app.clone();
    let conv_id = conversation_id.clone();
    let stdout_handle = tokio::spawn(async move {
        let reader = BufReader::new(stdout);
        let mut lines = reader.lines();
        let mut accumulated_content = String::new();

        while let Ok(Some(line)) = lines.next_line().await {
            accumulated_content.push_str(&line);
            accumulated_content.push('\n');

            // Emit delta event
            let _ = app_clone.emit(
                "agent:event",
                serde_json::json!({
                    "event_type": "delta",
                    "data": {
                        "conversation_id": conv_id,
                        "content": format!("{}\n", line),
                    }
                }),
            );
        }
        accumulated_content
    });

    // Stream stderr for errors/progress
    let app_clone = app.clone();
    let conv_id = conversation_id.clone();
    let stderr_handle = tokio::spawn(async move {
        let reader = BufReader::new(stderr);
        let mut lines = reader.lines();

        while let Ok(Some(line)) = lines.next_line().await {
            tracing::debug!("Gemini CLI stderr: {}", line);

            // Emit progress as thinking
            if !line.is_empty() {
                let _ = app_clone.emit(
                    "agent:event",
                    serde_json::json!({
                        "event_type": "thinking",
                        "data": {
                            "conversation_id": conv_id,
                            "content": line,
                        }
                    }),
                );
            }
        }
    });

    // Wait for process to complete
    let status = child.wait().await.map_err(|e| format!("Process error: {}", e))?;

    // Wait for stream handlers
    let _content = stdout_handle.await.map_err(|e| format!("Stream error: {}", e))?;
    let _ = stderr_handle.await;

    // Emit completion event
    app.emit(
        "agent:event",
        serde_json::json!({
            "event_type": "complete",
            "data": {
                "conversation_id": conversation_id,
                "framework": "gemini-cli",
                "success": status.success(),
            }
        }),
    )
    .map_err(|e| e.to_string())?;

    if !status.success() {
        return Err("Gemini CLI process failed".to_string());
    }

    Ok(())
}

// =============================================================================
// PTY-Based Interactive Framework Sessions
// =============================================================================

/// Output event for framework PTY
#[derive(Debug, Serialize, Clone)]
pub struct FrameworkPtyOutput {
    pub id: String,
    pub data: String,
}

/// A single PTY session for a framework CLI
pub struct FrameworkPtySession {
    writer: Box<dyn Write + Send>,
    _pair: PtyPair,
    framework: String,
}

/// Manager for framework PTY sessions
pub struct FrameworkPtyManager {
    sessions: HashMap<String, FrameworkPtySession>,
}

impl FrameworkPtyManager {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
        }
    }

    pub fn get_session_mut(&mut self, id: &str) -> Option<&mut FrameworkPtySession> {
        self.sessions.get_mut(id)
    }

    pub fn remove_session(&mut self, id: &str) -> Option<FrameworkPtySession> {
        self.sessions.remove(id)
    }

    pub fn insert_session(&mut self, id: String, session: FrameworkPtySession) {
        self.sessions.insert(id, session);
    }

    pub fn has_session(&self, id: &str) -> bool {
        self.sessions.contains_key(id)
    }
}

pub type FrameworkPtyState = Arc<Mutex<FrameworkPtyManager>>;

/// Initialize the framework PTY state
pub fn init_framework_pty_state() -> FrameworkPtyState {
    Arc::new(Mutex::new(FrameworkPtyManager::new()))
}

/// Start a framework CLI in an interactive PTY session
#[tauri::command]
pub async fn start_framework_pty(
    id: String,
    framework: String,
    project_path: Option<String>,
    initial_prompt: Option<String>,
    cols: u16,
    rows: u16,
    app_handle: AppHandle,
    state: tauri::State<'_, FrameworkPtyState>,
) -> Result<(), String> {
    tracing::info!(
        "Starting framework PTY session: {} (framework: {}, path: {:?})",
        id,
        framework,
        project_path
    );

    let pty_system = native_pty_system();

    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Failed to open PTY: {}", e))?;

    // Determine command and args based on framework
    let (cmd, args): (&str, Vec<&str>) = match framework.as_str() {
        "claude-code" => ("claude", vec![]),
        "gemini-cli" => ("gemini", vec![]),
        _ => return Err(format!("Unknown framework: {}", framework)),
    };

    let mut command = CommandBuilder::new(cmd);
    for arg in args {
        command.arg(arg);
    }

    // Set working directory
    if let Some(ref path) = project_path {
        command.cwd(path);
    }

    // Set up environment
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");

    // Set API keys from keychain
    match framework.as_str() {
        "claude-code" => {
            if let Ok(Some(api_key)) = crate::utils::keychain::get_secure("anthropic_api_key") {
                command.env("ANTHROPIC_API_KEY", api_key);
            }
        }
        "gemini-cli" => {
            if let Ok(Some(api_key)) = crate::utils::keychain::get_secure("google_api_key") {
                command.env("GEMINI_API_KEY", api_key);
            }
        }
        _ => {}
    }

    // Spawn the framework process
    let mut child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| format!("Failed to spawn {}: {}", cmd, e))?;

    // Get reader and writer
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Failed to clone reader: {}", e))?;

    let mut writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Failed to get writer: {}", e))?;

    // Store session first
    {
        let mut manager = state.lock().await;
        manager.insert_session(
            id.clone(),
            FrameworkPtySession {
                writer,
                _pair: pair,
                framework: framework.clone(),
            },
        );
    }

    // If there's an initial prompt, we need to wait for Claude Code to fully initialize
    // before sending it. Claude Code shows a TUI that needs time to render.
    if let Some(prompt) = initial_prompt {
        let prompt_to_send = prompt.clone();
        let session_id_for_prompt = id.clone();
        let state_clone = state.inner().clone();

        tokio::spawn(async move {
            // Wait for Claude Code to fully initialize its TUI
            tokio::time::sleep(tokio::time::Duration::from_millis(2500)).await;

            // Get the writer from the session and send the prompt
            let mut manager = state_clone.lock().await;
            if let Some(session) = manager.get_session_mut(&session_id_for_prompt) {
                let prompt_with_newline = format!("{}\n", prompt_to_send);
                if let Err(e) = session.writer.write_all(prompt_with_newline.as_bytes()) {
                    tracing::error!("Failed to send initial prompt: {}", e);
                }
                if let Err(e) = session.writer.flush() {
                    tracing::error!("Failed to flush initial prompt: {}", e);
                }
            }
        });
    }

    // Spawn reader task to emit PTY output
    let session_id = id.clone();
    let app = app_handle.clone();
    let framework_name = framework.clone();
    tokio::task::spawn_blocking(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    // EOF - framework exited
                    tracing::info!("Framework PTY {} reader EOF", session_id);
                    let _ = app.emit(
                        "framework-pty-exit",
                        serde_json::json!({
                            "id": session_id,
                            "framework": framework_name,
                        }),
                    );
                    break;
                }
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app.emit(
                        "framework-pty-output",
                        FrameworkPtyOutput {
                            id: session_id.clone(),
                            data,
                        },
                    );
                }
                Err(e) => {
                    tracing::error!("Framework PTY {} read error: {}", session_id, e);
                    let _ = app.emit(
                        "framework-pty-exit",
                        serde_json::json!({
                            "id": session_id,
                            "framework": framework_name,
                            "error": e.to_string(),
                        }),
                    );
                    break;
                }
            }
        }
    });

    // Spawn child process watcher
    let session_id = id.clone();
    let framework_name = framework.clone();
    let app = app_handle.clone();
    tokio::task::spawn_blocking(move || {
        let status = child.wait();
        tracing::info!(
            "Framework PTY {} child process exited: {:?}",
            session_id,
            status
        );
        let _ = app.emit(
            "framework-pty-exit",
            serde_json::json!({
                "id": session_id,
                "framework": framework_name,
                "exit_status": status.map(|s| s.success()).ok(),
            }),
        );
    });

    // Emit start event
    app_handle
        .emit(
            "framework-pty-start",
            serde_json::json!({
                "id": id,
                "framework": framework,
                "project_path": project_path,
            }),
        )
        .map_err(|e| e.to_string())?;

    Ok(())
}

/// Write data to a framework PTY session
#[tauri::command]
pub async fn write_framework_pty(
    id: String,
    data: String,
    state: tauri::State<'_, FrameworkPtyState>,
) -> Result<(), String> {
    let mut manager = state.lock().await;
    let session = manager
        .get_session_mut(&id)
        .ok_or_else(|| format!("Framework PTY session {} not found", id))?;

    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("Failed to write to framework PTY: {}", e))?;

    session
        .writer
        .flush()
        .map_err(|e| format!("Failed to flush framework PTY: {}", e))?;

    Ok(())
}

/// Resize a framework PTY session
#[tauri::command]
pub async fn resize_framework_pty(
    id: String,
    cols: u16,
    rows: u16,
    _state: tauri::State<'_, FrameworkPtyState>,
) -> Result<(), String> {
    tracing::info!("Resizing framework PTY {} to {}x{}", id, cols, rows);
    // Note: portable-pty resize requires access to the master pty
    // For now this is a placeholder - could be enhanced later
    Ok(())
}

/// Close a framework PTY session
#[tauri::command]
pub async fn close_framework_pty(
    id: String,
    state: tauri::State<'_, FrameworkPtyState>,
    app_handle: AppHandle,
) -> Result<(), String> {
    tracing::info!("Closing framework PTY session {}", id);

    let mut manager = state.lock().await;
    let session = manager.remove_session(&id);

    if let Some(session) = session {
        // Emit close event
        let _ = app_handle.emit(
            "framework-pty-exit",
            serde_json::json!({
                "id": id,
                "framework": session.framework,
                "closed_by_user": true,
            }),
        );
    }

    Ok(())
}

/// Check if a framework PTY session exists
#[tauri::command]
pub async fn has_framework_pty_session(
    id: String,
    state: tauri::State<'_, FrameworkPtyState>,
) -> Result<bool, String> {
    let manager = state.lock().await;
    Ok(manager.has_session(&id))
}
