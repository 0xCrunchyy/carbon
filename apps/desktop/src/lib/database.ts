/**
 * Database service for frontend using @tauri-apps/plugin-sql
 *
 * Uses the same SQLite database as the Rust backend.
 * Types are imported from @carbon/database schema.
 */
import Database from '@tauri-apps/plugin-sql';

// Types from the shared schema
export interface Conversation {
  id: string;
  user_id: string | null;
  project_id: string | null;
  title: string;
  summary: string | null;
  archived: boolean;
  pinned: boolean;
  message_count: number;
  total_tokens_in: number;
  total_tokens_out: number;
  total_cost_usd: number;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  thinking: string | null;
  model_provider: string | null;
  model_name: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
  parent_id: string | null;
  sequence_number: number;
  created_at: string;
}

export interface Project {
  id: string;
  user_id: string | null;
  path: string;
  name: string;
  summary: string | null;
  tech_stack: string | null;
  file_count: number | null;
  total_lines: number | null;
  settings: string | null;
  last_opened_at: string;
  created_at: string;
  updated_at: string;
}

export interface Memory {
  id: string;
  user_id: string | null;
  project_id: string | null;
  conversation_id: string | null;
  memory_type: string;
  scope: string;
  content: string;
  summary: string | null;
  embedding: string | null;
  importance: number;
  confidence: number;
  access_count: number;
  last_accessed_at: string | null;
  source_message_id: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

// Default local user ID
export const LOCAL_USER_ID = '00000000-0000-0000-0000-000000000000';

// Database singleton
let db: Database | null = null;

/**
 * Get or create database connection
 */
export async function getDatabase(): Promise<Database> {
  if (db) return db;

  // Connect to the same database file the Rust backend uses
  // Path is relative to tauri::path::BaseDirectory::App
  db = await Database.load('sqlite:carbon.db');
  return db;
}

/**
 * Generate a UUID v4
 */
export function generateUUID(): string {
  return crypto.randomUUID();
}

// ============================================================================
// Conversation Operations
// ============================================================================

export async function createConversation(
  conversation: Partial<Conversation> & { id: string; title: string }
): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `INSERT INTO conversations (id, user_id, project_id, title, created_at, updated_at)
     VALUES ($1, $2, $3, $4, datetime('now'), datetime('now'))`,
    [
      conversation.id,
      LOCAL_USER_ID,
      conversation.project_id ?? null,
      conversation.title,
    ]
  );
}

export async function getConversations(projectId?: string | null): Promise<Conversation[]> {
  const database = await getDatabase();

  if (projectId) {
    return await database.select<Conversation[]>(
      `SELECT * FROM conversations
       WHERE user_id = $1 AND project_id = $2 AND archived = 0
       ORDER BY updated_at DESC`,
      [LOCAL_USER_ID, projectId]
    );
  }

  return await database.select<Conversation[]>(
    `SELECT * FROM conversations
     WHERE user_id = $1 AND archived = 0
     ORDER BY updated_at DESC`,
    [LOCAL_USER_ID]
  );
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const database = await getDatabase();
  const results = await database.select<Conversation[]>(
    `SELECT * FROM conversations WHERE id = $1`,
    [id]
  );
  return results[0] ?? null;
}

export async function updateConversation(
  id: string,
  updates: Partial<Pick<Conversation, 'title' | 'summary' | 'archived' | 'pinned'>>
): Promise<void> {
  const database = await getDatabase();
  const setClauses: string[] = ['updated_at = datetime(\'now\')'];
  const params: (string | boolean | null)[] = [];
  let paramIndex = 1;

  if (updates.title !== undefined) {
    setClauses.push(`title = $${paramIndex++}`);
    params.push(updates.title);
  }
  if (updates.summary !== undefined) {
    setClauses.push(`summary = $${paramIndex++}`);
    params.push(updates.summary);
  }
  if (updates.archived !== undefined) {
    setClauses.push(`archived = $${paramIndex++}`);
    params.push(updates.archived);
  }
  if (updates.pinned !== undefined) {
    setClauses.push(`pinned = $${paramIndex++}`);
    params.push(updates.pinned);
  }

  params.push(id);

  await database.execute(
    `UPDATE conversations SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`,
    params
  );
}

