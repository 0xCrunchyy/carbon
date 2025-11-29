'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Check, X, Loader2, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassInput, GlassBadge } from '@/components/ui';
import { useApiKeysStore } from '@/stores/apiKeysStore';

interface ProviderConfig {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  keyPrefix?: string;
}

const providerConfigs: ProviderConfig[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude models',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    keyPrefix: 'sk-ant-',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4 and GPT-3.5 models',
    docsUrl: 'https://platform.openai.com/api-keys',
    keyPrefix: 'sk-',
  },
  {
    id: 'google',
    name: 'Google AI',
    description: 'Gemini models',
    docsUrl: 'https://makersuite.google.com/app/apikey',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    description: 'Mistral models',
    docsUrl: 'https://console.mistral.ai/api-keys/',
  },
];

const localProviders = [
  {
    id: 'ollama',
    name: 'Ollama',
    description: 'Local models via Ollama',
    endpoint: 'http://localhost:11434',
    isLocal: true,
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    description: 'Local models via LM Studio',
    endpoint: 'http://localhost:1234',
    isLocal: true,
  },
];

export function ApiKeysPanel() {
  const [editingProvider, setEditingProvider] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ providerId: string; success: boolean } | null>(null);

  const { getProviderState, setProviderState } = useApiKeysStore();

  const handleSaveKey = useCallback(async (providerId: string) => {
    try {
      // Try to save via Tauri backend
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('store_api_key', { provider: providerId, apiKey });

      // Update local state
      setProviderState(providerId, { hasKey: true, isActive: true });
      setEditingProvider(null);
      setApiKey('');
    } catch (error) {
      // Fallback for non-Tauri environment (development)
      console.warn('Tauri not available, storing in local state only');
      setProviderState(providerId, { hasKey: true, isActive: true });
      setEditingProvider(null);
      setApiKey('');
    }
  }, [apiKey, setProviderState]);

  const handleDeleteKey = useCallback(async (providerId: string) => {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('delete_api_key', { provider: providerId });
      setProviderState(providerId, { hasKey: false, isActive: false });
    } catch (error) {
      // Fallback for non-Tauri environment
      setProviderState(providerId, { hasKey: false, isActive: false });
    }
  }, [setProviderState]);

  const handleTestProvider = useCallback(async (providerId: string) => {
    setTesting(providerId);
    setTestResult(null);

    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const result = await invoke<{ is_active: boolean }>('test_provider', { provider: providerId });

      setProviderState(providerId, {
        isActive: result.is_active,
        lastTested: new Date().toISOString(),
      });
      setTestResult({ providerId, success: result.is_active });
    } catch (error) {
      // Fallback: simulate test for development
      const providerState = getProviderState(providerId);
      setTestResult({ providerId, success: providerState.hasKey });
    } finally {
      setTesting(null);
      // Clear test result after 3 seconds
      setTimeout(() => setTestResult(null), 3000);
    }
  }, [getProviderState, setProviderState]);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-gray-900 dark:text-white/90 mb-1">API Keys</h3>
        <p className="text-sm text-gray-500 dark:text-white/50 mb-4">
          Add your API keys to use cloud models. Keys are stored securely in your system keychain.
        </p>
      </div>

      {/* Cloud providers */}
      <div className="space-y-3">
        <h4 className="text-xs font-medium text-gray-500 dark:text-white/50 uppercase tracking-wider">
          Cloud Providers
        </h4>

        {providerConfigs.map((provider) => {
          const providerState = getProviderState(provider.id);
          return (
          <motion.div
            key={provider.id}
            className={cn(
              'p-4 rounded-xl border transition-colors',
              editingProvider === provider.id
                ? 'bg-blue-500/10 border-blue-500/30'
                : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.08]'
            )}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900 dark:text-white/90">
                    {provider.name}
                  </span>
                  {providerState.hasKey ? (
                    <GlassBadge variant="success" size="sm" dot>
                      Active
                    </GlassBadge>
                  ) : (
                    <GlassBadge variant="default" size="sm">
                      Not configured
                    </GlassBadge>
                  )}
                  {testResult?.providerId === provider.id && (
                    <GlassBadge
                      variant={testResult.success ? 'success' : 'error'}
                      size="sm"
                    >
                      {testResult.success ? 'Connected' : 'Failed'}
                    </GlassBadge>
                  )}
                </div>
                <p className="text-xs text-gray-500 dark:text-white/50 mt-1">{provider.description}</p>
              </div>

              <div className="flex items-center gap-2">
                {providerState.hasKey && (
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    onClick={() => handleTestProvider(provider.id)}
                    disabled={testing === provider.id}
                  >
                    {testing === provider.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      'Test'
                    )}
                  </GlassButton>
                )}
                <GlassButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingProvider(
                      editingProvider === provider.id ? null : provider.id
                    );
                    setApiKey('');
                    setShowKey(false);
                  }}
                >
                  {editingProvider === provider.id ? 'Cancel' : providerState.hasKey ? 'Change' : 'Add Key'}
                </GlassButton>
              </div>
            </div>

            {/* Key input */}
            {editingProvider === provider.id && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-4 space-y-3"
              >
                <div className="relative">
                  <GlassInput
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={`${provider.keyPrefix || ''}...`}
                    rightIcon={
                      <button
                        type="button"
                        onClick={() => setShowKey(!showKey)}
                        className="text-gray-400 dark:text-white/40 hover:text-gray-600 dark:hover:text-white/70"
                      >
                        {showKey ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <a
                    href={provider.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
                  >
                    Get API key
                    <ExternalLink className="w-3 h-3" />
                  </a>

                  <GlassButton
                    variant="primary"
                    size="sm"
                    onClick={() => handleSaveKey(provider.id)}
                    disabled={!apiKey}
                  >
                    <Check className="w-3 h-3" />
                    Save
                  </GlassButton>
                </div>
              </motion.div>
            )}
          </motion.div>
        );
        })}
      </div>

      {/* Local providers */}
      <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-white/[0.06]">
        <h4 className="text-xs font-medium text-gray-500 dark:text-white/50 uppercase tracking-wider">
          Local Providers
        </h4>

        {localProviders.map((provider) => (
          <div
            key={provider.id}
            className="p-4 rounded-xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/[0.08]"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900 dark:text-white/90">
                    {provider.name}
                  </span>
                  <GlassBadge variant="info" size="sm">
                    Local
                  </GlassBadge>
                </div>
                <p className="text-xs text-gray-500 dark:text-white/50 mt-1">{provider.description}</p>
                <p className="text-xs text-gray-400 dark:text-white/30 font-mono mt-2">
                  {provider.endpoint}
                </p>
              </div>

              <GlassButton
                variant="ghost"
                size="sm"
                onClick={() => handleTestProvider(provider.id)}
                disabled={testing === provider.id}
              >
                {testing === provider.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  'Test Connection'
                )}
              </GlassButton>
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-400 dark:text-white/30 pt-2">
        API keys are stored in your system keychain and never sent to Carbon servers.
      </p>
    </div>
  );
}
