import { create } from 'zustand';

export interface SearchResult {
  file_path: string;
  line_number: number;
  line_content: string;
  before_context: string[];
  after_context: string[];
  project_path: string | null;
  conversation_id: string | null;
  memory_type: string | null;
}

export type SearchScope = 'all' | 'global' | 'project' | 'conversation';
export type FileType = 'all' | 'conversations' | 'memories';

interface SearchState {
  // State
  query: string;
  scope: SearchScope;
  fileType: FileType;
  results: SearchResult[];
  isSearching: boolean;
  error: string | null;
  isOpen: boolean;

  // Actions
  setQuery: (query: string) => void;
  setScope: (scope: SearchScope) => void;
  setFileType: (fileType: FileType) => void;
  setResults: (results: SearchResult[]) => void;
  setIsSearching: (isSearching: boolean) => void;
  setError: (error: string | null) => void;
  openSearch: () => void;
  closeSearch: () => void;
  toggleSearch: () => void;
  clearSearch: () => void;
  search: (projectPath?: string, conversationId?: string) => Promise<void>;
}

// Lazy load Tauri
let invoke: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null;

async function initTauri() {
  if (invoke) return;
  try {
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
    invoke = tauriInvoke;
  } catch {
    console.log('[SearchStore] Not in Tauri environment');
  }
}

export const useSearchStore = create<SearchState>()((set, get) => ({
  // Initial state
  query: '',
  scope: 'all',
  fileType: 'all',
  results: [],
  isSearching: false,
  error: null,
  isOpen: false,

  // Actions
  setQuery: (query) => set({ query }),
  setScope: (scope) => set({ scope }),
  setFileType: (fileType) => set({ fileType }),
  setResults: (results) => set({ results }),
  setIsSearching: (isSearching) => set({ isSearching }),
  setError: (error) => set({ error }),

  openSearch: () => set({ isOpen: true }),
  closeSearch: () => set({ isOpen: false, query: '', results: [], error: null }),
  toggleSearch: () => set((state) => ({ isOpen: !state.isOpen })),

  clearSearch: () => set({ query: '', results: [], error: null }),

  search: async (projectPath?: string, conversationId?: string) => {
    const { query, scope, fileType } = get();

    if (!query.trim()) {
      set({ results: [], error: null });
      return;
    }

    await initTauri();
    if (!invoke) {
      set({ error: 'Search is only available in the desktop app' });
      return;
    }

    set({ isSearching: true, error: null });

    try {
      const results = await invoke('search_memory_files', {
        request: {
          query: query.trim(),
          scope: scope === 'all' ? null : scope,
          project_path: projectPath,
          conversation_id: conversationId,
          file_type: fileType === 'all' ? null : fileType,
          context_lines: 2,
          max_results: 50,
        },
      }) as SearchResult[];

      set({ results, isSearching: false });
    } catch (error) {
      console.error('[SearchStore] Search failed:', error);
      set({
        error: error instanceof Error ? error.message : 'Search failed',
        isSearching: false,
        results: [],
      });
    }
  },
}));
