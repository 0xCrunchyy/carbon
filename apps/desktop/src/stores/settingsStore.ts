import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ModelProvider, ModelSelection, ProviderConfig, FrameworkId, FrameworkSelection } from '@carbon/shared/types';

export type PrivacyMode = 'standard' | 'local' | 'airgapped';

interface SettingsState {
  // API Keys (stored securely via Tauri)
  providers: Record<ModelProvider, ProviderConfig>;

  // Model preferences
  defaultModel: ModelSelection;

  // Framework preferences (for external AI CLIs)
  selectedFramework: FrameworkSelection;

  // Privacy settings
  privacyMode: PrivacyMode;
  encryptDatabase: boolean;
  clearHistoryOnClose: boolean;
  disablePersistence: boolean;

  // Appearance
  theme: 'dark' | 'light' | 'system';
  fontSize: number;
  fontFamily: 'mono' | 'sans';

  // Behavior
  autoApproveReads: boolean;
  autoApproveWrites: boolean;
  showThinking: boolean;
  streamResponses: boolean;

  // Actions
  setProvider: (provider: ModelProvider, config: Partial<ProviderConfig>) => void;
  setDefaultModel: (model: ModelSelection) => void;
  setSelectedFramework: (framework: FrameworkSelection) => void;
  setPrivacyMode: (mode: PrivacyMode) => void;
  setTheme: (theme: 'dark' | 'light' | 'system') => void;
  updateSettings: (settings: Partial<SettingsState>) => void;
}

const defaultProviders: Record<ModelProvider, ProviderConfig> = {
  anthropic: {
    provider: 'anthropic',
    isActive: false,
    models: [],
  },
  openai: {
    provider: 'openai',
    isActive: false,
    models: [],
  },
  google: {
    provider: 'google',
    isActive: false,
    models: [],
  },
  mistral: {
    provider: 'mistral',
    isActive: false,
    models: [],
  },
  ollama: {
    provider: 'ollama',
    endpoint: 'http://localhost:11434',
    isActive: false,
    models: [],
  },
  lmstudio: {
    provider: 'lmstudio',
    endpoint: 'http://localhost:1234',
    isActive: false,
    models: [],
  },
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      providers: defaultProviders,

      defaultModel: {
        provider: 'anthropic',
        model: 'claude-sonnet-4-5',
        temperature: 0.7,
      },

      selectedFramework: {
        framework: 'none',
        enabled: false,
      },

      privacyMode: 'standard',
      encryptDatabase: false,
      clearHistoryOnClose: false,
      disablePersistence: false,

      theme: 'dark',
      fontSize: 14,
      fontFamily: 'mono',

      autoApproveReads: true,
      autoApproveWrites: false,
      showThinking: true,
      streamResponses: true,

      setProvider: (provider, config) => {
        set((state) => ({
          providers: {
            ...state.providers,
            [provider]: { ...state.providers[provider], ...config },
          },
        }));
      },

      setDefaultModel: (model) => {
        set({ defaultModel: model });
      },

      setSelectedFramework: (framework) => {
        set({ selectedFramework: framework });
      },

      setPrivacyMode: (mode) => {
        set({ privacyMode: mode });
      },

      setTheme: (theme) => {
        set({ theme });
      },

      updateSettings: (settings) => {
        set(settings);
      },
    }),
    {
      name: 'carbon-settings',
      partialize: (state) => ({
        defaultModel: state.defaultModel,
        selectedFramework: state.selectedFramework,
        privacyMode: state.privacyMode,
        encryptDatabase: state.encryptDatabase,
        clearHistoryOnClose: state.clearHistoryOnClose,
        disablePersistence: state.disablePersistence,
        theme: state.theme,
        fontSize: state.fontSize,
        fontFamily: state.fontFamily,
        autoApproveReads: state.autoApproveReads,
        autoApproveWrites: state.autoApproveWrites,
        showThinking: state.showThinking,
        streamResponses: state.streamResponses,
      }),
    }
  )
);
