'use client';

import { Check, Zap, Brain, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassBadge } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import { KNOWN_MODELS } from '@carbon/shared/types';

// Convert KNOWN_MODELS to array format for display
const models = Object.values(KNOWN_MODELS).map((model) => ({
  id: model.id,
  provider: model.provider.charAt(0).toUpperCase() + model.provider.slice(1),
  name: model.displayName,
  description: getModelDescription(model.id),
  contextWindow: model.contextWindow,
  supportsTools: model.supportsTools,
  supportsVision: model.supportsVision,
  costPer1kIn: model.inputCostPer1k,
  costPer1kOut: model.outputCostPer1k,
}));

function getModelDescription(modelId: string): string {
  const descriptions: Record<string, string> = {
    'claude-opus-4-5': 'Best for complex agentic tasks and coding',
    'claude-sonnet-4-5': 'Best balance of intelligence and speed',
    'claude-haiku-4-5': 'Fast and cost-efficient, great for simple tasks',
    'gpt-5': 'Most capable GPT model for complex reasoning',
    'gpt-5-1': 'Optimized for speed and agentic coding',
    'o4-mini': 'Fast reasoning model, great for math and coding',
    'gemini-3-pro': 'State-of-the-art with 2M context window',
    'gemini-3-deepthink': 'Advanced reasoning for complex problems',
    'ollama-local': 'Run models locally, zero cost',
  };
  return descriptions[modelId] || 'AI model';
}

export function ModelsPanel() {
  const { defaultModel, setDefaultModel, updateSettings } = useSettingsStore();
  const selectedModel = defaultModel.model;
  const temperature = defaultModel.temperature ?? 0.7;

  const handleSelectModel = (modelId: string) => {
    const model = KNOWN_MODELS[modelId];
    if (model) {
      setDefaultModel({
        provider: model.provider,
        model: modelId,
        temperature,
      });
    }
  };

  const handleTemperatureChange = (temp: number) => {
    setDefaultModel({
      ...defaultModel,
      temperature: temp,
    });
  };

  const currentModel = models.find((m) => m.id === selectedModel);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-gray-900 dark:text-white/90 mb-1">Model Selection</h3>
        <p className="text-sm text-gray-500 dark:text-white/50 mb-4">
          Choose your default model for conversations.
        </p>
      </div>

      {/* Model list */}
      <div className="space-y-2">
        {models.map((model) => (
          <button
            key={model.id}
            onClick={() => handleSelectModel(model.id)}
            className={cn(
              'w-full p-4 rounded-xl text-left transition-all',
              'border',
              selectedModel === model.id
                ? 'bg-blue-500/10 border-blue-500/30'
                : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.08] hover:bg-gray-100 dark:hover:bg-white/[0.05]'
            )}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-900 dark:text-white/90">
                    {model.name}
                  </span>
                  <GlassBadge variant="default" size="sm">
                    {model.provider}
                  </GlassBadge>
                </div>
                <p className="text-xs text-gray-500 dark:text-white/50 mt-1">{model.description}</p>

                {/* Capabilities */}
                <div className="flex items-center gap-3 mt-2">
                  <span className="text-[10px] text-gray-400 dark:text-white/40 flex items-center gap-1">
                    <Brain className="w-3 h-3" />
                    {formatContextWindow(model.contextWindow)}
                  </span>
                  {model.supportsTools && (
                    <span className="text-[10px] text-gray-400 dark:text-white/40 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      Tools
                    </span>
                  )}
                  {model.supportsVision && (
                    <span className="text-[10px] text-gray-400 dark:text-white/40 flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      Vision
                    </span>
                  )}
                </div>
              </div>

              {/* Selection indicator */}
              <div
                className={cn(
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center',
                  selectedModel === model.id
                    ? 'border-blue-500 bg-blue-500'
                    : 'border-gray-300 dark:border-white/30'
                )}
              >
                {selectedModel === model.id && (
                  <Check className="w-3 h-3 text-white" />
                )}
              </div>
            </div>

            {/* Pricing */}
            <div className="flex items-center gap-4 mt-3 pt-3 border-t border-gray-200 dark:border-white/[0.06]">
              <span className="text-[10px] text-gray-400 dark:text-white/40">
                Input: ${model.costPer1kIn}/1K tokens
              </span>
              <span className="text-[10px] text-gray-400 dark:text-white/40">
                Output: ${model.costPer1kOut}/1K tokens
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Temperature slider */}
      <div className="pt-4 border-t border-gray-200 dark:border-white/[0.06]">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-medium text-gray-900 dark:text-white/90">Temperature</h4>
          <span className="text-sm font-mono text-gray-500 dark:text-white/50">{temperature}</span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={temperature}
          onChange={(e) => handleTemperatureChange(parseFloat(e.target.value))}
          className="w-full h-2 bg-gray-200 dark:bg-white/10 rounded-full appearance-none cursor-pointer
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:w-4
            [&::-webkit-slider-thumb]:h-4
            [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-blue-500
            [&::-webkit-slider-thumb]:shadow-lg
            [&::-webkit-slider-thumb]:shadow-blue-500/30"
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-[10px] text-gray-400 dark:text-white/40">Precise</span>
          <span className="text-[10px] text-gray-400 dark:text-white/40">Creative</span>
        </div>
      </div>
    </div>
  );
}

function formatContextWindow(tokens: number): string {
  if (tokens >= 1000000) {
    return `${(tokens / 1000000).toFixed(1)}M context`;
  }
  return `${(tokens / 1000).toFixed(0)}K context`;
}
