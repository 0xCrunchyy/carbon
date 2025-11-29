import { create } from 'zustand';
import { generateId } from '@/lib/utils';

export type MemoryType = 'fact' | 'preference' | 'instruction' | 'context' | 'pattern' | 'decision';
export type MemoryScope = 'global' | 'project';

export interface MemoryItem {
  id: string;
  memory_type: MemoryType;
  scope: MemoryScope;
  content: string;
  source?: string;
  created_at: string;
  project_path?: string;
}

interface MemoryState {
  memories: MemoryItem[];
  isLoading: boolean;
  error: string | null;

  // Actions
  loadMemories: (scope: MemoryScope, projectPath?: string) => Promise<void>;
  addMemory: (memory: {
    type: MemoryType;
    content: string;
    source?: string;
    scope?: MemoryScope;
    projectPath?: string;
  }) => Promise<string>;
  removeMemory: (id: string, scope: MemoryScope, projectPath?: string) => Promise<void>;
  getMemoriesForProject: (projectPath?: string) => MemoryItem[];
  getMemoryCount: () => number;
}

// Lazy load Tauri
let invoke: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null;

async function initTauri() {
  if (invoke) return true;
  try {
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
    invoke = tauriInvoke;
    return true;
  } catch {
    console.log('[MemoryStore] Not in Tauri environment');
    return false;
  }
}

export const useMemoryStore = create<MemoryState>()((set, get) => ({
  memories: [],
  isLoading: false,
  error: null,

  loadMemories: async (scope: MemoryScope, projectPath?: string) => {
    const hasTauri = await initTauri();
    if (!hasTauri || !invoke) {
      console.log('[MemoryStore] Tauri not available, using empty memories');
      return;
    }

    set({ isLoading: true, error: null });

    try {
      const memories = await invoke('get_file_memories', {
        request: {
          scope,
          project_path: projectPath,
        },
      }) as MemoryItem[];

      // Merge with existing memories from other scopes
      set((state) => {
        const otherMemories = state.memories.filter((m) => {
          if (scope === 'global') return m.scope !== 'global';
          return m.project_path !== projectPath;
        });
        return {
          memories: [...memories, ...otherMemories],
          isLoading: false,
        };
      });
    } catch (error) {
      console.error('[MemoryStore] Failed to load memories:', error);
      set({
        error: error instanceof Error ? error.message : 'Failed to load memories',
        isLoading: false,
      });
    }
  },

  addMemory: async (memory) => {
    const id = generateId();
    const scope = memory.scope || 'global';

    const hasTauri = await initTauri();
    if (!hasTauri || !invoke) {
      // Fallback: just add to local state
      const now = new Date().toISOString();
      const newMemory: MemoryItem = {
        id,
        memory_type: memory.type,
        scope,
        content: memory.content,
        source: memory.source,
        created_at: now,
        project_path: memory.projectPath,
      };
      set((state) => ({
        memories: [newMemory, ...state.memories],
      }));
      return id;
    }

    try {
      await invoke('append_memory_to_file', {
        request: {
          id,
          scope,
          memory_type: memory.type,
          content: memory.content,
          source: memory.source,
          project_path: memory.projectPath,
        },
      });

      // Add to local state
      const now = new Date().toISOString();
      const newMemory: MemoryItem = {
        id,
        memory_type: memory.type,
        scope,
        content: memory.content,
        source: memory.source,
        created_at: now,
        project_path: memory.projectPath,
      };

      set((state) => ({
        memories: [newMemory, ...state.memories],
      }));

      return id;
    } catch (error) {
      console.error('[MemoryStore] Failed to add memory:', error);
      throw error;
    }
  },

  removeMemory: async (id: string, scope: MemoryScope, projectPath?: string) => {
    const hasTauri = await initTauri();
    if (!hasTauri || !invoke) {
      // Fallback: just remove from local state
      set((state) => ({
        memories: state.memories.filter((m) => m.id !== id),
      }));
      return;
    }

    try {
      await invoke('delete_file_memory', {
        request: {
          scope,
          memory_id: id,
          project_path: projectPath,
        },
      });

      set((state) => ({
        memories: state.memories.filter((m) => m.id !== id),
      }));
    } catch (error) {
      console.error('[MemoryStore] Failed to remove memory:', error);
      throw error;
    }
  },

  getMemoriesForProject: (projectPath?: string) => {
    const { memories } = get();
    if (!projectPath) {
      // Return global memories only
      return memories.filter((m) => m.scope === 'global');
    }
    // Return global memories + project-specific memories
    return memories.filter(
      (m) => m.scope === 'global' || m.project_path === projectPath
    );
  },

  getMemoryCount: () => get().memories.length,
}));
