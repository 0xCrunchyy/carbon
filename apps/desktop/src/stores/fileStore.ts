import { create } from 'zustand';

export interface OpenFile {
  path: string;
  name: string;
  content: string;
  language: string;
  isDirty: boolean;
  originalContent: string;
}

export interface FileInfo {
  path: string;
  name: string;
  is_dir: boolean;
  size?: number;
  modified?: string;
}

interface FileState {
  // Tree state
  expandedDirs: string[];
  directoryContents: Record<string, FileInfo[]>;
  loadingDirs: string[];

  // Editor state
  openFiles: OpenFile[];
  activeFilePath: string | null;

  // Tree actions
  toggleDir: (path: string) => void;
  setDirectoryContents: (path: string, contents: FileInfo[]) => void;
  setLoadingDir: (path: string, loading: boolean) => void;
  collapseAllDirs: () => void;

  // Editor actions
  openFile: (file: OpenFile) => void;
  closeFile: (path: string) => void;
  setActiveFile: (path: string | null) => void;
  updateFileContent: (path: string, content: string) => void;
  markFileSaved: (path: string) => void;
  closeAllFiles: () => void;
}

// Helper to detect language from file extension
export function detectLanguage(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const langMap: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    json: 'json',
    md: 'markdown',
    rs: 'rust',
    py: 'python',
    go: 'go',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    h: 'c',
    hpp: 'cpp',
    html: 'html',
    css: 'css',
    scss: 'scss',
    sass: 'scss',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'toml',
    xml: 'xml',
    sql: 'sql',
    sh: 'shell',
    bash: 'shell',
    zsh: 'shell',
    rb: 'ruby',
    php: 'php',
    swift: 'swift',
    kt: 'kotlin',
    vue: 'vue',
    svelte: 'svelte',
  };
  return langMap[ext] || 'plaintext';
}

export const useFileStore = create<FileState>((set, get) => ({
  // Initial state
  expandedDirs: [],
  directoryContents: {},
  loadingDirs: [],
  openFiles: [],
  activeFilePath: null,

  // Tree actions
  toggleDir: (path) => {
    set((state) => {
      const isExpanded = state.expandedDirs.includes(path);
      return {
        expandedDirs: isExpanded
          ? state.expandedDirs.filter((d) => d !== path)
          : [...state.expandedDirs, path],
      };
    });
  },

  setDirectoryContents: (path, contents) => {
    set((state) => ({
      directoryContents: {
        ...state.directoryContents,
        [path]: contents,
      },
    }));
  },

  setLoadingDir: (path, loading) => {
    set((state) => ({
      loadingDirs: loading
        ? [...state.loadingDirs, path]
        : state.loadingDirs.filter((d) => d !== path),
    }));
  },

  collapseAllDirs: () => {
    set({ expandedDirs: [] });
  },

  // Editor actions
  openFile: (file) => {
    set((state) => {
      // Check if file is already open
      const existingIndex = state.openFiles.findIndex((f) => f.path === file.path);
      if (existingIndex !== -1) {
        // Just activate it
        return { activeFilePath: file.path };
      }

      // Add new file
      return {
        openFiles: [...state.openFiles, file],
        activeFilePath: file.path,
      };
    });
  },

  closeFile: (path) => {
    set((state) => {
      const newOpenFiles = state.openFiles.filter((f) => f.path !== path);
      let newActivePath = state.activeFilePath;

      // If closing the active file, activate another one
      if (state.activeFilePath === path) {
        const closedIndex = state.openFiles.findIndex((f) => f.path === path);
        if (newOpenFiles.length > 0) {
          // Activate the previous file, or the first one
          const newIndex = Math.min(closedIndex, newOpenFiles.length - 1);
          newActivePath = newOpenFiles[newIndex]?.path || null;
        } else {
          newActivePath = null;
        }
      }

      return {
        openFiles: newOpenFiles,
        activeFilePath: newActivePath,
      };
    });
  },

  setActiveFile: (path) => {
    set({ activeFilePath: path });
  },

  updateFileContent: (path, content) => {
    set((state) => ({
      openFiles: state.openFiles.map((f) =>
        f.path === path
          ? { ...f, content, isDirty: content !== f.originalContent }
          : f
      ),
    }));
  },

  markFileSaved: (path) => {
    set((state) => ({
      openFiles: state.openFiles.map((f) =>
        f.path === path
          ? { ...f, isDirty: false, originalContent: f.content }
          : f
      ),
    }));
  },

  closeAllFiles: () => {
    set({ openFiles: [], activeFilePath: null });
  },
}));
