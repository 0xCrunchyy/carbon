use super::{Tool, ToolDefinition, ToolError, ToolResult};
use async_trait::async_trait;
use glob::glob as glob_match;
use regex::{Regex, RegexBuilder};
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

pub struct GrepTool;

impl GrepTool {
    pub fn new() -> Self {
        Self
    }
}

#[derive(Debug)]
struct Match {
    file: String,
    line_number: usize,
    line_content: String,
    context_before: Vec<String>,
    context_after: Vec<String>,
}

#[async_trait]
impl Tool for GrepTool {
    fn definition(&self) -> ToolDefinition {
        ToolDefinition {
            name: "grep".to_string(),
            description: "Search for a regex pattern in files. Returns matching lines with context.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": {
                    "pattern": {
                        "type": "string",
                        "description": "The regex pattern to search for"
                    },
                    "path": {
                        "type": "string",
                        "description": "The file or directory to search in. Defaults to current directory."
                    },
                    "glob": {
                        "type": "string",
                        "description": "Glob pattern to filter files (e.g., '*.ts', '**/*.rs')"
                    },
                    "case_insensitive": {
                        "type": "boolean",
                        "description": "Whether to ignore case. Defaults to false."
                    },
                    "context_lines": {
                        "type": "integer",
                        "description": "Number of context lines to show before and after matches. Defaults to 0."
                    },
                    "limit": {
                        "type": "integer",
                        "description": "Maximum number of matches to return. Defaults to 100."
                    }
                },
                "required": ["pattern"]
            }),
        }
    }

    async fn execute(&self, args: Value) -> Result<ToolResult, ToolError> {
        let pattern = args["pattern"]
            .as_str()
            .ok_or_else(|| ToolError::InvalidArguments("pattern is required".to_string()))?;

        let path = args["path"].as_str().unwrap_or(".");
        let glob_pattern = args["glob"].as_str();
        let case_insensitive = args["case_insensitive"].as_bool().unwrap_or(false);
        let context_lines = args["context_lines"].as_u64().unwrap_or(0) as usize;
        let limit = args["limit"].as_u64().unwrap_or(100) as usize;

        // Build regex
        let regex = RegexBuilder::new(pattern)
            .case_insensitive(case_insensitive)
            .build()
            .map_err(|e| ToolError::InvalidArguments(format!("Invalid regex pattern: {}", e)))?;

        let search_path = Path::new(path);
        let mut matches: Vec<Match> = Vec::new();
        let mut files_searched = 0;
        let mut truncated = false;

        // Collect files to search
        let files_to_search: Vec<_> = if search_path.is_file() {
            vec![search_path.to_path_buf()]
        } else {
            WalkDir::new(search_path)
                .follow_links(false)
                .into_iter()
                .filter_entry(|e| {
                    // Skip hidden directories and common ignore patterns
                    let name = e.file_name().to_string_lossy();
                    !name.starts_with('.')
                        && name != "node_modules"
                        && name != "target"
                        && name != "dist"
                        && name != "build"
                        && name != "__pycache__"
                })
                .filter_map(|e| e.ok())
                .filter(|e| e.file_type().is_file())
                .filter(|e| {
                    // Apply glob filter if specified
                    if let Some(glob_pat) = glob_pattern {
                        let file_name = e.file_name().to_string_lossy();
                        glob_match(glob_pat)
                            .ok()
                            .map(|mut patterns| {
                                patterns.any(|p| {
                                    p.ok()
                                        .map(|p| p.file_name().map(|n| n.to_string_lossy() == file_name).unwrap_or(false))
                                        .unwrap_or(false)
                                })
                            })
                            .unwrap_or(false)
                            || file_name.ends_with(glob_pat.trim_start_matches('*').trim_start_matches('.'))
                    } else {
                        true
                    }
                })
                .map(|e| e.path().to_path_buf())
                .collect()
        };

        // Search each file
        for file_path in files_to_search {
            if matches.len() >= limit {
                truncated = true;
                break;
            }

            // Skip binary files
            if is_binary_file(&file_path) {
                continue;
            }

            files_searched += 1;

            match fs::read_to_string(&file_path) {
                Ok(content) => {
                    let lines: Vec<&str> = content.lines().collect();

                    for (line_idx, line) in lines.iter().enumerate() {
                        if matches.len() >= limit {
                            truncated = true;
                            break;
                        }

                        if regex.is_match(line) {
                            // Collect context lines
                            let context_before: Vec<String> = lines
                                .iter()
                                .skip(line_idx.saturating_sub(context_lines))
                                .take(context_lines.min(line_idx))
                                .map(|s| s.to_string())
                                .collect();

                            let context_after: Vec<String> = lines
                                .iter()
                                .skip(line_idx + 1)
                                .take(context_lines)
                                .map(|s| s.to_string())
                                .collect();

                            matches.push(Match {
                                file: file_path.to_string_lossy().to_string(),
                                line_number: line_idx + 1, // 1-indexed
                                line_content: line.to_string(),
                                context_before,
                                context_after,
                            });
                        }
                    }
                }
                Err(e) => {
                    tracing::debug!("Could not read file {:?}: {}", file_path, e);
                }
            }
        }

        // Convert matches to JSON
        let matches_json: Vec<Value> = matches
            .iter()
            .map(|m| {
                let mut obj = json!({
                    "file": m.file,
                    "line_number": m.line_number,
                    "line": m.line_content
                });

                if !m.context_before.is_empty() {
                    obj["context_before"] = json!(m.context_before);
                }
                if !m.context_after.is_empty() {
                    obj["context_after"] = json!(m.context_after);
                }

                obj
            })
            .collect();

        let count = matches_json.len();

        Ok(ToolResult {
            success: true,
            output: json!({
                "pattern": pattern,
                "path": path,
                "matches": matches_json,
                "count": count,
                "files_searched": files_searched,
                "truncated": truncated,
                "limit": limit
            }),
            error: None,
        })
    }

    fn requires_approval(&self) -> bool {
        false // Searching doesn't need approval
    }

    fn describe_action(&self, args: &Value) -> String {
        let pattern = args["pattern"].as_str().unwrap_or("*");
        let path = args["path"].as_str().unwrap_or(".");
        format!("Search for '{}' in {}", pattern, path)
    }
}

/// Check if a file appears to be binary
fn is_binary_file(path: &Path) -> bool {
    // Check extension first
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        let text_extensions = [
            "txt", "md", "rs", "ts", "tsx", "js", "jsx", "json", "yaml", "yml", "toml", "html",
            "css", "scss", "sass", "less", "py", "rb", "go", "java", "c", "cpp", "h", "hpp",
            "sh", "bash", "zsh", "fish", "sql", "graphql", "xml", "svg", "env", "gitignore",
            "dockerignore", "editorconfig", "prettierrc", "eslintrc", "vue", "svelte",
        ];
        if text_extensions.contains(&ext.to_lowercase().as_str()) {
            return false;
        }
    }

    // Read first few bytes to check for binary content
    if let Ok(bytes) = fs::read(path) {
        let check_len = bytes.len().min(8000);
        let null_bytes = bytes[..check_len].iter().filter(|&&b| b == 0).count();
        // If more than 10% null bytes, probably binary
        return null_bytes > check_len / 10;
    }

    false
}
