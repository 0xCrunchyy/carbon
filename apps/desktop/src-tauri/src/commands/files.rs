use glob::glob;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use walkdir::WalkDir;

#[derive(Debug, Serialize, Deserialize)]
pub struct FileInfo {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub size: Option<u64>,
    pub modified: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileContent {
    pub path: String,
    pub content: String,
    pub language: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchResult {
    pub path: String,
    pub line_number: u32,
    pub line_content: String,
    pub match_start: u32,
    pub match_end: u32,
}

/// Read file contents
#[tauri::command]
pub async fn read_file(path: String) -> Result<FileContent, String> {
    tracing::info!("Reading file: {}", path);

    let file_path = PathBuf::from(&path);

    if !file_path.exists() {
        return Err(format!("File not found: {}", path));
    }

    let content = tokio::fs::read_to_string(&file_path)
        .await
        .map_err(|e| format!("Failed to read file: {}", e))?;

    // Detect language from extension
    let language = file_path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| match ext {
            "rs" => "rust",
            "ts" | "tsx" => "typescript",
            "js" | "jsx" => "javascript",
            "py" => "python",
            "go" => "go",
            "java" => "java",
            "c" | "h" => "c",
            "cpp" | "hpp" | "cc" => "cpp",
            "rb" => "ruby",
            "php" => "php",
            "swift" => "swift",
            "kt" => "kotlin",
            "json" => "json",
            "yaml" | "yml" => "yaml",
            "toml" => "toml",
            "md" => "markdown",
            "html" => "html",
            "css" => "css",
            "scss" | "sass" => "scss",
            "sql" => "sql",
            "sh" | "bash" => "bash",
            _ => ext,
        })
        .map(String::from);

    Ok(FileContent {
        path,
        content,
        language,
    })
}

/// Write file contents
#[tauri::command]
pub async fn write_file(path: String, content: String) -> Result<(), String> {
    tracing::info!("Writing file: {}", path);

    let file_path = PathBuf::from(&path);

    // Create parent directories if needed
    if let Some(parent) = file_path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create directories: {}", e))?;
    }

    tokio::fs::write(&file_path, content)
        .await
        .map_err(|e| format!("Failed to write file: {}", e))?;

    Ok(())
}

/// List directory contents
#[tauri::command]
pub async fn list_directory(path: String) -> Result<Vec<FileInfo>, String> {
    let dir_path = PathBuf::from(&path);

    if !dir_path.is_dir() {
        return Err(format!("Not a directory: {}", path));
    }

    // Use blocking task for faster directory reading
    let entries = tokio::task::spawn_blocking(move || {
        let mut entries = Vec::new();

        if let Ok(read_dir) = std::fs::read_dir(&dir_path) {
            for entry in read_dir.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();

                if let Ok(metadata) = entry.metadata() {
                    entries.push(FileInfo {
                        path: entry.path().to_string_lossy().to_string(),
                        name,
                        is_dir: metadata.is_dir(),
                        size: if metadata.is_file() {
                            Some(metadata.len())
                        } else {
                            None
                        },
                        modified: None, // Skip modified time for speed
                    });
                }
            }
        }

        // Sort: directories first, then by name
        entries.sort_by(|a, b| {
            match (a.is_dir, b.is_dir) {
                (true, false) => std::cmp::Ordering::Less,
                (false, true) => std::cmp::Ordering::Greater,
                _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
            }
        });

        entries
    })
    .await
    .map_err(|e| format!("Failed to list directory: {}", e))?;

    Ok(entries)
}

