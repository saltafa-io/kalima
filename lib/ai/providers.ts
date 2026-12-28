import { buildAudioUploadFileFromBytes } from './audio';
import {
  buildMockAgentResponse,
  generateResponse as generateWithOpenAI,
  isMockAIMode,
  synthesizeSpeech as synthesizeWithOpenAI,
  transcribeAudio as transcribeWithOpenAI,
  type ChatMessage,
} from './openai';

export type { ChatMessage };
export { isMockAIMode };

export type LLMProviderName = 'mock' | 'gemini' | 'openai';
export type STTProviderName = 'mock' | 'groq' | 'openai';
export type TTSProviderName = 'mock' | 'groq' | 'gemini' | 'openai';
export type ArabicVoiceId = 'fahad' | 'sultan' | 'abdullah' | 'noura' | 'lulwa' | 'aisha';

const VALID_GROQ_VOICES = new Set<ArabicVoiceId>([
  'fahad',
  'sultan',
  'abdullah',
  'noura',
  'lulwa',
  'aisha',
]);

const GEMINI_VOICE_FALLBACK_MAP: Record<ArabicVoiceId, string> = {
  fahad: 'Orus',
  sultan: 'Charon',
  abdullah: 'Fenrir',
  noura: 'Aoede',
  lulwa: 'Kore',
  aisha: 'Leda',
};

export function normalizeArabicVoice(raw?: string | null): ArabicVoiceId {
  const key = (raw || '').trim().toLowerCase() as ArabicVoiceId;
  return VALID_GROQ_VOICES.has(key) ? key : 'fahad';
}

const DEFAULT_GEMINI_MODEL = 'gemini-flash-lite-latest';
const FALLBACK_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite'];
const DEFAULT_GROQ_LLM_MODEL = 'qwen/qwen3.8-27b';
const FALLBACK_GROQ_LLM_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const FALLBACK_GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
];
const DEFAULT_GROQ_STT_MODEL = 'whisper-large-v3-turbo';
const GROQ_TTS_MODEL = 'canopylabs/orpheus-arabic-saudi';
const PROVIDER_TIMEOUT_MS = 15_000;
const LLM_ATTEMPT_TIMEOUT_MS = 6_500;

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
    maxOutputTokens: Math.max(maxTokens, isGemini4 ? 2048 : 1200),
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
      description: 'Short, natural Arabic reply (1-2 everyday sentences, no Harakat required).',
    },
    responseVocalized: {
      type: 'STRING',
      description: 'Same Arabic reply with clear Harakat vowel marks for learners.',
    },
    transliteration: {
      type: 'STRING',
      description: 'Concise Latin phonetic guide for the Arabic reply.',
    },
    translation: {
      type: 'STRING',
      description: 'Clear English translation of the Arabic reply.',
    },
    chunks: {
      type: 'ARRAY',
      description: '2 to 5 literal word or chunk breakdowns from the Arabic reply.',
      items: {
        type: 'OBJECT',
        properties: {
          arabic: { type: 'STRING' },
          meaning: { type: 'STRING' },
        },
        required: ['arabic', 'meaning'],
      },
    },
    hint: {
      type: 'OBJECT',
      description: 'One short 2-5 word reply starter if the learner gets stuck.',
      properties: {
        arabic: { type: 'STRING' },
        english: { type: 'STRING' },
        transliteration: { type: 'STRING' },
      },
      required: ['arabic', 'english'],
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
    completedStepIndices: {
      type: 'ARRAY',
      description: 'Optional 0-based mission step indices accomplished so far when roleplay mission steps are given.',
      items: {
        type: 'INTEGER',
      },
    },
  },
  required: [
    'arabic',
    'responseVocalized',
    'transliteration',
    'translation',
    'chunks',
    'hint',
    'teaching',
    'nextPrompts',
  ],
  propertyOrdering: [
    'arabic',
    'responseVocalized',
    'transliteration',
    'translation',
    'chunks',
    'hint',
    'teaching',
    'nextPrompts',
    'completedStepIndices',
  ],
};

function isTimeoutOrNetworkError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; message?: string };
  return (
    err.name === 'TimeoutError' ||
    err.name === 'AbortError' ||
    /timeout|aborted|fetch failed|network/i.test(err.message || '')
  );
}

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

  let response: Response;
  try {
    response = await fetch(endpoint, {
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
      signal: AbortSignal.timeout(LLM_ATTEMPT_TIMEOUT_MS),
    });
  } catch (err) {
    if (isTimeoutOrNetworkError(err)) {
      const msg = err instanceof Error ? err.message : 'request timed out';
      return { fallbackReason: `${model}: ${msg}` };
    }
    return { fatalError: err instanceof Error ? err : new Error(String(err)) };
  }

  if (response.status === 429) {
    return { fallbackReason: `${model}: rate limited (429)` };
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

  if (fallbackErrors.length > 0 && fallbackErrors.every((reason) => reason.includes('(429)'))) {
    throw new AIProviderRateLimitError('Gemini');
  }

  throw new Error(fallbackErrors[fallbackErrors.length - 1] || 'Gemini models unavailable.');
}

