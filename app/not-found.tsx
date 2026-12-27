import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4 pb-24 md:pb-12">
      <div className="max-w-md w-full surface-card rounded-3xl p-7 sm:p-9 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center">
          <Compass className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] tabular-nums">
            404 · Page Not Found
          </p>
          <p
            className="font-arabic text-2xl font-bold text-[var(--accent-primary)]"
            dir="rtl"
          >
            مَا لَقِينَا الصَّفْحَة
          </p>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            The link may have moved or expired. Jump straight back into your daily Arabic practice.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold text-sm transition-colors touch-manipulation"
          >
            <span>Go to Dashboard</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-full bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold text-sm transition-colors touch-manipulation"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
