import type { ToolCall } from './agent';
import type { ModelProvider } from './models';

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export type MessageType = 'standard' | 'framework_session';

export interface FileAttachment {
  id: string;
  name: string;
  path: string;
  size: number;
  mimeType: string;
  content?: string; // For text files, we can include content directly
}

/**
 * Message type matching database schema (snake_case)
 */
export interface FrameworkSessionMetadata {
  sessionId: string;
  framework: string;
  projectPath?: string;
  initialPrompt?: string;
  hasExited?: boolean;
  exitStatus?: boolean;
}

/**
 * Core message fields that are persisted to the database.
 * Use this type when working directly with DB operations.
 */
export interface MessageBase {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  thinking?: string | null;
  model_provider?: ModelProvider | string | null;
  model_name?: string | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  cost_usd?: number | null;
  latency_ms?: number | null;
  parent_id?: string | null;
  sequence_number: number;
  created_at: string;
}

/**
 * Full message type including runtime-only fields.
 * Runtime fields are stored in the file-based memory store (grep-searchable)
 * rather than SQLite for better debuggability.
 */
export interface Message extends MessageBase {
  // Runtime-only fields (stored in file store, not SQLite)
  attachments?: FileAttachment[];
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  codeBlocks?: CodeBlock[];
  // Framework session fields (runtime-only for SDK integrations)
  message_type?: MessageType;
  framework_session?: FrameworkSessionMetadata;
}

export interface ToolResult {
  toolCallId: string;
  success: boolean;
  output?: unknown;
  error?: string;
}

export interface CodeBlock {
  language: string;
  code: string;
  filename?: string;
  startLine?: number;
  endLine?: number;
}

/**
 * Conversation type matching database schema (snake_case)
 */
export interface Conversation {
  id: string;
  user_id?: string | null;
  project_id?: string | null;
  title: string;
  summary?: string | null;
  archived: boolean;
  pinned: boolean;
  message_count: number;
  total_tokens_in: number;
  total_tokens_out: number;
  total_cost_usd: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export interface StreamEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'thinking' | 'usage' | 'done' | 'error';
  data: unknown;
}

export interface UsageStats {
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  model: string;
}
