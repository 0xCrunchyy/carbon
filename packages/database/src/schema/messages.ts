import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { conversations } from './conversations';

// Message role type
export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

// Model provider type
export type ModelProvider = 'anthropic' | 'openai' | 'ollama' | 'google' | 'local';

// Messages table - individual messages with token/cost tracking
export const messages = sqliteTable('messages', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),

  // Message content
  role: text('role').$type<MessageRole>().notNull(),
  content: text('content').notNull(),

  // Extended thinking (Claude's thinking blocks)
  thinking: text('thinking'),

  // Model info
  modelProvider: text('model_provider').$type<ModelProvider>(),
  modelName: text('model_name'),

  // Usage stats
  tokensIn: integer('tokens_in'),
  tokensOut: integer('tokens_out'),
  costUsd: real('cost_usd'),
  latencyMs: integer('latency_ms'),

  // Parent message for branching conversations
  parentId: text('parent_id'),

  // Ordering
  sequenceNumber: integer('sequence_number').notNull(),

  // Timestamps
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  conversationIdx: index('idx_messages_conversation').on(table.conversationId),
  conversationSeqIdx: index('idx_messages_conversation_seq').on(table.conversationId, table.sequenceNumber),
  parentIdx: index('idx_messages_parent').on(table.parentId),
  createdIdx: index('idx_messages_created').on(table.createdAt),
}));

export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
