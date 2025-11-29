'use client';

import { useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Upload,
  Wand2,
  Loader2,
  Image as ImageIcon,
  Video,
  Music,
  Download,
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassInput, GlassTextarea } from '@/components/ui';
import { useGenerateStore, type GenerationModel, type GenerationType } from '@/stores/generateStore';

interface GenerationPanelProps {
  model: GenerationModel;
  onClose: () => void;
  onGenerate: (params: GenerationParams) => Promise<void>;
}

interface GenerationParams {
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
}

const typeIcons: Record<GenerationType, React.ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  video: Video,
  audio: Music,
};

const voices = [
  { id: 'rachel', name: 'Rachel', description: 'American, conversational' },
  { id: 'drew', name: 'Drew', description: 'American, well-rounded' },
  { id: 'clyde', name: 'Clyde', description: 'American, war veteran' },
  { id: 'paul', name: 'Paul', description: 'American, ground reporter' },
  { id: 'domi', name: 'Domi', description: 'American, strong' },
  { id: 'dave', name: 'Dave', description: 'British-Essex, conversational' },
  { id: 'fin', name: 'Fin', description: 'Irish, sailor' },
  { id: 'sarah', name: 'Sarah', description: 'American, soft' },
];

export function GenerationPanel({ model, onClose, onGenerate }: GenerationPanelProps) {
  const { params, setParams, isGenerating, setGenerating } = useGenerateStore();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [inputImage, setInputImage] = useState<File | null>(null);
  const [inputImagePreview, setInputImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const TypeIcon = typeIcons[model.type];

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setInputImage(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setInputImagePreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleRemoveImage = useCallback(() => {
    setInputImage(null);
    setInputImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if (!params.prompt.trim() && model.inputType === 'text') return;
    if (!inputImage && model.inputType === 'image') return;

    setGenerating(true);
    try {
      await onGenerate({
        ...params,
        inputImage: inputImage || undefined,
      });
    } finally {
      setGenerating(false);
    }
  }, [params, inputImage, model.inputType, setGenerating, onGenerate]);

  const requiresImage = model.inputType === 'image' || model.inputType === 'text-and-image';
  const isAudio = model.type === 'audio';
  const isVideo = model.type === 'video';

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className={cn(
        'w-96 h-full flex flex-col',
        'bg-white/[0.02] border-l border-white/[0.06]',
        'backdrop-blur-xl'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-500/10">
            <TypeIcon className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h3 className="font-medium text-white/90">{model.name}</h3>
            <p className="text-xs text-white/50">{model.provider}</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-white/[0.05] transition-colors"
        >
          <X className="w-5 h-5 text-white/50" />
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Image input */}
        {requiresImage && (
          <div className="space-y-2">
            <label className="text-sm text-white/70">Input Image</label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            {inputImagePreview ? (
              <div className="relative rounded-lg overflow-hidden">
                <img
                  src={inputImagePreview}
                  alt="Input preview"
                  className="w-full h-48 object-cover"
                />
                <button
                  onClick={handleRemoveImage}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/50 hover:bg-black/70 transition-colors"
                >
                  <Trash2 className="w-4 h-4 text-white/70" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'w-full h-32 rounded-lg border-2 border-dashed',
                  'border-white/[0.1] hover:border-white/[0.2]',
                  'flex flex-col items-center justify-center gap-2',
                  'text-white/50 hover:text-white/70',
                  'transition-colors'
                )}
              >
                <Upload className="w-6 h-6" />
                <span className="text-sm">Upload image</span>
              </button>
            )}
          </div>
        )}

        {/* Prompt */}
        <div className="space-y-2">
          <label className="text-sm text-white/70">
            {isAudio ? 'Text' : 'Prompt'}
          </label>
          <GlassTextarea
            value={params.prompt}
            onChange={(e) => setParams({ prompt: e.target.value })}
            placeholder={
              isAudio
                ? 'Enter the text you want to convert to speech...'
                : 'Describe what you want to generate...'
            }
            rows={4}
            className="resize-none"
          />
        </div>

        {/* Voice selection for audio */}
        {isAudio && model.id.includes('text-to-speech') && (
          <div className="space-y-2">
            <label className="text-sm text-white/70">Voice</label>
            <div className="grid grid-cols-2 gap-2">
              {voices.map((voice) => (
                <button
                  key={voice.id}
                  onClick={() => setParams({ voice: voice.id })}
                  className={cn(
                    'p-2 rounded-lg text-left',
                    'border transition-colors',
                    params.voice === voice.id
                      ? 'bg-blue-500/10 border-blue-500/30 text-white'
                      : 'bg-white/[0.02] border-white/[0.06] text-white/70 hover:bg-white/[0.04]'
                  )}
                >
                  <div className="text-sm font-medium">{voice.name}</div>
                  <div className="text-[10px] text-white/50">{voice.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Negative prompt (for images) */}
        {model.type === 'image' && (
          <div className="space-y-2">
            <label className="text-sm text-white/70">Negative Prompt</label>
            <GlassTextarea
              value={params.negativePrompt || ''}
              onChange={(e) => setParams({ negativePrompt: e.target.value })}
              placeholder="What you don't want to see..."
              rows={2}
              className="resize-none"
            />
          </div>
        )}

        {/* Duration for video/audio */}
        {(isVideo || (isAudio && model.id.includes('sound-effects'))) && (
          <div className="space-y-2">
            <label className="text-sm text-white/70">Duration (seconds)</label>
            <GlassInput
              type="number"
              value={params.duration || 5}
              onChange={(e) => setParams({ duration: parseInt(e.target.value) })}
              min={1}
              max={isVideo ? 30 : 22}
            />
          </div>
        )}

        {/* Advanced settings */}
        {model.type === 'image' && (
          <div className="space-y-2">
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-2 text-sm text-white/70 hover:text-white/90 transition-colors"
            >
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              Advanced Settings
            </button>

            <AnimatePresence>
              {showAdvanced && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="space-y-3 overflow-hidden"
                >
                  {/* Dimensions */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-white/50">Width</label>
                      <GlassInput
                        type="number"
                        value={params.width || 1024}
                        onChange={(e) => setParams({ width: parseInt(e.target.value) })}
                        step={64}
                        min={256}
                        max={2048}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-white/50">Height</label>
                      <GlassInput
                        type="number"
                        value={params.height || 1024}
                        onChange={(e) => setParams({ height: parseInt(e.target.value) })}
                        step={64}
                        min={256}
                        max={2048}
                      />
                    </div>
                  </div>

                  {/* Steps */}
                  <div className="space-y-1">
                    <label className="text-xs text-white/50">Steps</label>
                    <GlassInput
                      type="number"
                      value={params.steps || 30}
                      onChange={(e) => setParams({ steps: parseInt(e.target.value) })}
                      min={1}
                      max={150}
                    />
                  </div>

                  {/* Guidance */}
                  <div className="space-y-1">
                    <label className="text-xs text-white/50">Guidance Scale</label>
                    <GlassInput
                      type="number"
                      value={params.guidance || 7.5}
                      onChange={(e) => setParams({ guidance: parseFloat(e.target.value) })}
                      step={0.5}
                      min={1}
                      max={20}
                    />
                  </div>

                  {/* Seed */}
                  <div className="space-y-1">
                    <label className="text-xs text-white/50">Seed (optional)</label>
                    <GlassInput
                      type="number"
                      value={params.seed || ''}
                      onChange={(e) =>
                        setParams({ seed: e.target.value ? parseInt(e.target.value) : undefined })
                      }
                      placeholder="Random"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-white/[0.06]">
        <GlassButton
          variant="primary"
          className="w-full"
          onClick={handleGenerate}
          disabled={isGenerating || (!params.prompt.trim() && model.inputType !== 'image')}
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              Generate
            </>
          )}
        </GlassButton>
      </div>
    </motion.div>
  );
}
