import type { SupabaseClient } from '@supabase/supabase-js';
import type { Curriculum, LessonItem, UserEnrollment } from '@/types/curriculum';
import type { ListeningQuizItem } from './listeningQuiz';
import {
  getCachedActiveCurricula,
  getCachedListeningPool,
  setCachedActiveCurricula,
  setCachedListeningPool,
} from './catalogCache';

export interface NextLessonInfo {
  lessonId: string;
  title: string;
  objective: string;
}

export interface LessonWithProgress {
  id: string;
  curriculum_id: string;
  order: number;
  title: string;
  objective: string;
  status: 'not-started' | 'in-progress' | 'completed';
  best_score: number | null;
  attempts: number;
  completed_at: string | null;
}

export interface CurriculumWithProgress {
  curriculum: Curriculum;
  enrollment: UserEnrollment | null;
  lessons: LessonWithProgress[];
}

export interface LessonPracticeData {
  lesson: {
    id: string;
    curriculum_id: string;
    curriculum_name: string;
    curriculum_dialect_scope?: Curriculum['dialect_scope'];
    order: number;
    title: string;
    objective: string;
  };
  items: LessonItem[];
  enrollmentId: string | null;
  progress: {
    status: 'not-started' | 'in-progress' | 'completed';
    best_score: number | null;
    attempts: number;
  } | null;
}

/**
 * Fetches the next uncompleted lesson for a user within a specific curriculum enrollment.
 * Scopes the lesson lookup to the enrollment's curriculum_id and ignores completed lessons.
 */
export async function getNextLesson(
  supabase: SupabaseClient,
  enrollmentId: string
): Promise<NextLessonInfo | null> {
  try {
    const { data: enrollment, error: enrollmentError } = await supabase
      .from('user_enrollments')
      .select('curriculum_id')
      .eq('id', enrollmentId)
      .maybeSingle();

    if (enrollmentError) {
      throw new Error(enrollmentError.message, { cause: enrollmentError });
    }
    if (!enrollment?.curriculum_id) {
      return null;
    }

    const { data: completedLessons, error: progressError } = await supabase
      .from('user_lesson_progress')
      .select('lesson_id')
      .eq('enrollment_id', enrollmentId)
      .eq('status', 'completed');

    if (progressError) {
      throw new Error(progressError.message, { cause: progressError });
    }
    const completedSet = new Set((completedLessons || []).map((p) => p.lesson_id));

    const { data: lessons, error: lessonsError } = await supabase
      .from('lessons')
      .select('id, title, objective')
      .eq('curriculum_id', enrollment.curriculum_id)
      .order('order', { ascending: true });

    if (lessonsError) {
      throw new Error(lessonsError.message, { cause: lessonsError });
    }

    const nextLessonData = (lessons || []).find((lesson) => !completedSet.has(lesson.id));
    if (!nextLessonData) return null;

    return {
      lessonId: nextLessonData.id,
      title: nextLessonData.title,
      objective: nextLessonData.objective,
    };
  } catch (error) {
    console.error('Error fetching next lesson:', error);
    return null;
  }
}

/**
 * Loads a curriculum, its ordered lessons, and the authenticated user's enrollment & lesson progress.
 */
export async function getCurriculumWithProgress(
  supabase: SupabaseClient,
  userId: string,
  curriculumId: string
): Promise<CurriculumWithProgress | null> {
  const [curriculumResult, lessonsResult, enrollmentResult] = await Promise.all([
    supabase.from('curricula').select('*').eq('id', curriculumId).maybeSingle(),
    supabase
      .from('lessons')
      .select('id, curriculum_id, order, title, objective')
      .eq('curriculum_id', curriculumId)
      .order('order', { ascending: true }),
    supabase
      .from('user_enrollments')
      .select('*')
      .eq('user_id', userId)
      .eq('curriculum_id', curriculumId)
      .maybeSingle(),
  ]);

  if (curriculumResult.error) {
    throw new Error(curriculumResult.error.message, { cause: curriculumResult.error });
  }
  if (!curriculumResult.data) {
    return null;
  }
  if (lessonsResult.error) {
    throw new Error(lessonsResult.error.message, { cause: lessonsResult.error });
  }
  if (enrollmentResult.error) {
    throw new Error(enrollmentResult.error.message, { cause: enrollmentResult.error });
  }

  const enrollment = (enrollmentResult.data as UserEnrollment | null) || null;
  const progressByLesson = new Map<
    string,
    {
      status: 'not-started' | 'in-progress' | 'completed';
      best_score: number | null;
      attempts: number;
      completed_at: string | null;
    }
  >();

  if (enrollment) {
    const { data: progressRows, error: progressError } = await supabase
      .from('user_lesson_progress')
      .select('lesson_id, status, best_score, attempts, completed_at')
      .eq('enrollment_id', enrollment.id);

    if (progressError) {
      throw new Error(progressError.message, { cause: progressError });
    }

    for (const row of progressRows || []) {
      progressByLesson.set(row.lesson_id, {
        status: row.status,
        best_score: typeof row.best_score === 'number' ? row.best_score : null,
        attempts: typeof row.attempts === 'number' ? row.attempts : 0,
        completed_at: row.completed_at || null,
      });
    }
  }

  const lessons: LessonWithProgress[] = (lessonsResult.data || []).map((lesson) => {
    const progress = progressByLesson.get(lesson.id);
    return {
      id: lesson.id,
      curriculum_id: lesson.curriculum_id,
      order: lesson.order,
      title: lesson.title,
      objective: lesson.objective || '',
      status: progress?.status || 'not-started',
      best_score: progress?.best_score ?? null,
      attempts: progress?.attempts ?? 0,
      completed_at: progress?.completed_at ?? null,
    };
  });

  return {
    curriculum: curriculumResult.data as Curriculum,
    enrollment,
    lessons,
  };
}

