import { create } from 'zustand';
import { generateId } from '@/lib/utils';
import type { AgentState, AgentTask, ToolCall, AgentConfig, ToolName } from '@carbon/shared/types';
import type { StreamEvent } from './chatStore';

// Tauri API imports (lazy-loaded for non-Tauri environments)
let invoke: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null;
let listen: ((event: string, handler: (event: { payload: unknown }) => void) => Promise<() => void>) | null = null;

// Initialize Tauri APIs
async function initTauri() {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
    const { listen: tauriListen } = await import('@tauri-apps/api/event');
    invoke = tauriInvoke;
    listen = tauriListen;
    console.log('[AgentStore] Tauri APIs loaded successfully');
    return true;
  } catch (error) {
    console.log('[AgentStore] Not in Tauri environment:', error);
    return false;
  }
}

interface AgentStoreState {
  // Agent state
  status: AgentState['status'];
  currentTool: ToolCall | null;
  thinking: string | null;
  error: string | null;

  // Task tracking
  tasks: AgentTask[];

  // Tool approvals pending
  pendingApproval: ToolCall | null;

  // Configuration
  config: AgentConfig;

  // Backend connection state
  isInitialized: boolean;
  eventUnsubscribe: (() => void) | null;

  // Actions
  setStatus: (status: AgentState['status']) => void;
  setThinking: (thinking: string | null) => void;
  setError: (error: string | null) => void;

  setCurrentTool: (tool: ToolCall | null) => void;
  updateToolStatus: (toolId: string, status: ToolCall['status'], result?: unknown) => void;

  addTask: (content: string) => string;
  updateTaskStatus: (id: string, status: AgentTask['status']) => void;
  removeTask: (id: string) => void;
  clearTasks: () => void;

  requestApproval: (tool: ToolCall) => void;
  approveToolCall: (remember?: boolean) => Promise<void>;
  rejectToolCall: () => Promise<void>;

  updateConfig: (config: Partial<AgentConfig>) => void;
  reset: () => void;

  // Backend integration
  initializeBackend: () => Promise<void>;
  handleStreamEvent: (event: StreamEvent) => void;
}

const defaultConfig: AgentConfig = {
  model: {
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    temperature: 0.7,
  },
  tools: {
    enabled: [
      'read_file',
      'write_file',
      'edit_file',
      'glob',
      'grep',
      'bash',
      'git',
      'web_fetch',
      'ask_user',
      'memory_store',
      'memory_recall',
      'todo_write',
    ],
    requireApproval: ['write_file', 'edit_file', 'bash', 'git'],
    denied: [],
  },
  sandbox: {
    enabled: true,
    allowedPaths: [],
    allowedCommands: [],
    networkAccess: true,
  },
  autoApprove: {
    reads: true,
    writes: false,
    commands: ['npm install', 'npm run', 'git status', 'git diff'],
  },
  maxContextTokens: 100000,
  memoryEnabled: true,
};

