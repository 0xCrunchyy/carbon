import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AgentDefinition,
  AgentDefinitionCreate,
  AgentDefinitionUpdate,
  AgentRun,
  AgentRunCreate,
  AgentRunEvent,
  AgentSchedule,
  AgentScheduleCreate,
  AgentScheduleUpdate,
} from '@carbon/shared/types';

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
    console.log('[AgentsStore] Tauri APIs loaded successfully');
    return true;
  } catch (error) {
    console.log('[AgentsStore] Not in Tauri environment:', error);
    return false;
  }
}

export type AgentsFilter = 'all' | 'mine' | 'templates';
export type AgentsTab = 'agents' | 'runs' | 'schedules';

interface AgentsStoreState {
  // Agent definitions
  agents: AgentDefinition[];
  selectedAgentId: string | null;
  isLoadingAgents: boolean;

  // Agent runs
  runs: AgentRun[];
  activeRunId: string | null;
  isLoadingRuns: boolean;

  // Schedules
  schedules: AgentSchedule[];
  isLoadingSchedules: boolean;

  // UI state
  isCreating: boolean;
  isEditing: boolean;
  filter: AgentsFilter;
  activeTab: AgentsTab;
  searchQuery: string;

  // Backend connection
  isInitialized: boolean;
  eventUnsubscribes: (() => void)[];

  // Actions - Agent Definitions
  loadAgents: (projectId?: string) => Promise<void>;
  createAgent: (definition: AgentDefinitionCreate) => Promise<string>;
  updateAgent: (id: string, updates: AgentDefinitionUpdate) => Promise<void>;
  deleteAgent: (id: string) => Promise<void>;
  selectAgent: (id: string | null) => void;
  duplicateAgent: (id: string) => Promise<string>;

  // Actions - Agent Runs
  startRun: (agentId: string, prompt: string, workingDir?: string, projectId?: string) => Promise<string>;
  stopRun: (runId: string) => Promise<void>;
  loadRuns: (agentId?: string) => Promise<void>;
  selectRun: (runId: string | null) => void;

  // Actions - Schedules
  createSchedule: (schedule: AgentScheduleCreate) => Promise<string>;
  updateSchedule: (id: string, updates: AgentScheduleUpdate) => Promise<void>;
  deleteSchedule: (id: string) => Promise<void>;
  toggleSchedule: (id: string, enabled: boolean) => Promise<void>;
  loadSchedules: (agentId?: string) => Promise<void>;

  // Actions - UI
  setFilter: (filter: AgentsFilter) => void;
  setActiveTab: (tab: AgentsTab) => void;
  setSearchQuery: (query: string) => void;
  setCreating: (creating: boolean) => void;
  setEditing: (editing: boolean) => void;

  // Event handlers for streaming
  handleRunEvent: (runId: string, event: AgentRunEvent) => void;

  // Backend integration
  initializeBackend: () => Promise<void>;
}

