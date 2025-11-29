import type { ModelProvider } from './models';
import type { ToolName } from './agent';

// ============================================================================
// Agent Provider Types
// ============================================================================

export type AgentProvider = 'carbon' | 'claude_sdk' | 'codex';

export const AGENT_PROVIDER_LABELS: Record<AgentProvider, string> = {
  carbon: 'Carbon (Built-in)',
  claude_sdk: 'Claude Agent SDK',
  codex: 'OpenAI Codex',
};

// ============================================================================
// Agent Definition
// ============================================================================

export interface AgentDefinition {
  id: string;
  userId?: string;
  projectId?: string;

  // Identity
  name: string;
  description?: string;
  icon?: string;
  color?: string;

  // Provider
  provider: AgentProvider;
  providerConfig: AgentProviderConfig;

  // Behavior
  systemPrompt?: string;
  modelProvider?: ModelProvider;
  modelName?: string;
  temperature?: number;
  maxTokens?: number;

  // Tools
  enabledTools: ToolName[];
  toolApprovalMode: 'auto' | 'ask' | 'deny';
  customTools: CustomToolDefinition[];

  // Sandbox
  sandboxEnabled: boolean;
  allowedPaths: string[];
  networkAccess: boolean;

  // Metadata
  isTemplate: boolean;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentDefinitionCreate {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  provider?: AgentProvider;
  providerConfig?: AgentProviderConfig;
  systemPrompt?: string;
  modelProvider?: ModelProvider;
  modelName?: string;
  temperature?: number;
  maxTokens?: number;
  enabledTools?: ToolName[];
  toolApprovalMode?: 'auto' | 'ask' | 'deny';
  customTools?: CustomToolDefinition[];
  sandboxEnabled?: boolean;
  allowedPaths?: string[];
  networkAccess?: boolean;
  projectId?: string;
}

export interface AgentDefinitionUpdate {
  name?: string;
  description?: string;
  icon?: string;
  color?: string;
  provider?: AgentProvider;
  providerConfig?: AgentProviderConfig;
  systemPrompt?: string;
  modelProvider?: ModelProvider;
  modelName?: string;
  temperature?: number;
  maxTokens?: number;
  enabledTools?: ToolName[];
  toolApprovalMode?: 'auto' | 'ask' | 'deny';
  customTools?: CustomToolDefinition[];
  sandboxEnabled?: boolean;
  allowedPaths?: string[];
  networkAccess?: boolean;
}

// ============================================================================
// Provider-specific Configuration
// ============================================================================

export type AgentProviderConfig =
  | CarbonProviderConfig
  | ClaudeSdkProviderConfig
  | CodexProviderConfig;

export interface CarbonProviderConfig {
  type: 'carbon';
  // Uses the built-in Carbon agent executor
}

export interface ClaudeSdkProviderConfig {
  type: 'claude_sdk';
  // Claude Agent SDK specific settings
  permissionMode?: 'default' | 'plan' | 'bypassPermissions';
  settingSources?: Array<'user' | 'project' | 'local'>;
  subagents?: SubagentConfig[];
}

export interface CodexProviderConfig {
  type: 'codex';
  // OpenAI Codex SDK specific settings
  model?: string;
  approvalPolicy?: 'suggest' | 'auto-edit' | 'full-auto';
  sandbox?: 'read-only' | 'workspace-write' | 'danger-full-access';
  networkAccessEnabled?: boolean;
  webSearchEnabled?: boolean;
  modelReasoningEffort?: 'low' | 'medium' | 'high';
}

export interface SubagentConfig {
  name: string;
  description: string;
  systemPrompt?: string;
}

// ============================================================================
// Custom Tools (MCP)
// ============================================================================

export interface CustomToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

// ============================================================================
// Agent Runs
// ============================================================================

export type AgentRunStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'awaiting_approval';

export interface AgentRun {
  id: string;
  agentId: string;
  userId?: string;
  projectId?: string;
  scheduleId?: string;

  // Agent info (denormalized for display)
  agentName?: string;
  agentIcon?: string;
  agentColor?: string;

  prompt: string;
  workingDirectory?: string;

  provider: AgentProvider;
  threadId?: string;

  status: AgentRunStatus;

