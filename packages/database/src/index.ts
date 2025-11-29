// Database client
export { createDatabase, LOCAL_USER_ID, type DatabaseClient } from './client';

// Schema exports
export * from './schema';

// Repository exports
export { createRepositories, type Repositories } from './repositories';
export { createConversationsRepository } from './repositories/conversations';
export { createMessagesRepository } from './repositories/messages';
export { createProjectsRepository } from './repositories/projects';
export { createMemoriesRepository } from './repositories/memories';

// Migration utility
export { runMigrations } from './migrate';

// Convenience function to create a fully-initialized database
import { createDatabase } from './client';
import { createRepositories } from './repositories';

export function initializeDatabase(dbPath: string) {
  const client = createDatabase(dbPath);
  const repos = createRepositories(client);

  return {
    client,
    repos,
    ...repos, // Spread repos for direct access
    close: client.close,
  };
}

export type Database = ReturnType<typeof initializeDatabase>;