export const useAgentsStore = create<AgentsStoreState>()(
  persist(
    (set, get) => ({
      // Initial state
      agents: [],
      selectedAgentId: null,
      isLoadingAgents: false,

      runs: [],
      activeRunId: null,
      isLoadingRuns: false,

      schedules: [],
      isLoadingSchedules: false,

      isCreating: false,
      isEditing: false,
      filter: 'all',
      activeTab: 'agents',
      searchQuery: '',

      isInitialized: false,
      eventUnsubscribes: [],

      // ========================================================================
      // Agent Definition Actions
      // ========================================================================

      loadAgents: async (projectId?: string) => {
        set({ isLoadingAgents: true });
        try {
          if (invoke) {
            const agents = await invoke('get_agents', { projectId }) as AgentDefinition[];
            set({ agents, isLoadingAgents: false });
          } else {
            // Browser fallback with mock data
            set({ agents: getMockAgents(), isLoadingAgents: false });
          }
        } catch (error) {
          console.error('Failed to load agents:', error);
          set({ isLoadingAgents: false });
        }
      },

      createAgent: async (definition: AgentDefinitionCreate) => {
        try {
          if (invoke) {
            const agent = await invoke('create_agent', { definition }) as AgentDefinition;
            set((state) => ({ agents: [...state.agents, agent] }));
            return agent.id;
          } else {
            // Browser fallback
            const id = `agent-${Date.now()}`;
            const now = new Date().toISOString();
            const agent: AgentDefinition = {
              id,
              name: definition.name,
              description: definition.description,
              icon: definition.icon || '🤖',
              color: definition.color || '#3B82F6',
              provider: definition.provider || 'carbon',
              providerConfig: definition.providerConfig || { type: 'carbon' },
              systemPrompt: definition.systemPrompt,
              modelProvider: definition.modelProvider,
              modelName: definition.modelName,
              temperature: definition.temperature,
              maxTokens: definition.maxTokens,
              enabledTools: definition.enabledTools || [],
              toolApprovalMode: definition.toolApprovalMode || 'ask',
              customTools: definition.customTools || [],
              sandboxEnabled: definition.sandboxEnabled ?? true,
              allowedPaths: definition.allowedPaths || [],
              networkAccess: definition.networkAccess ?? true,
              isTemplate: false,
              isPublic: false,
              createdAt: now,
              updatedAt: now,
            };
            set((state) => ({ agents: [...state.agents, agent] }));
            return id;
          }
        } catch (error) {
          console.error('Failed to create agent:', error);
          throw error;
        }
      },

      updateAgent: async (id: string, updates: AgentDefinitionUpdate) => {
        try {
          if (invoke) {
            const agent = await invoke('update_agent', { id, updates }) as AgentDefinition;
            set((state) => ({
              agents: state.agents.map((a) => (a.id === id ? agent : a)),
            }));
          } else {
            // Browser fallback
            set((state) => ({
              agents: state.agents.map((a) =>
                a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a
              ),
            }));
          }
        } catch (error) {
          console.error('Failed to update agent:', error);
          throw error;
        }
      },

      deleteAgent: async (id: string) => {
        try {
          if (invoke) {
            await invoke('delete_agent', { id });
          }
          set((state) => ({
            agents: state.agents.filter((a) => a.id !== id),
            selectedAgentId: state.selectedAgentId === id ? null : state.selectedAgentId,
          }));
        } catch (error) {
          console.error('Failed to delete agent:', error);
          throw error;
        }
      },

      selectAgent: (id: string | null) => {
        set({ selectedAgentId: id, isEditing: false });
      },

      duplicateAgent: async (id: string) => {
        const { agents, createAgent } = get();
        const agent = agents.find((a) => a.id === id);
        if (!agent) throw new Error('Agent not found');

        return createAgent({
          name: `${agent.name} (Copy)`,
          description: agent.description,
          icon: agent.icon,
          color: agent.color,
          provider: agent.provider,
          providerConfig: agent.providerConfig,
          systemPrompt: agent.systemPrompt,
          modelProvider: agent.modelProvider,
          modelName: agent.modelName,
          temperature: agent.temperature,
          maxTokens: agent.maxTokens,
          enabledTools: agent.enabledTools,
          toolApprovalMode: agent.toolApprovalMode,
          customTools: agent.customTools,
          sandboxEnabled: agent.sandboxEnabled,
          allowedPaths: agent.allowedPaths,
          networkAccess: agent.networkAccess,
        });
      },

      // ========================================================================
      // Agent Run Actions
      // ========================================================================

      startRun: async (agentId: string, prompt: string, workingDir?: string, projectId?: string) => {
        try {
          const request: AgentRunCreate = {
            agentId,
            prompt,
            workingDirectory: workingDir,
            projectId,
          };

          if (invoke) {
            const run = await invoke('start_agent_run', { request }) as AgentRun;
            set((state) => ({ runs: [run, ...state.runs], activeRunId: run.id }));
            return run.id;
          } else {
            // Browser fallback
            const id = `run-${Date.now()}`;
            const { agents } = get();
            const agent = agents.find((a) => a.id === agentId);
            const run: AgentRun = {
              id,
              agentId,
              agentName: agent?.name,
              agentIcon: agent?.icon,
              agentColor: agent?.color,
              prompt,
              workingDirectory: workingDir,
              provider: agent?.provider || 'carbon',
              status: 'pending',
              events: [],
              tokensIn: 0,
              tokensOut: 0,
              costUsd: 0,
              createdAt: new Date().toISOString(),
            };
            set((state) => ({ runs: [run, ...state.runs], activeRunId: run.id }));
            return id;
          }
        } catch (error) {
          console.error('Failed to start run:', error);
          throw error;
        }
      },

      stopRun: async (runId: string) => {
        try {
          if (invoke) {
            await invoke('stop_agent_run', { runId });
          }
          set((state) => ({
            runs: state.runs.map((r) =>
              r.id === runId ? { ...r, status: 'cancelled' as const, completedAt: new Date().toISOString() } : r
            ),
          }));
        } catch (error) {
          console.error('Failed to stop run:', error);
          throw error;
        }
      },

      loadRuns: async (agentId?: string) => {
        set({ isLoadingRuns: true });
        try {
          if (invoke) {
            const runs = await invoke('get_agent_runs', { agentId, limit: 50 }) as AgentRun[];
            set({ runs, isLoadingRuns: false });
          } else {
            set({ runs: [], isLoadingRuns: false });
          }
        } catch (error) {
          console.error('Failed to load runs:', error);
          set({ isLoadingRuns: false });
        }
      },

      selectRun: (runId: string | null) => {
        set({ activeRunId: runId });
      },

      // ========================================================================
      // Schedule Actions
      // ========================================================================

      createSchedule: async (schedule: AgentScheduleCreate) => {
        try {
          if (invoke) {
            const created = await invoke('create_schedule', { schedule }) as AgentSchedule;
            set((state) => ({ schedules: [...state.schedules, created] }));
            return created.id;
          } else {
            // Browser fallback
            const id = `schedule-${Date.now()}`;
            const { agents } = get();
            const agent = agents.find((a) => a.id === schedule.agentId);
            const now = new Date().toISOString();
            const sched: AgentSchedule = {
              id,
              agentId: schedule.agentId,
              agentName: agent?.name,
              agentIcon: agent?.icon,
              agentColor: agent?.color,
              name: schedule.name,
              prompt: schedule.prompt,
              workingDirectory: schedule.workingDirectory,
              cronExpression: schedule.cronExpression,
              timezone: schedule.timezone || 'UTC',
              approvalMode: schedule.approvalMode || 'queue',
              enabled: schedule.enabled ?? true,
              runCount: 0,
              failureCount: 0,
              maxConsecutiveFailures: schedule.maxConsecutiveFailures || 3,
              timeoutMs: schedule.timeoutMs || 300000,
              createdAt: now,
              updatedAt: now,
            };
            set((state) => ({ schedules: [...state.schedules, sched] }));
            return id;
          }
        } catch (error) {
          console.error('Failed to create schedule:', error);
          throw error;
        }
      },

      updateSchedule: async (id: string, updates: AgentScheduleUpdate) => {
        try {
          if (invoke) {
            const schedule = await invoke('update_schedule', { id, updates }) as AgentSchedule;
            set((state) => ({
              schedules: state.schedules.map((s) => (s.id === id ? schedule : s)),
            }));
          } else {
            set((state) => ({
              schedules: state.schedules.map((s) =>
                s.id === id ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s
              ),
            }));
          }
        } catch (error) {
          console.error('Failed to update schedule:', error);
          throw error;
        }
      },

      deleteSchedule: async (id: string) => {
        try {
          if (invoke) {
            await invoke('delete_schedule', { id });
          }
          set((state) => ({
            schedules: state.schedules.filter((s) => s.id !== id),
          }));
        } catch (error) {
          console.error('Failed to delete schedule:', error);
          throw error;
        }
      },

      toggleSchedule: async (id: string, enabled: boolean) => {
        try {
          if (invoke) {
            const schedule = await invoke('toggle_schedule', { id, enabled }) as AgentSchedule;
            set((state) => ({
              schedules: state.schedules.map((s) => (s.id === id ? schedule : s)),
            }));
          } else {
            set((state) => ({
              schedules: state.schedules.map((s) =>
                s.id === id ? { ...s, enabled, updatedAt: new Date().toISOString() } : s
              ),
            }));
          }
        } catch (error) {
          console.error('Failed to toggle schedule:', error);
          throw error;
        }
      },

      loadSchedules: async (agentId?: string) => {
        set({ isLoadingSchedules: true });
        try {
          if (invoke) {
            const schedules = await invoke('get_schedules', { agentId }) as AgentSchedule[];
            set({ schedules, isLoadingSchedules: false });
          } else {
            set({ schedules: [], isLoadingSchedules: false });
          }
        } catch (error) {
          console.error('Failed to load schedules:', error);
          set({ isLoadingSchedules: false });
        }
      },

      // ========================================================================
      // UI Actions
      // ========================================================================

      setFilter: (filter: AgentsFilter) => set({ filter }),
      setActiveTab: (tab: AgentsTab) => set({ activeTab: tab }),
      setSearchQuery: (query: string) => set({ searchQuery: query }),
      setCreating: (creating: boolean) => set({ isCreating: creating, isEditing: false }),
      setEditing: (editing: boolean) => set({ isEditing: editing, isCreating: false }),

      // ========================================================================
      // Event Handlers
      // ========================================================================

      handleRunEvent: (runId: string, event: AgentRunEvent) => {
        set((state) => {
          const run = state.runs.find((r) => r.id === runId);
          if (!run) return state;

          const updatedRun = { ...run };
          updatedRun.events = [...run.events, event];

          switch (event.type) {
            case 'start':
              updatedRun.status = 'running';
              updatedRun.startedAt = event.timestamp;
              break;
            case 'complete':
              updatedRun.status = 'completed';
              updatedRun.completedAt = event.timestamp;
              if (event.data.tokensIn) updatedRun.tokensIn = event.data.tokensIn;
              if (event.data.tokensOut) updatedRun.tokensOut = event.data.tokensOut;
              if (event.data.costUsd) updatedRun.costUsd = event.data.costUsd;
              break;
            case 'error':
              updatedRun.status = 'failed';
              updatedRun.error = event.data.error;
              updatedRun.completedAt = event.timestamp;
              break;
            case 'approval_required':
              updatedRun.status = 'awaiting_approval';
              break;
            case 'message':
              if (event.data.content) {
                updatedRun.output = (updatedRun.output || '') + event.data.content;
              }
              break;
          }

          return {
            runs: state.runs.map((r) => (r.id === runId ? updatedRun : r)),
          };
        });
      },

      // ========================================================================
      // Backend Integration
      // ========================================================================

      initializeBackend: async () => {
        const { isInitialized, eventUnsubscribes, loadAgents, loadRuns, loadSchedules } = get();
        if (isInitialized) return;

        const tauriAvailable = await initTauri();
        if (!tauriAvailable || !listen) {
          console.log('AgentsStore: Tauri not available, running in browser mode');
          set({ isInitialized: true });
          // Load mock data
          await loadAgents();
          return;
        }

        // Subscribe to run events
        const unsubscribeRunStart = await listen('agent_run:start', (event) => {
          const payload = event.payload as { run_id: string; agent_id: string };
          console.log('Agent run started:', payload);
        });

        const unsubscribeRunStatus = await listen('agent_run:status', (event) => {
          const payload = event.payload as { run_id: string; status: string };
          console.log('Agent run status:', payload);
          set((state) => ({
            runs: state.runs.map((r) =>
              r.id === payload.run_id
                ? { ...r, status: payload.status as AgentRun['status'] }
                : r
            ),
          }));
        });

        const unsubscribeRunEvent = await listen('agent_run:event', (event) => {
          const payload = event.payload as { run_id: string; event: AgentRunEvent };
          get().handleRunEvent(payload.run_id, payload.event);
        });

        const unsubscribeRunComplete = await listen('agent_run:complete', (event) => {
          const payload = event.payload as {
            run_id: string;
            status: string;
            output?: string;
            error?: string;
            tokens_in?: number;
            tokens_out?: number;
          };
          console.log('Agent run complete:', payload);
          set((state) => ({
            runs: state.runs.map((r) =>
              r.id === payload.run_id
                ? {
                    ...r,
                    status: payload.status as AgentRun['status'],
                    output: payload.output,
                    error: payload.error,
                    tokensIn: payload.tokens_in ?? r.tokensIn,
                    tokensOut: payload.tokens_out ?? r.tokensOut,
                    completedAt: new Date().toISOString(),
                  }
                : r
            ),
          }));
        });

        const unsubscribeRunStopped = await listen('agent_run:stopped', (event) => {
          const payload = event.payload as { run_id: string };
          console.log('Agent run stopped:', payload.run_id);
          set((state) => ({
            runs: state.runs.map((r) =>
              r.id === payload.run_id
                ? { ...r, status: 'cancelled' as const, completedAt: new Date().toISOString() }
                : r
            ),
          }));
        });

        // Clean up previous subscriptions
        eventUnsubscribes.forEach((unsub) => unsub());

        set({
          isInitialized: true,
          eventUnsubscribes: [
            unsubscribeRunStart,
            unsubscribeRunStatus,
            unsubscribeRunEvent,
            unsubscribeRunComplete,
            unsubscribeRunStopped,
          ],
        });

        // Load initial data
        await Promise.all([loadAgents(), loadRuns(), loadSchedules()]);
      },
    }),
    {
      name: 'carbon-agents',
      partialize: (state) => ({
        filter: state.filter,
        activeTab: state.activeTab,
      }),
    }
  )
);

