import React from 'react';

interface TabSkeletonProps {
  variant?: 'dashboard' | 'list' | 'quiz' | 'practice' | 'settings' | 'learn';
}

export default function TabSkeleton({ variant = 'list' }: TabSkeletonProps) {
  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <span className="sr-only">Loading…</span>
      <div className="max-w-4xl mx-auto space-y-5 animate-pulse">
        {/* Heading skeleton */}
        <div className="space-y-2.5">
          <div className="h-4 w-28 rounded-full bg-[var(--bg-subtle)]" />
          <div className="h-8 w-56 rounded-xl bg-[var(--bg-subtle)]" />
        </div>

        {variant === 'dashboard' && (
          <>
            <div className="surface-card rounded-3xl p-5 space-y-3">
              <div className="h-5 w-40 rounded-lg bg-[var(--bg-subtle)]" />
              <div className="h-11 w-full max-w-[240px] rounded-full bg-[var(--accent-soft)]" />
            </div>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-14 rounded-2xl bg-[var(--bg-subtle)]" />
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="surface-card rounded-2xl p-5 h-32" />
              <div className="surface-card rounded-2xl p-5 h-32" />
            </div>
          </>
        )}

        {variant === 'list' && (
          <>
            <div className="flex gap-2 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-9 w-24 shrink-0 rounded-full bg-[var(--bg-subtle)]" />
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="surface-card rounded-2xl p-5 space-y-3">
                  <div className="h-5 w-44 rounded-lg bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
                  <div className="h-9 w-32 rounded-full bg-[var(--accent-soft)]" />
                </div>
              ))}
            </div>
          </>
        )}

        {variant === 'quiz' && (
          <div className="max-w-xl mx-auto surface-card rounded-3xl p-6 space-y-5">
            <div className="h-4 w-32 rounded-full bg-[var(--bg-subtle)] mx-auto" />
            <div className="h-14 w-40 rounded-full bg-[var(--accent-soft)] mx-auto" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 w-full rounded-2xl bg-[var(--bg-subtle)]" />
              ))}
            </div>
          </div>
        )}

        {variant === 'practice' && (
          <>
            <div className="h-11 w-full max-w-xs rounded-full bg-[var(--bg-subtle)]" />
            <div className="surface-card rounded-3xl p-5 space-y-4">
              <div className="h-12 w-3/4 rounded-xl bg-[var(--bg-subtle)] ml-auto" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-10 w-24 rounded-full bg-[var(--accent-soft)]" />
                ))}
              </div>
              <div className="h-24 w-full rounded-2xl bg-[var(--bg-subtle)]" />
            </div>
          </>
        )}

        {variant === 'settings' && (
          <div className="max-w-2xl space-y-4">
            <div className="surface-card rounded-3xl p-5 space-y-4">
              <div className="h-5 w-36 rounded-lg bg-[var(--bg-subtle)]" />
              <div className="h-11 w-full rounded-xl bg-[var(--bg-subtle)]" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-11 rounded-xl bg-[var(--bg-subtle)]" />
                <div className="h-11 rounded-xl bg-[var(--bg-subtle)]" />
              </div>
            </div>
          </div>
        )}

        {variant === 'learn' && (
          <div className="max-w-2xl mx-auto surface-card rounded-3xl p-5 space-y-4">
            <div className="h-8 w-44 rounded-full bg-[var(--bg-subtle)]" />
            <div className="h-16 w-4/5 rounded-2xl bg-[var(--bg-subtle)] ml-auto" />
            <div className="h-10 w-36 rounded-full bg-[var(--accent-soft)]" />
            <div className="h-20 w-full rounded-2xl bg-[var(--bg-subtle)]" />
          </div>
        )}
      </div>
    </div>
  );
}
