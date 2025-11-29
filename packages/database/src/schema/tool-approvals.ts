import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { projects } from './projects';
import type { ToolName } from './tool-calls';

// Approval decision type
export type ApprovalDecision = 'allow' | 'deny' | 'ask';

// Tool approvals table - remembered approval decisions
export const toolApprovals = sqliteTable('tool_approvals', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),

  // Approval rule
  toolName: text('tool_name').$type<ToolName>().notNull(),
  pattern: text('pattern').notNull(),
  decision: text('decision').$type<ApprovalDecision>().notNull(),

  // Scope
  isGlobal: integer('is_global', { mode: 'boolean' }).notNull().default(false),

  // Metadata
  reason: text('reason'),

  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  expiresAt: text('expires_at'),
}, (table) => ({
  userIdx: index('idx_tool_approvals_user').on(table.userId),
  projectIdx: index('idx_tool_approvals_project').on(table.projectId),
  toolIdx: index('idx_tool_approvals_tool').on(table.toolName),
  uniqueRule: uniqueIndex('idx_tool_approvals_unique').on(table.userId, table.projectId, table.toolName, table.pattern),
}));

export type ToolApproval = typeof toolApprovals.$inferSelect;
export type NewToolApproval = typeof toolApprovals.$inferInsert;