/**
 * Loads full lesson metadata, ordered lesson_items (with English & transliteration),
 * and existing progress for the `/learn` server component.
 */
export async function getLessonForPractice(
  supabase: SupabaseClient,
  userId: string,
  lessonId: string,
  requestedEnrollmentId?: string | null
): Promise<LessonPracticeData | null> {
  const [lessonResult, itemsResult] = await Promise.all([
    supabase
      .from('lessons')
      .select('id, curriculum_id, order, title, objective')
      .eq('id', lessonId)
      .maybeSingle(),
    supabase
      .from('lesson_items')
      .select(
        'id, lesson_id, order, content_arabic, content_arabic_vocalized, content_english, content_transliteration, dialect, audio_url, cultural_note, created_at'
      )
      .eq('lesson_id', lessonId)
      .order('order', { ascending: true }),
  ]);

  if (lessonResult.error) {
    throw new Error(lessonResult.error.message, { cause: lessonResult.error });
  }
  if (!lessonResult.data) {
    return null;
  }

  let itemsData = itemsResult.data as LessonItem[] | null;
  if (itemsResult.error) {
    if (
      itemsResult.error.code === '42703' ||
      itemsResult.error.code === 'PGRST204' ||
      /column/i.test(itemsResult.error.message || '')
    ) {
      const legacyItems = await supabase
        .from('lesson_items')
        .select('id, lesson_id, order, content_arabic, content_english, content_transliteration, created_at')
        .eq('lesson_id', lessonId)
        .order('order', { ascending: true });
      if (legacyItems.error) {
        throw new Error(legacyItems.error.message, { cause: legacyItems.error });
      }
      itemsData = legacyItems.data as LessonItem[] | null;
    } else {
      throw new Error(itemsResult.error.message, { cause: itemsResult.error });
    }
  }

  const lessonRow = lessonResult.data;

  const [curriculumResult, enrollmentResult] = await Promise.all([
    supabase
      .from('curricula')
      .select('id, name, dialect_scope')
      .eq('id', lessonRow.curriculum_id)
      .maybeSingle(),
    requestedEnrollmentId
      ? supabase
          .from('user_enrollments')
          .select('id')
          .eq('id', requestedEnrollmentId)
          .eq('user_id', userId)
          .maybeSingle()
      : supabase
          .from('user_enrollments')
          .select('id')
          .eq('curriculum_id', lessonRow.curriculum_id)
          .eq('user_id', userId)
          .maybeSingle(),
  ]);

  let curriculumData = curriculumResult.data as {
    id?: string;
    name?: string;
    dialect_scope?: Curriculum['dialect_scope'];
  } | null;

  if (curriculumResult.error) {
    if (
      curriculumResult.error.code === '42703' ||
      curriculumResult.error.code === 'PGRST204' ||
      /column/i.test(curriculumResult.error.message || '')
    ) {
      const legacyCurriculum = await supabase
        .from('curricula')
        .select('id, name')
        .eq('id', lessonRow.curriculum_id)
        .maybeSingle();
      if (legacyCurriculum.error) {
        throw new Error(legacyCurriculum.error.message, { cause: legacyCurriculum.error });
      }
      curriculumData = legacyCurriculum.data as { id?: string; name?: string } | null;
    } else {
      throw new Error(curriculumResult.error.message, { cause: curriculumResult.error });
    }
  }
  if (enrollmentResult.error) {
    throw new Error(enrollmentResult.error.message, { cause: enrollmentResult.error });
  }

  const enrollmentId = enrollmentResult.data?.id ?? null;
  let progress: LessonPracticeData['progress'] = null;

  if (enrollmentId) {
    const { data: progressRow, error: progressError } = await supabase
      .from('user_lesson_progress')
      .select('status, best_score, attempts')
      .eq('enrollment_id', enrollmentId)
      .eq('lesson_id', lessonRow.id)
      .maybeSingle();

    if (progressError) {
      throw new Error(progressError.message, { cause: progressError });
    }
    if (progressRow) {
      progress = {
        status: progressRow.status,
        best_score: typeof progressRow.best_score === 'number' ? progressRow.best_score : null,
        attempts: typeof progressRow.attempts === 'number' ? progressRow.attempts : 0,
      };
    }
  }

  return {
    lesson: {
      id: lessonRow.id,
      curriculum_id: lessonRow.curriculum_id,
      curriculum_name: curriculumData?.name || 'Curriculum',
      curriculum_dialect_scope: curriculumData?.dialect_scope,
      order: lessonRow.order,
      title: lessonRow.title,
      objective: lessonRow.objective || '',
    },
    items: (itemsData || []) as LessonItem[],
    enrollmentId,
    progress,
  };
}

