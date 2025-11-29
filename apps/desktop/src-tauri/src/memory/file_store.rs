//! File-based memory storage for grep-searchable conversations and memories
//!
//! This module provides a parallel storage system alongside SQLite for:
//! - Human-readable, grep-searchable conversation logs
//! - Project-scoped memory files
//! - Global memory files
//!
//! Directory structure:
//! ```
//! ~/.carbon/
//! ├── global/
//! │   └── memories/
//! │       ├── facts.md
//! │       ├── preferences.md
//! │       └── instructions.md
//! └── projects/
//!     └── {project-hash}/           # SHA256(project-path)[:12]
//!         ├── project.json          # Project metadata
//!         ├── memories/
//!         │   ├── context.md
//!         │   ├── patterns.md
//!         │   └── decisions.md
//!         └── conversations/
//!             ├── index.json        # Conversation index
//!             └── {conversation-id}/
//!                 ├── metadata.json
//!                 └── messages.md
//! ```

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use tokio::fs;
use tokio::io::AsyncWriteExt;

/// File store for grep-searchable memory
#[derive(Clone)]
pub struct FileStore {
    base_dir: PathBuf,
}

/// Search result from grep
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    /// File path relative to base_dir
    pub file_path: String,
    /// Line number (1-indexed)
    pub line_number: usize,
    /// The matching line content
    pub line_content: String,
    /// Lines before the match (context)
    pub before_context: Vec<String>,
    /// Lines after the match (context)
    pub after_context: Vec<String>,
    /// Project path if this is a project-scoped result
    pub project_path: Option<String>,
    /// Conversation ID if this is a conversation result
    pub conversation_id: Option<String>,
    /// Memory type if this is a memory result
    pub memory_type: Option<String>,
}

/// Search scope
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SearchScope {
    /// Search everything
    All,
    /// Search global memories only
    Global,
    /// Search a specific project
    Project { path: String },
    /// Search a specific conversation
    Conversation { project_path: String, conversation_id: String },
}

/// File type filter for search
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FileType {
    /// All files
    All,
    /// Only conversation messages
    Conversations,
    /// Only memory files
    Memories,
}

/// Conversation metadata stored as JSON
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationMetadata {
    pub id: String,
    pub title: String,
    pub project_path: Option<String>,
    pub model: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub message_count: usize,
    pub total_tokens_in: u32,
    pub total_tokens_out: u32,
    pub total_cost_usd: f64,
}

/// A message to be written to the conversation file
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileMessage {
    pub id: String,
    pub role: String,
    pub content: String,
    pub thinking: Option<String>,
    pub model: Option<String>,
    pub timestamp: DateTime<Utc>,
    pub tokens_in: Option<u32>,
    pub tokens_out: Option<u32>,
    pub cost_usd: Option<f64>,
    pub tool_calls: Vec<FileToolCall>,
}

/// Tool call info for file storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileToolCall {
    pub id: String,
    pub name: String,
    pub arguments: serde_json::Value,
    pub result: Option<serde_json::Value>,
    pub error: Option<String>,
    pub duration_ms: Option<u32>,
}

/// Memory entry to append to memory files
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryEntry {
    pub id: String,
    pub content: String,
    pub source: Option<String>,
    pub timestamp: DateTime<Utc>,
    pub importance: f64,
}

/// Parsed memory item from storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedMemoryItem {
    pub id: String,
    pub memory_type: String,
    pub scope: String,
    pub content: String,
    pub source: Option<String>,
    pub created_at: DateTime<Utc>,
    pub project_path: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum FileStoreError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Path error: {0}")]
    Path(String),

    #[error("Not found: {0}")]
    NotFound(String),
}

impl FileStore {
    /// Create a new file store
    pub fn new(base_dir: PathBuf) -> Self {
        Self { base_dir }
    }

    /// Create a file store using the default location (~/.carbon)
    pub fn default_location() -> Result<Self, FileStoreError> {
        let home = dirs::home_dir()
            .ok_or_else(|| FileStoreError::Path("Could not find home directory".into()))?;
        Ok(Self::new(home.join(".carbon")))
    }

