import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type GenerationType = 'image' | 'video' | 'audio';
export type ModelProvider = 'fal' | 'elevenlabs';

export interface GenerationModel {
  id: string;
  name: string;
  provider: ModelProvider;
  type: GenerationType;
  description: string;
  tags: string[];
  thumbnailUrl?: string;
  inputType: 'text' | 'image' | 'text-and-image';
  isNew?: boolean;
}

export interface GenerationJob {
  id: string;
  modelId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  prompt: string;
  inputImagePath?: string;
  outputPath?: string;
  outputUrl?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
  type: GenerationType;
}

export interface GenerationParams {
  prompt: string;
  negativePrompt?: string;
  inputImage?: string;
  width?: number;
  height?: number;
  steps?: number;
  guidance?: number;
  seed?: number;
  duration?: number; // For video/audio
  voice?: string; // For audio
}

interface GenerateState {
  // Selected model
  selectedModel: GenerationModel | null;
  setSelectedModel: (model: GenerationModel | null) => void;

  // Generation history
  jobs: GenerationJob[];
  addJob: (job: GenerationJob) => void;
  updateJob: (id: string, updates: Partial<GenerationJob>) => void;
  removeJob: (id: string) => void;
  clearJobs: () => void;

  // Current generation params
  params: GenerationParams;
  setParams: (params: Partial<GenerationParams>) => void;
  resetParams: () => void;

  // UI state
  isGenerating: boolean;
  setGenerating: (generating: boolean) => void;
  activeFilter: GenerationType | 'all';
  setActiveFilter: (filter: GenerationType | 'all') => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Favorites
  favoriteModels: string[];
  toggleFavorite: (modelId: string) => void;
  isFavorite: (modelId: string) => boolean;
}

const defaultParams: GenerationParams = {
  prompt: '',
  negativePrompt: '',
  width: 1024,
  height: 1024,
  steps: 30,
  guidance: 7.5,
};

