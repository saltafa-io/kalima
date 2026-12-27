'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js silently in real/production modes while staying disabled in
 * NEXT_PUBLIC_AI_MODE=mock so Playwright E2E tests stay deterministic.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_AI_MODE === 'mock') return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
  }, []);

  return null;
}
