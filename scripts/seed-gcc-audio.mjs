#!/usr/bin/env node
/**
 * Standalone CLI helper for populating CDN-cached audio in Supabase Storage (`lesson-audio`)
 * and saving `lesson_items.audio_url` using $0 local audio files or free Gemini TTS.
 *
 * Usage:
 *   node scripts/seed-gcc-audio.mjs --dry-run
 *   node scripts/seed-gcc-audio.mjs --limit 8
 *   node scripts/seed-gcc-audio.mjs --from-dir assets/audio
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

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
    limit: 8,
    fromDir: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--limit' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        args.limit = parsed;
      }
      i += 1;
    } else if (token === '--from-dir' && argv[i + 1]) {
      args.fromDir = argv[i + 1];
      i += 1;
    }
  }

  return args;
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

async function synthesizeWithGeminiTts(text, _dialect, apiKey, model) {
  const dialectHint =
    dialect === 'omani'
      ? 'Muscat Omani spoken Arabic'
      : dialect === 'msa'
        ? 'clear Modern Standard Arabic'
        : 'natural Gulf Khaleeji spoken Arabic';

  const voiceName = process.env.GEMINI_TTS_VOICE || 'Orus';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      // Pass pure vocalized Arabic only so the TTS model never speaks prompt instructions aloud
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
            },
          ],
        },
      ],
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

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Gemini TTS failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const payload = await response.json();
  const part = payload?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
  if (!part?.inlineData?.data) {
    throw new Error('Gemini TTS returned no inline audio payload.');
  }

  const rawBuffer = Buffer.from(part.inlineData.data, 'base64');
  const mimeType = (part.inlineData.mimeType || 'audio/wav').toLowerCase();

  if (mimeType.includes('l16') || mimeType.includes('pcm')) {
    return {
      buffer: buildWavFromPcm16(rawBuffer),
      contentType: 'audio/wav',
      ext: 'wav',
    };
  }
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) {
    return { buffer: rawBuffer, contentType: 'audio/mpeg', ext: 'mp3' };
  }
  if (mimeType.includes('ogg')) {
    return { buffer: rawBuffer, contentType: 'audio/ogg', ext: 'ogg' };
  }
  return { buffer: rawBuffer, contentType: 'audio/wav', ext: 'wav' };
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
      return { buffer, ...candidate };
    } catch {
      // Continue searching extensions
    }
  }
  return null;
}

async function main() {
  await loadDotEnvIfNeeded(path.resolve(process.cwd(), '.env.local'));
  const args = parseArgs(process.argv.slice(2));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const ttsModel = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';

  if (!supabaseUrl || !serviceKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Refusing to continue without service credentials.'
    );
    process.exit(1);
  }

  if (!args.fromDir && !geminiKey && !args.dryRun) {
    console.error(
      'Provide GEMINI_API_KEY (for free Gemini TTS preview synthesis) or --from-dir <folder> with pre-recorded clips.'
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

  const { data: items, error: fetchErr } = await supabase
    .from('lesson_items')
    .select('id, content_arabic, content_arabic_vocalized, dialect')
    .is('audio_url', null)
    .order('lesson_id', { ascending: true })
    .order('order', { ascending: true })
    .limit(args.limit);

  if (fetchErr) {
    console.error('Failed to query lesson_items:', fetchErr.message);
    process.exit(1);
  }

  if (!items || items.length === 0) {
    console.log('All lesson_items already have audio_url populated.');
    return;
  }

  console.log(`Found ${items.length} lesson_items needing audio (limit=${args.limit}, dryRun=${args.dryRun}).`);

  let uploadedCount = 0;
  for (const item of items) {
    const phrase = item.content_arabic_vocalized || item.content_arabic;
    if (args.dryRun) {
      console.log(`[dry-run] Would process ${item.id} (${item.dialect || 'gulf'}): ${phrase}`);
      continue;
    }

    let audioPayload = null;
    if (args.fromDir) {
      audioPayload = await findLocalAudioFile(args.fromDir, item.id);
    }
    if (!audioPayload && geminiKey) {
      audioPayload = await synthesizeWithGeminiTts(phrase, item.dialect || 'gulf', geminiKey, ttsModel);
    }
    if (!audioPayload) {
      console.log(`Skipping ${item.id}: no local file found in ${args.fromDir}`);
      continue;
    }

    const storagePath = `items/${item.id}.${audioPayload.ext}`;
    const { error: uploadErr } = await supabase.storage
      .from('lesson-audio')
      .upload(storagePath, audioPayload.buffer, {
        contentType: audioPayload.contentType,
        upsert: true,
      });

    if (uploadErr) {
      console.error(`Upload failed for ${item.id}:`, uploadErr.message);
      continue;
    }

    const { data: publicUrlData } = supabase.storage
      .from('lesson-audio')
      .getPublicUrl(storagePath);

    const { error: updateErr } = await supabase
      .from('lesson_items')
      .update({ audio_url: publicUrlData.publicUrl })
      .eq('id', item.id);

    if (updateErr) {
      console.error(`DB update failed for ${item.id}:`, updateErr.message);
      continue;
    }

    uploadedCount += 1;
    console.log(`Uploaded ${storagePath} -> updated ${item.id}`);
  }

  console.log(`Done. Populated audio for ${uploadedCount} lesson item(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
