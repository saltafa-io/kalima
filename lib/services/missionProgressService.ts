import type { SupabaseClient } from '@supabase/supabase-js';

export interface MissionProgressRecord {
  missionId: string;
  completions: number;
  turnsUsed: number;
  firstCompletedAt: string;
  lastCompletedAt: string;
}

export async function listUserMissionProgress(
  supabase: SupabaseClient,
  userId: string
): Promise<MissionProgressRecord[]> {
  const { data, error } = await supabase
    .from('user_mission_progress')
    .select('mission_id, completions, turns_used, first_completed_at, last_completed_at')
    .eq('user_id', userId);

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      // Gracefully handle unmigrated environments
      return [];
    }
    throw new Error(error.message, { cause: error });
  }

  return (data || []).map((row) => ({
    missionId: String(row.mission_id),
    completions: typeof row.completions === 'number' ? row.completions : 1,
    turnsUsed: typeof row.turns_used === 'number' ? row.turns_used : 1,
    firstCompletedAt: String(row.first_completed_at || ''),
    lastCompletedAt: String(row.last_completed_at || ''),
  }));
}

export async function recordMissionCompletion(
  supabase: SupabaseClient,
  params: {
    userId: string;
    missionId: string;
    turnsUsed: number;
  }
): Promise<MissionProgressRecord> {
  const safeTurns = Math.max(1, Math.min(Math.round(params.turnsUsed), 50));
  const nowIso = new Date().toISOString();

  const { data: existing, error: selectError } = await supabase
    .from('user_mission_progress')
    .select('completions, turns_used, first_completed_at')
    .eq('user_id', params.userId)
    .eq('mission_id', params.missionId)
    .maybeSingle();

  if (selectError) {
    throw new Error(selectError.message, { cause: selectError });
  }

  if (existing) {
    const nextCompletions = (typeof existing.completions === 'number' ? existing.completions : 0) + 1;
    const bestTurns =
      typeof existing.turns_used === 'number'
        ? Math.min(existing.turns_used, safeTurns)
        : safeTurns;

    const { data: updated, error: updateError } = await supabase
      .from('user_mission_progress')
      .update({
        completions: nextCompletions,
        turns_used: bestTurns,
        last_completed_at: nowIso,
      })
      .eq('user_id', params.userId)
      .eq('mission_id', params.missionId)
      .select('mission_id, completions, turns_used, first_completed_at, last_completed_at')
      .single();

    if (updateError) {
      throw new Error(updateError.message, { cause: updateError });
    }

    return {
      missionId: String(updated.mission_id),
      completions: updated.completions,
      turnsUsed: updated.turns_used,
      firstCompletedAt: String(updated.first_completed_at || existing.first_completed_at || nowIso),
      lastCompletedAt: String(updated.last_completed_at || nowIso),
    };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('user_mission_progress')
    .insert({
      user_id: params.userId,
      mission_id: params.missionId,
      completions: 1,
      turns_used: safeTurns,
      first_completed_at: nowIso,
      last_completed_at: nowIso,
    })
    .select('mission_id, completions, turns_used, first_completed_at, last_completed_at')
    .single();

  if (insertError) {
    throw new Error(insertError.message, { cause: insertError });
  }

  return {
    missionId: String(inserted.mission_id),
    completions: inserted.completions,
    turnsUsed: inserted.turns_used,
    firstCompletedAt: String(inserted.first_completed_at || nowIso),
    lastCompletedAt: String(inserted.last_completed_at || nowIso),
  };
}
