'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RouteError({ error, reset }: RouteErrorProps) {
  useEffect(() => {
    console.error('Kalima route error:', error);
  }, [error]);

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4 pb-24 md:pb-12">
      <div className="max-w-md w-full surface-card rounded-3xl p-7 sm:p-9 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--danger-soft)] text-[var(--danger-ink)] border border-[var(--danger-border)] flex items-center justify-center">
          <AlertCircle className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            Something went sideways
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Your saved progress is safe. Try reloading this view or head back home.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold text-sm transition-colors touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>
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
