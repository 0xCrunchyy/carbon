export type ModelProvider =
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'mistral'
  | 'ollama'
  | 'lmstudio';

export interface ModelInfo {
  id: string;
  provider: ModelProvider;
  name: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsStreaming: boolean;
  inputCostPer1k: number;
  outputCostPer1k: number;
  isLocal?: boolean;
}

export interface ProviderConfig {
  provider: ModelProvider;
  apiKey?: string;
  endpoint?: string;
  isActive: boolean;
  models: ModelInfo[];
  usageThisMonth?: number;
}

export interface ModelSelection {
  provider: ModelProvider;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

// Known models with pricing (Updated November 2025)
export const KNOWN_MODELS: Record<string, ModelInfo> = {
  // Anthropic Claude 4.5 Family
  'claude-opus-4-5': {
    id: 'claude-opus-4-5',
    provider: 'anthropic',
    name: 'claude-opus-4-5',
    displayName: 'Claude Opus 4.5',
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.005,
    outputCostPer1k: 0.025,
  },
  'claude-sonnet-4-5': {
    id: 'claude-sonnet-4-5',
    provider: 'anthropic',
    name: 'claude-sonnet-4-5',
    displayName: 'Claude Sonnet 4.5',
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.015,
  },
  'claude-haiku-4-5': {
    id: 'claude-haiku-4-5',
    provider: 'anthropic',
    name: 'claude-haiku-4-5',
    displayName: 'Claude Haiku 4.5',
    contextWindow: 200000,
    maxOutputTokens: 64000,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.001,
    outputCostPer1k: 0.005,
  },
  // OpenAI GPT-5 Family
  'gpt-5': {
    id: 'gpt-5',
    provider: 'openai',
    name: 'gpt-5',
    displayName: 'GPT-5',
    contextWindow: 256000,
    maxOutputTokens: 32768,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.01,
    outputCostPer1k: 0.03,
  },
  'gpt-5-1': {
    id: 'gpt-5-1',
    provider: 'openai',
    name: 'gpt-5-1',
    displayName: 'GPT-5.1',
    contextWindow: 256000,
    maxOutputTokens: 32768,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.008,
    outputCostPer1k: 0.024,
  },
  'o4-mini': {
    id: 'o4-mini',
    provider: 'openai',
    name: 'o4-mini',
    displayName: 'o4-mini',
    contextWindow: 128000,
    maxOutputTokens: 65536,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.003,
    outputCostPer1k: 0.012,
  },
  // Google Gemini 3 Family
  'gemini-3-pro': {
    id: 'gemini-3-pro',
    provider: 'google',
    name: 'gemini-3-pro',
    displayName: 'Gemini 3 Pro',
    contextWindow: 2000000,
    maxOutputTokens: 16384,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.00125,
    outputCostPer1k: 0.005,
  },
  'gemini-3-deepthink': {
    id: 'gemini-3-deepthink',
    provider: 'google',
    name: 'gemini-3-deepthink',
    displayName: 'Gemini 3 Deep Think',
    contextWindow: 2000000,
    maxOutputTokens: 32768,
    supportsTools: true,
    supportsVision: true,
    supportsStreaming: true,
    inputCostPer1k: 0.005,
    outputCostPer1k: 0.02,
  },
  // Local models
  'ollama-local': {
    id: 'ollama-local',
    provider: 'ollama',
    name: 'ollama-local',
    displayName: 'Ollama (Local)',
    contextWindow: 128000,
    maxOutputTokens: 8192,
    supportsTools: true,
    supportsVision: false,
    supportsStreaming: true,
    inputCostPer1k: 0,
    outputCostPer1k: 0,
    isLocal: true,
  },
};
