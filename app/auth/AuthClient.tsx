'use client';

import React, { useEffect, useState, useCallback } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';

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
    <main className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 flex items-center justify-center relative overflow-hidden p-4">
      <div className="absolute top-20 left-10 text-white/10 text-6xl font-arabic animate-bounce">
        تسجيل الدخول
      </div>
      <div className="absolute top-60 right-10 text-white/10 text-6xl font-arabic animate-bounce delay-1000">
        مرحبا
      </div>
      <div className="absolute bottom-20 left-20 text-white/10 text-6xl font-arabic animate-bounce delay-2000">
        ابدأ
      </div>

      <div className="max-w-md w-full bg-white/95 backdrop-blur-md rounded-lg shadow-xl p-8 text-center relative z-10">
        <h1 className="text-4xl font-bold text-gray-800 mb-4 font-arabic">كليمة - تسجيل الدخول</h1>
        <p className="text-gray-600 mb-6">
          Sign in with Google to start practicing spoken Gulf and Omani Arabic.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800 text-left"
          >
            <p className="font-semibold text-sm">Authentication Error</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          className="w-full min-h-12 bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 disabled:opacity-60 text-white px-6 py-3 rounded-full font-semibold shadow-md transition-colors flex items-center justify-center gap-3 cursor-pointer"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Connecting to Google...</span>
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

        <button
          onClick={() => router.push('/')}
          className="mt-6 flex items-center justify-center text-blue-600 hover:text-blue-800 mx-auto"
          aria-label="Back to Home"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          Back to Home
        </button>
      </div>
    </main>
  );
}
