export { createConversationsRepository } from './conversations';
export { createMessagesRepository } from './messages';
export { createProjectsRepository } from './projects';
export { createMemoriesRepository } from './memories';

import type { DatabaseClient } from '../client';
import { createConversationsRepository } from './conversations';
import { createMessagesRepository } from './messages';
import { createProjectsRepository } from './projects';
import { createMemoriesRepository } from './memories';

export function createRepositories(client: DatabaseClient) {
  return {
    conversations: createConversationsRepository(client),
    messages: createMessagesRepository(client),
    projects: createProjectsRepository(client),
    memories: createMemoriesRepository(client),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