    /// Initialize the directory structure
    pub async fn init(&self) -> Result<(), FileStoreError> {
        // Create global directories
        fs::create_dir_all(self.base_dir.join("global/memories")).await?;
        fs::create_dir_all(self.base_dir.join("projects")).await?;

        // Create default global memory files if they don't exist
        let global_memories = self.base_dir.join("global/memories");
        for file in ["facts.md", "preferences.md", "instructions.md"] {
            let path = global_memories.join(file);
            if !path.exists() {
                let header = match file {
                    "facts.md" => "# Facts\n\nKnown facts and information.\n\n---\n\n",
                    "preferences.md" => "# Preferences\n\nUser preferences and settings.\n\n---\n\n",
                    "instructions.md" => "# Instructions\n\nStanding instructions and rules.\n\n---\n\n",
                    _ => "",
                };
                fs::write(&path, header).await?;
            }
        }

        Ok(())
    }

    /// Get project hash from path
    fn project_hash(project_path: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(project_path.as_bytes());
        let result = hasher.finalize();
        hex::encode(&result[..6]) // 12 hex chars
    }

    /// Get project directory path
    fn project_dir(&self, project_path: &str) -> PathBuf {
        let hash = Self::project_hash(project_path);
        self.base_dir.join("projects").join(hash)
    }

    /// Initialize a project directory
    pub async fn init_project(&self, project_path: &str, name: &str) -> Result<(), FileStoreError> {
        let project_dir = self.project_dir(project_path);

        // Create directories
        fs::create_dir_all(project_dir.join("memories")).await?;
        fs::create_dir_all(project_dir.join("conversations")).await?;

        // Create project.json
        let project_meta = serde_json::json!({
            "path": project_path,
            "name": name,
            "hash": Self::project_hash(project_path),
            "created_at": Utc::now().to_rfc3339(),
        });
        fs::write(
            project_dir.join("project.json"),
            serde_json::to_string_pretty(&project_meta)?,
        ).await?;

        // Create default memory files
        for file in ["context.md", "patterns.md", "decisions.md"] {
            let path = project_dir.join("memories").join(file);
            if !path.exists() {
                let header = match file {
                    "context.md" => format!("# Project Context: {}\n\nProject-specific context and knowledge.\n\n---\n\n", name),
                    "patterns.md" => format!("# Code Patterns: {}\n\nCode patterns and conventions for this project.\n\n---\n\n", name),
                    "decisions.md" => format!("# Architectural Decisions: {}\n\nArchitectural decisions and rationale.\n\n---\n\n", name),
                    _ => String::new(),
                };
                fs::write(&path, header).await?;
            }
        }

        // Create conversation index
        let index_path = project_dir.join("conversations/index.json");
        if !index_path.exists() {
            fs::write(&index_path, "[]").await?;
        }

        Ok(())
    }

    /// Initialize a conversation directory and file
    pub async fn init_conversation(
        &self,
        project_path: &str,
        conversation_id: &str,
        title: &str,
        model: Option<&str>,
    ) -> Result<(), FileStoreError> {
        let project_dir = self.project_dir(project_path);
        let conv_dir = project_dir.join("conversations").join(conversation_id);

        fs::create_dir_all(&conv_dir).await?;

        // Create metadata.json
        let metadata = ConversationMetadata {
            id: conversation_id.to_string(),
            title: title.to_string(),
            project_path: Some(project_path.to_string()),
            model: model.map(String::from),
            created_at: Utc::now(),
            updated_at: Utc::now(),
            message_count: 0,
            total_tokens_in: 0,
            total_tokens_out: 0,
            total_cost_usd: 0.0,
        };
        fs::write(
            conv_dir.join("metadata.json"),
            serde_json::to_string_pretty(&metadata)?,
        ).await?;

        // Create messages.md with header
        let header = format!(
            "# {}\n\n**Created:** {}\n**Project:** {}\n**Model:** {}\n\n---\n\n",
            title,
            Utc::now().to_rfc3339(),
            project_path,
            model.unwrap_or("unknown"),
        );
        fs::write(conv_dir.join("messages.md"), header).await?;

        // Update conversation index
        self.update_conversation_index(project_path, conversation_id, title).await?;

        Ok(())
    }

