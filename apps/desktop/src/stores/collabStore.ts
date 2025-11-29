import { create } from 'zustand';
import { generateId } from '@/lib/utils';
import {
  YjsCollaborationProvider,
  type AwarenessState,
} from '@/lib/collaboration';
import type {
  CollabSession,
  Participant,
  SessionRole,
  ConnectionMode,
  CursorPosition,
} from '@carbon/shared/types';

interface CollabState {
  // Session state
  currentSession: CollabSession | null;
  isHost: boolean;
  myRole: SessionRole;
  myId: string;
  myName: string;

  // Participants
  participants: Participant[];

  // Connection state
  connectionMode: ConnectionMode;
  isConnecting: boolean;
  isConnected: boolean;
  connectionError: string | null;

  // Yjs provider
  provider: YjsCollaborationProvider | null;

  // Actions
  createSession: (name: string, mode?: ConnectionMode) => string;
  joinSession: (sessionId: string, sessionName?: string) => Promise<void>;
  leaveSession: () => void;

  addParticipant: (participant: Omit<Participant, 'joinedAt'>) => void;
  removeParticipant: (id: string) => void;
  updateParticipant: (id: string, updates: Partial<Participant>) => void;

  setRole: (participantId: string, role: SessionRole) => void;
  passDriver: (toParticipantId: string) => void;

  setConnectionError: (error: string | null) => void;
  setConnecting: (isConnecting: boolean) => void;

  // Collaboration actions
  updateCursor: (cursor: CursorPosition | null) => void;
  setTyping: (isTyping: boolean) => void;
  setMyName: (name: string) => void;
}

// Helper to convert awareness states to participants
function awarenessToParticipants(
  states: Map<number, AwarenessState>,
  myId: string,
  hostId: string
): Participant[] {
  const participants: Participant[] = [];

  states.forEach((state) => {
    if (state && state.id) {
      participants.push({
        id: state.id,
        name: state.name || 'Anonymous',
        role: state.id === hostId ? 'host' : 'navigator',
        isOnline: true,
        cursor: state.cursor || undefined,
        isTyping: state.isTyping,
        joinedAt: new Date().toISOString(),
      });
    }
  });

  return participants;
}

