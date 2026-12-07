import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isMockAIMode, synthesizeSpeech } from '@/lib/ai/openai';

const MAX_TTS_LENGTH = 500;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = (await request.json()) as { text?: unknown };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return NextResponse.json({ error: 'Text is required for speech synthesis' }, { status: 400 });
    }
    if (text.length > MAX_TTS_LENGTH) {
      return NextResponse.json(
        { error: `Text exceeds maximum length of ${MAX_TTS_LENGTH} characters` },
        { status: 400 }
      );
    }

    if (isMockAIMode() || !process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: 'OpenAI TTS is disabled in mock mode or missing OPENAI_API_KEY' },
        { status: 501 }
      );
    }

    const audioBuffer = await synthesizeSpeech(text);
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('TTS route error:', error);
    const message = error instanceof Error ? error.message : 'Speech synthesis failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
