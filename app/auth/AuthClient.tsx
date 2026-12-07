'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Auth } from '@supabase/auth-ui-react';
import { ThemeSupa } from '@supabase/auth-ui-shared';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

interface AuthClientProps {
  initialError?: string | null;
}

export default function AuthClient({ initialError = null }: AuthClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [supabase] = useState(() => createClient());
  const [redirectUrl, setRedirectUrl] = useState<string | undefined>(
    process.env.NEXT_PUBLIC_SITE_URL
      ? `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`
      : undefined
  );

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SITE_URL) {
      setRedirectUrl(`${window.location.origin}/auth/callback`);
    }
  }, []);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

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
          Sign in with Google to start learning Arabic with AI-powered voice feedback.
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

        <Auth
          supabaseClient={supabase}
          appearance={{
            theme: ThemeSupa,
            style: {
              button: {
                background: 'linear-gradient(to right, #f97316, #ef4444)',
                color: '#ffffff',
                padding: '12px 24px',
                borderRadius: '9999px',
                fontWeight: '600',
                transition: 'all 0.3s ease',
              },
              container: {
                maxWidth: '100%',
              },
            },
          }}
          providers={['google']}
          onlyThirdPartyProviders
          redirectTo={redirectUrl}
        />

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
