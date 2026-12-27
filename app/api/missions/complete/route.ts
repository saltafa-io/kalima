import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getMissionById } from '@/lib/content/missions';
import { recordMissionCompletion } from '@/lib/services/missionProgressService';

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

    const body = (await request.json().catch(() => ({}))) as {
      missionId?: unknown;
      turnsUsed?: unknown;
    };

    const mission =
      typeof body.missionId === 'string' ? getMissionById(body.missionId) : null;
    if (!mission) {
      return NextResponse.json({ error: 'Unknown mission identifier.' }, { status: 400 });
    }

    const turnsUsed =
      typeof body.turnsUsed === 'number' && Number.isFinite(body.turnsUsed)
        ? body.turnsUsed
        : 1;

    const record = await recordMissionCompletion(supabase, {
      userId: user.id,
      missionId: mission.id,
      turnsUsed,
    });

    return NextResponse.json({ success: true, progress: record });
  } catch (err) {
    console.error('Complete mission API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save mission progress.' },
      { status: 500 }
    );
  }
}
