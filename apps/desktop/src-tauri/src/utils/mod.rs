pub mod keychain;

/// Generate a unique ID
pub fn generate_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

/// Get current timestamp in RFC3339 format
pub fn now_rfc3339() -> String {
    chrono::Utc::now().to_rfc3339()
}
