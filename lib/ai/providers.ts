import { buildAudioUploadFile } from './audio';
import {
  buildMockAgentResponse,
  generateResponse as generateWithOpenAI,
  isMockAIMode,
  transcribeAudio as transcribeWithOpenAI,
  type ChatMessage,
} from './openai';

export type { ChatMessage };
export { isMockAIMode };

export type LLMProviderName = 'mock' | 'gemini' | 'openai';
export type STTProviderName = 'mock' | 'groq' | 'openai';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite'];
const DEFAULT_GROQ_STT_MODEL = 'whisper-large-v3-turbo';
const PROVIDER_TIMEOUT_MS = 15_000;

export function getGeminiModelCandidates(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const candidates = [configured || DEFAULT_GEMINI_MODEL, ...FALLBACK_GEMINI_MODELS];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const model of candidates) {
    if (!model || seen.has(model)) continue;
    seen.add(model);
    unique.push(model);
  }
  return unique;
}

export function buildGeminiGenerationConfig(
  model: string,
  temperature: number,
  maxTokens: number
): Record<string, unknown> {
  const isGemini4 = model.includes('gemini-4');
  const config: Record<string, unknown> = {
    temperature,
    maxOutputTokens: Math.max(maxTokens, isGemini4 ? 2048 : 1000),
    responseMimeType: 'application/json',
    responseSchema: TUTOR_RESPONSE_SCHEMA,
  };

  if (isGemini4) {
    config.thinkingConfig = { thinkingLevel: 'low' };
  } else if (model.includes('2.5')) {
    config.thinkingConfig = { thinkingBudget: 0 };
  }

  return config;
}

function shouldFallbackGeminiError(status: number, message: string): boolean {
  if (status === 404 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (status === 400) {
    return /no longer available|not found|not supported|deprecated|thinking/i.test(message);
  }
  return false;
}

export class AIProviderRateLimitError extends Error {
  readonly status = 429;
  readonly provider: string;

  constructor(provider: string, detail?: string) {
    super(
      detail
        ? `${provider} rate limit reached: ${detail}`
        : `${provider} free-tier rate limit reached. Please wait a moment and try again.`
    );
    this.name = 'AIProviderRateLimitError';
    this.provider = provider;
  }
}

function hasKey(envVar?: string): boolean {
  return Boolean(envVar && envVar.trim().length > 0);
}

export function resolveLLMProvider(): LLMProviderName {
  if (isMockAIMode()) return 'mock';

  const explicit = process.env.AI_LLM_PROVIDER?.trim().toLowerCase();
  if (explicit === 'mock') return 'mock';
  if (explicit === 'gemini') {
    return hasKey(process.env.GEMINI_API_KEY) ? 'gemini' : 'mock';
  }
  if (explicit === 'openai') {
    return hasKey(process.env.OPENAI_API_KEY) ? 'openai' : 'mock';
  }

  if (hasKey(process.env.GEMINI_API_KEY)) return 'gemini';
  if (hasKey(process.env.OPENAI_API_KEY)) return 'openai';
  return 'mock';
}

export function resolveSTTProvider(): STTProviderName {
  if (isMockAIMode()) return 'mock';

  const explicit = process.env.AI_STT_PROVIDER?.trim().toLowerCase();
  if (explicit === 'mock') return 'mock';
  if (explicit === 'groq') {
    return hasKey(process.env.GROQ_API_KEY) ? 'groq' : 'mock';
  }
  if (explicit === 'openai') {
    return hasKey(process.env.OPENAI_API_KEY) ? 'openai' : 'mock';
  }

  if (hasKey(process.env.GROQ_API_KEY)) return 'groq';
  if (hasKey(process.env.OPENAI_API_KEY)) return 'openai';
  return 'mock';
}

export function hasLiveLLM(): boolean {
  return resolveLLMProvider() !== 'mock';
}

export function hasLiveSTT(): boolean {
  return resolveSTTProvider() !== 'mock';
}

export function hasLiveAIProvider(): boolean {
  return hasLiveLLM() || hasLiveSTT();
}

const TUTOR_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    arabic: {
      type: 'STRING',
      description: 'Natural Arabic tutor reply.',
    },
    translation: {
      type: 'STRING',
      description: 'Clear English translation of the Arabic reply.',
    },
    teaching: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['explain', 'correct', 'encourage', 'challenge', 'suggest'],
          },
          content: {
            type: 'STRING',
          },
        },
        required: ['type', 'content'],
      },
    },
    nextPrompts: {
      type: 'ARRAY',
      items: {
        type: 'STRING',
      },
    },
  },
  required: ['arabic', 'translation', 'teaching', 'nextPrompts'],
  propertyOrdering: ['arabic', 'translation', 'teaching', 'nextPrompts'],
};

