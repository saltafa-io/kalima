import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasLiveTTS, normalizeArabicVoice, synthesizeArabicSpeech } from '@/lib/ai/providers';

const MAX_TTS_LENGTH = 500;
const MAX_CACHE_ENTRIES = 50;
const ttsCache = new Map<string, { buffer: Buffer; contentType: string }>();

function getCachedAudio(key: string) {
  const existing = ttsCache.get(key);
  if (!existing) return null;
  ttsCache.delete(key);
  ttsCache.set(key, existing);
  return existing;
}

function setCachedAudio(key: string, entry: { buffer: Buffer; contentType: string }) {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, entry);
}

async function handleAuthorizedTts(rawText: unknown, rawVoice?: unknown): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Text is required for speech synthesis' }, { status: 400 });
  }
  if (text.length > MAX_TTS_LENGTH) {
    return NextResponse.json(
      { error: `Text exceeds maximum length of ${MAX_TTS_LENGTH} characters` },
      { status: 400 }
    );
  }

  if (!hasLiveTTS()) {
    return NextResponse.json(
      { error: 'Neural Arabic TTS is disabled in mock mode or missing API keys' },
      { status: 501 }
    );
  }

  const voice = normalizeArabicVoice(typeof rawVoice === 'string' ? rawVoice : undefined);
  const cacheKey = `${voice}::${text}`;
  const cached = getCachedAudio(cacheKey);
  const synthesized = cached || (await synthesizeArabicSpeech(text, voice));
  if (!cached) {
    setCachedAudio(cacheKey, synthesized);
  }

  return new NextResponse(new Uint8Array(synthesized.buffer), {
    status: 200,
    headers: {
      'Content-Type': synthesized.contentType,
      'Cache-Control': 'private, max-age=86400',
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    const text = request.nextUrl.searchParams.get('text');
    const voice = request.nextUrl.searchParams.get('voice');
    return await handleAuthorizedTts(text, voice);
  } catch (error) {
    console.error('TTS GET route error:', error);
    const message = error instanceof Error ? error.message : 'Speech synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { text?: unknown; voice?: unknown };
    return await handleAuthorizedTts(body?.text, body?.voice);
  } catch (error) {
    console.error('TTS POST route error:', error);
    const message = error instanceof Error ? error.message : 'Speech synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
