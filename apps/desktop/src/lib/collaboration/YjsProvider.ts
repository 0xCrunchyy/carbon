import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import type { Participant, CursorPosition } from '@carbon/shared/types';

export interface CollaborationCallbacks {
  onPeersChange: (peers: string[]) => void;
  onAwarenessChange: (states: Map<number, AwarenessState>) => void;
  onSynced: () => void;
  onConnectionError: (error: Error) => void;
}

export interface AwarenessState {
  id: string;
  name: string;
  color: string;
  cursor: CursorPosition | null;
  isTyping: boolean;
}

export interface SharedMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  authorId: string;
}

// Signaling servers for WebRTC
const SIGNALING_SERVERS = [
  'wss://signaling.yjs.dev',
  'wss://y-webrtc-signaling-eu.herokuapp.com',
  'wss://y-webrtc-signaling-us.herokuapp.com',
];

export class YjsCollaborationProvider {
  private doc: Y.Doc;
  private provider: WebrtcProvider | null = null;
  private roomId: string;
  private callbacks: CollaborationCallbacks;
  private localUserId: string;
  private localUserName: string;

  // Shared data structures
  private messages: Y.Array<SharedMessage>;
  private presence: Y.Map<AwarenessState>;
  private sessionMeta: Y.Map<unknown>;

  constructor(
    roomId: string,
    localUserId: string,
    localUserName: string,
    callbacks: CollaborationCallbacks
  ) {
    this.roomId = `carbon-session-${roomId}`;
    this.localUserId = localUserId;
    this.localUserName = localUserName;
    this.callbacks = callbacks;

    // Initialize Yjs document
    this.doc = new Y.Doc();

    // Initialize shared data structures
    this.messages = this.doc.getArray<SharedMessage>('messages');
    this.presence = this.doc.getMap<AwarenessState>('presence');
    this.sessionMeta = this.doc.getMap<unknown>('sessionMeta');
  }

  connect(): void {
    if (this.provider) {
      console.log('[Collab] Provider already exists, skipping connection');
      return;
    }

    console.log('[Collab] Connecting to room:', this.roomId);
    console.log('[Collab] User:', this.localUserName, '(', this.localUserId, ')');

    try {
      this.provider = new WebrtcProvider(this.roomId, this.doc, {
        signaling: SIGNALING_SERVERS,
        password: undefined,
        awareness: undefined,
        maxConns: 20 + Math.floor(Math.random() * 15),
        filterBcConns: true,
        peerOpts: {},
      });

      console.log('[Collab] WebRTC provider created');

      // Set up awareness for local user
      const awareness = this.provider.awareness;

      const localState: AwarenessState = {
        id: this.localUserId,
        name: this.localUserName,
        color: this.getRandomColor(),
        cursor: null,
        isTyping: false,
      };

      awareness.setLocalState(localState);
      console.log('[Collab] Local awareness state set:', localState);

      // Listen for awareness changes
      awareness.on('change', () => {
        const states = new Map<number, AwarenessState>();
        awareness.getStates().forEach((state, clientId) => {
          if (state && typeof state === 'object') {
            states.set(clientId, state as AwarenessState);
          }
        });
        console.log('[Collab] Awareness changed, total peers:', states.size);
        this.callbacks.onAwarenessChange(states);
      });

      // Listen for peer connections
      this.provider.on('peers', ({ added, removed, webrtcPeers }: {
        added: string[];
        removed: string[];
        webrtcPeers: string[]
      }) => {
        console.log('[Collab] Peers changed:', { added, removed, total: webrtcPeers.length });
        this.callbacks.onPeersChange(webrtcPeers);
      });

      // Listen for sync status
      this.provider.on('synced', ({ synced }: { synced: boolean }) => {
        console.log('[Collab] Sync status:', synced);
        if (synced) {
          this.callbacks.onSynced();
        }
      });

      // Handle connection status
      this.provider.on('status', ({ connected }: { connected: boolean }) => {
        console.log('[Collab] Connection status:', connected ? 'connected' : 'disconnected');
        if (!connected) {
          this.callbacks.onConnectionError(new Error('Disconnected from signaling server'));
        }
      });

      console.log('[Collab] Event listeners registered');

    } catch (error) {
      console.error('[Collab] Connection error:', error);
      this.callbacks.onConnectionError(error as Error);
    }
  }

  disconnect(): void {
    if (this.provider) {
      this.provider.destroy();
      this.provider = null;
    }
    this.doc.destroy();
  }

  // Cursor updates
  updateCursor(cursor: CursorPosition | null): void {
    if (!this.provider) return;

    const awareness = this.provider.awareness;
    const currentState = awareness.getLocalState() as AwarenessState | null;

    awareness.setLocalState({
      ...currentState,
      cursor,
    });
  }

  // Typing indicator
  setTyping(isTyping: boolean): void {
    if (!this.provider) return;

    const awareness = this.provider.awareness;
    const currentState = awareness.getLocalState() as AwarenessState | null;

    awareness.setLocalState({
      ...currentState,
      isTyping,
    });
  }

  // Message operations
  addMessage(message: Omit<SharedMessage, 'authorId'>): void {
    this.messages.push([{
      ...message,
      authorId: this.localUserId,
    }]);
  }

  getMessages(): SharedMessage[] {
    return this.messages.toArray();
  }

  onMessagesChange(callback: (messages: SharedMessage[]) => void): () => void {
    const handler = () => {
      callback(this.messages.toArray());
    };

    this.messages.observe(handler);
    return () => this.messages.unobserve(handler);
  }

  // Session metadata
  setSessionMeta(key: string, value: unknown): void {
    this.sessionMeta.set(key, value);
  }

  getSessionMeta(key: string): unknown {
    return this.sessionMeta.get(key);
  }

  // Get connected peer count
  getPeerCount(): number {
    if (!this.provider) return 0;
    return this.provider.awareness.getStates().size;
  }

  // Get awareness states
  getAwarenessStates(): Map<number, AwarenessState> {
    if (!this.provider) return new Map();

    const states = new Map<number, AwarenessState>();
    this.provider.awareness.getStates().forEach((state, clientId) => {
      if (state && typeof state === 'object') {
        states.set(clientId, state as AwarenessState);
      }
    });
    return states;
  }

  // Get the underlying Yjs document for advanced use cases
  getDoc(): Y.Doc {
    return this.doc;
  }

  private getRandomColor(): string {
    const colors = [
      '#3b82f6', // blue
      '#0ea5e9', // sky
      '#06b6d4', // cyan
      '#10b981', // emerald
      '#f59e0b', // amber
      '#ef4444', // red
      '#8b5cf6', // purple
      '#84cc16', // lime
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  }
}
