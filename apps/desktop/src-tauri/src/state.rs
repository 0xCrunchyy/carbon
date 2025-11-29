use crate::agent::GlobalAgentState;
use crate::memory::file_store::FileStore;
use crate::memory::store::MemoryStore;
use sqlx::SqlitePool;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Global application state managed by Tauri
pub struct AppState {
    /// Database connection pool
    pub db_pool: RwLock<Option<SqlitePool>>,
    /// Memory store for database operations
    pub memory_store: RwLock<Option<MemoryStore>>,
    /// File-based memory store for grep-searchable content
    pub file_store: RwLock<Option<Arc<FileStore>>>,
    /// Agent state
    pub agent: GlobalAgentState,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            db_pool: RwLock::new(None),
            memory_store: RwLock::new(None),
            file_store: RwLock::new(None),
            agent: GlobalAgentState::new(),
        }
    }

    /// Initialize the database pool
    pub async fn set_db_pool(&self, pool: SqlitePool) {
        let store = MemoryStore::new(pool.clone());
        let mut db = self.db_pool.write().await;
        *db = Some(pool);
        let mut ms = self.memory_store.write().await;
        *ms = Some(store);
    }

    /// Initialize the file store
    pub async fn init_file_store(&self) -> Result<(), crate::memory::file_store::FileStoreError> {
        let file_store = FileStore::default_location()?;
        file_store.init().await?;
        let mut fs = self.file_store.write().await;
        *fs = Some(Arc::new(file_store));
        Ok(())
    }

    /// Get the memory store
    pub async fn get_memory_store(&self) -> Option<MemoryStore> {
        self.memory_store.read().await.clone()
    }

    /// Get the file store
    pub async fn get_file_store(&self) -> Option<Arc<FileStore>> {
        self.file_store.read().await.clone()
    }

    /// Get the database pool
    pub async fn get_db_pool(&self) -> Option<SqlitePool> {
        self.db_pool.read().await.clone()
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}
