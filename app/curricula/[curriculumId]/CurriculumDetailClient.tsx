'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CurriculumWithProgress } from '@/lib/services/curriculumService';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  PlayCircle,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';

interface CurriculumDetailClientProps {
  data: CurriculumWithProgress;
  userId: string;
}

const DIALECT_SCOPE_LABELS: Record<string, string> = {
  gulf: 'Gulf (Khaleeji)',
  omani: 'Omani',
  gcc_shared: 'GCC Shared',
  msa_bridge: 'Signs & Menus',
};

export default function CurriculumDetailClient({ data, userId }: CurriculumDetailClientProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { curriculum, enrollment, lessons } = data;
  const completedCount = lessons.filter((l) => l.status === 'completed').length;
  const progressPct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;
  const isCompleted = lessons.length > 0 && completedCount === lessons.length;

  const handleEnrollAndStart = async () => {
    setEnrolling(true);
    setError(null);
    try {
      const { data: enrollmentData, error: enrollError } = await supabase
        .from('user_enrollments')
        .upsert(
          {
            user_id: userId,
            curriculum_id: curriculum.id,
            status: 'in-progress',
          },
          { onConflict: 'user_id, curriculum_id' }
        )
        .select('id')
        .single();

      if (enrollError) throw enrollError;
      if (!enrollmentData) throw new Error('Could not retrieve enrollment record.');

      const firstLesson = lessons[0];
      if (!firstLesson) {
        router.refresh();
        setEnrolling(false);
        return;
      }

      router.push(`/learn?lessonId=${firstLesson.id}&enrollmentId=${enrollmentData.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enroll in curriculum.');
      setEnrolling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between text-sm">
          <Link
            href="/curricula"
            className="inline-flex items-center font-semibold text-[var(--accent-primary)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" aria-hidden="true" />
            All Curricula
          </Link>
          <Link
            href="/dashboard"
            className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Back to Dashboard
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-2xl text-sm text-[var(--danger-ink)]"
          >
            {error}
          </div>
        )}

        <section className="surface-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] capitalize">
                  <TrendingUp className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                  {curriculum.target_level}
                </span>
                {curriculum.dialect_scope && DIALECT_SCOPE_LABELS[curriculum.dialect_scope] && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                    {DIALECT_SCOPE_LABELS[curriculum.dialect_scope]}
                  </span>
                )}
                {enrollment && (
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                      isCompleted
                        ? 'bg-[var(--success-soft)] text-[var(--success-ink)] border-[var(--success-border)]'
                        : 'bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border-[var(--accent-secondary-border)]'
                    }`}
                  >
                    {isCompleted ? 'Completed' : 'Enrolled'}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
                {curriculum.name}
              </h1>
              <p className="text-sm sm:text-base text-[var(--ink-secondary)]">{curriculum.description}</p>
            </div>

            {!enrollment && (
              <button
                type="button"
                onClick={handleEnrollAndStart}
                disabled={enrolling || lessons.length === 0}
                className="inline-flex items-center justify-center bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-[var(--accent-primary-ink)] font-semibold py-2.5 px-5 min-h-[44px] rounded-full transition-colors shrink-0 touch-manipulation"
              >
                <PlayCircle className="w-5 h-5 mr-2" aria-hidden="true" />
                {enrolling ? 'Enrolling…' : 'Enroll & Start Learning'}
              </button>
            )}
          </div>

          {enrollment && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[var(--ink-muted)] tabular-nums">
                <span>Curriculum Progress</span>
                <span className="font-semibold text-[var(--ink-secondary)]">
                  {completedCount} / {lessons.length} Lessons ({progressPct}%)
                </span>
              </div>
              <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-2.5 rounded-full transition-[width] duration-300"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: isCompleted ? 'var(--success-ink)' : 'var(--accent-primary)',
                  }}
                />
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3.5">
          <h2 className="text-xl font-bold text-[var(--ink-primary)]">
            Lessons ({lessons.length})
          </h2>
          {lessons.length === 0 ? (
            <div className="surface-card rounded-3xl p-6 text-sm text-[var(--ink-secondary)]">
              No lessons have been added to this curriculum yet.
            </div>
          ) : (
            lessons.map((lesson) => {
              const lessonDone = lesson.status === 'completed';
              return (
                <div
                  key={lesson.id}
                  className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    {lessonDone ? (
                      <CheckCircle2 className="w-6 h-6 text-[var(--success-ink)] shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Circle className="w-6 h-6 text-[var(--border-strong)] shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)] tabular-nums">
                          Lesson {lesson.order}
                        </span>
                        {lessonDone && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)]">
                            Completed
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-[var(--ink-primary)]">{lesson.title}</h3>
                      {lesson.objective && (
                        <p className="text-sm text-[var(--ink-secondary)] mt-0.5">{lesson.objective}</p>
                      )}
                      {enrollment && (lesson.best_score !== null || lesson.attempts > 0) && (
                        <div className="flex flex-wrap gap-3 text-xs text-[var(--ink-muted)] mt-2 tabular-nums">
                          {lesson.best_score !== null && (
                            <span>Best Score: {Math.round(lesson.best_score * 100)}%</span>
                          )}
                          {lesson.attempts > 0 && <span>Practiced Turns: {lesson.attempts}</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  {enrollment ? (
                    <Link
                      href={`/learn?lessonId=${lesson.id}&enrollmentId=${enrollment.id}`}
                      className={`inline-flex items-center justify-center font-semibold py-2 px-4 min-h-[40px] rounded-full text-sm transition-colors shrink-0 ${
                        lessonDone
                          ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-default)] hover:border-[var(--border-strong)]'
                          : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)]'
                      }`}
                    >
                      {lessonDone ? (
                        <>
                          <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
                          Review
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4 mr-1.5" aria-hidden="true" />
                          Practice
                        </>
                      )}
                    </Link>
                  ) : (
                    <span className="text-xs text-[var(--ink-muted)] shrink-0">
                      Enroll above to practice
                    </span>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
