// Framework types for AI coding CLIs
export type FrameworkId = 'none' | 'claude-code' | 'gemini-cli';

export interface FrameworkInfo {
  id: FrameworkId;
  name: string;
  displayName: string;
  description: string;
  command: string;
  website: string;
  requiresApiKey?: boolean;
  apiKeyEnvVar?: string;
  supportedProviders?: string[];
  isInstalled?: boolean;
  installCommand?: string;
}

export interface FrameworkSelection {
  framework: FrameworkId;
  enabled: boolean;
}

// Known frameworks registry
export const KNOWN_FRAMEWORKS: Record<FrameworkId, FrameworkInfo> = {
  'none': {
    id: 'none',
    name: 'none',
    displayName: 'Carbon (Native)',
    description: 'Use Carbon\'s built-in AI agent',
    command: '',
    website: '',
  },
  'claude-code': {
    id: 'claude-code',
    name: 'claude-code',
    displayName: 'Claude Code',
    description: 'Anthropic\'s official CLI for Claude with agentic coding capabilities',
    command: 'claude',
    website: 'https://github.com/anthropics/claude-code',
    requiresApiKey: true,
    apiKeyEnvVar: 'ANTHROPIC_API_KEY',
    supportedProviders: ['anthropic'],
    installCommand: 'npm install -g @anthropic-ai/claude-code',
  },
  'gemini-cli': {
    id: 'gemini-cli',
    name: 'gemini-cli',
    displayName: 'Gemini CLI',
    description: 'Google\'s open-source AI agent with Gemini 2.5 Pro and 1M token context',
    command: 'gemini',
    website: 'https://github.com/google-gemini/gemini-cli',
    requiresApiKey: false, // Free tier with Google account login
    apiKeyEnvVar: 'GEMINI_API_KEY',
    supportedProviders: ['google'],
    installCommand: 'npm install -g @google/gemini-cli',
  },
};

// Helper to get framework display name
export function getFrameworkDisplayName(frameworkId: FrameworkId): string {
  return KNOWN_FRAMEWORKS[frameworkId]?.displayName || frameworkId;
}
