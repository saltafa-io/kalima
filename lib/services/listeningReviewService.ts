import type { SupabaseClient } from '@supabase/supabase-js';
import { ROLEPLAY_MISSIONS, type RoleplayMission } from '@/lib/content/missions';
import type { MissionProgressRecord } from '@/lib/services/missionProgressService';
import type { ListeningQuizItem } from '@/lib/services/listeningQuiz';

export type ListeningReviewResult = 'missed' | 'hint' | 'first_listen';

export interface ListeningReviewRow {
  itemId: string;
  misses: number;
  correctStreak: number;
  lastResult: ListeningReviewResult;
  nextReviewAt: string;
  lastPracticedAt: string;
}

export interface DueListeningReviewItem {
  itemId: string;
  lessonId: string;
  curriculumName: string;
  contentArabic: string;
  contentArabicVocalized: string | null;
  contentEnglish: string;
  misses: number;
  lastResult: ListeningReviewResult;
  nextReviewAt: string;
}

export interface DashboardMissionQueue {
  nextMissions: RoleplayMission[];
  completedCount: number;
  totalCount: number;
}

const DAY_MS = 86_400_000;
const FIRST_LISTEN_INTERVAL_DAYS = [1, 3, 7, 14] as const;

export function computeNextReviewState(params: {
  existing?: Pick<ListeningReviewRow, 'misses' | 'correctStreak'> | null;
  correct: boolean;
  usedArabicHint: boolean;
  now?: Date;
}): Omit<ListeningReviewRow, 'itemId'> {
  const now = params.now ?? new Date();
  const prevMisses = Math.max(0, params.existing?.misses ?? 0);
  const prevStreak = Math.max(0, params.existing?.correctStreak ?? 0);

  if (!params.correct) {
    return {
      misses: prevMisses + 1,
      correctStreak: 0,
      lastResult: 'missed',
      nextReviewAt: now.toISOString(),
      lastPracticedAt: now.toISOString(),
    };
  }

  if (params.usedArabicHint) {
    return {
      misses: prevMisses,
      correctStreak: Math.min(prevStreak, 1),
      lastResult: 'hint',
      nextReviewAt: new Date(now.getTime() + DAY_MS).toISOString(),
      lastPracticedAt: now.toISOString(),
    };
  }

  const nextStreak = prevStreak + 1;
  const intervalDays =
    FIRST_LISTEN_INTERVAL_DAYS[
      Math.min(nextStreak, FIRST_LISTEN_INTERVAL_DAYS.length) - 1
    ];

  return {
    misses: prevMisses,
    correctStreak: nextStreak,
    lastResult: 'first_listen',
    nextReviewAt: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
    lastPracticedAt: now.toISOString(),
  };
}

export function buildDashboardMissionQueue(
  progress: MissionProgressRecord[],
  limit: number = 2
): DashboardMissionQueue {
  const completedIds = new Set(
    progress.filter((entry) => entry.completions > 0).map((entry) => entry.missionId)
  );
  const uncompleted = ROLEPLAY_MISSIONS.filter((mission) => !completedIds.has(mission.id));

  return {
    nextMissions: uncompleted.slice(0, Math.max(0, limit)),
    completedCount: ROLEPLAY_MISSIONS.length - uncompleted.length,
    totalCount: ROLEPLAY_MISSIONS.length,
  };
}