export async function deleteConversation(id: string): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `DELETE FROM conversations WHERE id = $1`,
    [id]
  );
}

export async function updateConversationStats(conversationId: string): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `UPDATE conversations SET
       message_count = (SELECT COUNT(*) FROM messages WHERE conversation_id = $1),
       total_tokens_in = COALESCE((SELECT SUM(tokens_in) FROM messages WHERE conversation_id = $1), 0),
       total_tokens_out = COALESCE((SELECT SUM(tokens_out) FROM messages WHERE conversation_id = $1), 0),
       total_cost_usd = COALESCE((SELECT SUM(cost_usd) FROM messages WHERE conversation_id = $1), 0),
       updated_at = datetime('now')
     WHERE id = $1`,
    [conversationId]
  );
}

// ============================================================================
// Message Operations
// ============================================================================

export async function addMessage(
  message: Omit<Message, 'sequence_number' | 'created_at'>
): Promise<void> {
  const database = await getDatabase();

  // Get next sequence number
  const seqResult = await database.select<{ next_seq: number }[]>(
    `SELECT COALESCE(MAX(sequence_number), -1) + 1 as next_seq
     FROM messages WHERE conversation_id = $1`,
    [message.conversation_id]
  );
  const sequenceNumber = seqResult[0]?.next_seq ?? 0;

  await database.execute(
    `INSERT INTO messages (
       id, conversation_id, role, content, thinking,
       model_provider, model_name, tokens_in, tokens_out, cost_usd,
       latency_ms, parent_id, sequence_number, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, datetime('now'))`,
    [
      message.id,
      message.conversation_id,
      message.role,
      message.content,
      message.thinking ?? null,
      message.model_provider ?? null,
      message.model_name ?? null,
      message.tokens_in ?? null,
      message.tokens_out ?? null,
      message.cost_usd ?? null,
      message.latency_ms ?? null,
      message.parent_id ?? null,
      sequenceNumber,
    ]
  );

  // Update conversation stats
  await updateConversationStats(message.conversation_id);
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const database = await getDatabase();
  return await database.select<Message[]>(
    `SELECT * FROM messages
     WHERE conversation_id = $1
     ORDER BY sequence_number ASC`,
    [conversationId]
  );
}

export async function updateMessage(
  id: string,
  updates: Partial<Pick<Message, 'content' | 'thinking' | 'tokens_in' | 'tokens_out' | 'cost_usd' | 'latency_ms'>>
): Promise<void> {
  const database = await getDatabase();
  const setClauses: string[] = [];
  const params: (string | number | null)[] = [];
  let paramIndex = 1;

  if (updates.content !== undefined) {
    setClauses.push(`content = $${paramIndex++}`);
    params.push(updates.content);
  }
  if (updates.thinking !== undefined) {
    setClauses.push(`thinking = $${paramIndex++}`);
    params.push(updates.thinking);
  }
  if (updates.tokens_in !== undefined) {
    setClauses.push(`tokens_in = $${paramIndex++}`);
    params.push(updates.tokens_in);
  }
  if (updates.tokens_out !== undefined) {
    setClauses.push(`tokens_out = $${paramIndex++}`);
    params.push(updates.tokens_out);
  }
  if (updates.cost_usd !== undefined) {
    setClauses.push(`cost_usd = $${paramIndex++}`);
    params.push(updates.cost_usd);
  }
  if (updates.latency_ms !== undefined) {
    setClauses.push(`latency_ms = $${paramIndex++}`);
    params.push(updates.latency_ms);
  }

  if (setClauses.length === 0) return;

  params.push(id);

  await database.execute(
    `UPDATE messages SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`,
    params
  );
}

