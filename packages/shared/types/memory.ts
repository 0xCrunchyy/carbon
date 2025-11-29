export type MemoryType = 'project' | 'personal' | 'fact';

export type MemoryScope = 'global' | `project:${string}`;

export interface Memory {
  id: string;
  type: MemoryType;
  scope: MemoryScope;
  content: string;
  embedding?: number[];
  importance: number;
  createdAt: string;
  lastAccessedAt: string;
  accessCount: number;
  tags?: string[];
}

export interface MemorySearchResult {
  memory: Memory;
  similarity: number;
}

export interface Project {
  id: string;
  path: string;
  name: string;
  summary?: string;
  techStack?: TechStack;
  lastOpened: string;
  settings?: ProjectSettings;
}

export interface TechStack {
  languages: string[];
  frameworks: string[];
  databases?: string[];
  tools?: string[];
}

export interface ProjectSettings {
  defaultModel?: string;
  autoApproveReads?: boolean;
  customInstructions?: string;
}

export interface ProjectContext {
  project: Project;
  memories: Memory[];
  recentConversations: string[];
  patterns: CodePattern[];
}

export interface CodePattern {
  name: string;
  description: string;
  examples: string[];
}
