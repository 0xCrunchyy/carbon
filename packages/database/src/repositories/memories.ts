import { eq, desc, and, sql, or } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { memories, type NewMemory, type Memory, type MemoryScope } from '../schema';

export function createMemoriesRepository(client: DatabaseClient) {
  const { db } = client;

  return {
    // Create a new memory
    async create(data: NewMemory): Promise<Memory> {
      const [result] = await db.insert(memories).values(data).returning();
      return result;
    },

    // Get memory by ID
    async getById(id: string): Promise<Memory | undefined> {
      const [result] = await db.select().from(memories).where(eq(memories.id, id));
      return result;
    },

    // Get memories by scope
    async getByScope(
      userId: string,
      scope: MemoryScope,
      options?: { projectId?: string; conversationId?: string }
    ): Promise<Memory[]> {
      const conditions = [eq(memories.userId, userId), eq(memories.scope, scope)];

      if (options?.projectId) {
        conditions.push(eq(memories.projectId, options.projectId));
      }

      if (options?.conversationId) {
        conditions.push(eq(memories.conversationId, options.conversationId));
      }

      return db
        .select()
        .from(memories)
        .where(and(...conditions))
        .orderBy(desc(memories.importance), desc(memories.createdAt));
    },

    // Get all relevant memories for a context (global + project + conversation)
    async getForContext(
      userId: string,
      options?: { projectId?: string; conversationId?: string }
    ): Promise<Memory[]> {
      const conditions = [eq(memories.userId, userId)];

      // Build scope conditions
      const scopeConditions = [eq(memories.scope, 'global')];

      if (options?.projectId) {
        scopeConditions.push(
          and(eq(memories.scope, 'project'), eq(memories.projectId, options.projectId))!
        );
      }

      if (options?.conversationId) {
        scopeConditions.push(
          and(eq(memories.scope, 'conversation'), eq(memories.conversationId, options.conversationId))!
        );
      }

      conditions.push(or(...scopeConditions)!);

      // Filter out expired memories
      conditions.push(
        or(
          sql`${memories.expiresAt} IS NULL`,
          sql`${memories.expiresAt} > datetime('now')`
        )!
      );

      return db
        .select()
        .from(memories)
        .where(and(...conditions))
        .orderBy(desc(memories.importance), desc(memories.createdAt));
    },

    // Update memory
    async update(id: string, data: Partial<NewMemory>): Promise<Memory | undefined> {
      const [result] = await db
        .update(memories)
        .set({ ...data, updatedAt: sql`(datetime('now'))` })
        .where(eq(memories.id, id))
        .returning();
      return result;
    },

    // Record memory access (increments access count)
    async recordAccess(id: string): Promise<void> {
      await db
        .update(memories)
        .set({
          accessCount: sql`${memories.accessCount} + 1`,
          lastAccessedAt: sql`(datetime('now'))`,
        })
        .where(eq(memories.id, id));
    },

    // Delete memory
    async delete(id: string): Promise<void> {
      await db.delete(memories).where(eq(memories.id, id));
    },

    // Delete expired memories
    async deleteExpired(): Promise<number> {
      const result = await db
        .delete(memories)
        .where(
          and(
            sql`${memories.expiresAt} IS NOT NULL`,
            sql`${memories.expiresAt} <= datetime('now')`
          )
        );
      return result.changes;
    },

    // Search memories by content (basic text search)
    async searchByContent(userId: string, query: string, limit = 20): Promise<Memory[]> {
      return db
        .select()
        .from(memories)
        .where(
          and(
            eq(memories.userId, userId),
            sql`${memories.content} LIKE ${'%' + query + '%'}`
          )
        )
        .orderBy(desc(memories.importance))
        .limit(limit);
    },

    // Get memory count
    async getCount(userId: string): Promise<number> {
      const [result] = await db
        .select({ count: sql<number>`count(*)` })
        .from(memories)
        .where(eq(memories.userId, userId));
      return result.count;
    },
  };
}