export const useAgentStore = create<AgentStoreState>((set, get) => ({
  status: 'idle',
  currentTool: null,
  thinking: null,
  error: null,
  tasks: [],
  pendingApproval: null,
  config: defaultConfig,
  isInitialized: false,
  eventUnsubscribe: null,

  setStatus: (status) => set({ status }),
  setThinking: (thinking) => set({ thinking }),
  setError: (error) => set({ error, status: error ? 'error' : get().status }),

  setCurrentTool: (tool) => set({ currentTool: tool }),

  updateToolStatus: (toolId, status, result) => {
    const { currentTool } = get();
    if (currentTool?.id === toolId) {
      set({
        currentTool: {
          ...currentTool,
          status,
          result,
          completedAt: status === 'success' || status === 'error'
            ? new Date().toISOString()
            : undefined,
        },
      });
    }
  },

  addTask: (content) => {
    const id = generateId();
    const task: AgentTask = {
      id,
      content,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      tasks: [...state.tasks, task],
    }));

    return id;
  },

  updateTaskStatus: (id, status) => {
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status,
              completedAt: status === 'completed' || status === 'failed'
                ? new Date().toISOString()
                : undefined,
            }
          : t
      ),
    }));
  },

  removeTask: (id) => {
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
    }));
  },

  clearTasks: () => set({ tasks: [] }),

  requestApproval: (tool) => {
    set({ pendingApproval: tool, status: 'waiting' });
  },

  approveToolCall: async (remember = false) => {
    const { pendingApproval } = get();
    if (!pendingApproval) return;

    // Update local state immediately for responsiveness
    set({
      pendingApproval: null,
      status: 'executing',
      currentTool: { ...pendingApproval, status: 'running' },
    });

    // Call backend
    if (invoke) {
      try {
        await invoke('approve_tool', {
          request: {
            tool_id: pendingApproval.id,
            remember,
          },
        });
      } catch (error) {
        console.error('Failed to approve tool:', error);
        set({ error: String(error), status: 'error' });
      }
    }
  },

  rejectToolCall: async () => {
    const { pendingApproval } = get();
    if (!pendingApproval) return;

    // Update local state immediately
    set({
      pendingApproval: null,
      status: 'idle',
      currentTool: { ...pendingApproval, status: 'cancelled' },
    });

    // Call backend
    if (invoke) {
      try {
        await invoke('reject_tool', {
          tool_id: pendingApproval.id,
        });
      } catch (error) {
        console.error('Failed to reject tool:', error);
      }
    }
  },

  updateConfig: (config) => {
    set((state) => ({
      config: { ...state.config, ...config },
    }));
  },

  reset: () => {
    set({
      status: 'idle',
      currentTool: null,
      thinking: null,
      error: null,
      tasks: [],
      pendingApproval: null,
    });
  },

  // Backend integration methods
  initializeBackend: async () => {
    const { isInitialized, eventUnsubscribe } = get();
    if (isInitialized) return;

    const tauriAvailable = await initTauri();
    if (!tauriAvailable || !listen) {
      console.log('AgentStore: Tauri not available, running in browser mode');
      set({ isInitialized: true });
      return;
    }

    // Subscribe to agent events
    const unsubscribe = await listen('agent:event', (event) => {
      const streamEvent = event.payload as StreamEvent;
      get().handleStreamEvent(streamEvent);
    });

    // Clean up previous subscription if any
    if (eventUnsubscribe) {
      eventUnsubscribe();
    }

    set({ isInitialized: true, eventUnsubscribe: unsubscribe });
  },

  handleStreamEvent: (event: StreamEvent) => {
    switch (event.event_type) {
      case 'start':
        set({ status: 'thinking', error: null });
        break;

      case 'thinking':
        set({ thinking: event.data.content || null, status: 'thinking' });
        break;

      case 'delta':
        // Text delta - handled by chatStore
        // Clear thinking when content starts arriving
        set({ thinking: null, status: 'thinking' });
        break;

      case 'tool_start':
        set({
          status: 'executing',
          currentTool: {
            id: event.data.tool_id || generateId(),
            name: (event.data.tool_name || 'bash') as ToolName,
            args: event.data.args || {},
            status: 'running',
            startedAt: new Date().toISOString(),
          },
        });
        break;

      case 'tool_complete':
        set((state) => ({
          currentTool: state.currentTool
            ? {
                ...state.currentTool,
                status: 'success' as const,
                result: event.data.result,
                completedAt: new Date().toISOString(),
              }
            : null,
          status: 'thinking', // Continue processing
        }));
        break;

      case 'tool_error':
        set((state) => ({
          currentTool: state.currentTool
            ? {
                ...state.currentTool,
                status: 'error' as const,
                error: event.data.error,
                completedAt: new Date().toISOString(),
              }
            : null,
          status: 'thinking', // Continue processing
        }));
        break;

      case 'approval_required':
        set({
          status: 'waiting',
          pendingApproval: {
            id: event.data.tool_id || generateId(),
            name: (event.data.tool_name || 'bash') as ToolName,
            args: event.data.args || {},
            status: 'pending',
            startedAt: new Date().toISOString(),
          },
        });
        break;

      case 'complete':
        set({
          status: 'idle',
          currentTool: null,
          thinking: null,
        });
        break;

      case 'error':
        set({
          status: 'error',
          error: event.data.error || 'Unknown error',
          currentTool: null,
          thinking: null,
        });
        break;

      case 'stopped':
        set({
          status: 'idle',
          currentTool: null,
          thinking: null,
          pendingApproval: null,
        });
        break;
    }
  },
}));