// Available models from Fal.ai and ElevenLabs
export const availableModels: GenerationModel[] = [
  // Image editing models
  {
    id: 'fal-ai/reve/edit',
    name: 'reve/edit',
    provider: 'fal',
    type: 'image',
    description: "Reve's edit model lets you upload an existing image and then transform it via a text prompt",
    tags: ['image-to-image', 'image-editing'],
    inputType: 'text-and-image',
  },
  {
    id: 'fal-ai/nano-banana/edit',
    name: 'nano-banana/edit',
    provider: 'fal',
    type: 'image',
    description: "Google's state-of-the-art image generation and editing model",
    tags: ['image-to-image', 'image-editing'],
    inputType: 'text-and-image',
    thumbnailUrl: 'https://v3b.fal.media/files/b/kangaroo/WcNt4yo_7RJaCZa0Og6gE_37660458463d4008959517c59a40aafd.jpg',
  },
  {
    id: 'fal-ai/bria/fibo/generate',
    name: 'bria/fibo/generate',
    provider: 'fal',
    type: 'image',
    description: 'SOTA Open source model trained on licensed data, transforming intent into structured...',
    tags: ['text-to-image', 'bria', 'fibo', 'prompt-adherence'],
    inputType: 'text',
    isNew: true,
  },
  {
    id: 'fal-ai/bytedance/seedream/v4/edit',
    name: 'bytedance/seedream/v4/edit',
    provider: 'fal',
    type: 'image',
    description: 'A new-generation image creation model ByteDance, Seedream 4.0 integrates image...',
    tags: ['image-to-image', 'stylized', 'transform', 'editing'],
    inputType: 'text-and-image',
  },
  {
    id: 'fal-ai/flux-pro/kontext',
    name: 'flux-pro/kontext',
    provider: 'fal',
    type: 'image',
    description: 'FLUX.1 Kontext [pro] handles both text and reference images as inputs, seamlessly...',
    tags: ['image-to-image'],
    inputType: 'text-and-image',
  },
  // Video models (Veo 3.1)
  {
    id: 'fal-ai/veo3.1/fast/first-last-frame-to-video',
    name: 'veo3.1/fast/first-last-frame-to-video',
    provider: 'fal',
    type: 'video',
    description: "Generate videos from a first/last frame using Google's Veo 3.1 Fast",
    tags: ['image-to-video'],
    inputType: 'text-and-image',
  },
  {
    id: 'fal-ai/veo3.1/first-last-frame-to-video',
    name: 'veo3.1/first-last-frame-to-video',
    provider: 'fal',
    type: 'video',
    description: "Generate videos from a first and last framed using Google's Veo 3.1",
    tags: ['image-to-video'],
    inputType: 'text-and-image',
  },
  {
    id: 'fal-ai/veo3.1/fast',
    name: 'veo3.1/fast',
    provider: 'fal',
    type: 'video',
    description: "Faster and more cost effective version of Google's Veo 3.1!",
    tags: ['text-to-video'],
    inputType: 'text',
  },
  {
    id: 'fal-ai/veo3.1/fast/image-to-video',
    name: 'veo3.1/fast/image-to-video',
    provider: 'fal',
    type: 'video',
    description: 'Generate videos from your image prompts using Veo 3.1 fast.',
    tags: ['image-to-video'],
    inputType: 'text-and-image',
  },
  {
    id: 'fal-ai/veo3.1/image-to-video',
    name: 'veo3.1/image-to-video',
    provider: 'fal',
    type: 'video',
    description: 'Veo 3.1 is the latest state-of-the art video generation model from Google DeepMind',
    tags: ['image-to-video'],
    inputType: 'text-and-image',
  },
  // More Flux models
  {
    id: 'fal-ai/flux/dev',
    name: 'flux/dev',
    provider: 'fal',
    type: 'image',
    description: 'FLUX.1 [dev] is a 12 billion parameter flow transformer for high-quality image generation',
    tags: ['text-to-image', 'high-quality'],
    inputType: 'text',
  },
  {
    id: 'fal-ai/flux/schnell',
    name: 'flux/schnell',
    provider: 'fal',
    type: 'image',
    description: 'FLUX.1 [schnell] is a fast, distilled version for rapid image generation',
    tags: ['text-to-image', 'fast'],
    inputType: 'text',
  },
  {
    id: 'fal-ai/flux-pro',
    name: 'flux-pro',
    provider: 'fal',
    type: 'image',
    description: 'FLUX.1 Pro - the best-in-class image generation model',
    tags: ['text-to-image', 'professional'],
    inputType: 'text',
  },
  // Stable Diffusion models
  {
    id: 'fal-ai/stable-diffusion-v3-medium',
    name: 'stable-diffusion-v3-medium',
    provider: 'fal',
    type: 'image',
    description: 'Stable Diffusion 3 Medium - versatile image generation',
    tags: ['text-to-image'],
    inputType: 'text',
  },
  // ElevenLabs audio models
  {
    id: 'elevenlabs/text-to-speech',
    name: 'Text to Speech',
    provider: 'elevenlabs',
    type: 'audio',
    description: 'Generate natural-sounding speech from text with various voice options',
    tags: ['text-to-audio', 'speech'],
    inputType: 'text',
  },
  {
    id: 'elevenlabs/sound-effects',
    name: 'Sound Effects',
    provider: 'elevenlabs',
    type: 'audio',
    description: 'Generate sound effects from text descriptions',
    tags: ['text-to-audio', 'sfx'],
    inputType: 'text',
  },
  {
    id: 'elevenlabs/voice-clone',
    name: 'Voice Clone',
    provider: 'elevenlabs',
    type: 'audio',
    description: 'Clone a voice from audio samples and generate speech',
    tags: ['audio-to-audio', 'clone'],
    inputType: 'text-and-image',
  },
];

export const useGenerateStore = create<GenerateState>()(
  persist(
    (set, get) => ({
      selectedModel: null,
      setSelectedModel: (model) => set({ selectedModel: model }),

      jobs: [],
      addJob: (job) => set((state) => ({ jobs: [job, ...state.jobs] })),
      updateJob: (id, updates) =>
        set((state) => ({
          jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...updates } : j)),
        })),
      removeJob: (id) =>
        set((state) => ({
          jobs: state.jobs.filter((j) => j.id !== id),
        })),
      clearJobs: () => set({ jobs: [] }),

      params: defaultParams,
      setParams: (params) =>
        set((state) => ({
          params: { ...state.params, ...params },
        })),
      resetParams: () => set({ params: defaultParams }),

      isGenerating: false,
      setGenerating: (generating) => set({ isGenerating: generating }),
      activeFilter: 'all',
      setActiveFilter: (filter) => set({ activeFilter: filter }),
      searchQuery: '',
      setSearchQuery: (query) => set({ searchQuery: query }),

      favoriteModels: [],
      toggleFavorite: (modelId) =>
        set((state) => ({
          favoriteModels: state.favoriteModels.includes(modelId)
            ? state.favoriteModels.filter((id) => id !== modelId)
            : [...state.favoriteModels, modelId],
        })),
      isFavorite: (modelId) => get().favoriteModels.includes(modelId),
    }),
    {
      name: 'carbon-generate',
      partialize: (state) => ({
        jobs: state.jobs.slice(0, 50), // Keep only last 50 jobs
        favoriteModels: state.favoriteModels,
        activeFilter: state.activeFilter,
      }),
    }
  )
);
