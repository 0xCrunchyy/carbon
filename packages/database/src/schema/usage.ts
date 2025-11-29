import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { apiKeys } from './api-keys';
import { messages } from './messages';
import type { ModelProvider } from './messages';

// Usage logs table - detailed usage tracking
export const usageLogs = sqliteTable('usage_logs', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  apiKeyId: text('api_key_id').references(() => apiKeys.id, { onDelete: 'set null' }),
  messageId: text('message_id').references(() => messages.id, { onDelete: 'set null' }),

  // Request details
  provider: text('provider').$type<ModelProvider>().notNull(),
  modelName: text('model_name').notNull(),

  // Token usage
  tokensIn: integer('tokens_in').notNull(),
  tokensOut: integer('tokens_out').notNull(),

  // Cost
  costUsd: real('cost_usd').notNull(),

  // Timing
  latencyMs: integer('latency_ms'),

  // Request metadata
  requestType: text('request_type'),

  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  userIdx: index('idx_usage_logs_user').on(table.userId),
  createdIdx: index('idx_usage_logs_created').on(table.createdAt),
  providerIdx: index('idx_usage_logs_provider').on(table.provider),
}));

// Daily aggregated usage for faster queries
export const usageDaily = sqliteTable('usage_daily', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  date: text('date').notNull(),
  provider: text('provider').$type<ModelProvider>().notNull(),
  modelName: text('model_name').notNull(),

  // Aggregated stats
  requestCount: integer('request_count').notNull().default(0),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  costUsd: real('cost_usd').notNull().default(0),
}, (table) => ({
  userDateIdx: index('idx_usage_daily_user_date').on(table.userId, table.date),
  uniqueDaily: uniqueIndex('idx_usage_daily_unique').on(table.userId, table.date, table.provider, table.modelName),
}));

export type UsageLog = typeof usageLogs.$inferSelect;
export type NewUsageLog = typeof usageLogs.$inferInsert;
export type UsageDaily = typeof usageDaily.$inferSelect;
export type NewUsageDaily = typeof usageDaily.$inferInsert;
