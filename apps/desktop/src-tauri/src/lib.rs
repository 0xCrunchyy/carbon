mod agent;
mod commands;
mod memory;
mod providers;
mod state;
mod utils;

pub use state::AppState;

use std::sync::Arc;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Initialize logging
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "carbon=debug,tauri=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("Starting Carbon...");

    // Create shared app state
    let app_state = Arc::new(AppState::new());

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .manage(commands::terminal::init_terminal_state())
        .manage(commands::framework::init_framework_state())
        .manage(commands::framework::init_framework_pty_state())
        .manage(app_state.clone())
        .setup(move |app| {
            // Initialize database
            let app_handle = app.handle().clone();
            let state = app_state.clone();
            tauri::async_runtime::spawn(async move {
                // Initialize SQLite database
                match memory::init_database(&app_handle).await {
                    Ok(pool) => {
                        state.set_db_pool(pool).await;
                        tracing::info!("Database initialized successfully");
                    }
                    Err(e) => {
                        tracing::error!("Failed to initialize database: {}", e);
                    }
                }

                // Initialize file-based memory store
                match state.init_file_store().await {
                    Ok(()) => {
                        tracing::info!("File store initialized successfully at ~/.carbon");
                    }
                    Err(e) => {
                        tracing::error!("Failed to initialize file store: {}", e);
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Chat commands
            commands::chat::send_message,
            commands::chat::stop_generation,
            commands::chat::get_conversations,
            commands::chat::get_messages,
            commands::chat::create_conversation,
            commands::chat::delete_conversation,
            // Agent commands
            commands::agent::approve_tool,
            commands::agent::reject_tool,
            commands::agent::get_agent_state,
            // Memory commands (SQLite)
            commands::memory::store_memory,
            commands::memory::recall_memory,
            commands::memory::get_memories,
            commands::memory::delete_memory,
            // File-based memory commands (grep-searchable)
            commands::memory::init_file_memory,
            commands::memory::init_project_memory,
            commands::memory::init_conversation_memory,
            commands::memory::append_message_to_file,
            commands::memory::append_memory_to_file,
            commands::memory::get_file_memories,
            commands::memory::delete_file_memory,
            commands::memory::search_memory_files,
            commands::memory::read_conversation_file,
            commands::memory::read_memory_file,
            commands::memory::get_file_projects,
            commands::memory::get_file_conversations,
            // Settings commands
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::settings::store_api_key,
            commands::settings::delete_api_key,
            commands::settings::test_provider,
            // File commands
            commands::files::read_file,
            commands::files::write_file,
            commands::files::list_directory,
            commands::files::search_files,
            // Terminal commands
            commands::terminal::create_terminal,
            commands::terminal::write_terminal,
            commands::terminal::resize_terminal,
            commands::terminal::close_terminal,
            // Framework commands
            commands::framework::check_framework_installed,
            commands::framework::start_framework,
            commands::framework::send_to_framework,
            commands::framework::stop_framework,
            commands::framework::send_to_claude_code,
            commands::framework::send_to_gemini_cli,
            // Framework PTY commands (interactive mode)
            commands::framework::start_framework_pty,
            commands::framework::write_framework_pty,
            commands::framework::resize_framework_pty,
            commands::framework::close_framework_pty,
            commands::framework::has_framework_pty_session,
            // Agents commands
            commands::agents::create_agent,
            commands::agents::get_agents,
            commands::agents::get_agent,
            commands::agents::update_agent,
            commands::agents::delete_agent,
            commands::agents::start_agent_run,
            commands::agents::stop_agent_run,
            commands::agents::get_agent_runs,
            commands::agents::get_agent_run,
            commands::agents::create_schedule,
            commands::agents::get_schedules,
            commands::agents::update_schedule,
            commands::agents::delete_schedule,
            commands::agents::toggle_schedule,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
