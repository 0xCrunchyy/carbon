export type SessionRole = 'host' | 'driver' | 'navigator';

export type ConnectionMode = 'p2p' | 'relay';

export interface Participant {
  id: string;
  name: string;
  avatarUrl?: string;
  role: SessionRole;
  isOnline: boolean;
  cursor?: CursorPosition;
  isTyping?: boolean;
  joinedAt: string;
}

export interface CursorPosition {
  x: number;
  y: number;
  element?: string;
}

export interface CollabSession {
  id: string;
  name: string;
  hostId: string;
  mode: ConnectionMode;
  participants: Participant[];
  createdAt: string;
  isActive: boolean;
}

export interface SessionInvite {
  sessionId: string;
  sessionName: string;
  hostName: string;
  expiresAt: string;
  link: string;
}

export interface SyncState {
  conversationId: string;
  messages: string[]; // Message IDs
  pendingChanges: ChangeEvent[];
  lastSyncedAt: string;
}

export interface ChangeEvent {
  type: 'message' | 'file' | 'cursor' | 'typing';
  participantId: string;
  data: unknown;
  timestamp: string;
}

export interface FileChange {
  path: string;
  operation: 'create' | 'update' | 'delete';
  content?: string;
  diff?: FileDiff;
}

export interface FileDiff {
  hunks: DiffHunk[];
  additions: number;
  deletions: number;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface DiffLine {
  type: 'add' | 'remove' | 'context';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}
