'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useTabCacheActions } from '@/components/tabs/TabShellContext';
import type { Curriculum } from '@/types/curriculum';
import { TrendingUp, Search, PlayCircle, Headphones, ArrowRight, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';

interface CurriculaClientProps {
  initialCurricula: Curriculum[];
  initialEnrolledIds: string[];
  userId: string;
}

type FocusFilter = 'all' | 'visitor' | 'expat' | 'omani' | 'gulf' | 'msa_bridge';

const FOCUS_FILTERS: Array<{ value: FocusFilter; label: string }> = [
  { value: 'all', label: 'All Tracks' },
  { value: 'visitor', label: 'Visitor' },
  { value: 'expat', label: 'Expat' },
  { value: 'omani', label: 'Omani' },
  { value: 'gulf', label: 'Gulf' },
  { value: 'msa_bridge', label: 'Signs & Menus' },
];

const DIALECT_SCOPE_LABELS: Record<string, string> = {
  gulf: 'Gulf (Khaleeji)',
  omani: 'Omani',
  gcc_shared: 'GCC Shared',
  msa_bridge: 'Signs & Menus',
};

const TRACK_LABELS: Record<string, string> = {
  visitor: 'Visitor',
  expat: 'Expat',
  both: 'Visitor & Expat',
};

export default function CurriculaClient({
  initialCurricula,
  initialEnrolledIds,
  userId,
}: CurriculaClientProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { invalidateTabs } = useTabCacheActions();
  const curricula = initialCurricula;
  const enrolledCurriculaIds = useMemo(
    () => new Set(initialEnrolledIds),
    [initialEnrolledIds]
  );
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'recommended' | 'name' | 'level'>('recommended');
  const [focusFilter, setFocusFilter] = useState<FocusFilter>('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [enrolling, setEnrolling] = useState<string | null>(null);

  const extraActiveFilterCount =
    (levelFilter !== 'all' ? 1 : 0) +
    (searchTerm.trim() ? 1 : 0) +
    (sortBy !== 'recommended' ? 1 : 0);

  const handleEnroll = async (curriculum: Curriculum) => {
    setEnrolling(curriculum.id);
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
      if (!enrollmentData) throw new Error('Could not retrieve enrollment details.');
      const enrollmentId = enrollmentData.id;

      const { data: lessons, error: lessonsError } = await supabase
        .from('lessons')
        .select('id')
        .eq('curriculum_id', curriculum.id)
        .order('order')
        .limit(1);

      if (lessonsError) throw lessonsError;
      if (!lessons || lessons.length === 0) {
        throw new Error('This curriculum has no lessons yet.');
      }

      invalidateTabs(['dashboard', 'curricula']);
      router.push(`/learn?lessonId=${lessons[0].id}&enrollmentId=${enrollmentId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to enroll: ${err.message}`
          : 'An unexpected error occurred during enrollment.'
      );
      setEnrolling(null);
    }
  };

  const matchesFocus = (curriculum: Curriculum): boolean => {
    if (focusFilter === 'all') return true;
    if (focusFilter === 'visitor') {
      return curriculum.audience_track === 'visitor' || curriculum.audience_track === 'both';
    }
    if (focusFilter === 'expat') {
      return curriculum.audience_track === 'expat' || curriculum.audience_track === 'both';
    }
    if (focusFilter === 'omani') {
      return curriculum.dialect_scope === 'omani';
    }
    if (focusFilter === 'gulf') {
      return curriculum.dialect_scope === 'gulf' || curriculum.dialect_scope === 'gcc_shared';
    }
    if (focusFilter === 'msa_bridge') {
      return curriculum.dialect_scope === 'msa_bridge';
    }
    return true;
  };

  const normalizedSearch = searchTerm.toLowerCase();
  const filteredCurricula = curricula
    .filter(matchesFocus)
    .filter((c) => levelFilter === 'all' || c.target_level === levelFilter)
    .filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedSearch) ||
        c.description.toLowerCase().includes(normalizedSearch)
    );

  const sortedAndFilteredCurricula = [...filteredCurricula].sort((a, b) => {
    if (sortBy === 'level') {
      const levelOrder = { beginner: 1, intermediate: 2, advanced: 3 };
      return (levelOrder[a.target_level] || 0) - (levelOrder[b.target_level] || 0);
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    const orderDiff = (a.order_index ?? 100) - (b.order_index ?? 100);
    return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name);
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {error && (
        <div
          role="alert"
          className="p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger-ink)] rounded-2xl text-sm"
        >
          {error}
        </div>
      )}

      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
          Available Curricula
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Structured GCC, Omani, office, and reading starter packs tuned for everyday conversations.
        </p>
        <div className="pt-1.5">
          <Link
            href="/listen"
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full text-sm font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <Headphones className="w-4 h-4" aria-hidden="true" />
            <span>Try the 10-Clip Listening Quiz</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Compact Focus Strip + Collapsible Filters */}
      <div className="surface-card rounded-3xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 pr-6 [scrollbar-width:none]">
              {FOCUS_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setFocusFilter(filter.value)}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-semibold rounded-full border transition-colors touch-manipulation whitespace-nowrap shrink-0 ${
                    focusFilter === filter.value
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--bg-surface)] to-transparent"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-semibold rounded-full border transition-colors shrink-0 touch-manipulation ${
              filtersOpen || extraActiveFilterCount > 0
                ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-border)]'
                : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>
              Filters{extraActiveFilterCount > 0 ? ` (${extraActiveFilterCount})` : ''}
            </span>
            {filtersOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {filtersOpen && (
          <div className="space-y-3 pt-3 border-t border-[var(--border-default)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--ink-muted)] mr-1">
                Level:
              </span>
              {['all', 'beginner', 'intermediate', 'advanced'].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setLevelFilter(level)}
                  className={`px-3.5 py-2 min-h-[40px] text-sm font-semibold rounded-full border transition-colors touch-manipulation ${
                    levelFilter === level
                      ? 'bg-[var(--accent-secondary)] text-white border-[var(--accent-secondary)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search tracks"
                  placeholder="Search by name or description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full py-3 pl-11 pr-4 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-base text-[var(--ink-primary)]"
                />
              </div>
              <select
                aria-label="Sort curricula"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recommended' | 'name' | 'level')}
                className="w-full sm:w-auto px-4 py-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-base font-medium text-[var(--ink-primary)]"
              >
                <option value="recommended">Sort by Recommended</option>
                <option value="name">Sort by Name</option>
                <option value="level">Sort by Level</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Cards */}
      {sortedAndFilteredCurricula.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {sortedAndFilteredCurricula.map((curriculum) => {
            const dialectLabel =
              curriculum.dialect_scope && DIALECT_SCOPE_LABELS[curriculum.dialect_scope];
            const trackLabel =
              curriculum.audience_track && TRACK_LABELS[curriculum.audience_track];

            return (
              <div
                key={curriculum.id}
                className="surface-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {dialectLabel && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                        {dialectLabel}
                      </span>
                    )}
                    {trackLabel && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]">
                        {trackLabel}
                      </span>
                    )}
                    <span className="inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] capitalize">
                      <TrendingUp className="w-3 h-3 mr-1" aria-hidden="true" />
                      {curriculum.target_level}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-[var(--ink-primary)]">
                    {curriculum.name}
                  </h2>
                  <p className="text-base text-[var(--ink-secondary)] leading-relaxed">
                    {curriculum.description}
                  </p>
                </div>

                <div className="flex gap-2.5">
                  {enrolledCurriculaIds.has(curriculum.id) ? (
                    <Link
                      href={`/curricula/${curriculum.id}`}
                      className="w-full inline-flex items-center justify-center py-2.5 px-4 min-h-[42px] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold rounded-full transition-colors text-sm"
                    >
                      View Lessons
                    </Link>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleEnroll(curriculum)}
                        disabled={!!enrolling}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 min-h-[42px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors text-sm touch-manipulation"
                      >
                        <PlayCircle className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {enrolling === curriculum.id ? 'Enrolling…' : 'Start Learning'}
                        </span>
                      </button>
                      <Link
                        href={`/curricula/${curriculum.id}`}
                        className="px-4 py-2.5 min-h-[42px] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold rounded-full transition-colors flex items-center justify-center text-sm"
                      >
                        Syllabus
                      </Link>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="surface-card text-center p-8 rounded-3xl">
          <p className="text-[var(--ink-secondary)]">No curricula found matching your search.</p>
        </div>
      )}
    </div>
  );
}
