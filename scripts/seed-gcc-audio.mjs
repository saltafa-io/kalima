#!/usr/bin/env node
/**
 * Standalone CLI helper for populating CDN-cached audio in Supabase Storage (`lesson-audio`)
 * and saving `lesson_items.audio_url` (plus optional showcase presets under `presets/<id>.wav`)
 * using $0 local audio files, Gemini Native TTS, or Groq Orpheus Arabic TTS.
 *
 * Usage:
 *   node scripts/seed-gcc-audio.mjs --dry-run
 *   node scripts/seed-gcc-audio.mjs --limit 56 --include-presets --verify-whisper
 *   node scripts/seed-gcc-audio.mjs --provider groq --limit 8
 *   node scripts/seed-gcc-audio.mjs --from-dir assets/audio
 *   node scripts/seed-gcc-audio.mjs --presets-only --overwrite
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const CACHE_CONTROL_ONE_YEAR = '31536000';
const DEFAULT_GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
];
const GROQ_TTS_MODEL = 'canopylabs/orpheus-arabic-saudi';

function loadDotEnvIfNeeded(filePath) {
  return fs
    .readFile(filePath, 'utf8')
    .then((raw) => {
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }
    })
    .catch(() => {});
}

function parseArgs(argv) {
  const args = {
    dryRun: false,
    limit: 100,
    fromDir: null,
    provider: 'gemini',
    voice: null,
    includePresets: false,
    presetsOnly: false,
    includeMissions: false,
    missionsOnly: false,
    overwrite: false,
    verifyWhisper: false,
    includeInactive: false,
    ids: null,
    delayMs: 350,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--include-presets') {
      args.includePresets = true;
    } else if (token === '--presets-only') {
      args.presetsOnly = true;
      args.includePresets = true;
    } else if (token === '--include-missions') {
      args.includeMissions = true;
    } else if (token === '--missions-only') {
      args.missionsOnly = true;
      args.includeMissions = true;
    } else if (token === '--overwrite') {
      args.overwrite = true;
    } else if (token === '--verify-whisper') {
      args.verifyWhisper = true;
    } else if (token === '--include-inactive') {
      args.includeInactive = true;
    } else if (token === '--ids' && argv[i + 1]) {
      args.ids = new Set(
        argv[i + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
      args.overwrite = true;
      i += 1;
    } else if (token === '--limit' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) args.limit = parsed;
      i += 1;
    } else if (token === '--delay-ms' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed >= 0) args.delayMs = parsed;
      i += 1;
    } else if (token === '--from-dir' && argv[i + 1]) {
      args.fromDir = argv[i + 1];
      i += 1;
    } else if (token === '--provider' && argv[i + 1]) {
      const p = argv[i + 1].trim().toLowerCase();
      if (p === 'gemini' || p === 'groq') args.provider = p;
      i += 1;
    } else if (token === '--voice' && argv[i + 1]) {
      args.voice = argv[i + 1].trim();
      i += 1;
    }
  }

  return args;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildWavFromPcm16(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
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

function normalizeWavBuffer(wavBuffer) {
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
    if (chunkSize === 0xffffffff) break;
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  return out;
}

function inspectWavMetrics(wavBuffer) {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return { valid: false, durationSec: 0, rms: 0, sampleRate: 0 };
  }

  const channels = wavBuffer.readUInt16LE(22) || 1;
  const sampleRate = wavBuffer.readUInt32LE(24) || 24000;
  const byteRate = wavBuffer.readUInt32LE(28) || sampleRate * channels * 2;
  const bitsPerSample = wavBuffer.readUInt16LE(34) || 16;

  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, wavBuffer.length - dataOffset);
      break;
    }
    if (chunkSize === 0xffffffff) break;
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset === -1 || dataSize <= 0) {
    return { valid: false, durationSec: 0, rms: 0, sampleRate };
  }

  const durationSec = dataSize / byteRate;
  let sumSq = 0;
  let samples = 0;
  if (bitsPerSample === 16) {
    for (let i = dataOffset; i + 1 < dataOffset + dataSize; i += 2) {
      const sample = wavBuffer.readInt16LE(i) / 32768;
      sumSq += sample * sample;
      samples += 1;
    }
  }
  const rms = samples > 0 ? Math.sqrt(sumSq / samples) : 0;
  return {
    valid: durationSec >= 0.35 && durationSec <= 15 && rms > 0.005,
    durationSec,
    rms,
    sampleRate,
  };
}

function sanitizeTextForTts(text) {
  return (text || '')
    .replace(/\u0640/g, '')
    .replace(/\u064E?\u0670/g, '\u064E')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeArabicForCheck(text) {
  return (text || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function similarityScore(expected, actual) {
  const a = normalizeArabicForCheck(expected);
  const b = normalizeArabicForCheck(actual);
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  return Math.max(0, 1 - dist / Math.max(a.length, b.length));
}

async function verifyWithWhisper(buffer, contentType, expectedArabic, groqKey) {
  const fd = new FormData();
  const ext = contentType.includes('mpeg') ? 'mp3' : 'wav';
  fd.append('file', new Blob([buffer], { type: contentType }), `check.${ext}`);
  fd.append('model', process.env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo');
  fd.append('language', 'ar');
  fd.append('response_format', 'json');

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: fd,
    });
    if (resp.status === 429 || resp.status >= 500) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (!resp.ok) {
      return { ok: false, transcript: `HTTP ${resp.status}`, score: 0 };
    }
    const payload = await resp.json();
    const transcript = (payload.text || '').trim();
    const score = similarityScore(expectedArabic, transcript);
    return { ok: true, transcript, score };
  }
  return { ok: false, transcript: 'Whisper retry exhausted', score: 0 };
}

async function synthesizeWithGroqOrpheus(text, apiKey, voice) {
  const endpoint = 'https://api.groq.com/openai/v1/audio/speech';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_TTS_MODEL,
        voice: voice || process.env.GROQ_TTS_VOICE || 'fahad',
        input: text,
        response_format: 'wav',
      }),
    });

    if (response.status === 429 || response.status >= 500) {
      const retryAfter = Number.parseFloat(response.headers.get('retry-after') || '');
      const waitMs = Number.isFinite(retryAfter) ? Math.min(retryAfter * 1000 + 250, 20000) : 2500 * (attempt + 1);
      if (attempt < 2) {
        await sleep(waitMs);
        continue;
      }
      const errBody = await response.text().catch(() => '');
      throw new Error(`Groq TTS failed (${response.status}): ${errBody.slice(0, 200)}`);
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Groq TTS failed (${response.status}): ${errBody.slice(0, 200)}`);
    }

    const rawBuffer = Buffer.from(await response.arrayBuffer());
    return {
      buffer: normalizeWavBuffer(rawBuffer),
      contentType: 'audio/wav',
      ext: 'wav',
      provider: `groq:${GROQ_TTS_MODEL}`,
    };
  }
  throw new Error('Groq TTS exhausted retries.');
}

async function synthesizeWithGeminiTts(text, apiKey, models, voice) {
  const voiceName = voice || process.env.GEMINI_TTS_VOICE || 'Orus';
  let lastError = 'Gemini TTS unavailable.';

  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          // Pass pure vocalized Arabic only so the TTS model never speaks instructions aloud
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
      });

      if (response.status === 429 || response.status >= 500) {
        lastError = `${model}: HTTP ${response.status}`;
        if (attempt < 2) {
          await sleep(2500 * (attempt + 1));
          continue;
        }
        break;
      }

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        lastError = `${model}: HTTP ${response.status} ${body.slice(0, 200)}`;
        break;
      }

      const payload = await response.json();
      const part = payload?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
      if (!part?.inlineData?.data) {
        lastError = `${model}: empty inline audio payload`;
        if (attempt < 1) {
          await sleep(1000);
          continue;
        }
        break;
      }

      const rawBuffer = Buffer.from(part.inlineData.data, 'base64');
      const mimeType = (part.inlineData.mimeType || 'audio/wav').toLowerCase();

      if (mimeType.includes('l16') || mimeType.includes('pcm')) {
        return {
          buffer: buildWavFromPcm16(rawBuffer),
          contentType: 'audio/wav',
          ext: 'wav',
          provider: `gemini:${model}`,
        };
      }
      if (mimeType.includes('mpeg') || mimeType.includes('mp3')) {
        return {
          buffer: rawBuffer,
          contentType: 'audio/mpeg',
          ext: 'mp3',
          provider: `gemini:${model}`,
        };
      }
      if (mimeType.includes('ogg')) {
        return {
          buffer: rawBuffer,
          contentType: 'audio/ogg',
          ext: 'ogg',
          provider: `gemini:${model}`,
        };
      }
      return {
        buffer: normalizeWavBuffer(rawBuffer),
        contentType: 'audio/wav',
        ext: 'wav',
        provider: `gemini:${model}`,
      };
    }
  }

  throw new Error(lastError);
}

async function synthesizeWithFallbackAndVerify({
  vocalizedText,
  plainText,
  args,
  geminiKey,
  groqKey,
  geminiModels,
}) {
  const cleanVocalized = sanitizeTextForTts(vocalizedText);
  const cleanPlain = sanitizeTextForTts(plainText);

  const primary = await synthesizePhrase({
    text: cleanVocalized,
    args,
    geminiKey,
    groqKey,
    geminiModels,
  });

  if (primary.ext === 'wav') {
    primary.metrics = inspectWavMetrics(primary.buffer);
  }

  let best = primary;
  let bestCheck = null;

  if (args.verifyWhisper && groqKey) {
    bestCheck = await verifyWithWhisper(primary.buffer, primary.contentType, cleanPlain, groqKey);

    // If Whisper score is low or clip failed WAV validation, retry once with plain Arabic on alternate provider
    if (!best.metrics?.valid || (bestCheck.ok && bestCheck.score < 0.7)) {
      const altProvider = args.provider === 'groq' ? 'gemini' : 'groq';
      const altCanRun = altProvider === 'groq' ? Boolean(groqKey) : Boolean(geminiKey);
      const retryText = cleanPlain || cleanVocalized;
      try {
        const retryArgs = altCanRun ? { ...args, provider: altProvider } : args;
        const candidate = await synthesizePhrase({
          text: retryText,
          args: retryArgs,
          geminiKey,
          groqKey,
          geminiModels,
        });
        if (candidate.ext === 'wav') {
          candidate.metrics = inspectWavMetrics(candidate.buffer);
        }
        const candCheck = await verifyWithWhisper(
          candidate.buffer,
          candidate.contentType,
          cleanPlain,
          groqKey
        );
        const candValid = candidate.ext !== 'wav' || candidate.metrics?.valid;
        const bestValid = best.ext !== 'wav' || best.metrics?.valid;
        if ((candValid && !bestValid) || (candValid && candCheck.score > (bestCheck?.score ?? -1))) {
          best = candidate;
          bestCheck = candCheck;
        }
      } catch (retryErr) {
        console.warn(`Retry failed for "${cleanPlain}": ${retryErr.message}`);
      }
    }
  }

  return { audioPayload: best, check: bestCheck };
}

async function synthesizePhrase({ text, args, geminiKey, groqKey, geminiModels }) {
  const cleanText = sanitizeTextForTts(text);
  if (args.provider === 'groq' && groqKey) {
    try {
      return await synthesizeWithGroqOrpheus(cleanText, groqKey, args.voice);
    } catch (err) {
      if (!geminiKey) throw err;
      console.warn(`Groq TTS failed (${err.message}); falling back to Gemini TTS.`);
    }
  }
  if (!geminiKey) {
    throw new Error('GEMINI_API_KEY is required when Groq TTS is unavailable.');
  }
  return synthesizeWithGeminiTts(cleanText, geminiKey, geminiModels, args.voice);
}

async function findLocalAudioFile(fromDir, itemId) {
  const candidates = [
    { ext: 'mp3', contentType: 'audio/mpeg' },
    { ext: 'wav', contentType: 'audio/wav' },
    { ext: 'ogg', contentType: 'audio/ogg' },
    { ext: 'm4a', contentType: 'audio/mp4' },
  ];

  for (const candidate of candidates) {
    const filePath = path.join(fromDir, `${itemId}.${candidate.ext}`);
    try {
      const buffer = await fs.readFile(filePath);
      return {
        buffer: candidate.ext === 'wav' ? normalizeWavBuffer(buffer) : buffer,
        ...candidate,
        provider: 'local',
      };
    } catch {
      // Continue searching extensions
    }
  }
  return null;
}

async function loadShowcasePresets() {
  const mod = await import('../lib/ai/speechPresets.ts');
  return [...mod.LANDING_SHOWCASE_PRESETS, ...mod.DEMO_SHOWCASE_PRESETS];
}

async function loadMissionOpeners() {
  const mod = await import('../lib/content/missions.ts');
  return mod.ROLEPLAY_MISSIONS.map((m) => ({
    id: m.id,
    title: m.title,
    voice: m.voice,
    arabic: m.opener.arabic,
    arabicVocalized: m.opener.arabicVocalized,
  }));
}

async function main() {
  await loadDotEnvIfNeeded(path.resolve(process.cwd(), '.env.local'));
  const args = parseArgs(process.argv.slice(2));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  const configuredGeminiModel = process.env.GEMINI_TTS_MODEL?.trim();
  const geminiModels = [
    ...new Set([configuredGeminiModel, ...DEFAULT_GEMINI_TTS_MODELS].filter(Boolean)),
  ];

  if (!supabaseUrl || !serviceKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Refusing to continue without service credentials.'
    );
    process.exit(1);
  }

  if (!args.fromDir && !geminiKey && !groqKey && !args.dryRun) {
    console.error(
      'Provide GEMINI_API_KEY / GROQ_API_KEY (for free TTS synthesis) or --from-dir <folder> with pre-recorded clips.'
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!args.dryRun) {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = (buckets || []).some((b) => b.name === 'lesson-audio');
    if (!exists) {
      const { error: bucketErr } = await supabase.storage.createBucket('lesson-audio', {
        public: true,
        fileSizeLimit: 2097152,
        allowedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/mp4'],
      });
      if (bucketErr) {
        console.error('Could not create lesson-audio bucket:', bucketErr.message);
        process.exit(1);
      }
      console.log('Created public bucket: lesson-audio');
    }
  }

  const flagged = [];
  const failed = [];
  let uploadedItems = 0;
  let uploadedPresets = 0;
  let uploadedMissions = 0;

  if (!args.presetsOnly && !args.missionsOnly) {
    let query = supabase
      .from('lesson_items')
      .select(
        'id, order, content_arabic, content_arabic_vocalized, dialect, audio_url, lessons!inner(order, curriculum_id, curricula!inner(slug, order_index, is_active))'
      );

    if (!args.includeInactive) {
      query = query.eq('lessons.curricula.is_active', true);
    }
    if (args.ids && args.ids.size > 0) {
      query = query.in('id', [...args.ids]);
    } else if (!args.overwrite) {
      query = query.is('audio_url', null);
    }

    const { data: rawItems, error: fetchErr } = await query;
    if (fetchErr) {
      console.error('Failed to query lesson_items:', fetchErr.message);
      process.exit(1);
    }

    const items = (rawItems || [])
      .sort((a, b) => {
        const ca = a.lessons?.curricula?.order_index ?? 999;
        const cb = b.lessons?.curricula?.order_index ?? 999;
        if (ca !== cb) return ca - cb;
        const la = a.lessons?.order ?? 999;
        const lb = b.lessons?.order ?? 999;
        if (la !== lb) return la - lb;
        return (a.order ?? 999) - (b.order ?? 999);
      })
      .slice(0, args.limit);

    if (items.length === 0) {
      console.log('All targeted lesson_items already have audio_url populated.');
    } else {
      console.log(
        `Processing ${items.length} lesson_items (provider=${args.provider}, includeInactive=${args.includeInactive}, overwrite=${args.overwrite}, dryRun=${args.dryRun}).`
      );
    }

    for (const item of items) {
      const phrase = item.content_arabic_vocalized || item.content_arabic;
      const label = `${item.lessons?.curricula?.slug || 'unknown'}#${item.lessons?.order}.${item.order}`;
      if (args.dryRun) {
        console.log(`[dry-run] Item ${item.id} (${label}, ${item.dialect || 'gulf'}): ${phrase}`);
        continue;
      }

      let audioPayload = null;
      let check = null;
      try {
        if (args.fromDir) {
          audioPayload = await findLocalAudioFile(args.fromDir, item.id);
          if (audioPayload && audioPayload.ext === 'wav') {
            audioPayload.metrics = inspectWavMetrics(audioPayload.buffer);
          }
          if (audioPayload && args.verifyWhisper && groqKey) {
            check = await verifyWithWhisper(audioPayload.buffer, audioPayload.contentType, item.content_arabic, groqKey);
          }
        }
        if (!audioPayload) {
          const result = await synthesizeWithFallbackAndVerify({
            vocalizedText: phrase,
            plainText: item.content_arabic,
            args,
            geminiKey,
            groqKey,
            geminiModels,
          });
          audioPayload = result.audioPayload;
          check = result.check;
        }
      } catch (synthErr) {
        console.error(`Synthesis failed for ${item.id} (${label}): ${synthErr.message}`);
        failed.push({ kind: 'item', id: item.id, label, error: synthErr.message });
        continue;
      }

      if (!audioPayload) {
        console.log(`Skipping ${item.id}: no audio source.`);
        continue;
      }

      if (audioPayload.ext === 'wav' && audioPayload.metrics && !audioPayload.metrics.valid) {
        console.error(
          `Invalid/silent WAV generated for ${item.id}: duration=${audioPayload.metrics.durationSec.toFixed(2)}s rms=${audioPayload.metrics.rms.toFixed(4)}`
        );
        failed.push({ kind: 'item', id: item.id, label, error: 'Invalid/silent WAV' });
        continue;
      }

      let whisperNote = '';
      if (check) {
        whisperNote = ` | stt=${(check.score * 100).toFixed(0)}% "${check.transcript}"`;
        if (check.ok && check.score < 0.7) {
          flagged.push({ kind: 'item', id: item.id, label, expected: item.content_arabic, got: check.transcript, score: check.score });
        }
      }

      const storagePath = `items/${item.id}.${audioPayload.ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('lesson-audio')
        .upload(storagePath, audioPayload.buffer, {
          contentType: audioPayload.contentType,
          cacheControl: CACHE_CONTROL_ONE_YEAR,
          upsert: true,
        });

      if (uploadErr) {
        console.error(`Upload failed for ${item.id}:`, uploadErr.message);
        continue;
      }

      const { data: publicUrlData } = supabase.storage.from('lesson-audio').getPublicUrl(storagePath);
      const { error: updateErr } = await supabase
        .from('lesson_items')
        .update({ audio_url: publicUrlData.publicUrl })
        .eq('id', item.id);

      if (updateErr) {
        console.error(`DB update failed for ${item.id}:`, updateErr.message);
        continue;
      }

      uploadedItems += 1;
      const dur = audioPayload.metrics ? `${audioPayload.metrics.durationSec.toFixed(2)}s` : '?';
      console.log(
        `[${uploadedItems}/${items.length}] ${label} -> ${storagePath} (${dur}, ${audioPayload.buffer.length}B, ${audioPayload.provider})${whisperNote}`
      );

      if (args.delayMs > 0) await sleep(args.delayMs);
    }
  }

  if (args.includePresets) {
    const presets = await loadShowcasePresets();
    console.log(`Processing ${presets.length} showcase presets (overwrite=${args.overwrite}, dryRun=${args.dryRun}).`);

    let existingNames = new Set();
    if (!args.overwrite && !args.dryRun) {
      const { data: listed } = await supabase.storage.from('lesson-audio').list('presets', { limit: 100 });
      existingNames = new Set((listed || []).map((f) => f.name));
    }

    for (const preset of presets) {
      const phrase = preset.arabicVocalized || preset.arabic;
      if (args.dryRun) {
        console.log(`[dry-run] Preset ${preset.id} (${preset.dialectLabel}): ${phrase}`);
        continue;
      }

      if (!args.overwrite && existingNames.has(`${preset.id}.wav`)) {
        console.log(`Skipping preset ${preset.id}: already exists in lesson-audio/presets/.`);
        continue;
      }

      let audioPayload = null;
      let check = null;
      try {
        const result = await synthesizeWithFallbackAndVerify({
          vocalizedText: phrase,
          plainText: preset.arabic,
          args,
          geminiKey,
          groqKey,
          geminiModels,
        });
        audioPayload = result.audioPayload;
        check = result.check;
      } catch (synthErr) {
        console.error(`Preset synthesis failed for ${preset.id}: ${synthErr.message}`);
        failed.push({ kind: 'preset', id: preset.id, label: preset.tag, error: synthErr.message });
        continue;
      }

      if (audioPayload.ext === 'wav' && audioPayload.metrics && !audioPayload.metrics.valid) {
        console.error(
          `Invalid/silent WAV generated for preset ${preset.id}: duration=${audioPayload.metrics.durationSec.toFixed(2)}s rms=${audioPayload.metrics.rms.toFixed(4)}`
        );
        failed.push({ kind: 'preset', id: preset.id, label: preset.tag, error: 'Invalid/silent WAV' });
        continue;
      }

      let whisperNote = '';
      if (check) {
        whisperNote = ` | stt=${(check.score * 100).toFixed(0)}% "${check.transcript}"`;
        if (check.ok && check.score < 0.7) {
          flagged.push({ kind: 'preset', id: preset.id, label: preset.tag, expected: preset.arabic, got: check.transcript, score: check.score });
        }
      }

      const storagePath = `presets/${preset.id}.${audioPayload.ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('lesson-audio')
        .upload(storagePath, audioPayload.buffer, {
          contentType: audioPayload.contentType,
          cacheControl: CACHE_CONTROL_ONE_YEAR,
          upsert: true,
        });

      if (uploadErr) {
        console.error(`Preset upload failed for ${preset.id}:`, uploadErr.message);
        continue;
      }

      uploadedPresets += 1;
      const dur = audioPayload.metrics ? `${audioPayload.metrics.durationSec.toFixed(2)}s` : '?';
      console.log(
        `[preset ${uploadedPresets}/${presets.length}] ${preset.id} -> ${storagePath} (${dur}, ${audioPayload.buffer.length}B, ${audioPayload.provider})${whisperNote}`
      );

      if (args.delayMs > 0) await sleep(args.delayMs);
    }
  }

  if (args.includeMissions) {
    const missions = await loadMissionOpeners();
    console.log(`Processing ${missions.length} mission openers (overwrite=${args.overwrite}, dryRun=${args.dryRun}).`);

    let existingNames = new Set();
    if (!args.overwrite && !args.dryRun) {
      const { data: listed } = await supabase.storage.from('lesson-audio').list('missions', { limit: 100 });
      existingNames = new Set((listed || []).map((f) => f.name));
    }

    for (const mission of missions) {
      const phrase = mission.arabicVocalized || mission.arabic;
      if (args.dryRun) {
        console.log(`[dry-run] Mission ${mission.id} (voice=${mission.voice}): ${phrase}`);
        continue;
      }

      if (!args.overwrite && existingNames.has(`${mission.id}.wav`)) {
        console.log(`Skipping mission ${mission.id}: already exists in lesson-audio/missions/.`);
        continue;
      }

      let audioPayload = null;
      let check = null;
      try {
        const missionArgs = { ...args, provider: 'groq', voice: mission.voice };
        const result = await synthesizeWithFallbackAndVerify({
          vocalizedText: phrase,
          plainText: mission.arabic,
          args: missionArgs,
          geminiKey,
          groqKey,
          geminiModels,
        });
        audioPayload = result.audioPayload;
        check = result.check;
      } catch (synthErr) {
        console.error(`Mission synthesis failed for ${mission.id}: ${synthErr.message}`);
        failed.push({ kind: 'mission', id: mission.id, label: mission.title, error: synthErr.message });
        continue;
      }

      if (audioPayload.ext === 'wav' && audioPayload.metrics && !audioPayload.metrics.valid) {
        console.error(
          `Invalid/silent WAV generated for mission ${mission.id}: duration=${audioPayload.metrics.durationSec.toFixed(2)}s rms=${audioPayload.metrics.rms.toFixed(4)}`
        );
        failed.push({ kind: 'mission', id: mission.id, label: mission.title, error: 'Invalid/silent WAV' });
        continue;
      }

      let whisperNote = '';
      if (check) {
        whisperNote = ` | stt=${(check.score * 100).toFixed(0)}% "${check.transcript}"`;
        if (check.ok && check.score < 0.7) {
          flagged.push({ kind: 'mission', id: mission.id, label: mission.title, expected: mission.arabic, got: check.transcript, score: check.score });
        }
      }

      const storagePath = `missions/${mission.id}.${audioPayload.ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('lesson-audio')
        .upload(storagePath, audioPayload.buffer, {
          contentType: audioPayload.contentType,
          cacheControl: CACHE_CONTROL_ONE_YEAR,
          upsert: true,
        });

      if (uploadErr) {
        console.error(`Mission upload failed for ${mission.id}:`, uploadErr.message);
        continue;
      }

      uploadedMissions += 1;
      const dur = audioPayload.metrics ? `${audioPayload.metrics.durationSec.toFixed(2)}s` : '?';
      console.log(
        `[mission ${uploadedMissions}/${missions.length}] ${mission.id} (voice=${mission.voice}) -> ${storagePath} (${dur}, ${audioPayload.buffer.length}B, ${audioPayload.provider})${whisperNote}`
      );

      if (args.delayMs > 0) await sleep(args.delayMs);
    }
  }

  console.log(`Done. Uploaded ${uploadedItems} lesson item(s), ${uploadedPresets} preset(s), and ${uploadedMissions} mission opener(s).`);
  if (flagged.length > 0) {
    console.log('\nFlagged clips for review (Whisper similarity < 70%):');
    for (const f of flagged) {
      console.log(`  - [${f.kind}] ${f.id} (${f.label}) ${(f.score * 100).toFixed(0)}%: expected "${f.expected}" vs got "${f.got}"`);
    }
  }
  if (failed.length > 0) {
    console.log('\nFailed clips:');
    for (const f of failed) {
      console.log(`  - [${f.kind}] ${f.id} (${f.label}): ${f.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
