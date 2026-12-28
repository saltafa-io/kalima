'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  cacheAudioManifest,
  clearAudioCache,
  computeOfflineProgressPct,
  getCachedAudioCount,
  isOfflineAudioSupported,
} from '@/lib/pwa/offlineAudio';
import { CheckCircle2, Download, Loader2, Smartphone, Trash2 } from 'lucide-react';
import { trackEvent } from '@/lib/analytics/trackEvent';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface OfflineAudioCardProps {
  compact?: boolean;
}

export default function OfflineAudioCard({ compact = false }: OfflineAudioCardProps) {
  const [supported, setSupported] = useState(false);
  const [manifestUrls, setManifestUrls] = useState<string[] | null>(null);
  const [cachedCount, setCachedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true);
  const [isIosSafari, setIsIosSafari] = useState(false);

  const loadManifest = useCallback(async (): Promise<string[]> => {
    if (manifestUrls) return manifestUrls;
    const res = await fetch('/api/audio/manifest', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error('Sign in to download offline lesson audio.');
    }
    const data = (await res.json()) as { urls?: string[] };
    const urls = Array.isArray(data.urls) ? data.urls : [];
    setManifestUrls(urls);
    setTotalCount(urls.length);
    return urls;
  }, [manifestUrls]);

  useEffect(() => {
    const canCache = isOfflineAudioSupported();
    setSupported(canCache);

    if (typeof window !== 'undefined') {
      const standalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(standalone);

      const ua = window.navigator.userAgent || '';
      const ios = /iphone|ipad|ipod/i.test(ua);
      const safari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
      setIsIosSafari(ios && safari);

      const handleInstall = (event: Event) => {
        event.preventDefault();
        setInstallPrompt(event as BeforeInstallPromptEvent);
      };
      window.addEventListener('beforeinstallprompt', handleInstall);
      window.addEventListener('appinstalled', () => {
        setInstallPrompt(null);
        setIsStandalone(true);
      });

      if (canCache) {
        fetch('/api/audio/manifest', { cache: 'no-store' })
          .then((res) => (res.ok ? res.json() : null))
          .then(async (data: { urls?: string[] } | null) => {
            if (!data?.urls?.length) return;
            setManifestUrls(data.urls);
            setTotalCount(data.urls.length);
            const count = await getCachedAudioCount(data.urls);
            setCachedCount(count);
            setProgressPct(computeOfflineProgressPct(count, data.urls.length));
          })
          .catch(() => undefined);
      }

      return () => {
        window.removeEventListener('beforeinstallprompt', handleInstall);
      };
    }
  }, []);

  const handleDownload = async () => {
    if (!supported || downloading) return;
    setDownloading(true);
    setStatusNote(null);
    try {
      const urls = await loadManifest();
      if (urls.length === 0) {
        setStatusNote('No pre-cached audio clips are available in this environment.');
        return;
      }
      const summary = await cacheAudioManifest(urls, {
        concurrency: 4,
        onProgress: (progress) => {
          setTotalCount(progress.total);
          setCachedCount(progress.cached);
          setProgressPct(computeOfflineProgressPct(progress.completed, progress.total));
        },
      });
      if (summary.failed > 0) {
        setStatusNote(
          `Saved ${summary.cached} of ${summary.total} clips (${summary.failed} could not be fetched).`
        );
      } else {
        setStatusNote(`All ${summary.cached} Arabic clips are ready offline.`);
        trackEvent('offline_audio_cached', { cached: summary.cached, total: summary.total });
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Could not download audio right now.');
    } finally {
      setDownloading(false);
    }
  };

  const handleClear = async () => {
    await clearAudioCache();
    setCachedCount(0);
    setProgressPct(0);
    setStatusNote('Cleared offline audio cache.');
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPrompt(null);
      setIsStandalone(true);
    }
  };

  const allCached = totalCount > 0 && cachedCount >= totalCount;

  if (!supported && isStandalone) {
    return null;
  }

  return (
    <section
      className={`surface-card rounded-3xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} space-y-3`}
      aria-label="Offline audio and app install"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            {allCached ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--success-ink)] shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            )}
            <h2 className="text-sm sm:text-base font-bold text-[var(--ink-primary)]">
              Offline Audio Cache
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)] tabular-nums">
            {supported
              ? totalCount > 0
                ? `${cachedCount} / ${totalCount} clips saved on this device`
                : 'Save all GCC & Omani audio clips for instant playback.'
              : 'Offline caching requires a modern browser over HTTPS.'}
          </p>
        </div>

        {supported && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-full text-xs sm:text-sm font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 text-[var(--accent-primary-ink)] transition-colors touch-manipulation"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {downloading
                  ? `Saving ${progressPct}%`
                  : allCached
                    ? 'Update Audio'
                    : 'Download Offline'}
              </span>
            </button>

            {cachedCount > 0 && !downloading && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear offline audio cache"
                className="inline-flex items-center justify-center p-2 min-h-[40px] min-w-[40px] rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-muted)] hover:text-[var(--danger-ink)] transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {(downloading || cachedCount > 0) && totalCount > 0 && (
        <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2 overflow-hidden">
          <div
            className="h-2 rounded-full transition-[width] duration-200"
            style={{
              width: `${computeOfflineProgressPct(cachedCount, totalCount)}%`,
              backgroundColor: allCached ? 'var(--success-ink)' : 'var(--accent-primary)',
            }}
          />
        </div>
      )}

      {statusNote && (
        <p className="text-xs text-[var(--ink-secondary)]" aria-live="polite">
          {statusNote}
        </p>
      )}

      {!isStandalone && (installPrompt || isIosSafari) && (
        <div className="pt-2 border-t border-[var(--border-default)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" aria-hidden="true" />
            {installPrompt
              ? 'Install Kalima on your home screen for full-screen practice.'
              : 'Tip: On iPhone Safari, tap Share → Add to Home Screen.'}
          </span>
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]"
            >
              Install App
            </button>
          )}
        </div>
      )}
    </section>
  );
}
