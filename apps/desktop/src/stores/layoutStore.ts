import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type MainTab = 'chat' | 'files' | 'terminal' | 'generate' | 'agents';

interface LayoutState {
  // Active tab in main area
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;

  // Sidebar collapsed state
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      activeTab: 'chat',
      setActiveTab: (tab) => set({ activeTab: tab }),

      sidebarCollapsed: false,
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
    }),
    {
      name: 'carbon-layout',
      partialize: (state) => ({
        activeTab: state.activeTab,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);
