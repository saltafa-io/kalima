'use client';

import React, { useEffect, useState, useCallback } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, Mic } from 'lucide-react';

interface AuthClientProps {
  initialError?: string | null;
}

export default function AuthClient({ initialError = null }: AuthClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsSigningIn(true);
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
      const redirectTo = siteUrl
        ? `${siteUrl}/auth/callback`
        : `${window.location.origin}/auth/callback`;

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });

      if (oauthError) {
        setError(oauthError.message || 'Unable to start Google sign-in.');
        setIsSigningIn(false);
      }
    } catch (err) {
      console.error('Google sign-in error:', err);
      setError('An unexpected error occurred while starting sign-in. Please try again.');
      setIsSigningIn(false);
    }
  };

  const handleAuthStateChange = useCallback(
    async (event: AuthChangeEvent, session: Session | null) => {
      try {
        if (session) {
          setError(null);
          router.push('/dashboard');
        } else if (event === 'SIGNED_OUT') {
          setError(null);
        }
      } catch (err) {
        console.error('Auth state change error:', err);
        setError('An unexpected error occurred during sign-in. Please try again.');
      }
    },
    [router]
  );

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(handleAuthStateChange);
    return () => subscription.unsubscribe();
  }, [handleAuthStateChange, supabase.auth]);

  return (
    <div
      className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center relative overflow-hidden p-4 sm:p-6"
      style={{ background: 'var(--hero-surface)' }}
    >
      <div
        className="pointer-events-none select-none absolute top-14 left-6 text-6xl font-arabic opacity-[0.06] text-[var(--ink-primary)]"
        aria-hidden="true"
      >
        حياك الله
      </div>
      <div
        className="pointer-events-none select-none absolute bottom-14 right-6 text-6xl font-arabic opacity-[0.06] text-[var(--ink-primary)]"
        aria-hidden="true"
      >
        أهلاً وسهلاً
      </div>

      <div className="max-w-md w-full surface-card rounded-3xl p-7 sm:p-9 relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-block text-xs font-semibold uppercase tracking-wide text-[var(--accent-primary)] bg-[var(--accent-soft)] border border-[var(--accent-border)] px-3 py-1 rounded-full">
            GCC &amp; Omani Early Beta
          </span>
          <p
            className="text-xl font-bold text-[var(--accent-primary)] font-arabic"
            dir="rtl"
          >
            كليمة
          </p>
          <h1 className="text-3xl font-bold text-[var(--ink-primary)]">
            Sign in to Kalima
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Sign in with Google to save your Gulf and Omani Arabic lessons, voice practice chats, and local-timezone streaks.
          </p>
        </div>

        <ul className="space-y-2.5 text-sm text-[var(--ink-secondary)] bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl p-4">
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            <span>5 structured GCC, Omani &amp; workplace starter tracks</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            <span>Up to 15 free daily AI voice &amp; chat tutor turns</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            <span>Zero fees or card required during beta</span>
          </li>
        </ul>

        {error && (
          <div
            role="alert"
            className="p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-2xl text-[var(--danger-ink)] text-left"
          >
            <p className="font-semibold text-sm">Authentication Error</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          className="w-full min-h-[48px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 text-[var(--accent-primary-ink)] px-6 py-3 rounded-full font-semibold transition-colors flex items-center justify-center gap-3 cursor-pointer touch-manipulation"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>Connecting to Google…</span>
            </>
          ) : (
            <>
              <span className="bg-white rounded-full p-1 inline-flex items-center justify-center">
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
              </span>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className="pt-1 flex items-center justify-between text-xs text-[var(--ink-muted)] border-t border-[var(--border-default)]">
          <Link
            href="/demo"
            className="inline-flex items-center gap-1.5 min-h-[40px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            Try Voice Demo first
          </Link>
          <Link href="/" className="inline-flex items-center min-h-[40px] px-2 hover:text-[var(--ink-primary)] transition-colors">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