export async function recordListeningAttempt(
  supabase: SupabaseClient,
  params: {
    userId: string;
    itemId: string;
    correct: boolean;
    usedArabicHint: boolean;
    now?: Date;
  }
): Promise<ListeningReviewRow | null> {
  const { data: existing, error: selectError } = await supabase
    .from('user_listening_reviews')
    .select('misses, correct_streak')
    .eq('user_id', params.userId)
    .eq('item_id', params.itemId)
    .maybeSingle();

  if (selectError) {
    if (selectError.code === '42P01' || selectError.code === 'PGRST205') {
      return null;
    }
    throw new Error(selectError.message, { cause: selectError });
  }

  const nextState = computeNextReviewState({
    existing: existing
      ? {
          misses: typeof existing.misses === 'number' ? existing.misses : 0,
          correctStreak:
            typeof existing.correct_streak === 'number' ? existing.correct_streak : 0,
        }
      : null,
    correct: params.correct,
    usedArabicHint: params.usedArabicHint,
    now: params.now,
  });

  if (existing) {
    const { data: updated, error: updateError } = await supabase
      .from('user_listening_reviews')
      .update({
        misses: nextState.misses,
        correct_streak: nextState.correctStreak,
        last_result: nextState.lastResult,
        next_review_at: nextState.nextReviewAt,
        last_practiced_at: nextState.lastPracticedAt,
      })
      .eq('user_id', params.userId)
      .eq('item_id', params.itemId)
      .select('item_id, misses, correct_streak, last_result, next_review_at, last_practiced_at')
      .single();

    if (updateError) {
      throw new Error(updateError.message, { cause: updateError });
    }

    return {
      itemId: String(updated.item_id),
      misses: Number(updated.misses ?? nextState.misses),
      correctStreak: Number(updated.correct_streak ?? nextState.correctStreak),
      lastResult: updated.last_result as ListeningReviewResult,
      nextReviewAt: String(updated.next_review_at),
      lastPracticedAt: String(updated.last_practiced_at),
    };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('user_listening_reviews')
    .insert({
      user_id: params.userId,
      item_id: params.itemId,
      misses: nextState.misses,
      correct_streak: nextState.correctStreak,
      last_result: nextState.lastResult,
      next_review_at: nextState.nextReviewAt,
      last_practiced_at: nextState.lastPracticedAt,
    })
    .select('item_id, misses, correct_streak, last_result, next_review_at, last_practiced_at')
    .single();

  if (insertError) {
    throw new Error(insertError.message, { cause: insertError });
  }

  return {
    itemId: String(inserted.item_id),
    misses: Number(inserted.misses ?? nextState.misses),
    correctStreak: Number(inserted.correct_streak ?? nextState.correctStreak),
    lastResult: inserted.last_result as ListeningReviewResult,
    nextReviewAt: String(inserted.next_review_at),
    lastPracticedAt: String(inserted.last_practiced_at),
  };
}

/**
 * Loads phrases due for spaced review using flat queries + `.in(...)`
 * (compatible with both Postgres and e2e/support/mockSupabaseServer.mjs).
 */
export async function getDueListeningQueue(
  supabase: SupabaseClient,
  userId: string,
  options?: { limit?: number; now?: Date; pool?: ListeningQuizItem[] }
): Promise<{ items: DueListeningReviewItem[]; totalDue: number }> {
  const limit = Math.max(1, options?.limit ?? 5);
  const nowIso = (options?.now ?? new Date()).toISOString();

  const { data: reviewRows, error: reviewError } = await supabase
    .from('user_listening_reviews')
    .select('item_id, misses, last_result, next_review_at')
    .eq('user_id', userId)
    .lte('next_review_at', nowIso)
    .order('next_review_at', { ascending: true });

  if (reviewError) {
    if (reviewError.code === '42P01' || reviewError.code === 'PGRST205') {
      return { items: [], totalDue: 0 };
    }
    throw new Error(reviewError.message, { cause: reviewError });
  }

  const dueRows = (reviewRows || []) as Array<{
    item_id: string;
    misses: number;
    last_result: ListeningReviewResult;
    next_review_at: string;
  }>;

  if (dueRows.length === 0) {
    return { items: [], totalDue: 0 };
  }

  const topRows = dueRows.slice(0, limit);

  if (options?.pool && options.pool.length > 0) {
    const poolById = new Map(options.pool.map((entry) => [entry.id, entry]));
    const items: DueListeningReviewItem[] = [];
    for (const row of topRows) {
      const entry = poolById.get(row.item_id);
      if (!entry) continue;
      items.push({
        itemId: entry.id,
        lessonId: entry.lessonId,
        curriculumName: entry.curriculumName || 'GCC Arabic',
        contentArabic: entry.contentArabic,
        contentArabicVocalized: entry.contentArabicVocalized ?? null,
        contentEnglish: entry.contentEnglish,
        misses: Number(row.misses ?? 0),
        lastResult: row.last_result,
        nextReviewAt: row.next_review_at,
      });
    }
    return { items, totalDue: dueRows.length };
  }

  const itemIds = topRows.map((row) => row.item_id);

  const itemsResult = await supabase
    .from('lesson_items')
    .select('id, lesson_id, content_arabic, content_arabic_vocalized, content_english')
    .in('id', itemIds);

  let rawItems = itemsResult.data as Array<{
    id: string;
    lesson_id: string;
    content_arabic: string;
    content_arabic_vocalized?: string | null;
    content_english: string;
  }> | null;

  if (itemsResult.error) {
    if (
      itemsResult.error.code === '42703' ||
      itemsResult.error.code === 'PGRST204' ||
      /column/i.test(itemsResult.error.message || '')
    ) {
      const legacy = await supabase
        .from('lesson_items')
        .select('id, lesson_id, content_arabic, content_english')
        .in('id', itemIds);
      if (legacy.error) {
        throw new Error(legacy.error.message, { cause: legacy.error });
      }
      rawItems = legacy.data as typeof rawItems;
    } else {
      throw new Error(itemsResult.error.message, { cause: itemsResult.error });
    }
  }

  const itemById = new Map((rawItems || []).map((row) => [row.id, row]));
  const lessonIds = Array.from(
    new Set((rawItems || []).map((row) => row.lesson_id).filter(Boolean))
  );

  let lessonById = new Map<string, { id: string; curriculum_id: string }>();
  let curriculumById = new Map<string, { id: string; name: string }>();

  if (lessonIds.length > 0) {
    const { data: lessonRows, error: lessonError } = await supabase
      .from('lessons')
      .select('id, curriculum_id')
      .in('id', lessonIds);
    if (lessonError) {
      throw new Error(lessonError.message, { cause: lessonError });
    }
    const safeLessons = (lessonRows || []) as Array<{ id: string; curriculum_id: string }>;
    lessonById = new Map(safeLessons.map((l) => [l.id, l]));

    const curriculumIds = Array.from(
      new Set(safeLessons.map((l) => l.curriculum_id).filter(Boolean))
    );
    if (curriculumIds.length > 0) {
      const { data: currRows, error: currError } = await supabase
        .from('curricula')
        .select('id, name')
        .in('id', curriculumIds);
      if (currError) {
        throw new Error(currError.message, { cause: currError });
      }
      curriculumById = new Map(
        ((currRows || []) as Array<{ id: string; name: string }>).map((c) => [c.id, c])
      );
    }
  }

  const items: DueListeningReviewItem[] = [];
  for (const row of topRows) {
    const item = itemById.get(row.item_id);
    if (!item) continue;
    const lesson = lessonById.get(item.lesson_id);
    const curriculum = lesson ? curriculumById.get(lesson.curriculum_id) : undefined;
    items.push({
      itemId: item.id,
      lessonId: item.lesson_id,
      curriculumName: curriculum?.name || 'GCC Arabic',
      contentArabic: item.content_arabic,
      contentArabicVocalized: item.content_arabic_vocalized ?? null,
      contentEnglish: item.content_english,
      misses: Number(row.misses ?? 0),
      lastResult: row.last_result,
      nextReviewAt: row.next_review_at,
    });
  }

  return { items, totalDue: dueRows.length };
}
