import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { projects } from './projects';

// Conversations table - chat threads with aggregated stats
export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' }),

  // Conversation metadata
  title: text('title').notNull().default('New conversation'),
  summary: text('summary'),

  // State
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),

  // Cached stats (updated via triggers or application logic)
  messageCount: integer('message_count').notNull().default(0),
  totalTokensIn: integer('total_tokens_in').notNull().default(0),
  totalTokensOut: integer('total_tokens_out').notNull().default(0),
  totalCostUsd: real('total_cost_usd').notNull().default(0),

  // Timestamps
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  userIdx: index('idx_conversations_user').on(table.userId),
  projectIdx: index('idx_conversations_project').on(table.projectId),
  updatedIdx: index('idx_conversations_updated').on(table.updatedAt),
}));

export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
