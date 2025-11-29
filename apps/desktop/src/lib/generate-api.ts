import type { GenerationModel, GenerationJob, GenerationType } from '@/stores/generateStore';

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

interface FalResponse {
  images?: Array<{ url: string }>;
  video?: { url: string };
  audio?: { url: string };
  url?: string;
}

interface ElevenLabsResponse {
  audio_url?: string;
}

// Get API keys from secure storage (Tauri)
async function getApiKey(provider: 'fal' | 'elevenlabs'): Promise<string | null> {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    // Try Tauri API first
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke('get_api_key', { provider });
    } catch {
      // Fallback: try localStorage (less secure, for development)
      const keys = localStorage.getItem('carbon-api-keys-dev');
      if (keys) {
        const parsed = JSON.parse(keys);
        return parsed[provider] || null;
      }
      return null;
    }
  } catch {
    return null;
  }
}

// Save file to local filesystem
async function saveGeneratedFile(
  url: string,
  type: GenerationType,
  jobId: string
): Promise<string | null> {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      // Download file and save to local storage
      const extension = type === 'image' ? 'png' : type === 'video' ? 'mp4' : 'mp3';
      const filename = `generation-${jobId}.${extension}`;
      const savedPath = await invoke('download_and_save_file', {
        url,
        filename,
        subfolder: `generations/${type}s`,
      });
      return savedPath as string;
    } catch {
      return null;
    }
  } catch (error) {
    console.error('Failed to save file:', error);
    return null;
  }
}

// Convert File to base64
async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Generate with Fal.ai
export async function generateWithFal(
  model: GenerationModel,
  params: GenerationParams,
  onProgress?: (status: string) => void
): Promise<{ url: string; localPath?: string }> {
  const apiKey = await getApiKey('fal');
  if (!apiKey) {
    throw new Error('Fal.ai API key not configured. Please add it in Settings → API Keys.');
  }

  onProgress?.('Preparing request...');

  // Build the request body based on model type
  const body: Record<string, unknown> = {
    prompt: params.prompt,
  };

  if (params.negativePrompt) {
    body.negative_prompt = params.negativePrompt;
  }

  if (params.inputImage) {
    const base64 = await fileToBase64(params.inputImage);
    body.image_url = `data:image/png;base64,${base64}`;
  }

  if (model.type === 'image') {
    if (params.width) body.image_size = { width: params.width, height: params.height || params.width };
    if (params.steps) body.num_inference_steps = params.steps;
    if (params.guidance) body.guidance_scale = params.guidance;
    if (params.seed) body.seed = params.seed;
  }

  if (model.type === 'video' && params.duration) {
    body.duration = params.duration;
  }

  onProgress?.('Sending to Fal.ai...');

  // Submit to Fal.ai queue
  const submitResponse = await fetch(`https://queue.fal.run/${model.id.replace('fal-ai/', '')}`, {
    method: 'POST',
    headers: {
      'Authorization': `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!submitResponse.ok) {
    const error = await submitResponse.text();
    throw new Error(`Fal.ai error: ${error}`);
  }

  const submitResult = await submitResponse.json();
  const requestId = submitResult.request_id;

  if (!requestId) {
    // Direct response (not queued)
    return extractFalResult(submitResult, model.type);
  }

  // Poll for result
  onProgress?.('Processing...');

  let attempts = 0;
  const maxAttempts = 120; // 2 minutes with 1s interval

  while (attempts < maxAttempts) {
    await new Promise(resolve => setTimeout(resolve, 1000));

    const statusResponse = await fetch(`https://queue.fal.run/${model.id.replace('fal-ai/', '')}/requests/${requestId}/status`, {
      headers: {
        'Authorization': `Key ${apiKey}`,
      },
    });

    if (!statusResponse.ok) {
      throw new Error('Failed to check generation status');
    }

    const statusResult = await statusResponse.json();

    if (statusResult.status === 'COMPLETED') {
      // Fetch the result
      const resultResponse = await fetch(`https://queue.fal.run/${model.id.replace('fal-ai/', '')}/requests/${requestId}`, {
        headers: {
          'Authorization': `Key ${apiKey}`,
        },
      });

      if (!resultResponse.ok) {
        throw new Error('Failed to fetch generation result');
      }

      const result = await resultResponse.json();
      return extractFalResult(result, model.type);
    }

    if (statusResult.status === 'FAILED') {
      throw new Error(statusResult.error || 'Generation failed');
    }

    onProgress?.(`Processing... (${Math.round((attempts / maxAttempts) * 100)}%)`);
    attempts++;
  }

  throw new Error('Generation timed out');
}

function extractFalResult(result: FalResponse, type: GenerationType): { url: string } {
  if (type === 'image' && result.images?.[0]?.url) {
    return { url: result.images[0].url };
  }
  if (type === 'video' && result.video?.url) {
    return { url: result.video.url };
  }
  if (result.url) {
    return { url: result.url };
  }
  throw new Error('No output URL in response');
}

// Generate with ElevenLabs
export async function generateWithElevenLabs(
  model: GenerationModel,
  params: GenerationParams,
  onProgress?: (status: string) => void
): Promise<{ url: string; localPath?: string }> {
  const apiKey = await getApiKey('elevenlabs');
  if (!apiKey) {
    throw new Error('ElevenLabs API key not configured. Please add it in Settings → API Keys.');
  }

  onProgress?.('Generating audio...');

  if (model.id === 'elevenlabs/text-to-speech') {
    // Text-to-speech
    const voiceId = params.voice || 'rachel';

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: params.prompt,
        model_id: 'eleven_monolingual_v1',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`ElevenLabs error: ${error}`);
    }

    // Response is audio blob
    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);

    return { url: audioUrl };
  }

  if (model.id === 'elevenlabs/sound-effects') {
    // Sound effects generation
    const response = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: params.prompt,
        duration_seconds: params.duration || 5,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`ElevenLabs error: ${error}`);
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);

    return { url: audioUrl };
  }

  throw new Error(`Unsupported ElevenLabs model: ${model.id}`);
}

// Main generation function
export async function generateContent(
  model: GenerationModel,
  params: GenerationParams,
  onProgress?: (status: string) => void
): Promise<{ url: string; localPath?: string }> {
  if (model.provider === 'fal') {
    return generateWithFal(model, params, onProgress);
  }
  if (model.provider === 'elevenlabs') {
    return generateWithElevenLabs(model, params, onProgress);
  }
  throw new Error(`Unsupported provider: ${model.provider}`);
}

// Store API key (development only - in production use Tauri secure storage)
export function setDevApiKey(provider: 'fal' | 'elevenlabs', key: string): void {
  const existing = localStorage.getItem('carbon-api-keys-dev');
  const keys = existing ? JSON.parse(existing) : {};
  keys[provider] = key;
  localStorage.setItem('carbon-api-keys-dev', JSON.stringify(keys));
}

export function getDevApiKey(provider: 'fal' | 'elevenlabs'): string | null {
  const keys = localStorage.getItem('carbon-api-keys-dev');
  if (keys) {
    const parsed = JSON.parse(keys);
    return parsed[provider] || null;
  }
  return null;
}
