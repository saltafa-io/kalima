import type { SupabaseClient } from '@supabase/supabase-js';

export interface ActivityDayCell {
  dayKey: string;
  label: string;
  isToday: boolean;
  active: boolean;
}

function toDayKey(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function toWeekdayLetter(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'narrow',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'narrow',
    }).format(date);
  }
}

export function buildSevenDayActivity(
  timestamps: Array<string | null | undefined>,
  timeZone: string,
  now: Date = new Date()
): ActivityDayCell[] {
  const activeDays = new Set<string>();
  for (const raw of timestamps) {
    if (!raw) continue;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) continue;
    activeDays.add(toDayKey(parsed, timeZone));
  }

  const todayKey = toDayKey(now, timeZone);
  const cells: ActivityDayCell[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 86_400_000);
    const dayKey = toDayKey(d, timeZone);
    cells.push({
      dayKey,
      label: toWeekdayLetter(d, timeZone),
      isToday: dayKey === todayKey,
      active: activeDays.has(dayKey),
    });
  }
  return cells;
}

/**
 * Loads recent activity timestamps across lesson completions, listening quiz
 * attempts, and roleplay missions using flat queries + `.in(...)` (no `!inner`).
 */
export async function getRecentActivityTimestamps(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const timestamps: string[] = [];

  const [enrollmentsRes, reviewsRes, missionsRes] = await Promise.all([
    supabase.from('user_enrollments').select('id').eq('user_id', userId),
    supabase
      .from('user_listening_reviews')
      .select('last_practiced_at')
      .eq('user_id', userId),
    supabase
      .from('user_mission_progress')
      .select('last_completed_at')
      .eq('user_id', userId),
  ]);

  if (!reviewsRes.error && Array.isArray(reviewsRes.data)) {
    for (const row of reviewsRes.data) {
      if (typeof row.last_practiced_at === 'string') {
        timestamps.push(row.last_practiced_at);
      }
    }
  }
  if (!missionsRes.error && Array.isArray(missionsRes.data)) {
    for (const row of missionsRes.data) {
      if (typeof row.last_completed_at === 'string') {
        timestamps.push(row.last_completed_at);
      }
    }
  }

  const enrollmentIds =
    !enrollmentsRes.error && Array.isArray(enrollmentsRes.data)
      ? enrollmentsRes.data.map((row) => String(row.id)).filter(Boolean)
      : [];

  if (enrollmentIds.length > 0) {
    const progressRes = await supabase
      .from('user_lesson_progress')
      .select('completed_at')
      .in('enrollment_id', enrollmentIds)
      .eq('status', 'completed');
    if (!progressRes.error && Array.isArray(progressRes.data)) {
      for (const row of progressRes.data) {
        if (typeof row.completed_at === 'string') {
          timestamps.push(row.completed_at);
        }
      }
    }
  }

  return timestamps;
}