export async function deleteMessage(id: string): Promise<void> {
  const database = await getDatabase();

  // Get conversation_id first for stats update
  const messages = await database.select<{ conversation_id: string }[]>(
    `SELECT conversation_id FROM messages WHERE id = $1`,
    [id]
  );

  await database.execute(
    `DELETE FROM messages WHERE id = $1`,
    [id]
  );

  // Update conversation stats
  if (messages[0]) {
    await updateConversationStats(messages[0].conversation_id);
  }
}

// ============================================================================
// Project Operations
// ============================================================================

export async function upsertProject(
  project: Omit<Project, 'created_at' | 'updated_at' | 'last_opened_at'>
): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `INSERT INTO projects (id, user_id, path, name, summary, tech_stack, settings, last_opened_at, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, datetime('now'), datetime('now'), datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       summary = excluded.summary,
       tech_stack = excluded.tech_stack,
       settings = excluded.settings,
       last_opened_at = datetime('now'),
       updated_at = datetime('now')`,
    [
      project.id,
      LOCAL_USER_ID,
      project.path,
      project.name,
      project.summary ?? null,
      project.tech_stack ?? null,
      project.settings ?? null,
    ]
  );
}

export async function getProjects(): Promise<Project[]> {
  const database = await getDatabase();
  return await database.select<Project[]>(
    `SELECT * FROM projects
     WHERE user_id = $1
     ORDER BY last_opened_at DESC`,
    [LOCAL_USER_ID]
  );
}

export async function getProject(id: string): Promise<Project | null> {
  const database = await getDatabase();
  const results = await database.select<Project[]>(
    `SELECT * FROM projects WHERE id = $1`,
    [id]
  );
  return results[0] ?? null;
}

export async function touchProject(id: string): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `UPDATE projects SET last_opened_at = datetime('now'), updated_at = datetime('now') WHERE id = $1`,
    [id]
  );
}

// ============================================================================
// Memory Operations
// ============================================================================

export async function storeMemory(
  memory: Omit<Memory, 'access_count' | 'last_accessed_at' | 'created_at' | 'updated_at'>
): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `INSERT INTO memories (
       id, user_id, project_id, conversation_id, memory_type, scope,
       content, summary, embedding, importance, confidence,
       source_message_id, expires_at, created_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, datetime('now'), datetime('now'))`,
    [
      memory.id,
      LOCAL_USER_ID,
      memory.project_id ?? null,
      memory.conversation_id ?? null,
      memory.memory_type,
      memory.scope,
      memory.content,
      memory.summary ?? null,
      memory.embedding ?? null,
      memory.importance,
      memory.confidence,
      memory.source_message_id ?? null,
      memory.expires_at ?? null,
    ]
  );
}

export async function getMemories(scope: string): Promise<Memory[]> {
  const database = await getDatabase();
  return await database.select<Memory[]>(
    `SELECT * FROM memories
     WHERE user_id = $1 AND scope = $2
     ORDER BY importance DESC, created_at DESC`,
    [LOCAL_USER_ID, scope]
  );
}

export async function getMemoriesForContext(
  projectId?: string | null,
  conversationId?: string | null
): Promise<Memory[]> {
  const database = await getDatabase();
  return await database.select<Memory[]>(
    `SELECT * FROM memories
     WHERE user_id = $1
       AND (scope = 'global'
            OR (scope = 'project' AND project_id = $2)
            OR (scope = 'conversation' AND conversation_id = $3))
       AND (expires_at IS NULL OR expires_at > datetime('now'))
     ORDER BY importance DESC, created_at DESC`,
    [LOCAL_USER_ID, projectId ?? null, conversationId ?? null]
  );
}

export async function deleteMemory(id: string): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `DELETE FROM memories WHERE id = $1`,
    [id]
  );
}

export async function updateMemoryAccess(id: string): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `UPDATE memories SET last_accessed_at = datetime('now'), access_count = access_count + 1 WHERE id = $1`,
    [id]
  );
}

// ============================================================================
// Database utilities
// ============================================================================

export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
  }
}
