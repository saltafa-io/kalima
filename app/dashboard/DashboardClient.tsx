'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { getCountryMeta, getDialectMeta } from '@/lib/services/profileService';
import type { ArabicDialect, GCCCountry, UserTrack } from '@/types/agent';
import { PlayCircle, PlusCircle, Flame, History, BookOpen, Settings, Sparkles, Headphones, MessageCircle, ArrowRight } from 'lucide-react';

export interface RecentLesson {
  title: string;
  completed_at: string;
}

export interface DashboardData {
  enrollment_id: string;
  curriculum_id: string;
  curriculum_name: string;
  curriculum_description: string;
  total_lessons: number;
  completed_lessons: number;
  next_lesson_title?: string;
}

interface DashboardProfileContext {
  dialect: ArabicDialect;
  track: UserTrack;
  gccCountry: GCCCountry;
  timezone: string;
}

interface DashboardClientProps {
  initialDashboardData: DashboardData[];
  initialUserName: string;
  initialStreak: number;
  initialRecentActivity: RecentLesson[];
  initialProfileContext?: DashboardProfileContext;
}

function formatRecentDate(isoValue: string, timeZone: string): string {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }
}

export default function DashboardClient({
  initialDashboardData,
  initialUserName,
  initialStreak,
  initialRecentActivity,
  initialProfileContext,
}: DashboardClientProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [continuingId, setContinuingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeTimezone = initialProfileContext?.timezone || 'Asia/Dubai';
  const dialectMeta = getDialectMeta(initialProfileContext?.dialect || 'gulf');
  const countryMeta = getCountryMeta(initialProfileContext?.gccCountry || 'AE');
  const trackLabel =
    initialProfileContext?.track === 'visitor' ? 'Visitor Track' : 'Expat Track';

  const handleContinue = async (enrollmentId: string) => {
    setContinuingId(enrollmentId);
    setError(null);

    try {
      const { data, error: rpcError } = await supabase.rpc('get_next_lesson_for_enrollment', {
        enrollment_id_param: enrollmentId,
      });

      if (rpcError) throw rpcError;

      if (!data || data.length === 0 || !data[0].lesson_id) {
        router.push('/curricula');
        return;
      }

      const nextLesson = data[0];
      router.push(`/learn?lessonId=${nextLesson.lesson_id}&enrollmentId=${enrollmentId}`);
    } catch (err) {
      setError(
        err instanceof Error ? `Failed to continue lesson: ${err.message}` : 'An unexpected error occurred.'
      );
      setContinuingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-5xl mx-auto space-y-6">
        {error && (
          <div
            role="alert"
            className="p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-2xl text-[var(--danger-ink)] flex items-center justify-between gap-4"
          >
            <span className="text-sm font-medium">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-sm font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Welcome & Context Header */}
        <section className="surface-card rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {dialectMeta.shortLabel}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]">
                {trackLabel}
              </span>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <Settings className="w-3 h-3" aria-hidden="true" />
                {countryMeta.label}
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
              My Dashboard
            </h1>
            {initialUserName && (
              <p className="text-base text-[var(--ink-secondary)]">
                Welcome back, {initialUserName}!
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => router.push('/curricula')}
            className="inline-flex items-center justify-center gap-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold py-3 px-5 rounded-full transition-colors min-h-[44px] shrink-0 touch-manipulation"
          >
            <PlusCircle className="w-5 h-5" aria-hidden="true" />
            <span>Browse New Curricula</span>
          </button>
        </section>

        {/* Streak & Recent Activity */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="surface-card p-6 rounded-3xl flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] flex items-center justify-center shrink-0">
              <Flame className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Current Streak
              </p>
              <p className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums mt-0.5">
                {initialStreak} {initialStreak === 1 ? 'Day' : 'Days'}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Midnight reset: {activeTimezone}
              </p>
            </div>
          </div>

          <div className="surface-card p-6 rounded-3xl space-y-3">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--ink-primary)]">Recent Activity</h2>
            </div>
            <ul className="space-y-2">
              {initialRecentActivity.length > 0 ? (
                initialRecentActivity.map((activity, index) => (
                  <li
                    key={index}
                    className="text-sm text-[var(--ink-secondary)] flex items-center justify-between gap-3 py-1 border-b border-[var(--border-default)] last:border-b-0"
                  >
                    <span className="truncate">{activity.title}</span>
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
                      {formatRecentDate(activity.completed_at, activeTimezone)}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-sm text-[var(--ink-muted)]">
                  No recent lessons completed.
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Practice Quick Launches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/listen"
            className="surface-card rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-4 hover:border-[var(--accent-border)] transition-colors group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  10-Clip Listening Quiz
                </h2>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Train your ear on 56 real clips — zero quota.
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-[var(--accent-primary)] shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
          </Link>

          <Link
            href="/practice"
            className="surface-card rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-4 hover:border-[var(--accent-secondary-border)] transition-colors group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  Build &amp; Roleplay
                </h2>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Sentence blocks + 5 multi-voice GCC missions.
                </p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-[var(--accent-secondary-ink)] shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
          </Link>
        </div>

        {/* Active Curricula */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
            My Curricula
          </h2>

          {initialDashboardData.length === 0 ? (
            <div className="surface-card text-center p-8 sm:p-10 rounded-3xl space-y-4">
              <p className="text-[var(--ink-secondary)] max-w-md mx-auto">
                You haven&apos;t enrolled in any curricula yet. Pick a GCC Visitor, Omani, Expat, or Office track to begin.
              </p>
              <button
                type="button"
                onClick={() => router.push('/curricula')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>Explore GCC Tracks</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {initialDashboardData.map((item) => {
                const progress =
                  item.total_lessons > 0 ? (item.completed_lessons / item.total_lessons) * 100 : 0;
                const isCompleted =
                  item.completed_lessons === item.total_lessons && item.total_lessons > 0;
                return (
                  <div key={item.enrollment_id} className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <h3 className="text-xl font-bold text-[var(--ink-primary)]">
                          {item.curriculum_name}
                        </h3>
                        <p className="text-base text-[var(--ink-secondary)]">
                          {item.curriculum_description}
                        </p>
                        {!isCompleted && item.next_lesson_title && (
                          <p className="text-sm text-[var(--ink-muted)] pt-1">
                            Next up:{' '}
                            <span className="font-semibold text-[var(--ink-primary)]">
                              {item.next_lesson_title}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                          href={`/curricula/${item.curriculum_id}`}
                          className="inline-flex items-center justify-center bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold py-2 px-4 rounded-full transition-colors text-sm min-h-[40px]"
                        >
                          <BookOpen className="w-4 h-4 mr-1.5" aria-hidden="true" />
                          {isCompleted ? 'Review Lessons' : 'Lessons'}
                        </Link>
                        {isCompleted ? (
                          <span className="inline-flex items-center bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] font-semibold py-2 px-4 rounded-full text-sm">
                            Completed! 🎉
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleContinue(item.enrollment_id)}
                            disabled={!!continuingId}
                            className="inline-flex items-center justify-center bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-[var(--accent-primary-ink)] font-semibold py-2 px-4 rounded-full transition-colors text-sm min-h-[40px]"
                          >
                            <PlayCircle className="w-4 h-4 mr-1.5" aria-hidden="true" />
                            {continuingId === item.enrollment_id ? 'Loading…' : 'Continue'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs text-[var(--ink-muted)] tabular-nums">
                        <span>Progress</span>
                        <span>
                          {item.completed_lessons} / {item.total_lessons} Lessons
                        </span>
                      </div>
                      <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2.5 overflow-hidden">
                        <div
                          className="h-2.5 rounded-full transition-[width] duration-300"
                          style={{
                            width: `${progress}%`,
                            backgroundColor: isCompleted
                              ? 'var(--success-ink)'
                              : 'var(--accent-primary)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
