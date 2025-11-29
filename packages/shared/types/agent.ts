export type ToolName =
  | 'read_file'
  | 'write_file'
  | 'edit_file'
  | 'glob'
  | 'grep'
  | 'bash'
  | 'git'
  | 'web_fetch'
  | 'ask_user'
  | 'spawn_agent'
  | 'memory_store'
  | 'memory_recall'
  | 'todo_write';

export type ToolStatus = 'pending' | 'running' | 'success' | 'error' | 'cancelled';

export interface ToolCall {
  id: string;
  name: ToolName;
  args: Record<string, unknown>;
  status: ToolStatus;
  result?: unknown;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface ToolApproval {
  id: string;
  toolName: ToolName;
  pattern: string;
  decision: 'allow' | 'deny' | 'ask';
  createdAt: string;
}

export interface AgentConfig {
  model: ModelConfig;
  tools: {
    enabled: ToolName[];
    requireApproval: ToolName[];
    denied: ToolName[];
  };
  sandbox: {
    enabled: boolean;
    allowedPaths: string[];
    allowedCommands: string[];
    networkAccess: boolean;
  };
  autoApprove: {
    reads: boolean;
    writes: boolean;
    commands: string[];
  };
  maxContextTokens: number;
  memoryEnabled: boolean;
}

export interface ModelConfig {
  provider: ModelProvider;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

// ModelProvider is imported from ./models.ts
import type { ModelProvider } from './models';

export interface AgentState {
  status: 'idle' | 'thinking' | 'executing' | 'waiting' | 'error';
  currentTool?: ToolCall;
  thinking?: string;
  error?: string;
}

export interface AgentTask {
  id: string;
  content: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
}
