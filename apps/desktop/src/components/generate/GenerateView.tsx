'use client';

import { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Image as ImageIcon,
  Video,
  Music,
  Filter,
  Grid3X3,
  List,
  ChevronRight,
  Sparkles,
  Key,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassInput, GlassButton } from '@/components/ui';
import { ModelCard } from './ModelCard';
import { GenerationPanel } from './GenerationPanel';
import { GenerationHistory } from './GenerationHistory';
import {
  useGenerateStore,
  availableModels,
  type GenerationModel,
  type GenerationType,
} from '@/stores/generateStore';
import { generateContent, getDevApiKey, setDevApiKey } from '@/lib/generate-api';

interface GenerateViewProps {
  onOpenSettings?: (tab: string) => void;
}

const filterTabs: Array<{ id: GenerationType | 'all'; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'all', label: 'All', icon: Grid3X3 },
  { id: 'image', label: 'Images', icon: ImageIcon },
  { id: 'video', label: 'Videos', icon: Video },
  { id: 'audio', label: 'Audio', icon: Music },
];

// Group models by category
function groupModelsByCategory(models: GenerationModel[]): Record<string, GenerationModel[]> {
  const groups: Record<string, GenerationModel[]> = {
    'Best Image Editing Models': [],
    'Veo 3.1': [],
    'Flux Models': [],
    'Stable Diffusion': [],
    'Audio Generation': [],
  };

  models.forEach((model) => {
    if (model.provider === 'elevenlabs') {
      groups['Audio Generation'].push(model);
    } else if (model.id.includes('veo')) {
      groups['Veo 3.1'].push(model);
    } else if (model.id.includes('flux')) {
      groups['Flux Models'].push(model);
    } else if (model.id.includes('stable-diffusion')) {
      groups['Stable Diffusion'].push(model);
    } else if (model.type === 'image') {
      groups['Best Image Editing Models'].push(model);
    }
  });

  // Remove empty groups
  Object.keys(groups).forEach((key) => {
    if (groups[key].length === 0) {
      delete groups[key];
    }
  });

  return groups;
}

