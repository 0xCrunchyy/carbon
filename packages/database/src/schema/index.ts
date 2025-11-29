// Schema exports
export * from './users';
export * from './projects';
export * from './conversations';
export * from './messages';
export * from './tool-calls';
export * from './attachments';
export * from './memories';
export * from './tool-approvals';
export * from './agent-tasks';
export * from './code-changes';
export * from './api-keys';
export * from './usage';

// Re-export all tables for easy access
import { users } from './users';
import { projects } from './projects';
import { conversations } from './conversations';
import { messages } from './messages';
import { toolCalls } from './tool-calls';
import { attachments } from './attachments';
import { memories } from './memories';
import { toolApprovals } from './tool-approvals';
import { agentTasks } from './agent-tasks';
import { codeChanges } from './code-changes';
import { apiKeys } from './api-keys';
import { usageLogs, usageDaily } from './usage';

export const schema = {
  users,
  projects,
  conversations,
  messages,
  toolCalls,
  attachments,
  memories,
  toolApprovals,
  agentTasks,
  codeChanges,
  apiKeys,
  usageLogs,
  usageDaily,
};