  output?: string;
  error?: string;
  exitCode?: number;
  events: AgentRunEvent[];

  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  durationMs?: number;

  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface AgentRunCreate {
  agentId: string;
  prompt: string;
  workingDirectory?: string;
  projectId?: string;
}

// ============================================================================
// Agent Run Events
// ============================================================================

export type AgentRunEventType =
  | 'start'
  | 'thinking'
  | 'message'
  | 'tool_start'
  | 'tool_complete'
  | 'tool_error'
  | 'approval_required'
  | 'approval_granted'
  | 'approval_denied'
  | 'complete'
  | 'error';

export interface AgentRunEvent {
  type: AgentRunEventType;
  timestamp: string;
  data: AgentRunEventData;
}

export interface AgentRunEventData {
  // For message events
  content?: string;
  role?: 'assistant' | 'user' | 'system';

  // For thinking events
  thinking?: string;

  // For tool events
  toolId?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;
  toolError?: string;

  // For completion events
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;

  // For error events
  error?: string;
  errorCode?: string;
}

// ============================================================================
// Agent Schedules
// ============================================================================

export type ScheduleApprovalMode = 'auto' | 'queue';

export interface AgentSchedule {
  id: string;
  agentId: string;
  userId?: string;

  // Agent info (denormalized for display)
  agentName?: string;
  agentIcon?: string;
  agentColor?: string;

  name: string;
  prompt: string;
  workingDirectory?: string;

  cronExpression: string;
  timezone: string;
  approvalMode: ScheduleApprovalMode;
  enabled: boolean;

  lastRunId?: string;
  lastRunAt?: string;
  lastRunStatus?: string;
  nextRunAt?: string;
  runCount: number;
  failureCount: number;

  pendingApprovalRunId?: string;

  maxConsecutiveFailures: number;
  timeoutMs: number;