    /// Update the conversation index for a project
    async fn update_conversation_index(
        &self,
        project_path: &str,
        conversation_id: &str,
        title: &str,
    ) -> Result<(), FileStoreError> {
        let index_path = self.project_dir(project_path).join("conversations/index.json");

        let mut index: Vec<serde_json::Value> = if index_path.exists() {
            let content = fs::read_to_string(&index_path).await?;
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            Vec::new()
        };

        // Check if conversation already exists
        let exists = index.iter().any(|c| {
            c.get("id").and_then(|v| v.as_str()) == Some(conversation_id)
        });

        if !exists {
            index.push(serde_json::json!({
                "id": conversation_id,
                "title": title,
                "created_at": Utc::now().to_rfc3339(),
            }));
            fs::write(&index_path, serde_json::to_string_pretty(&index)?).await?;
        }

        Ok(())
    }

    /// Append a message to a conversation file
    /// Auto-creates project and conversation directories if they don't exist
    pub async fn append_message(
        &self,
        project_path: &str,
        conversation_id: &str,
        message: &FileMessage,
    ) -> Result<(), FileStoreError> {
        let project_dir = self.project_dir(project_path);
        let conv_dir = project_dir.join("conversations").join(conversation_id);
        let messages_path = conv_dir.join("messages.md");

        // Auto-initialize project if it doesn't exist
        if !project_dir.exists() {
            let project_name = std::path::Path::new(project_path)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Unknown Project");
            self.init_project(project_path, project_name).await?;
        }

        // Auto-initialize conversation if it doesn't exist
        if !conv_dir.exists() {
            self.init_conversation(
                project_path,
                conversation_id,
                "New Conversation",
                message.model.as_deref(),
            ).await?;
        }

        // Format message as markdown
        let role_display = match message.role.as_str() {
            "user" => "User",
            "assistant" => "Assistant",
            "system" => "System",
            _ => &message.role,
        };

        let mut markdown = format!(
            "## {} [{}]\n\n",
            role_display,
            message.timestamp.to_rfc3339(),
        );

        // Add thinking if present
        if let Some(thinking) = &message.thinking {
            markdown.push_str("<details>\n<summary>Thinking</summary>\n\n");
            markdown.push_str(thinking);
            markdown.push_str("\n\n</details>\n\n");
        }

        // Add content
        markdown.push_str(&message.content);
        markdown.push_str("\n\n");

        // Add tool calls if present
        for tool_call in &message.tool_calls {
            markdown.push_str(&format!("### Tool: {}\n", tool_call.name));
            markdown.push_str("```json\n");
            markdown.push_str(&serde_json::to_string_pretty(&tool_call.arguments)?);
            markdown.push_str("\n```\n\n");

            if let Some(result) = &tool_call.result {
                markdown.push_str("**Result:**\n```\n");
                let result_str = match result {
                    serde_json::Value::String(s) => s.clone(),
                    _ => serde_json::to_string_pretty(result)?,
                };
                // Truncate long results
                let truncated = if result_str.len() > 2000 {
                    format!("{}...\n[truncated, {} chars total]", &result_str[..2000], result_str.len())
                } else {
                    result_str
                };
                markdown.push_str(&truncated);
                markdown.push_str("\n```\n\n");
            }

            if let Some(error) = &tool_call.error {
                markdown.push_str(&format!("**Error:** {}\n\n", error));
            }
        }

        markdown.push_str("---\n\n");

        // Append to file
        let mut file = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&messages_path)
            .await?;
        file.write_all(markdown.as_bytes()).await?;

        // Update metadata
        self.update_conversation_metadata(project_path, conversation_id, message).await?;

