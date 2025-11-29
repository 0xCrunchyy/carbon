import { eq, desc, and, sql } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { conversations, messages, type NewConversation, type Conversation, type Message } from '../schema';

export function createConversationsRepository(client: DatabaseClient) {
  const { db } = client;

  return {
    // Create a new conversation
    async create(data: NewConversation): Promise<Conversation> {
      const results = await db.insert(conversations).values(data).returning();
      if (!results[0]) {
        throw new Error('Failed to create conversation');
      }
      return results[0];
    },

    // Get conversation by ID
    async getById(id: string): Promise<Conversation | undefined> {
      const results = await db.select().from(conversations).where(eq(conversations.id, id));
      return results[0];
    },

    // Get all conversations for a user, ordered by updated_at
    async getByUser(userId: string, options?: { archived?: boolean; projectId?: string }): Promise<Conversation[]> {
      const conditions = [eq(conversations.userId, userId)];

      if (options?.archived !== undefined) {
        conditions.push(eq(conversations.archived, options.archived));
      }

      if (options?.projectId) {
        conditions.push(eq(conversations.projectId, options.projectId));
      }

      return db
        .select()
        .from(conversations)
        .where(and(...conditions))
        .orderBy(desc(conversations.updatedAt));
    },

    // Update conversation
    async update(id: string, data: Partial<NewConversation>): Promise<Conversation | undefined> {
      const results = await db
        .update(conversations)
        .set({ ...data, updatedAt: sql`(datetime('now'))` })
        .where(eq(conversations.id, id))
        .returning();
      return results[0];
    },

    // Delete conversation
    async delete(id: string): Promise<void> {
      await db.delete(conversations).where(eq(conversations.id, id));
    },

    // Archive/unarchive conversation
    async setArchived(id: string, archived: boolean): Promise<void> {
      await db
        .update(conversations)
        .set({ archived, updatedAt: sql`(datetime('now'))` })
        .where(eq(conversations.id, id));
    },

    // Get conversation with messages
    async getWithMessages(id: string): Promise<{ conversation: Conversation; messages: Message[] } | undefined> {
      const results = await db.select().from(conversations).where(eq(conversations.id, id));
      const conversation = results[0];

      if (!conversation) return undefined;

      const msgs = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, id))
        .orderBy(messages.sequenceNumber);

      return { conversation, messages: msgs };
    },

    // Update conversation stats (called after adding/removing messages)
    async updateStats(id: string): Promise<void> {
      const stats = await db
        .select({
          count: sql<number>`count(*)`,
          tokensIn: sql<number>`coalesce(sum(${messages.tokensIn}), 0)`,
          tokensOut: sql<number>`coalesce(sum(${messages.tokensOut}), 0)`,
          costUsd: sql<number>`coalesce(sum(${messages.costUsd}), 0)`,
        })
        .from(messages)
        .where(eq(messages.conversationId, id));

      const { count = 0, tokensIn = 0, tokensOut = 0, costUsd = 0 } = stats[0] ?? {};

      await db
        .update(conversations)
        .set({
          messageCount: count,
          totalTokensIn: tokensIn,
          totalTokensOut: tokensOut,
          totalCostUsd: costUsd,
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(conversations.id, id));
    },
  };
}
