use keyring::Entry;

const APP_NAME: &str = "carbon";

/// Store a value securely in the system keychain
pub fn store_secure(key: &str, value: &str) -> Result<(), KeychainError> {
    let entry = Entry::new(APP_NAME, key)
        .map_err(|e| KeychainError::AccessError(e.to_string()))?;

    entry
        .set_password(value)
        .map_err(|e| KeychainError::StoreError(e.to_string()))?;

    Ok(())
}

/// Retrieve a value from the system keychain
pub fn get_secure(key: &str) -> Result<Option<String>, KeychainError> {
    let entry = Entry::new(APP_NAME, key)
        .map_err(|e| KeychainError::AccessError(e.to_string()))?;

    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(KeychainError::RetrieveError(e.to_string())),
    }
}

/// Delete a value from the system keychain
pub fn delete_secure(key: &str) -> Result<(), KeychainError> {
    let entry = Entry::new(APP_NAME, key)
        .map_err(|e| KeychainError::AccessError(e.to_string()))?;

    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()), // Already deleted
        Err(e) => Err(KeychainError::DeleteError(e.to_string())),
    }
}

#[derive(Debug, thiserror::Error)]
pub enum KeychainError {
    #[error("Failed to access keychain: {0}")]
    AccessError(String),

    #[error("Failed to store value: {0}")]
    StoreError(String),

    #[error("Failed to retrieve value: {0}")]
    RetrieveError(String),

    #[error("Failed to delete value: {0}")]
    DeleteError(String),
}