export const useCollabStore = create<CollabState>((set, get) => ({
  currentSession: null,
  isHost: false,
  myRole: 'navigator',
  myId: generateId(),
  myName: 'You',
  participants: [],
  connectionMode: 'p2p',
  isConnecting: false,
  isConnected: false,
  connectionError: null,
  provider: null,

  createSession: (name, mode = 'p2p') => {
    const sessionId = generateId();
    const { myId, myName } = get();

    console.log('[CollabStore] Creating session:', { sessionId, name, myId, myName });

    // Clean up existing provider if any
    const existingProvider = get().provider;
    if (existingProvider) {
      console.log('[CollabStore] Cleaning up existing provider');
      existingProvider.disconnect();
    }

    const session: CollabSession = {
      id: sessionId,
      name,
      hostId: myId,
      mode,
      participants: [],
      createdAt: new Date().toISOString(),
      isActive: true,
    };

    // Create Yjs provider
    const provider = new YjsCollaborationProvider(
      sessionId,
      myId,
      myName,
      {
        onPeersChange: (peers) => {
          console.log('[CollabStore] Peers changed:', peers.length);
        },
        onAwarenessChange: (states) => {
          console.log('[CollabStore] Awareness changed, states count:', states.size);
          const { currentSession } = get();
          if (currentSession) {
            const participants = awarenessToParticipants(
              states,
              myId,
              currentSession.hostId
            );
            console.log('[CollabStore] Updated participants:', participants.length);
            set({ participants });
          }
        },
        onSynced: () => {
          console.log('[CollabStore] Session synced!');
          set({ isConnected: true, isConnecting: false });
        },
        onConnectionError: (error) => {
          console.error('[CollabStore] Connection error:', error);
          set({ connectionError: error.message, isConnecting: false });
        },
      }
    );

    // Set session metadata
    provider.setSessionMeta('name', name);
    provider.setSessionMeta('hostId', myId);
    provider.setSessionMeta('createdAt', new Date().toISOString());

    // Connect to the room
    provider.connect();

    const hostParticipant: Participant = {
      id: myId,
      name: myName,
      role: 'host',
      isOnline: true,
      joinedAt: new Date().toISOString(),
    };

    set({
      currentSession: session,
      isHost: true,
      myRole: 'host',
      participants: [hostParticipant],
      connectionMode: mode,
      provider,
      isConnecting: true,
    });

    console.log('[CollabStore] Session created, waiting for connection...');
    return sessionId;
  },

  joinSession: async (sessionId, sessionName = 'Session') => {
    const { myId, myName } = get();

    console.log('[CollabStore] Joining session:', { sessionId, myId, myName });

    // Clean up existing provider if any
    const existingProvider = get().provider;
    if (existingProvider) {
      console.log('[CollabStore] Cleaning up existing provider');
      existingProvider.disconnect();
    }

    set({ isConnecting: true, connectionError: null });

    // Create Yjs provider
    const provider = new YjsCollaborationProvider(
      sessionId,
      myId,
      myName,
      {
        onPeersChange: (peers) => {
          console.log('[CollabStore] Peers changed:', peers.length);
        },
        onAwarenessChange: (states) => {
          console.log('[CollabStore] Awareness changed, states count:', states.size);
          const { currentSession } = get();
          if (currentSession) {
            const participants = awarenessToParticipants(
              states,
              myId,
              currentSession.hostId
            );
            console.log('[CollabStore] Updated participants:', participants.length);
            set({ participants });
          }
        },
        onSynced: () => {
          console.log('[CollabStore] Session synced!');
          // Get session metadata from host
          const hostId = provider.getSessionMeta('hostId') as string || sessionId;
          const name = provider.getSessionMeta('name') as string || sessionName;

          console.log('[CollabStore] Session metadata:', { hostId, name });

          const session: CollabSession = {
            id: sessionId,
            name,
            hostId,
            mode: 'p2p',
            participants: [],
            createdAt: provider.getSessionMeta('createdAt') as string || new Date().toISOString(),
            isActive: true,
          };

          set({
            currentSession: session,
            isConnected: true,
            isConnecting: false,
          });
        },
        onConnectionError: (error) => {
          console.error('[CollabStore] Connection error:', error);
          set({ connectionError: error.message, isConnecting: false });
        },
      }
    );

    // Connect to the room
    provider.connect();

    const meAsParticipant: Participant = {
      id: myId,
      name: myName,
      role: 'navigator',
      isOnline: true,
      joinedAt: new Date().toISOString(),
    };

    set({
      isHost: false,
      myRole: 'navigator',
      participants: [meAsParticipant],
      provider,
    });

    console.log('[CollabStore] Join initiated, waiting for sync...');
  },

  leaveSession: () => {
    const { provider } = get();

    if (provider) {
      provider.disconnect();
    }

    set({
      currentSession: null,
      isHost: false,
      myRole: 'navigator',
      participants: [],
      connectionError: null,
      isConnecting: false,
      isConnected: false,
      provider: null,
    });
  },

  addParticipant: (participant) => {
    const newParticipant: Participant = {
      ...participant,
      joinedAt: new Date().toISOString(),
    };

    set((state) => ({
      participants: [...state.participants, newParticipant],
    }));
  },

  removeParticipant: (id) => {
    set((state) => ({
      participants: state.participants.filter((p) => p.id !== id),
    }));
  },

  updateParticipant: (id, updates) => {
    set((state) => ({
      participants: state.participants.map((p) =>
        p.id === id ? { ...p, ...updates } : p
      ),
    }));
  },

  setRole: (participantId, role) => {
    const { myId, isHost } = get();
    if (!isHost) return; // Only host can change roles

    set((state) => ({
      participants: state.participants.map((p) =>
        p.id === participantId ? { ...p, role } : p
      ),
      myRole: participantId === myId ? role : state.myRole,
    }));
  },

  passDriver: (toParticipantId) => {
    const { myId, myRole } = get();
    if (myRole !== 'driver' && myRole !== 'host') return;

    set((state) => ({
      participants: state.participants.map((p) => {
        if (p.id === toParticipantId) {
          return { ...p, role: 'driver' };
        }
        if (p.id === myId && p.role === 'driver') {
          return { ...p, role: 'navigator' };
        }
        return p;
      }),
      myRole: state.myRole === 'driver' ? 'navigator' : state.myRole,
    }));
  },

  setConnectionError: (error) => {
    set({ connectionError: error, isConnecting: false });
  },

  setConnecting: (isConnecting) => {
    set({ isConnecting });
  },

  // Collaboration actions
  updateCursor: (cursor) => {
    const { provider } = get();
    if (provider) {
      provider.updateCursor(cursor);
    }
  },

  setTyping: (isTyping) => {
    const { provider } = get();
    if (provider) {
      provider.setTyping(isTyping);
    }
  },

  setMyName: (name) => {
    set({ myName: name });
  },
}));
