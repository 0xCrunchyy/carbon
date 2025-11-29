import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { messages } from './messages';

// Attachments table - files attached to messages
export const attachments = sqliteTable('attachments', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  messageId: text('message_id').notNull().references(() => messages.id, { onDelete: 'cascade' }),

  // File info
  name: text('name').notNull(),
  path: text('path'),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),

  // Content (for text files, store content; for binary, store hash/reference)
  content: text('content'),
  checksum: text('checksum'),

  // Storage (for larger files)
  storageKey: text('storage_key'),

  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  messageIdx: index('idx_attachments_message').on(table.messageId),
}));

export type Attachment = typeof attachments.$inferSelect;
export type NewAttachment = typeof attachments.$inferInsert;
