import type { SupabaseClient } from '@supabase/supabase-js';

export interface CompleteLessonInput {
  lessonId: string;
  enrollmentId: string;
  bestScore?: number | null;
  attempts?: number;
}

export interface CompleteLessonResult {
  bestScore: number | null;
  attempts: number;
  curriculumCompleted: boolean;
  nextLessonId: string | null;
  nextLessonTitle: string | null;
}

/**
 * Records lesson completion, preserves the highest historical score, increments attempts,
 * marks the parent enrollment completed when all curriculum lessons are finished,
 * and resolves the next lesson in the sequence.
 */
export async function completeLessonProgress(
  supabase: SupabaseClient,
  userId: string,
  input: CompleteLessonInput
): Promise<CompleteLessonResult> {
  const { lessonId, enrollmentId } = input;

  // 1. Verify enrollment ownership and get curriculum_id
  const { data: enrollment, error: enrollmentError } = await supabase
    .from('user_enrollments')
    .select('id, curriculum_id, status')
    .eq('id', enrollmentId)
    .eq('user_id', userId)
    .maybeSingle();

  if (enrollmentError) {
    throw new Error(enrollmentError.message, { cause: enrollmentError });
  }
  if (!enrollment) {
    throw new Error('Enrollment not found or access denied.');
  }

  // 2. Preserve highest best_score and accumulate practiced attempts
  const { data: existingProgress, error: existingError } = await supabase
    .from('user_lesson_progress')
    .select('best_score, attempts')
    .eq('enrollment_id', enrollmentId)
    .eq('lesson_id', lessonId)
    .maybeSingle();

  if (existingError) {
    throw new Error(existingError.message, { cause: existingError });
  }

  const incomingScore =
    typeof input.bestScore === 'number' && !Number.isNaN(input.bestScore)
      ? Math.max(0, Math.min(1, input.bestScore))
      : null;
  const previousScore =
    typeof existingProgress?.best_score === 'number' ? existingProgress.best_score : null;

  const nextBestScore =
    incomingScore !== null && previousScore !== null
      ? Math.max(previousScore, incomingScore)
      : incomingScore ?? previousScore;

  const sessionAttempts =
    typeof input.attempts === 'number' && Number.isFinite(input.attempts) && input.attempts > 0
      ? Math.floor(input.attempts)
      : 1;
  const nextAttempts = (existingProgress?.attempts ?? 0) + sessionAttempts;

  const now = new Date().toISOString();
  const { error: upsertError } = await supabase
    .from('user_lesson_progress')
    .upsert(
      {
        enrollment_id: enrollmentId,
        lesson_id: lessonId,
        status: 'completed',
        best_score: nextBestScore,
        attempts: nextAttempts,
        completed_at: now,
        last_attempted_at: now,
      },
      { onConflict: 'enrollment_id, lesson_id' }
    );

  if (upsertError) {
    throw new Error(upsertError.message, { cause: upsertError });
  }

  // 3. Check if all lessons in this curriculum are now completed
  const [lessonsResult, completedResult] = await Promise.all([
    supabase
      .from('lessons')
      .select('id, title')
      .eq('curriculum_id', enrollment.curriculum_id)
      .order('order', { ascending: true }),
    supabase
      .from('user_lesson_progress')
      .select('lesson_id')
      .eq('enrollment_id', enrollmentId)
      .eq('status', 'completed'),
  ]);

  if (lessonsResult.error) {
    throw new Error(lessonsResult.error.message, { cause: lessonsResult.error });
  }
  if (completedResult.error) {
    throw new Error(completedResult.error.message, { cause: completedResult.error });
  }

  const allLessons = lessonsResult.data || [];
  const completedSet = new Set((completedResult.data || []).map((row) => row.lesson_id));
  const nextLesson = allLessons.find((lesson) => !completedSet.has(lesson.id)) || null;
  const curriculumCompleted = allLessons.length > 0 && completedSet.size >= allLessons.length;

  if (curriculumCompleted && enrollment.status !== 'completed') {
    const { error: enrollUpdateError } = await supabase
      .from('user_enrollments')
      .update({
        status: 'completed',
        completed_at: now,
      })
      .eq('id', enrollmentId)
      .eq('user_id', userId);

    if (enrollUpdateError) {
      throw new Error(enrollUpdateError.message, { cause: enrollUpdateError });
    }
  }

  return {
    bestScore: nextBestScore,
    attempts: nextAttempts,
    curriculumCompleted,
    nextLessonId: nextLesson?.id ?? null,
    nextLessonTitle: nextLesson?.title ?? null,
  };
}
