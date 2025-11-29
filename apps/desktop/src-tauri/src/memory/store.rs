use super::{Conversation, DatabaseError, Memory, Message, Project, LOCAL_USER_ID};
use sqlx::SqlitePool;

/// Memory store operations
#[derive(Clone)]
pub struct MemoryStore {
    pool: SqlitePool,
}

impl MemoryStore {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    // === Conversation Operations ===

    pub async fn create_conversation(
        &self,
        conversation: &Conversation,
    ) -> Result<(), DatabaseError> {
        sqlx::query(
            r#"
            INSERT INTO conversations (id, user_id, project_id, title, created_at, updated_at)
            VALUES (?, ?, ?, ?, datetime('now'), datetime('now'))
            "#,
        )
        .bind(&conversation.id)
        .bind(LOCAL_USER_ID)
        .bind(&conversation.project_id)
        .bind(&conversation.title)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn get_conversations(
        &self,
        project_id: Option<&str>,
    ) -> Result<Vec<Conversation>, DatabaseError> {
        let rows = if let Some(pid) = project_id {
            sqlx::query_as::<_, Conversation>(
                r#"
                SELECT id, user_id, project_id, title, summary, archived, pinned,
                       message_count, total_tokens_in, total_tokens_out, total_cost_usd,
                       created_at, updated_at
                FROM conversations
                WHERE user_id = ? AND project_id = ? AND archived = 0
                ORDER BY updated_at DESC
                "#,
            )
            .bind(LOCAL_USER_ID)
            .bind(pid)
            .fetch_all(&self.pool)
            .await
        } else {
            sqlx::query_as::<_, Conversation>(
                r#"
                SELECT id, user_id, project_id, title, summary, archived, pinned,
                       message_count, total_tokens_in, total_tokens_out, total_cost_usd,
                       created_at, updated_at
                FROM conversations
                WHERE user_id = ? AND archived = 0
                ORDER BY updated_at DESC
                "#,
            )
            .bind(LOCAL_USER_ID)
            .fetch_all(&self.pool)
            .await
        }
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(rows)
    }

    pub async fn delete_conversation(&self, id: &str) -> Result<(), DatabaseError> {
        sqlx::query("DELETE FROM conversations WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn update_conversation_stats(&self, conversation_id: &str) -> Result<(), DatabaseError> {
        sqlx::query(
            r#"
            UPDATE conversations SET
                message_count = (SELECT COUNT(*) FROM messages WHERE conversation_id = ?),
                total_tokens_in = COALESCE((SELECT SUM(tokens_in) FROM messages WHERE conversation_id = ?), 0),
                total_tokens_out = COALESCE((SELECT SUM(tokens_out) FROM messages WHERE conversation_id = ?), 0),
                total_cost_usd = COALESCE((SELECT SUM(cost_usd) FROM messages WHERE conversation_id = ?), 0),
                updated_at = datetime('now')
            WHERE id = ?
            "#,
        )
        .bind(conversation_id)
        .bind(conversation_id)
        .bind(conversation_id)
        .bind(conversation_id)
        .bind(conversation_id)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    // === Message Operations ===

    pub async fn add_message(&self, message: &Message) -> Result<(), DatabaseError> {
        // Get next sequence number
        let next_seq: i32 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(sequence_number), -1) + 1 FROM messages WHERE conversation_id = ?"
        )
        .bind(&message.conversation_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        sqlx::query(
            r#"
            INSERT INTO messages (
                id, conversation_id, role, content, thinking,
                model_provider, model_name, tokens_in, tokens_out, cost_usd,
                sequence_number, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            "#,
        )
        .bind(&message.id)
        .bind(&message.conversation_id)
        .bind(&message.role)
        .bind(&message.content)
        .bind(&message.thinking)
        .bind(&message.model_provider)
        .bind(&message.model_name)
        .bind(message.tokens_in)
        .bind(message.tokens_out)
        .bind(message.cost_usd)
        .bind(next_seq)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        // Update conversation stats
        self.update_conversation_stats(&message.conversation_id).await?;

        Ok(())
    }

    pub async fn get_messages(&self, conversation_id: &str) -> Result<Vec<Message>, DatabaseError> {
        let messages = sqlx::query_as::<_, Message>(
            r#"
            SELECT id, conversation_id, role, content, thinking,
                   model_provider, model_name, tokens_in, tokens_out, cost_usd,
                   latency_ms, parent_id, sequence_number, created_at
            FROM messages
            WHERE conversation_id = ?
            ORDER BY sequence_number ASC
            "#,
        )
        .bind(conversation_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(messages)
    }

    pub async fn update_message(
        &self,
        id: &str,
        content: Option<&str>,
        tokens_in: Option<i32>,
        tokens_out: Option<i32>,
        cost_usd: Option<f64>,
    ) -> Result<(), DatabaseError> {
        let mut query = String::from("UPDATE messages SET ");
        let mut updates = Vec::new();

        if content.is_some() {
            updates.push("content = ?");
        }
        if tokens_in.is_some() {
            updates.push("tokens_in = ?");
        }
        if tokens_out.is_some() {
            updates.push("tokens_out = ?");
        }
        if cost_usd.is_some() {
            updates.push("cost_usd = ?");
        }

        if updates.is_empty() {
            return Ok(());
        }

        query.push_str(&updates.join(", "));
        query.push_str(" WHERE id = ?");

        let mut q = sqlx::query(&query);

        if let Some(c) = content {
            q = q.bind(c);
        }
        if let Some(t) = tokens_in {
            q = q.bind(t);
        }
        if let Some(t) = tokens_out {
            q = q.bind(t);
        }
        if let Some(c) = cost_usd {
            q = q.bind(c);
        }
        q = q.bind(id);

        q.execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    // === Memory Operations ===

    pub async fn store_memory(&self, memory: &Memory) -> Result<(), DatabaseError> {
        sqlx::query(
            r#"
            INSERT INTO memories (
                id, user_id, project_id, conversation_id, memory_type, scope,
                content, summary, embedding, importance, confidence,
                created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
            "#,
        )
        .bind(&memory.id)
        .bind(LOCAL_USER_ID)
        .bind(&memory.project_id)
        .bind(&memory.conversation_id)
        .bind(&memory.memory_type)
        .bind(&memory.scope)
        .bind(&memory.content)
        .bind(&memory.summary)
        .bind(&memory.embedding)
        .bind(memory.importance)
        .bind(memory.confidence)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn get_memories(&self, scope: &str) -> Result<Vec<Memory>, DatabaseError> {
        let memories = sqlx::query_as::<_, Memory>(
            r#"
            SELECT id, user_id, project_id, conversation_id, memory_type, scope,
                   content, summary, embedding, importance, confidence,
                   access_count, last_accessed_at, source_message_id, expires_at,
                   created_at, updated_at
            FROM memories
            WHERE user_id = ? AND scope = ?
            ORDER BY importance DESC, created_at DESC
            "#,
        )
        .bind(LOCAL_USER_ID)
        .bind(scope)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(memories)
    }

    pub async fn get_memories_for_context(
        &self,
        project_id: Option<&str>,
        conversation_id: Option<&str>,
    ) -> Result<Vec<Memory>, DatabaseError> {
        let memories = sqlx::query_as::<_, Memory>(
            r#"
            SELECT id, user_id, project_id, conversation_id, memory_type, scope,
                   content, summary, embedding, importance, confidence,
                   access_count, last_accessed_at, source_message_id, expires_at,
                   created_at, updated_at
            FROM memories
            WHERE user_id = ?
              AND (scope = 'global'
                   OR (scope = 'project' AND project_id = ?)
                   OR (scope = 'conversation' AND conversation_id = ?))
              AND (expires_at IS NULL OR expires_at > datetime('now'))
            ORDER BY importance DESC, created_at DESC
            "#,
        )
        .bind(LOCAL_USER_ID)
        .bind(project_id)
        .bind(conversation_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(memories)
    }

    pub async fn delete_memory(&self, id: &str) -> Result<(), DatabaseError> {
        sqlx::query("DELETE FROM memories WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn update_memory_access(&self, id: &str) -> Result<(), DatabaseError> {
        sqlx::query(
            "UPDATE memories SET last_accessed_at = datetime('now'), access_count = access_count + 1 WHERE id = ?",
        )
        .bind(id)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn get_memory_count(&self) -> Result<i32, DatabaseError> {
        let count: i32 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM memories WHERE user_id = ?"
        )
        .bind(LOCAL_USER_ID)
        .fetch_one(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(count)
    }

    // === Project Operations ===

    pub async fn upsert_project(&self, project: &Project) -> Result<(), DatabaseError> {
        sqlx::query(
            r#"
            INSERT INTO projects (id, user_id, path, name, summary, tech_stack, settings, last_opened_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), datetime('now'))
            ON CONFLICT(user_id, path) DO UPDATE SET
                name = excluded.name,
                summary = excluded.summary,
                tech_stack = excluded.tech_stack,
                settings = excluded.settings,
                last_opened_at = datetime('now'),
                updated_at = datetime('now')
            "#,
        )
        .bind(&project.id)
        .bind(LOCAL_USER_ID)
        .bind(&project.path)
        .bind(&project.name)
        .bind(&project.summary)
        .bind(&project.tech_stack)
        .bind(&project.settings)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }

    pub async fn get_projects(&self) -> Result<Vec<Project>, DatabaseError> {
        let projects = sqlx::query_as::<_, Project>(
            r#"
            SELECT id, user_id, path, name, summary, tech_stack, file_count, total_lines,
                   settings, last_opened_at, created_at, updated_at
            FROM projects
            WHERE user_id = ?
            ORDER BY last_opened_at DESC
            "#,
        )
        .bind(LOCAL_USER_ID)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(projects)
    }

    pub async fn touch_project(&self, id: &str) -> Result<(), DatabaseError> {
        sqlx::query(
            "UPDATE projects SET last_opened_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
        )
        .bind(id)
        .execute(&self.pool)
        .await
        .map_err(|e| DatabaseError::QueryError(e.to_string()))?;

        Ok(())
    }
}