async function callGeminiModel(
  model: string,
  apiKey: string,
  systemPrompt: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  temperature: number,
  maxTokens: number
): Promise<{ text: string } | { fallbackReason: string } | { fatalError: Error }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const generationConfig = buildGeminiGenerationConfig(model, temperature, maxTokens);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents,
      generationConfig,
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  if (response.status === 429) {
    return { fatalError: new AIProviderRateLimitError('Gemini') };
  }

  const payload = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    const message = payload.error?.message || `Gemini API returned HTTP ${response.status}`;
    if (shouldFallbackGeminiError(response.status, message)) {
      return { fallbackReason: `${model}: ${message}` };
    }
    return { fatalError: new Error(message) };
  }

  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    return { fallbackReason: `${model}: empty response` };
  }

  return { text };
}

async function generateWithGemini(
  systemPrompt: string,
  conversationHistory: ChatMessage[],
  temperature: number,
  maxTokens: number
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const contents = conversationHistory
    .filter((msg) => msg.role !== 'system' && msg.content.trim().length > 0)
    .map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'مرحبا' }] });
  }

  const candidates = getGeminiModelCandidates();
  const fallbackErrors: string[] = [];

  for (const model of candidates) {
    const attempt = await callGeminiModel(
      model,
      apiKey,
      systemPrompt,
      contents,
      temperature,
      maxTokens
    );

    if ('text' in attempt) {
      return attempt.text;
    }
    if ('fatalError' in attempt) {
      throw attempt.fatalError;
    }
    fallbackErrors.push(attempt.fallbackReason);
  }

  throw new Error(fallbackErrors[fallbackErrors.length - 1] || 'Gemini models unavailable.');
}

async function transcribeWithGroq(audioBlob: Blob): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const model = process.env.GROQ_STT_MODEL?.trim() || DEFAULT_GROQ_STT_MODEL;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const formData = new FormData();
    formData.append('file', buildAudioUploadFile(audioBlob));
    formData.append('model', model);
    formData.append('language', 'ar');
    formData.append('response_format', 'json');

    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (response.status === 429) {
      throw new AIProviderRateLimitError('Groq STT');
    }

    const payload = (await response.json().catch(() => ({}))) as {
      text?: string;
      error?: { message?: string };
    };

    if (response.ok) {
      return (payload.text || '').trim();
    }

    const message = payload.error?.message || `Groq STT returned HTTP ${response.status}`;
    if (attempt === 0 && response.status >= 500 && response.status < 600) {
      continue;
    }
    throw new Error(message);
  }

  throw new Error('Groq STT failed after retry.');
}

export async function generateResponse(
  systemPrompt: string,
  conversationHistory: ChatMessage[],
  temperature: number = 0.7,
  maxTokens: number = 1000
): Promise<string> {
  const provider = resolveLLMProvider();

  if (provider === 'mock') {
    return buildMockAgentResponse(conversationHistory);
  }
  if (provider === 'gemini') {
    return generateWithGemini(systemPrompt, conversationHistory, temperature, maxTokens);
  }
  return generateWithOpenAI(systemPrompt, conversationHistory, temperature);
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  const provider = resolveSTTProvider();

  if (provider === 'mock') {
    return '';
  }
  if (provider === 'groq') {
    return transcribeWithGroq(audioBlob);
  }
  return transcribeWithOpenAI(audioBlob);
}
