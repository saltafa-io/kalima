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
    <main className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/curricula"
            className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            All Curricula
          </Link>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            Back to Dashboard
          </Link>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            {error}
          </div>
        )}

        <section className="bg-white rounded-xl shadow-md p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 capitalize">
                  <TrendingUp className="w-3.5 h-3.5 mr-1" />
                  {curriculum.target_level}
                </span>
                {enrollment && (
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      isCompleted
                        ? 'bg-green-100 text-green-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isCompleted ? 'Completed' : 'Enrolled'}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{curriculum.name}</h1>
              <p className="text-gray-600 mt-2">{curriculum.description}</p>
            </div>

            {!enrollment && (
              <button
                onClick={handleEnrollAndStart}
                disabled={enrolling || lessons.length === 0}
                className="inline-flex items-center justify-center bg-blue-600 text-white font-semibold py-2.5 px-5 rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 shrink-0"
              >
                <PlayCircle className="w-5 h-5 mr-2" />
                {enrolling ? 'Enrolling...' : 'Enroll & Start Learning'}
              </button>
            )}
          </div>

          {enrollment && (
            <div className="mt-6">
              <div className="flex justify-between text-sm text-gray-600 mb-1.5">
                <span>Curriculum Progress</span>
                <span className="font-medium">
                  {completedCount} / {lessons.length} Lessons ({progressPct}%)
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2.5">
                <div
                  className={`h-2.5 rounded-full ${isCompleted ? 'bg-green-500' : 'bg-blue-600'}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900">Lessons ({lessons.length})</h2>
          {lessons.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm p-6 text-gray-600">
              No lessons have been added to this curriculum yet.
            </div>
          ) : (
            lessons.map((lesson) => {
              const lessonDone = lesson.status === 'completed';
              return (
                <div
                  key={lesson.id}
                  className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    {lessonDone ? (
                      <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-6 h-6 text-gray-300 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                          Lesson {lesson.order}
                        </span>
                        {lessonDone && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                            Completed
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-semibold text-gray-900">{lesson.title}</h3>
                      {lesson.objective && (
                        <p className="text-sm text-gray-600 mt-0.5">{lesson.objective}</p>
                      )}
                      {enrollment && (lesson.best_score !== null || lesson.attempts > 0) && (
                        <div className="flex flex-wrap gap-3 text-xs text-gray-500 mt-2">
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
                      className={`inline-flex items-center justify-center font-semibold py-2 px-4 rounded-lg text-sm transition-colors shrink-0 ${
                        lessonDone
                          ? 'bg-gray-100 text-gray-800 hover:bg-gray-200'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {lessonDone ? (
                        <>
                          <RotateCcw className="w-4 h-4 mr-1.5" />
                          Review
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4 mr-1.5" />
                          Practice
                        </>
                      )}
                    </Link>
                  ) : (
                    <span className="text-xs text-gray-400 shrink-0">Enroll above to practice</span>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
}
