import { create } from 'zustand';

interface TerminalState {
  // Active terminal ID
  activeTerminalId: string | null;
  setActiveTerminalId: (id: string | null) => void;

  // Pending command to execute (set from outside, consumed by TerminalView)
  pendingCommand: string | null;
  setPendingCommand: (command: string | null) => void;
  consumePendingCommand: () => string | null;

  // Request to create a new terminal with a command
  requestTerminalWithCommand: (command: string) => void;
}

export const useTerminalStore = create<TerminalState>()((set, get) => ({
  activeTerminalId: null,
  setActiveTerminalId: (id) => set({ activeTerminalId: id }),

  pendingCommand: null,
  setPendingCommand: (command) => set({ pendingCommand: command }),
  consumePendingCommand: () => {
    const command = get().pendingCommand;
    set({ pendingCommand: null });
    return command;
  },

  requestTerminalWithCommand: (command) => {
    set({ pendingCommand: command });
  },
}));
