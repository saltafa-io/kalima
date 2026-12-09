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

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GROQ_STT_MODEL = 'whisper-large-v3-turbo';
const PROVIDER_TIMEOUT_MS = 20_000;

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

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents = conversationHistory
    .filter((msg) => msg.role !== 'system' && msg.content.trim().length > 0)
    .map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'مرحبا' }] });
  }

  const generationConfig: Record<string, unknown> = {
    temperature,
    maxOutputTokens: Math.max(maxTokens, 1000),
    responseMimeType: 'application/json',
    responseSchema: TUTOR_RESPONSE_SCHEMA,
  };

  // Disable thinking token overhead on Gemini 2.5 models so JSON stays fast and untruncated
  if (model.includes('2.5')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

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
    throw new AIProviderRateLimitError('Gemini');
  }

  const payload = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(payload.error?.message || `Gemini API returned HTTP ${response.status}`);
  }

  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  return text;
}

async function transcribeWithGroq(audioBlob: Blob): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const model = process.env.GROQ_STT_MODEL?.trim() || DEFAULT_GROQ_STT_MODEL;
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

  if (!response.ok) {
    throw new Error(payload.error?.message || `Groq STT returned HTTP ${response.status}`);
  }

  return (payload.text || '').trim();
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