/**
 * Loads active curricula (cached in memory for 5 min outside mock/test mode).
 */
export async function getActiveCurricula(supabase: SupabaseClient): Promise<Curriculum[]> {
  const cached = getCachedActiveCurricula();
  if (cached) return cached;

  const curriculaResult = await supabase
    .from('curricula')
    .select('*')
    .eq('is_active', true)
    .order('order_index', { ascending: true })
    .order('name', { ascending: true });

  let curriculaData = curriculaResult.data;
  let curriculaError = curriculaResult.error;

  if (
    curriculaError &&
    (curriculaError.code === '42703' ||
      curriculaError.code === 'PGRST204' ||
      /column/i.test(curriculaError.message || ''))
  ) {
    const legacyCurricula = await supabase.from('curricula').select('*').order('name');
    curriculaData = legacyCurricula.data;
    curriculaError = legacyCurricula.error;
  }

  if (curriculaError) {
    throw new Error(curriculaError.message, { cause: curriculaError });
  }

  const rows = (curriculaData || []) as Curriculum[];
  setCachedActiveCurricula(rows);
  return rows;
}

/**
 * Resolves the next uncompleted lesson title for every enrollment in 1 parallel hop
 * (instead of N × 3 sequential getNextLesson() queries).
 */
export async function getNextLessonsByEnrollment(
  supabase: SupabaseClient,
  enrollments: Array<{ enrollment_id: string; curriculum_id: string }>
): Promise<Map<string, NextLessonInfo | null>> {
  const result = new Map<string, NextLessonInfo | null>();
  if (enrollments.length === 0) return result;

  const enrollmentIds = enrollments.map((e) => e.enrollment_id);
  const curriculumIds = Array.from(new Set(enrollments.map((e) => e.curriculum_id)));

  const [progressRes, lessonsRes] = await Promise.all([
    supabase
      .from('user_lesson_progress')
      .select('enrollment_id, lesson_id')
      .in('enrollment_id', enrollmentIds)
      .eq('status', 'completed'),
    supabase
      .from('lessons')
      .select('id, curriculum_id, order, title, objective')
      .in('curriculum_id', curriculumIds)
      .order('order', { ascending: true }),
  ]);

  if (progressRes.error || lessonsRes.error) {
    // Soft fallback to preserve dashboard resilience
    return result;
  }

  const completedByEnrollment = new Map<string, Set<string>>();
  for (const row of progressRes.data || []) {
    const eid = String(row.enrollment_id);
    const set = completedByEnrollment.get(eid) || new Set<string>();
    set.add(String(row.lesson_id));
    completedByEnrollment.set(eid, set);
  }

  const lessonsByCurriculum = new Map<
    string,
    Array<{ id: string; order: number; title: string; objective: string }>
  >();
  for (const row of lessonsRes.data || []) {
    const cid = String(row.curriculum_id);
    const list = lessonsByCurriculum.get(cid) || [];
    list.push({
      id: String(row.id),
      order: typeof row.order === 'number' ? row.order : 999,
      title: String(row.title || ''),
      objective: String(row.objective || ''),
    });
    lessonsByCurriculum.set(cid, list);
  }

  for (const entry of enrollments) {
    const completedSet = completedByEnrollment.get(entry.enrollment_id) || new Set<string>();
    const lessons = (lessonsByCurriculum.get(entry.curriculum_id) || []).sort(
      (a, b) => a.order - b.order
    );
    const next = lessons.find((lesson) => !completedSet.has(lesson.id));
    result.set(
      entry.enrollment_id,
      next
        ? {
            lessonId: next.id,
            title: next.title,
            objective: next.objective,
          }
        : null
    );
  }

  return result;
}

