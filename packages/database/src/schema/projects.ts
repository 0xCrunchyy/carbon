import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

// Projects table - local project folders with cached metadata
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),

  // Project identification
  path: text('path').notNull(),
  name: text('name').notNull(),

  // Project metadata (computed/cached)
  summary: text('summary'),
  techStack: text('tech_stack', { mode: 'json' }).$type<string[]>().default([]),
  fileCount: integer('file_count'),
  totalLines: integer('total_lines'),

  // Project-specific settings
  settings: text('settings', { mode: 'json' }).$type<Record<string, unknown>>().default({}),

  // Timestamps
  lastOpenedAt: text('last_opened_at').notNull().default(sql`(datetime('now'))`),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
  updatedAt: text('updated_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  userIdx: index('idx_projects_user').on(table.userId),
  pathIdx: index('idx_projects_path').on(table.path),
  lastOpenedIdx: index('idx_projects_last_opened').on(table.lastOpenedAt),
}));

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