  createdAt: string;
  updatedAt: string;
}

export interface AgentScheduleCreate {
  agentId: string;
  name: string;
  prompt: string;
  workingDirectory?: string;
  cronExpression: string;
  timezone?: string;
  approvalMode?: ScheduleApprovalMode;
  enabled?: boolean;
  maxConsecutiveFailures?: number;
  timeoutMs?: number;
}

export interface AgentScheduleUpdate {
  name?: string;
  prompt?: string;
  workingDirectory?: string;
  cronExpression?: string;
  timezone?: string;
  approvalMode?: ScheduleApprovalMode;
  enabled?: boolean;
  maxConsecutiveFailures?: number;
  timeoutMs?: number;
}

// ============================================================================
// Built-in Agent Templates
// ============================================================================

export const AGENT_TEMPLATES: Omit<AgentDefinition, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[] = [
  {
    name: 'Code Reviewer',
    description: 'Reviews code and suggests improvements for quality, performance, and best practices',
    icon: '🔍',
    color: '#3B82F6',
    provider: 'carbon',
    providerConfig: { type: 'carbon' },
    systemPrompt: `You are an expert code reviewer. Analyze the provided code for:
- Code quality and readability
- Performance issues and optimizations
- Security vulnerabilities
- Best practices and design patterns
- Potential bugs and edge cases

Provide actionable feedback with specific line references and suggested improvements.`,
    enabledTools: ['read_file', 'glob', 'grep'],
    toolApprovalMode: 'auto',
    customTools: [],
    sandboxEnabled: true,
    allowedPaths: [],
    networkAccess: false,
    isTemplate: true,
    isPublic: true,
  },
  {
    name: 'Test Writer',
    description: 'Generates comprehensive unit and integration tests for your code',
    icon: '🧪',
    color: '#10B981',
    provider: 'carbon',
    providerConfig: { type: 'carbon' },
    systemPrompt: `You are an expert test engineer. Your task is to:
- Analyze the provided code and understand its functionality
- Generate comprehensive test cases covering edge cases
- Write tests using the project's testing framework
- Ensure high code coverage
- Include both positive and negative test cases

Follow the existing testing patterns in the codebase.`,
    enabledTools: ['read_file', 'write_file', 'glob', 'grep', 'bash'],
    toolApprovalMode: 'ask',
    customTools: [],
    sandboxEnabled: true,
    allowedPaths: [],
    networkAccess: false,
    isTemplate: true,
    isPublic: true,
  },
  {
    name: 'Documentation Generator',
    description: 'Creates and updates documentation for your codebase',
    icon: '📝',
    color: '#8B5CF6',
    provider: 'carbon',
    providerConfig: { type: 'carbon' },
    systemPrompt: `You are a technical documentation specialist. Your tasks include:
- Generating clear and comprehensive documentation
- Writing API documentation with examples
- Creating README files and guides
- Documenting code with JSDoc/TSDoc comments
- Keeping documentation consistent with code changes

Use clear language and include practical examples.`,
    enabledTools: ['read_file', 'write_file', 'edit_file', 'glob', 'grep'],
    toolApprovalMode: 'ask',
    customTools: [],
    sandboxEnabled: true,
    allowedPaths: [],
    networkAccess: false,
    isTemplate: true,
    isPublic: true,
  },
  {
    name: 'Dependency Updater',
    description: 'Checks for outdated dependencies and updates them safely',
    icon: '📦',
    color: '#F59E0B',
    provider: 'carbon',
    providerConfig: { type: 'carbon' },
    systemPrompt: `You are a dependency management expert. Your tasks:
- Check for outdated packages
- Review changelogs for breaking changes
- Update dependencies safely
- Run tests to verify compatibility
- Document any required code changes

Be cautious with major version updates and always verify compatibility.`,
    enabledTools: ['read_file', 'write_file', 'bash', 'glob', 'grep', 'web_fetch'],
    toolApprovalMode: 'ask',
    customTools: [],
    sandboxEnabled: true,
    allowedPaths: [],
    networkAccess: true,
    isTemplate: true,
    isPublic: true,
  },
  {
    name: 'Security Scanner',
    description: 'Analyzes code for security vulnerabilities and suggests fixes',
    icon: '🛡️',
    color: '#EF4444',
    provider: 'carbon',
    providerConfig: { type: 'carbon' },
    systemPrompt: `You are a security expert. Analyze the codebase for:
- OWASP Top 10 vulnerabilities
- Injection attacks (SQL, XSS, command injection)
- Authentication and authorization issues
- Sensitive data exposure
- Insecure dependencies
- Configuration security

Provide detailed findings with severity levels and remediation steps.`,
    enabledTools: ['read_file', 'glob', 'grep', 'bash'],
    toolApprovalMode: 'auto',
    customTools: [],
    sandboxEnabled: true,
    allowedPaths: [],
    networkAccess: false,
    isTemplate: true,
    isPublic: true,
  },
];

// ============================================================================
// Cron Helpers
// ============================================================================

export const CRON_PRESETS: Array<{ label: string; expression: string; description: string }> = [
  { label: 'Every minute', expression: '* * * * *', description: 'Runs every minute' },
  { label: 'Every 5 minutes', expression: '*/5 * * * *', description: 'Runs every 5 minutes' },
  { label: 'Every 15 minutes', expression: '*/15 * * * *', description: 'Runs every 15 minutes' },
  { label: 'Every hour', expression: '0 * * * *', description: 'Runs at the start of every hour' },
  { label: 'Every 6 hours', expression: '0 */6 * * *', description: 'Runs every 6 hours' },
  { label: 'Daily at midnight', expression: '0 0 * * *', description: 'Runs at midnight every day' },
  { label: 'Daily at 9am', expression: '0 9 * * *', description: 'Runs at 9:00 AM every day' },
  { label: 'Weekly on Monday', expression: '0 9 * * 1', description: 'Runs at 9:00 AM every Monday' },
  { label: 'Monthly', expression: '0 0 1 * *', description: 'Runs at midnight on the 1st of each month' },
];

export function describeCronExpression(expression: string): string {
  const preset = CRON_PRESETS.find(p => p.expression === expression);
  if (preset) return preset.description;

  // Basic parsing for common patterns
  const parts = expression.split(' ');
  if (parts.length !== 5) return 'Custom schedule';

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

  if (minute === '*' && hour === '*') return 'Every minute';
  if (minute.startsWith('*/')) return `Every ${minute.slice(2)} minutes`;
  if (hour === '*' && minute !== '*') return `At minute ${minute} of every hour`;
  if (dayOfWeek !== '*') return 'Weekly schedule';
  if (dayOfMonth !== '*') return 'Monthly schedule';
  if (hour !== '*' && minute !== '*') return `Daily at ${hour}:${minute.padStart(2, '0')}`;

  return 'Custom schedule';
}