async function generateWithGroqLLM(
  systemPrompt: string,
  conversationHistory: ChatMessage[],
  temperature: number,
  maxTokens: number
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const configured = process.env.GROQ_LLM_MODEL?.trim();
  const candidates = dedupeModels(configured || DEFAULT_GROQ_LLM_MODEL, FALLBACK_GROQ_LLM_MODELS);
  const messages: Array<{ role: string; content: string }> = [
    {
      role: 'system',
      content: `${systemPrompt}\n\nRespond strictly with a valid JSON object containing: arabic, responseVocalized, transliteration, translation, chunks (array of {arabic, meaning}), hint ({arabic, english, transliteration}), teaching (array of {type, content}), and nextPrompts (array of strings).`,
    },
    ...conversationHistory
      .filter((msg) => msg.role !== 'system' && msg.content.trim().length > 0)
      .map((msg) => ({
        role: msg.role === 'assistant' ? 'assistant' : 'user',
        content: msg.content,
      })),
  ];

  const errors: string[] = [];
  for (const model of candidates) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          response_format: { type: 'json_object' },
          temperature,
          max_tokens: Math.min(Math.max(maxTokens, 768), 1200),
        }),
        signal: AbortSignal.timeout(LLM_ATTEMPT_TIMEOUT_MS),
      });

      if (response.status === 429) {
        errors.push(`${model}: rate limited (429)`);
        continue;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };

      if (!response.ok) {
        errors.push(`${model}: ${payload.error?.message || `HTTP ${response.status}`}`);
        continue;
      }

      const text = payload.choices?.[0]?.message?.content?.trim();
      if (text) {
        return text;
      }
      errors.push(`${model}: empty response`);
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (errors.length > 0 && errors.every((e) => e.includes('(429)'))) {
    throw new AIProviderRateLimitError('Groq LLM');
  }
  throw new Error(errors[errors.length - 1] || 'Groq LLM unavailable.');
}

async function transcribeWithGroq(audioBlob: Blob): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const model = process.env.GROQ_STT_MODEL?.trim() || DEFAULT_GROQ_STT_MODEL;
  const uploadFile = await buildAudioUploadFileFromBytes(audioBlob);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const formData = new FormData();
    formData.append('file', uploadFile);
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
    let magicHex = 'unknown';
    try {
      const head = new Uint8Array(await audioBlob.slice(0, 12).arrayBuffer());
      magicHex = Array.from(head)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Ignore diagnostic read errors
    }
    console.warn('Groq STT upload rejected:', {
      status: response.status,
      size: audioBlob.size,
      reportedMime: audioBlob.type || '(empty)',
      uploadedName: uploadFile.name,
      uploadedMime: uploadFile.type,
      magicHex,
      message,
    });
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
    try {
      return await generateWithGemini(systemPrompt, conversationHistory, temperature, maxTokens);
    } catch (geminiErr) {
      if (hasKey(process.env.GROQ_API_KEY) && process.env.AI_LLM_PROVIDER !== 'gemini') {
        console.warn('Gemini LLM failed; failing over to Groq LLM:', geminiErr instanceof Error ? geminiErr.message : geminiErr);
        return generateWithGroqLLM(systemPrompt, conversationHistory, temperature, maxTokens);
      }
      throw geminiErr;
    }
  }
  return generateWithOpenAI(systemPrompt, conversationHistory, temperature);
}

export function hasLiveTTS(): boolean {
  if (isMockAIMode()) return false;
  return (
    hasKey(process.env.GROQ_API_KEY) ||
    hasKey(process.env.GEMINI_API_KEY) ||
    hasKey(process.env.OPENAI_API_KEY)
  );
}

export function sanitizeTextForTts(text: string): string {
  return text
    .replace(/\u0640/g, '') // Remove tatweel/kashida (e.g. الْـمَطْعَم -> الْمَطْعَم)
    .replace(/\u064E?\u0670/g, '\u064E') // Replace dagger alif with clean fatha (هٰذَا -> هَذَا)
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeWavBuffer(wavBuffer: Buffer): Buffer {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return wavBuffer;
  }

  const out = Buffer.from(wavBuffer);
  const expectedRiffSize = out.length - 8;
  const currentRiffSize = out.readUInt32LE(4);
  if (currentRiffSize === 0xffffffff || currentRiffSize !== expectedRiffSize) {
    out.writeUInt32LE(expectedRiffSize, 4);
  }

  let offset = 12;
  while (offset + 8 <= out.length) {
    const chunkId = out.toString('ascii', offset, offset + 4);
    const chunkSize = out.readUInt32LE(offset + 4);

    if (chunkId === 'data') {
      const remaining = out.length - (offset + 8);
      if (chunkSize === 0xffffffff || chunkSize > remaining) {
        out.writeUInt32LE(remaining, offset + 4);
      }
      break;
    }

    if (chunkSize === 0xffffffff) {
      break;
    }
    const paddedSize = chunkSize + (chunkSize % 2);
    offset += 8 + paddedSize;
  }

  return out;
}

