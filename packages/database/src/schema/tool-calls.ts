import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { messages } from './messages';
import { users } from './users';

// Tool name type
export type ToolName =
  | 'read_file'
  | 'write_file'
  | 'edit_file'
  | 'glob'
  | 'grep'
  | 'bash'
  | 'git'
  | 'web_fetch'
  | 'ask_user'
  | 'spawn_agent'
  | 'memory_store'
  | 'memory_recall'
  | 'todo_write';

// Tool status type
export type ToolStatus = 'pending' | 'running' | 'success' | 'error' | 'cancelled';

// Tool calls table - tool executions linked to messages
export const toolCalls = sqliteTable('tool_calls', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  messageId: text('message_id').notNull().references(() => messages.id, { onDelete: 'cascade' }),

  // Tool execution details
  toolName: text('tool_name').$type<ToolName>().notNull(),
  arguments: text('arguments', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').$type<ToolStatus>().notNull().default('pending'),

  // Results
  result: text('result', { mode: 'json' }).$type<unknown>(),
  error: text('error'),

  // Timing
  startedAt: text('started_at'),
  completedAt: text('completed_at'),
  durationMs: integer('duration_ms'),

  // Approval tracking
  requiredApproval: integer('required_approval', { mode: 'boolean' }).notNull().default(false),
  approvedAt: text('approved_at'),
  approvedBy: text('approved_by').references(() => users.id),

  // Ordering (multiple tool calls per message)
  sequenceNumber: integer('sequence_number').notNull().default(0),

  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  messageIdx: index('idx_tool_calls_message').on(table.messageId),
  statusIdx: index('idx_tool_calls_status').on(table.status),
  toolIdx: index('idx_tool_calls_tool').on(table.toolName),
}));

export type ToolCall = typeof toolCalls.$inferSelect;
export type NewToolCall = typeof toolCalls.$inferInsert;
