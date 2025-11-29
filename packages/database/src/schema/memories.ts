import { sqliteTable, text, integer, real, index, blob } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { projects } from './projects';
import { conversations } from './conversations';
import { messages } from './messages';

// Memory type
export type MemoryType = 'fact' | 'preference' | 'context' | 'instruction' | 'learning';

// Memory scope
export type MemoryScope = 'global' | 'project' | 'conversation';

// Memories table - long-term memory system
export const memories = sqliteTable('memories', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  conversationId: text('conversation_id').references(() => conversations.id, { onDelete: 'set null' }),

  // Memory classification
  memoryType: text('memory_type').$type<MemoryType>().notNull(),
  scope: text('scope').$type<MemoryScope>().notNull().default('global'),

  // Content
  content: text('content').notNull(),
  summary: text('summary'),

  // Vector embedding for semantic search (stored as JSON array of floats)
  embedding: text('embedding', { mode: 'json' }).$type<number[]>(),

  // Relevance scoring
  importance: real('importance').notNull().default(1.0),
  confidence: real('confidence').notNull().default(1.0),

  // Access patterns for memory decay/reinforcement
  accessCount: integer('access_count').notNull().default(0),
  lastAccessedAt: text('last_accessed_at'),

  // Source tracking
  sourceMessageId: text('source_message_id').references(() => messages.id, { onDelete: 'set null' }),

  // Expiry
  expiresAt: text('expires_at'),

  // Timestamps
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  userIdx: index('idx_memories_user').on(table.userId),
  projectIdx: index('idx_memories_project').on(table.projectId),
  scopeIdx: index('idx_memories_scope').on(table.scope),
  typeIdx: index('idx_memories_type').on(table.memoryType),
  importanceIdx: index('idx_memories_importance').on(table.importance),
}));

export type Memory = typeof memories.$inferSelect;
export type NewMemory = typeof memories.$inferInsert;
