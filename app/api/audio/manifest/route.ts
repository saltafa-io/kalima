import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getActiveListeningPool } from '@/lib/services/curriculumService';
import {
  DEMO_SHOWCASE_PRESETS,
  getPresetAudioUrl,
  LANDING_SHOWCASE_PRESETS,
} from '@/lib/ai/speechPresets';
import { getMissionOpenerAudioUrl, ROLEPLAY_MISSIONS } from '@/lib/content/missions';
import { normalizeOfflineAudioUrls } from '@/lib/pwa/offlineAudio';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const items = await getActiveListeningPool(supabase);
    const presetUrls = [...LANDING_SHOWCASE_PRESETS, ...DEMO_SHOWCASE_PRESETS].map((p) =>
      getPresetAudioUrl(p.id)
    );
    const missionUrls = ROLEPLAY_MISSIONS.map((m) => getMissionOpenerAudioUrl(m.id));
    const itemUrls = items.map((item) => item.audioUrl);

    const urls = normalizeOfflineAudioUrls([...itemUrls, ...presetUrls, ...missionUrls]);

    return NextResponse.json(
      { urls, count: urls.length },
      {
        headers: {
          'Cache-Control': 'private, max-age=300',
        },
      }
    );
  } catch (err) {
    console.error('Audio manifest API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build audio manifest.' },
      { status: 500 }
    );
  }
}