/**
 * Loads all active GCC/Omani/Workplace/Signs lesson items in a single parallel
 * round-trip (cached in memory for 5 min outside mock/test mode). Uses flat
 * queries compatible with both Postgres and the offline E2E mock server.
 */
export async function getActiveListeningPool(
  supabase: SupabaseClient
): Promise<ListeningQuizItem[]> {
  const cached = getCachedListeningPool();
  if (cached) return cached;

  const [curriculaRes, lessonsRes, itemsResult] = await Promise.all([
    supabase
      .from('curricula')
      .select('id, name, slug, dialect_scope, audience_track, order_index, is_active')
      .eq('is_active', true)
      .order('order_index', { ascending: true }),
    supabase
      .from('lessons')
      .select('id, curriculum_id, order, title')
      .order('order', { ascending: true }),
    supabase
      .from('lesson_items')
      .select(
        'id, lesson_id, order, content_arabic, content_arabic_vocalized, content_english, content_transliteration, dialect, audio_url, cultural_note'
      )
      .order('order', { ascending: true }),
  ]);

  if (curriculaRes.error) {
    throw new Error(curriculaRes.error.message, { cause: curriculaRes.error });
  }
  if (lessonsRes.error) {
    throw new Error(lessonsRes.error.message, { cause: lessonsRes.error });
  }

  const activeCurricula = (curriculaRes.data || []) as Curriculum[];
  if (activeCurricula.length === 0) return [];

  const curriculumById = new Map(activeCurricula.map((c) => [c.id, c]));
  const activeLessons = (
    (lessonsRes.data || []) as Array<{
      id: string;
      curriculum_id: string;
      order: number;
      title: string;
    }>
  ).filter((lesson) => curriculumById.has(lesson.curriculum_id));
  if (activeLessons.length === 0) return [];

  const lessonById = new Map(activeLessons.map((l) => [l.id, l]));

  let itemRows = itemsResult.data as LessonItem[] | null;
  if (itemsResult.error) {
    if (
      itemsResult.error.code === '42703' ||
      itemsResult.error.code === 'PGRST204' ||
      /column/i.test(itemsResult.error.message || '')
    ) {
      const legacyItems = await supabase
        .from('lesson_items')
        .select('id, lesson_id, order, content_arabic, content_english, content_transliteration')
        .order('order', { ascending: true });
      if (legacyItems.error) {
        throw new Error(legacyItems.error.message, { cause: legacyItems.error });
      }
      itemRows = legacyItems.data as LessonItem[] | null;
    } else {
      throw new Error(itemsResult.error.message, { cause: itemsResult.error });
    }
  }

  const pool = (itemRows || [])
    .map((item) => {
      const lesson = lessonById.get(item.lesson_id);
      const curriculum = lesson ? curriculumById.get(lesson.curriculum_id) : undefined;
      if (!lesson || !curriculum) return null;
      return {
        item,
        lessonOrder: lesson.order ?? 999,
        curriculumOrder: curriculum.order_index ?? 999,
        mapped: {
          id: item.id,
          lessonId: lesson.id,
          curriculumId: curriculum.id,
          curriculumName: curriculum.name,
          curriculumSlug: curriculum.slug,
          dialectScope: curriculum.dialect_scope,
          audienceTrack: curriculum.audience_track,
          dialect: item.dialect,
          contentArabic: item.content_arabic,
          contentArabicVocalized: item.content_arabic_vocalized,
          contentEnglish: item.content_english,
          contentTransliteration: item.content_transliteration,
          audioUrl: item.audio_url,
          culturalNote: item.cultural_note,
        } satisfies ListeningQuizItem,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => {
      if (a.curriculumOrder !== b.curriculumOrder) return a.curriculumOrder - b.curriculumOrder;
      if (a.lessonOrder !== b.lessonOrder) return a.lessonOrder - b.lessonOrder;
      return (a.item.order ?? 999) - (b.item.order ?? 999);
    })
    .map((entry) => entry.mapped);

  setCachedListeningPool(pool);
  return pool;
}
