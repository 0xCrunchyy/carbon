import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface ProviderState {
  hasKey: boolean;
  isActive: boolean;
  lastTested?: string;
}

interface ApiKeysState {
  providers: Record<string, ProviderState>;
  setProviderState: (providerId: string, state: Partial<ProviderState>) => void;
  getProviderState: (providerId: string) => ProviderState;
}

const defaultProviderState: ProviderState = {
  hasKey: false,
  isActive: false,
};

export const useApiKeysStore = create<ApiKeysState>()(
  persist(
    (set, get) => ({
      providers: {},

      setProviderState: (providerId, state) => {
        set((prev) => ({
          providers: {
            ...prev.providers,
            [providerId]: {
              ...defaultProviderState,
              ...prev.providers[providerId],
              ...state,
            },
          },
        }));
      },

      getProviderState: (providerId) => {
        return get().providers[providerId] || defaultProviderState;
      },
    }),
    {
      name: 'carbon-api-keys',
    }
  )
);