export function GenerateView({ onOpenSettings }: GenerateViewProps) {
  const {
    selectedModel,
    setSelectedModel,
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
    favoriteModels,
    toggleFavorite,
    isFavorite,
    addJob,
    updateJob,
    jobs,
  } = useGenerateStore();

  const [showApiKeyPrompt, setShowApiKeyPrompt] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeyProvider, setApiKeyProvider] = useState<'fal' | 'elevenlabs'>('fal');
  const [generationStatus, setGenerationStatus] = useState<string | null>(null);

  // Filter models based on search and type filter
  const filteredModels = useMemo(() => {
    return availableModels.filter((model) => {
      const matchesFilter = activeFilter === 'all' || model.type === activeFilter;
      const matchesSearch =
        !searchQuery ||
        model.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        model.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        model.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesFilter && matchesSearch;
    });
  }, [activeFilter, searchQuery]);

  // Group filtered models
  const groupedModels = useMemo(() => {
    return groupModelsByCategory(filteredModels);
  }, [filteredModels]);

  // Check if API key is configured
  const checkApiKey = useCallback((provider: 'fal' | 'elevenlabs'): boolean => {
    const key = getDevApiKey(provider);
    return !!key;
  }, []);

  // Handle model selection
  const handleSelectModel = useCallback((model: GenerationModel) => {
    // Check if API key is configured
    if (!checkApiKey(model.provider)) {
      setApiKeyProvider(model.provider);
      setShowApiKeyPrompt(true);
      return;
    }
    setSelectedModel(model);
  }, [checkApiKey, setSelectedModel]);

  // Handle API key save
  const handleSaveApiKey = useCallback(() => {
    if (apiKeyInput.trim()) {
      setDevApiKey(apiKeyProvider, apiKeyInput.trim());
      setShowApiKeyPrompt(false);
      setApiKeyInput('');
    }
  }, [apiKeyInput, apiKeyProvider]);

  // Handle generation
  const handleGenerate = useCallback(async (params: {
    prompt: string;
    negativePrompt?: string;
    inputImage?: File;
    width?: number;
    height?: number;
    steps?: number;
    guidance?: number;
    seed?: number;
    duration?: number;
    voice?: string;
  }) => {
    if (!selectedModel) return;

    // Create job entry
    const jobId = `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const job = {
      id: jobId,
      modelId: selectedModel.id,
      status: 'processing' as const,
      prompt: params.prompt,
      createdAt: new Date().toISOString(),
      type: selectedModel.type,
    };

    addJob(job);

    try {
      const result = await generateContent(selectedModel, params, (status) => {
        setGenerationStatus(status);
      });

      updateJob(jobId, {
        status: 'completed',
        outputUrl: result.url,
        outputPath: result.localPath,
        completedAt: new Date().toISOString(),
      });

      setGenerationStatus(null);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Generation failed';
      updateJob(jobId, {
        status: 'failed',
        error: errorMessage,
        completedAt: new Date().toISOString(),
      });
      setGenerationStatus(null);
    }
  }, [selectedModel, addJob, updateJob]);

  // Handle reveal in finder
  const handleRevealInFinder = useCallback(async (path: string) => {
    try {
      if (typeof window === 'undefined') return;
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('reveal_in_finder', { path });
    } catch (error) {
      console.error('Failed to reveal in finder:', error);
    }
  }, []);

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex-shrink-0 p-4 border-b border-white/[0.06]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500/20 to-purple-500/20">
                <Sparkles className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white/90">Generate</h2>
                <p className="text-xs text-white/50">
                  Create images, videos, and audio with AI
                </p>
              </div>
            </div>

            {/* API Keys button */}
            <GlassButton
              variant="ghost"
              size="sm"
              onClick={() => onOpenSettings?.('api-keys')}
            >
              <Key className="w-4 h-4" />
              API Keys
            </GlassButton>
          </div>

          {/* Search and filters */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
              <GlassInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search models..."
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.02] border border-white/[0.06]">
              {filterTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveFilter(tab.id)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm',
                      'transition-colors',
                      isActive
                        ? 'bg-white/[0.08] text-white'
                        : 'text-white/50 hover:text-white/70 hover:bg-white/[0.04]'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Model grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {Object.entries(groupedModels).map(([category, models]) => (
            <div key={category} className="mb-8">
              <div className="flex items-center gap-2 mb-4">
                <h3 className="text-sm font-medium text-white/70">{category}</h3>
                <ChevronRight className="w-4 h-4 text-white/30" />
              </div>
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                {models.map((model) => (
                  <ModelCard
                    key={model.id}
                    model={model}
                    isFavorite={isFavorite(model.id)}
                    onToggleFavorite={() => toggleFavorite(model.id)}
                    onSelect={() => handleSelectModel(model)}
                    isSelected={selectedModel?.id === model.id}
                  />
                ))}
              </div>
            </div>
          ))}

          {filteredModels.length === 0 && (
            <div className="flex-1 flex items-center justify-center h-64">
              <div className="text-center">
                <Search className="w-10 h-10 text-white/20 mx-auto mb-3" />
                <p className="text-sm text-white/50">No models found</p>
                <p className="text-xs text-white/30 mt-1">
                  Try a different search term or filter
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right panel - Generation panel or History */}
      <AnimatePresence mode="wait">
        {selectedModel ? (
          <GenerationPanel
            key="panel"
            model={selectedModel}
            onClose={() => setSelectedModel(null)}
            onGenerate={handleGenerate}
          />
        ) : (
          <motion.div
            key="history"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={cn(
              'w-80 flex-shrink-0',
              'bg-white/[0.01] border-l border-white/[0.06]'
            )}
          >
            <GenerationHistory onRevealInFinder={handleRevealInFinder} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* API Key prompt modal */}
      <AnimatePresence>
        {showApiKeyPrompt && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => setShowApiKeyPrompt(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={cn(
                'w-full max-w-md p-6 rounded-2xl',
                'bg-gray-900 border border-white/[0.1]'
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <Key className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <h3 className="font-medium text-white">
                    {apiKeyProvider === 'fal' ? 'Fal.ai' : 'ElevenLabs'} API Key Required
                  </h3>
                  <p className="text-xs text-white/50">
                    Enter your API key to use this model
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <GlassInput
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Enter your API key..."
                  className="w-full"
                />

                <p className="text-xs text-white/40">
                  Get your API key from{' '}
                  <a
                    href={apiKeyProvider === 'fal' ? 'https://fal.ai/dashboard/keys' : 'https://elevenlabs.io/app/settings/api-keys'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline"
                  >
                    {apiKeyProvider === 'fal' ? 'fal.ai/dashboard/keys' : 'elevenlabs.io'}
                  </a>
                </p>

                <div className="flex gap-3">
                  <GlassButton
                    variant="ghost"
                    className="flex-1"
                    onClick={() => setShowApiKeyPrompt(false)}
                  >
                    Cancel
                  </GlassButton>
                  <GlassButton
                    variant="primary"
                    className="flex-1"
                    onClick={handleSaveApiKey}
                    disabled={!apiKeyInput.trim()}
                  >
                    Save Key
                  </GlassButton>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Generation status toast */}
      <AnimatePresence>
        {generationStatus && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={cn(
              'fixed bottom-20 left-1/2 -translate-x-1/2',
              'px-4 py-2 rounded-lg',
              'bg-blue-500/20 border border-blue-500/30',
              'text-sm text-blue-300'
            )}
          >
            {generationStatus}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