export function buildWavFromPcm16(
  pcmBuffer: Buffer,
  sampleRate: number = 24000,
  channels: number = 1,
  bitsPerSample: number = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeWithGroqOrpheus(
  text: string,
  voiceOverride?: ArabicVoiceId
): Promise<{ buffer: Buffer; contentType: string }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const voice = voiceOverride || normalizeArabicVoice(process.env.GROQ_TTS_VOICE);
  const response = await fetch('https://api.groq.com/openai/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_TTS_MODEL,
      voice,
      input: text,
      response_format: 'wav',
    }),
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });

  if (response.status === 429) {
    throw new AIProviderRateLimitError('Groq TTS');
  }
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`Groq TTS failed (${response.status}): ${errBody.slice(0, 160)}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const contentType = response.headers.get('content-type') || 'audio/wav';
  const rawBuffer = Buffer.from(arrayBuffer);
  return {
    buffer: contentType.toLowerCase().includes('wav') ? normalizeWavBuffer(rawBuffer) : rawBuffer,
    contentType,
  };
}

function dedupeModels(primary: string | undefined, fallbacks: string[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const m of [primary, ...fallbacks]) {
    const trimmed = m?.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    list.push(trimmed);
  }
  return list;
}

async function synthesizeWithGeminiTts(
  text: string,
  voiceOverride?: string
): Promise<{ buffer: Buffer; contentType: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const voiceName = voiceOverride || process.env.GEMINI_TTS_VOICE?.trim() || 'Orus';
  const models = dedupeModels(process.env.GEMINI_TTS_MODEL || DEFAULT_GEMINI_TTS_MODEL, FALLBACK_GEMINI_TTS_MODELS);
  let lastError = 'Gemini TTS unavailable.';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        // Pass ONLY pure Arabic text; any English instruction prefix gets spoken aloud by TTS models
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    if (response.status === 429) {
      lastError = 'Gemini TTS rate limit reached.';
      continue;
    }

    const payload = (await response.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
      }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      lastError = payload.error?.message || `Gemini TTS returned HTTP ${response.status}`;
      continue;
    }

    const audioPart = payload.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data);
    if (!audioPart?.inlineData?.data) {
      lastError = `${model}: empty audio payload`;
      continue;
    }

    const rawBuffer = Buffer.from(audioPart.inlineData.data, 'base64');
    const mimeType = (audioPart.inlineData.mimeType || 'audio/wav').toLowerCase();

    if (mimeType.includes('l16') || mimeType.includes('pcm')) {
      return {
        buffer: buildWavFromPcm16(rawBuffer),
        contentType: 'audio/wav',
      };
    }

    const normalizedMime = mimeType.split(';')[0] || 'audio/wav';
    return {
      buffer: normalizedMime.includes('wav') ? normalizeWavBuffer(rawBuffer) : rawBuffer,
      contentType: normalizedMime,
    };
  }

  throw new Error(lastError);
}

/**
 * Synthesizes natural native Arabic speech across $0 cardless providers:
 * 1) Groq Orpheus Arabic Saudi (`canopylabs/orpheus-arabic-saudi`, ultra-fast native dialect)
 * 2) Google Gemini Native Audio TTS (`gemini-3.8-flash-lite-tts` / `flash-tts` fallbacks)
 * 3) Optional OpenAI TTS fallback when configured
 */
export async function synthesizeArabicSpeech(
  text: string,
  requestedVoice?: string | null
): Promise<{ buffer: Buffer; contentType: string }> {
  if (isMockAIMode()) {
    throw new Error('Speech synthesis is disabled in mock AI mode');
  }

  const trimmed = sanitizeTextForTts(text);
  if (!trimmed) {
    throw new Error('Text is required for speech synthesis');
  }

  const voiceId = normalizeArabicVoice(requestedVoice || process.env.GROQ_TTS_VOICE);
  const geminiFallbackVoice = GEMINI_VOICE_FALLBACK_MAP[voiceId];
  const errors: string[] = [];

  if (hasKey(process.env.GROQ_API_KEY) && process.env.AI_TTS_PROVIDER !== 'gemini') {
    try {
      return await synthesizeWithGroqOrpheus(trimmed, voiceId);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (hasKey(process.env.GEMINI_API_KEY) && process.env.AI_TTS_PROVIDER !== 'openai') {
    try {
      return await synthesizeWithGeminiTts(trimmed, geminiFallbackVoice);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (hasKey(process.env.OPENAI_API_KEY)) {
    const buffer = Buffer.from(await synthesizeWithOpenAI(trimmed));
    return { buffer, contentType: 'audio/mpeg' };
  }

  throw new Error(errors[errors.length - 1] || 'No live TTS provider configured');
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
