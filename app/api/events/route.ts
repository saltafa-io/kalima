import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  isValidUserEventName,
  recordUserEvent,
} from '@/lib/services/eventTrackingService';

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
      eventName?: unknown;
      metadata?: unknown;
    } | null;

    if (!body || !isValidUserEventName(body.eventName)) {
      return NextResponse.json({ error: 'Valid eventName is required.' }, { status: 400 });
    }

    await recordUserEvent(supabase, {
      userId: user.id,
      eventName: body.eventName,
      metadata: body.metadata,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Event tracking API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to record event.' },
      { status: 500 }
    );
  }
}