/// Search files using glob pattern and optional content search
#[tauri::command]
pub async fn search_files(
    path: String,
    pattern: String,
    content_pattern: Option<String>,
) -> Result<Vec<SearchResult>, String> {
    tracing::info!("Searching files in {} with pattern: {}", path, pattern);

    let base_path = PathBuf::from(&path);
    if !base_path.exists() {
        return Err(format!("Path not found: {}", path));
    }

    let content_regex = content_pattern
        .as_ref()
        .map(|p| Regex::new(p))
        .transpose()
        .map_err(|e| format!("Invalid regex pattern: {}", e))?;

    // Use blocking task for file system operations
    let results = tokio::task::spawn_blocking(move || {
        let mut results = Vec::new();
        let full_pattern = base_path.join(&pattern).to_string_lossy().to_string();

        // Use glob to find matching files
        let entries = glob(&full_pattern).map_err(|e| format!("Invalid glob pattern: {}", e))?;

        for entry in entries.flatten() {
            // Skip directories
            if entry.is_dir() {
                continue;
            }

            let file_path = entry.to_string_lossy().to_string();

            // If content pattern specified, search within file
            if let Some(ref regex) = content_regex {
                if let Ok(content) = std::fs::read_to_string(&entry) {
                    for (line_num, line) in content.lines().enumerate() {
                        if let Some(mat) = regex.find(line) {
                            results.push(SearchResult {
                                path: file_path.clone(),
                                line_number: (line_num + 1) as u32,
                                line_content: line.to_string(),
                                match_start: mat.start() as u32,
                                match_end: mat.end() as u32,
                            });

                            // Limit results per file
                            if results.len() >= 1000 {
                                break;
                            }
                        }
                    }
                }
            } else {
                // No content pattern - just return file matches
                results.push(SearchResult {
                    path: file_path,
                    line_number: 0,
                    line_content: String::new(),
                    match_start: 0,
                    match_end: 0,
                });
            }

            // Limit total results
            if results.len() >= 1000 {
                break;
            }
        }

        Ok::<Vec<SearchResult>, String>(results)
    })
    .await
    .map_err(|e| format!("Search failed: {}", e))??;

    Ok(results)
}

/// Search file contents recursively (grep-like)
#[tauri::command]
pub async fn grep_files(
    path: String,
    pattern: String,
    file_pattern: Option<String>,
    max_results: Option<usize>,
) -> Result<Vec<SearchResult>, String> {
    tracing::info!("Grep searching in {} for: {}", path, pattern);

    let base_path = PathBuf::from(&path);
    if !base_path.exists() {
        return Err(format!("Path not found: {}", path));
    }

    let regex = Regex::new(&pattern).map_err(|e| format!("Invalid regex pattern: {}", e))?;
    let file_regex = file_pattern
        .as_ref()
        .map(|p| Regex::new(p))
        .transpose()
        .map_err(|e| format!("Invalid file pattern: {}", e))?;

    let max = max_results.unwrap_or(500);

    let results = tokio::task::spawn_blocking(move || {
        let mut results = Vec::new();

        for entry in WalkDir::new(&base_path)
            .follow_links(true)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();

            // Skip directories and non-text files
            if path.is_dir() {
                continue;
            }

            // Skip hidden files and common non-text directories
            let path_str = path.to_string_lossy();
            if path_str.contains("/node_modules/")
                || path_str.contains("/.git/")
                || path_str.contains("/target/")
                || path_str.contains("/.next/")
            {
                continue;
            }

            // Apply file pattern filter if provided
            if let Some(ref file_re) = file_regex {
                let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if !file_re.is_match(file_name) {
                    continue;
                }
            }

            // Try to read as text
            if let Ok(content) = std::fs::read_to_string(path) {
                for (line_num, line) in content.lines().enumerate() {
                    if let Some(mat) = regex.find(line) {
                        results.push(SearchResult {
                            path: path.to_string_lossy().to_string(),
                            line_number: (line_num + 1) as u32,
                            line_content: line.to_string(),
                            match_start: mat.start() as u32,
                            match_end: mat.end() as u32,
                        });

                        if results.len() >= max {
                            return results;
                        }
                    }
                }
            }
        }

        results
    })
    .await
    .map_err(|e| format!("Search failed: {}", e))?;

    Ok(results)
}
