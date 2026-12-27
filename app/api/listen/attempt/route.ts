import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/services/conversationService';
import { recordListeningAttempt } from '@/lib/services/listeningReviewService';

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

    const body = (await request.json().catch(() => null)) as {
      itemId?: unknown;
      correct?: unknown;
      usedArabicHint?: unknown;
    } | null;

    if (!body || !isUuid(typeof body.itemId === 'string' ? body.itemId : null)) {
      return NextResponse.json({ error: 'Valid itemId UUID is required.' }, { status: 400 });
    }

    if (typeof body.correct !== 'boolean') {
      return NextResponse.json({ error: 'Boolean correct flag is required.' }, { status: 400 });
    }

    const review = await recordListeningAttempt(supabase, {
      userId: user.id,
      itemId: (body.itemId as string).trim(),
      correct: body.correct,
      usedArabicHint: Boolean(body.usedArabicHint),
    });

    return NextResponse.json({ ok: true, review });
  } catch (err) {
    console.error('Listening attempt API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save listening attempt.' },
      { status: 500 }
    );
  }
}
