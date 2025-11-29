import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { conversations } from './conversations';
import { messages } from './messages';

// Task status type
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

// Agent tasks table - todo list tracking
export const agentTasks = sqliteTable('agent_tasks', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  conversationId: text('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
  messageId: text('message_id').references(() => messages.id, { onDelete: 'set null' }),

  // Task content
  content: text('content').notNull(),
  activeForm: text('active_form'),

  // Status
  status: text('status').$type<TaskStatus>().notNull().default('pending'),

  // Ordering
  sequenceNumber: integer('sequence_number').notNull(),

  // Timestamps
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  startedAt: text('started_at'),
  completedAt: text('completed_at'),
}, (table) => ({
  conversationIdx: index('idx_agent_tasks_conversation').on(table.conversationId),
  statusIdx: index('idx_agent_tasks_status').on(table.status),
}));

export type AgentTask = typeof agentTasks.$inferSelect;
export type NewAgentTask = typeof agentTasks.$inferInsert;