// ============================================================================
// Mock Data for Browser Development
// ============================================================================

function getMockAgents(): AgentDefinition[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'template-code-reviewer',
      name: 'Code Reviewer',
      description: 'Reviews code and suggests improvements for quality, performance, and best practices',
      icon: '🔍',
      color: '#3B82F6',
      provider: 'carbon',
      providerConfig: { type: 'carbon' },
      systemPrompt: 'You are an expert code reviewer...',
      enabledTools: ['read_file', 'glob', 'grep'],
      toolApprovalMode: 'auto',
      customTools: [],
      sandboxEnabled: true,
      allowedPaths: [],
      networkAccess: false,
      isTemplate: true,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'template-test-writer',
      name: 'Test Writer',
      description: 'Generates comprehensive unit and integration tests for your code',
      icon: '🧪',
      color: '#10B981',
      provider: 'carbon',
      providerConfig: { type: 'carbon' },
      systemPrompt: 'You are an expert test engineer...',
      enabledTools: ['read_file', 'write_file', 'glob', 'grep', 'bash'],
      toolApprovalMode: 'ask',
      customTools: [],
      sandboxEnabled: true,
      allowedPaths: [],
      networkAccess: false,
      isTemplate: true,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'template-docs-generator',
      name: 'Documentation Generator',
      description: 'Creates and updates documentation for your codebase',
      icon: '📝',
      color: '#8B5CF6',
      provider: 'carbon',
      providerConfig: { type: 'carbon' },
      systemPrompt: 'You are a technical documentation specialist...',
      enabledTools: ['read_file', 'write_file', 'edit_file', 'glob', 'grep'],
      toolApprovalMode: 'ask',
      customTools: [],
      sandboxEnabled: true,
      allowedPaths: [],
      networkAccess: false,
      isTemplate: true,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'template-security-scanner',
      name: 'Security Scanner',
      description: 'Analyzes code for security vulnerabilities and suggests fixes',
      icon: '🛡️',
      color: '#EF4444',
      provider: 'carbon',
      providerConfig: { type: 'carbon' },
      systemPrompt: 'You are a security expert...',
      enabledTools: ['read_file', 'glob', 'grep', 'bash'],
      toolApprovalMode: 'auto',
      customTools: [],
      sandboxEnabled: true,
      allowedPaths: [],
      networkAccess: false,
      isTemplate: true,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

// ============================================================================
// Selectors
// ============================================================================

export const selectFilteredAgents = (state: AgentsStoreState) => {
  const { agents, filter, searchQuery } = state;

  let filtered = agents;

  // Apply filter
  switch (filter) {
    case 'mine':
      filtered = filtered.filter((a) => !a.isTemplate);
      break;
    case 'templates':
      filtered = filtered.filter((a) => a.isTemplate);
      break;
  }

  // Apply search
  if (searchQuery) {
    const query = searchQuery.toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.name.toLowerCase().includes(query) ||
        a.description?.toLowerCase().includes(query)
    );
  }

  return filtered;
};

export const selectSelectedAgent = (state: AgentsStoreState) => {
  const { agents, selectedAgentId } = state;
  return agents.find((a) => a.id === selectedAgentId) || null;
};

export const selectAgentRuns = (state: AgentsStoreState, agentId?: string) => {
  const { runs } = state;
  if (agentId) {
    return runs.filter((r) => r.agentId === agentId);
  }
  return runs;
};

export const selectAgentSchedules = (state: AgentsStoreState, agentId?: string) => {
  const { schedules } = state;
  if (agentId) {
    return schedules.filter((s) => s.agentId === agentId);
  }
  return schedules;
};