        Ok(())
    }

    /// Update conversation metadata after adding a message
    async fn update_conversation_metadata(
        &self,
        project_path: &str,
        conversation_id: &str,
        message: &FileMessage,
    ) -> Result<(), FileStoreError> {
        let metadata_path = self.project_dir(project_path)
            .join("conversations")
            .join(conversation_id)
            .join("metadata.json");

        if metadata_path.exists() {
            let content = fs::read_to_string(&metadata_path).await?;
            let mut metadata: ConversationMetadata = serde_json::from_str(&content)?;

            metadata.message_count += 1;
            metadata.updated_at = Utc::now();
            metadata.total_tokens_in += message.tokens_in.unwrap_or(0);
            metadata.total_tokens_out += message.tokens_out.unwrap_or(0);
            metadata.total_cost_usd += message.cost_usd.unwrap_or(0.0);

            fs::write(&metadata_path, serde_json::to_string_pretty(&metadata)?).await?;
        }

        Ok(())
    }

    /// Get the memories directory for a scope
    fn memories_dir(&self, scope: &str, project_path: Option<&str>) -> Result<PathBuf, FileStoreError> {
        match scope {
            "global" => Ok(self.base_dir.join("global/memories")),
            "project" => {
                let path = project_path
                    .ok_or_else(|| FileStoreError::Path("Project path required for project scope".into()))?;
                Ok(self.project_dir(path).join("memories"))
            }
            _ => Err(FileStoreError::Path(format!("Unknown scope: {}", scope))),
        }
    }

    /// Get the index file path for memories
    fn memories_index_path(&self, scope: &str, project_path: Option<&str>) -> Result<PathBuf, FileStoreError> {
        Ok(self.memories_dir(scope, project_path)?.join("index.json"))
    }

    /// Load memories index
    async fn load_memories_index(&self, scope: &str, project_path: Option<&str>) -> Result<Vec<ParsedMemoryItem>, FileStoreError> {
        let index_path = self.memories_index_path(scope, project_path)?;

        if !index_path.exists() {
            return Ok(vec![]);
        }

        let content = fs::read_to_string(&index_path).await?;
        let memories: Vec<ParsedMemoryItem> = serde_json::from_str(&content).unwrap_or_default();
        Ok(memories)
    }

    /// Save memories index
    async fn save_memories_index(&self, scope: &str, project_path: Option<&str>, memories: &[ParsedMemoryItem]) -> Result<(), FileStoreError> {
        let index_path = self.memories_index_path(scope, project_path)?;

        // Ensure directory exists
        if let Some(parent) = index_path.parent() {
            fs::create_dir_all(parent).await?;
        }

        fs::write(&index_path, serde_json::to_string_pretty(memories)?).await?;
        Ok(())
    }

    /// Rebuild the markdown file from the index
    async fn rebuild_memories_markdown(&self, scope: &str, memory_type: &str, project_path: Option<&str>) -> Result<(), FileStoreError> {
        let memories = self.load_memories_index(scope, project_path).await?;
        let filtered: Vec<_> = memories.iter().filter(|m| m.memory_type == memory_type).collect();

        let memories_dir = self.memories_dir(scope, project_path)?;
        let filename = match memory_type {
            "fact" => "facts.md",
            "preference" => "preferences.md",
            "instruction" => "instructions.md",
            "context" => "context.md",
            "pattern" => "patterns.md",
            "decision" => "decisions.md",
            _ => "facts.md",
        };
        let file_path = memories_dir.join(filename);

        // Build markdown content
        let title = match memory_type {
            "fact" => "Facts",
            "preference" => "Preferences",
            "instruction" => "Instructions",
            "context" => "Project Context",
            "pattern" => "Code Patterns",
            "decision" => "Architectural Decisions",
            _ => "Memories",
        };

        let mut markdown = format!("# {}\n\n---\n\n", title);

        for memory in filtered {
            markdown.push_str(&format!(
                "### [{}]",
                memory.created_at.format("%Y-%m-%d %H:%M"),
            ));
            if let Some(source) = &memory.source {
                markdown.push_str(&format!(" (from: {})", source));
            }
            markdown.push_str(&format!(" `{}`\n\n", memory.id));
            markdown.push_str(&memory.content);
            markdown.push_str("\n\n");
        }

        fs::write(&file_path, markdown).await?;
        Ok(())
    }

    /// Append a memory entry to a memory file
    pub async fn append_memory(
        &self,
        scope: &str,
        memory_type: &str,
        project_path: Option<&str>,
        entry: &MemoryEntry,
    ) -> Result<(), FileStoreError> {
        // Ensure directories exist
        let memories_dir = self.memories_dir(scope, project_path)?;
        fs::create_dir_all(&memories_dir).await?;

        // Load existing index
        let mut memories = self.load_memories_index(scope, project_path).await?;

        // Add new memory
        let parsed = ParsedMemoryItem {
            id: entry.id.clone(),
            memory_type: memory_type.to_string(),
            scope: scope.to_string(),
            content: entry.content.clone(),
            source: entry.source.clone(),
            created_at: entry.timestamp,
            project_path: project_path.map(String::from),
        };
        memories.insert(0, parsed);

        // Save index
        self.save_memories_index(scope, project_path, &memories).await?;

        // Rebuild markdown file
        self.rebuild_memories_markdown(scope, memory_type, project_path).await?;

        Ok(())
    }

    /// Get all memories for a scope
    pub async fn get_memories(
        &self,
        scope: &str,
        project_path: Option<&str>,
    ) -> Result<Vec<ParsedMemoryItem>, FileStoreError> {
        self.load_memories_index(scope, project_path).await
    }

    /// Delete a memory by ID
    pub async fn delete_memory(
        &self,
        scope: &str,
        memory_id: &str,
        project_path: Option<&str>,
    ) -> Result<(), FileStoreError> {
        // Load existing index
        let mut memories = self.load_memories_index(scope, project_path).await?;

        // Find the memory to get its type
        let memory_type = memories
            .iter()
            .find(|m| m.id == memory_id)
            .map(|m| m.memory_type.clone());

        // Remove the memory
        memories.retain(|m| m.id != memory_id);

        // Save index
        self.save_memories_index(scope, project_path, &memories).await?;

        // Rebuild markdown file if we found the memory
        if let Some(mt) = memory_type {
            self.rebuild_memories_markdown(scope, &mt, project_path).await?;
        }

        Ok(())
    }

    /// Search files using grep
    pub async fn search(
        &self,
        pattern: &str,
        scope: SearchScope,
        file_type: FileType,
        context_lines: usize,
        max_results: usize,
    ) -> Result<Vec<SearchResult>, FileStoreError> {
        use std::process::Stdio;
        use tokio::process::Command;

        let search_path = match &scope {
            SearchScope::All => self.base_dir.clone(),
            SearchScope::Global => self.base_dir.join("global"),
            SearchScope::Project { path } => self.project_dir(path),
            SearchScope::Conversation { project_path, conversation_id } => {
                self.project_dir(project_path)
                    .join("conversations")
                    .join(conversation_id)
            }
        };

        if !search_path.exists() {
            return Ok(vec![]);
        }

        // Build grep command
        // Use ripgrep if available, fallback to grep
        let (cmd, args) = if which::which("rg").is_ok() {
            let mut args = vec![
                "--json".to_string(),
                "-i".to_string(), // case insensitive
                "-C".to_string(), context_lines.to_string(),
                "-m".to_string(), max_results.to_string(),
            ];

            // File type filter
            match file_type {
                FileType::Conversations => {
                    args.push("-g".to_string());
                    args.push("**/messages.md".to_string());
                }
                FileType::Memories => {
                    args.push("-g".to_string());
                    args.push("**/memories/*.md".to_string());
                }
                FileType::All => {}
            }

            args.push(pattern.to_string());
            args.push(search_path.to_string_lossy().to_string());

            ("rg", args)
        } else {
            // Fallback to grep
            let mut args = vec![
                "-r".to_string(),
                "-n".to_string(),
                "-i".to_string(),
                format!("-C{}", context_lines),
            ];

            args.push(pattern.to_string());
            args.push(search_path.to_string_lossy().to_string());

            ("grep", args)
        };

        let output = Command::new(cmd)
            .args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .output()
            .await?;

        let stdout = String::from_utf8_lossy(&output.stdout);

        // Parse results
        let mut results = Vec::new();

        if cmd == "rg" {
            // Parse ripgrep JSON output
            for line in stdout.lines() {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(line) {
                    if json.get("type").and_then(|t| t.as_str()) == Some("match") {
                        if let Some(data) = json.get("data") {
                            let file_path = data.get("path")
                                .and_then(|p| p.get("text"))
                                .and_then(|t| t.as_str())
                                .unwrap_or("");
                            let line_number = data.get("line_number")
                                .and_then(|n| n.as_u64())
                                .unwrap_or(0) as usize;
                            let line_content = data.get("lines")
                                .and_then(|l| l.get("text"))
                                .and_then(|t| t.as_str())
                                .unwrap_or("")
                                .trim()
                                .to_string();

                            // Extract project path and conversation ID from file path
                            let (project_path, conversation_id, memory_type) =
                                self.parse_file_path(file_path);

                            results.push(SearchResult {
                                file_path: file_path.to_string(),
                                line_number,
                                line_content,
                                before_context: vec![],
                                after_context: vec![],
                                project_path,
                                conversation_id,
                                memory_type,
                            });

                            if results.len() >= max_results {
                                break;
                            }
                        }
                    }
                }
            }
        } else {
            // Parse standard grep output
            for line in stdout.lines() {
                if let Some((file_info, content)) = line.split_once(':') {
                    if let Some((file_path, line_num)) = file_info.rsplit_once(':') {
                        let line_number = line_num.parse().unwrap_or(0);
                        let (project_path, conversation_id, memory_type) =
                            self.parse_file_path(file_path);

                        results.push(SearchResult {
                            file_path: file_path.to_string(),
                            line_number,
                            line_content: content.trim().to_string(),
                            before_context: vec![],
                            after_context: vec![],
                            project_path,
                            conversation_id,
                            memory_type,
                        });

                        if results.len() >= max_results {
                            break;
                        }
                    }
                }
            }
        }

        Ok(results)
    }

    /// Parse file path to extract project/conversation/memory info
    fn parse_file_path(&self, file_path: &str) -> (Option<String>, Option<String>, Option<String>) {
        let path = PathBuf::from(file_path);
        let base = self.base_dir.to_string_lossy();
        let relative = file_path.strip_prefix(&*base).unwrap_or(file_path);

        // Check if it's a project path
        if relative.starts_with("/projects/") || relative.starts_with("projects/") {
            let parts: Vec<&str> = relative.split('/').collect();

            // Look up project path from project.json
            if parts.len() >= 2 {
                let project_hash = parts[1];
                let project_dir = self.base_dir.join("projects").join(project_hash);
                let project_json = project_dir.join("project.json");

                // Try to read project path (sync read for simplicity in parsing)
                let project_path = std::fs::read_to_string(&project_json)
                    .ok()
                    .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
                    .and_then(|json| json.get("path").and_then(|p| p.as_str()).map(String::from));

                // Check for conversation
                if parts.len() >= 4 && parts[2] == "conversations" {
                    let conversation_id = Some(parts[3].to_string());
                    return (project_path, conversation_id, None);
                }

                // Check for memory
                if parts.len() >= 4 && parts[2] == "memories" {
                    let memory_type = Some(parts[3].trim_end_matches(".md").to_string());
                    return (project_path, None, memory_type);
                }

                return (project_path, None, None);
            }
        }

        // Check if it's a global path
        if relative.starts_with("/global/") || relative.starts_with("global/") {
            if relative.contains("memories/") {
                let filename = path.file_stem()
                    .and_then(|s| s.to_str())
                    .map(String::from);
                return (None, None, filename);
            }
        }

        (None, None, None)
    }

    /// Get all projects with their paths
    pub async fn get_projects(&self) -> Result<Vec<(String, String)>, FileStoreError> {
        let projects_dir = self.base_dir.join("projects");
        let mut projects = Vec::new();

        if !projects_dir.exists() {
            return Ok(projects);
        }

        let mut entries = fs::read_dir(&projects_dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            let project_json = entry.path().join("project.json");
            if project_json.exists() {
                let content = fs::read_to_string(&project_json).await?;
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                    if let (Some(path), Some(name)) = (
                        json.get("path").and_then(|p| p.as_str()),
                        json.get("name").and_then(|n| n.as_str()),
                    ) {
                        projects.push((path.to_string(), name.to_string()));
                    }
                }
            }
        }

        Ok(projects)
    }

    /// Get conversations for a project
    pub async fn get_conversations(
        &self,
        project_path: &str,
    ) -> Result<Vec<ConversationMetadata>, FileStoreError> {
        let conv_dir = self.project_dir(project_path).join("conversations");
        let mut conversations = Vec::new();

        if !conv_dir.exists() {
            return Ok(conversations);
        }

        let mut entries = fs::read_dir(&conv_dir).await?;
        while let Some(entry) = entries.next_entry().await? {
            if entry.file_type().await?.is_dir() {
                let metadata_path = entry.path().join("metadata.json");
                if metadata_path.exists() {
                    let content = fs::read_to_string(&metadata_path).await?;
                    if let Ok(metadata) = serde_json::from_str::<ConversationMetadata>(&content) {
                        conversations.push(metadata);
                    }
                }
            }
        }

        // Sort by updated_at descending
        conversations.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));

        Ok(conversations)
    }

    /// Read a conversation's messages.md file
    pub async fn read_conversation(
        &self,
        project_path: &str,
        conversation_id: &str,
    ) -> Result<String, FileStoreError> {
        let messages_path = self.project_dir(project_path)
            .join("conversations")
            .join(conversation_id)
            .join("messages.md");

        if !messages_path.exists() {
            return Err(FileStoreError::NotFound(format!(
                "Conversation not found: {}",
                conversation_id
            )));
        }

        Ok(fs::read_to_string(&messages_path).await?)
    }

    /// Read a memory file
    pub async fn read_memory(
        &self,
        scope: &str,
        memory_type: &str,
        project_path: Option<&str>,
    ) -> Result<String, FileStoreError> {
        let file_path = match scope {
            "global" => {
                let filename = format!("{}.md", memory_type);
                self.base_dir.join("global/memories").join(filename)
            }
            "project" => {
                let project_path = project_path
                    .ok_or_else(|| FileStoreError::Path("Project path required".into()))?;
                let filename = format!("{}.md", memory_type);
                self.project_dir(project_path).join("memories").join(filename)
            }
            _ => return Err(FileStoreError::Path(format!("Unknown scope: {}", scope))),
        };

        if !file_path.exists() {
            return Err(FileStoreError::NotFound(format!(
                "Memory file not found: {:?}",
                file_path
            )));
        }

        Ok(fs::read_to_string(&file_path).await?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[tokio::test]
    async fn test_init() {
        let temp_dir = TempDir::new().unwrap();
        let store = FileStore::new(temp_dir.path().to_path_buf());

        store.init().await.unwrap();

        assert!(temp_dir.path().join("global/memories/facts.md").exists());
        assert!(temp_dir.path().join("global/memories/preferences.md").exists());
        assert!(temp_dir.path().join("global/memories/instructions.md").exists());
        assert!(temp_dir.path().join("projects").exists());
    }

    #[tokio::test]
    async fn test_project_hash() {
        let hash = FileStore::project_hash("/Users/julian/projects/myapp");
        assert_eq!(hash.len(), 12);

        // Same path should give same hash
        let hash2 = FileStore::project_hash("/Users/julian/projects/myapp");
        assert_eq!(hash, hash2);

        // Different path should give different hash
        let hash3 = FileStore::project_hash("/Users/julian/projects/other");
        assert_ne!(hash, hash3);
    }
}
