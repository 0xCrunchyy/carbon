import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import type { ModelProvider } from './messages';

// API keys table - encrypted storage (encryption at application layer)
export const apiKeys = sqliteTable('api_keys', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),

  // Provider info
  provider: text('provider').$type<ModelProvider>().notNull(),
  name: text('name').notNull(),

  // Key (encrypted at application layer, or use system keychain)
  encryptedKey: text('encrypted_key'),
  keyHint: text('key_hint'),

  // Status
  isValid: integer('is_valid', { mode: 'boolean' }).notNull().default(true),
  lastValidatedAt: text('last_validated_at'),
  lastError: text('last_error'),

  // Usage tracking
  totalRequests: integer('total_requests').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  totalCostUsd: real('total_cost_usd').notNull().default(0),

  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  userIdx: index('idx_api_keys_user').on(table.userId),
  providerIdx: index('idx_api_keys_provider').on(table.provider),
  uniqueKey: uniqueIndex('idx_api_keys_unique').on(table.userId, table.provider, table.name),
}));

export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;
