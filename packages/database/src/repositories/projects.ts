import { eq, desc, sql } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { projects, type NewProject, type Project } from '../schema';

export function createProjectsRepository(client: DatabaseClient) {
  const { db } = client;

  return {
    // Create a new project
    async create(data: NewProject): Promise<Project> {
      const results = await db.insert(projects).values(data).returning();
      if (!results[0]) {
        throw new Error('Failed to create project');
      }
      return results[0];
    },

    // Get project by ID
    async getById(id: string): Promise<Project | undefined> {
      const results = await db.select().from(projects).where(eq(projects.id, id));
      return results[0];
    },

    // Get project by path
    async getByPath(path: string): Promise<Project | undefined> {
      const results = await db.select().from(projects).where(eq(projects.path, path));
      return results[0];
    },

    // Get all projects for a user
    async getByUser(userId: string): Promise<Project[]> {
      return db
        .select()
        .from(projects)
        .where(eq(projects.userId, userId))
        .orderBy(desc(projects.lastOpenedAt));
    },

    // Get recent projects
    async getRecent(userId: string, limit = 10): Promise<Project[]> {
      return db
        .select()
        .from(projects)
        .where(eq(projects.userId, userId))
        .orderBy(desc(projects.lastOpenedAt))
        .limit(limit);
    },

    // Update project
    async update(id: string, data: Partial<NewProject>): Promise<Project | undefined> {
      const results = await db
        .update(projects)
        .set({ ...data, updatedAt: sql`(datetime('now'))` })
        .where(eq(projects.id, id))
        .returning();
      return results[0];
    },

    // Touch project (update lastOpenedAt)
    async touch(id: string): Promise<void> {
      await db
        .update(projects)
        .set({
          lastOpenedAt: sql`(datetime('now'))`,
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(projects.id, id));
    },

    // Delete project
    async delete(id: string): Promise<void> {
      await db.delete(projects).where(eq(projects.id, id));
    },

    // Upsert project (create or update by path)
    async upsert(data: NewProject): Promise<Project> {
      const existing = await this.getByPath(data.path);

      if (existing) {
        const updated = await this.update(existing.id, data);
        if (!updated) {
          throw new Error('Failed to update project');
        }
        return updated;
      }

      return this.create(data);
    },
  };
}
