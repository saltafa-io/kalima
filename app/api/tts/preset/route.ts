import { NextRequest, NextResponse } from 'next/server';
import { hasLiveTTS, synthesizeArabicSpeech } from '@/lib/ai/providers';
import { getShowcaseSpeechPreset } from '@/lib/ai/speechPresets';

const presetCache = new Map<string, { buffer: Buffer; contentType: string }>();

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id')?.trim() || '';
    const preset = id ? getShowcaseSpeechPreset(id) : null;
    if (!preset) {
      return NextResponse.json({ error: 'Unknown preset audio identifier' }, { status: 404 });
    }

    if (!hasLiveTTS()) {
      return NextResponse.json(
        { error: 'Preset neural TTS unavailable in mock mode' },
        { status: 501 }
      );
    }

    const cached = presetCache.get(preset.id);
    const synthesized =
      cached || (await synthesizeArabicSpeech(preset.arabicVocalized || preset.arabic));
    if (!cached) {
      presetCache.set(preset.id, synthesized);
    }

    return new NextResponse(new Uint8Array(synthesized.buffer), {
      status: 200,
      headers: {
        'Content-Type': synthesized.contentType,
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Preset TTS error:', error);
    const message = error instanceof Error ? error.message : 'Preset speech synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
