import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generateId } from '@/lib/utils';

export interface Project {
  id: string;
  name: string;
  path: string;
  isActive?: boolean;
  createdAt: string;
  lastOpenedAt: string;
}

interface ProjectState {
  projects: Project[];
  activeProjectId: string | null;

  // Actions
  addProject: (name: string, path: string) => string;
  removeProject: (id: string) => void;
  setActiveProject: (id: string | null) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: [],
      activeProjectId: null,

      addProject: (name, path) => {
        const id = generateId();
        const now = new Date().toISOString();
        const project: Project = {
          id,
          name,
          path,
          createdAt: now,
          lastOpenedAt: now,
        };

        set((state) => ({
          projects: [project, ...state.projects],
          activeProjectId: id,
        }));

        return id;
      },

      removeProject: (id) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          activeProjectId: state.activeProjectId === id ? null : state.activeProjectId,
        }));
      },

      setActiveProject: (id) => {
        set((state) => ({
          activeProjectId: id,
          projects: state.projects.map((p) => ({
            ...p,
            isActive: p.id === id,
            lastOpenedAt: p.id === id ? new Date().toISOString() : p.lastOpenedAt,
          })),
        }));
      },

      updateProject: (id, updates) => {
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, ...updates } : p
          ),
        }));
      },
    }),
    {
      name: 'carbon-projects',
    }
  )
);
