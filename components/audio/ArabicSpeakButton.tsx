'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';

interface ArabicSpeakButtonProps {
  text: string;
  audioUrl?: string | null;
  presetId?: string | null;
  voice?: string | null;
  lang?: string;
  label?: string;
  className?: string;
  disableServerFallback?: boolean;
  showSlowToggle?: boolean;
}

type PlaybackMode = 'normal' | 'slow';

function applyPitchPreservingRate(audio: HTMLAudioElement, rate: number) {
  audio.playbackRate = rate;
  const media = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in media) media.preservesPitch = true;
  if ('mozPreservesPitch' in media) media.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in media) media.webkitPreservesPitch = true;
}

export default function ArabicSpeakButton({
  text,
  audioUrl = null,
  presetId = null,
  voice = null,
  lang = 'ar-AE',
  label = 'Listen',
  className = '',
  disableServerFallback = false,
  showSlowToggle = false,
}: ArabicSpeakButtonProps) {
  const currentKey = `${audioUrl || ''}::${presetId || ''}::${voice || ''}::${text}`;
  const [playbackState, setPlaybackState] = useState<{
    key: string;
    status: 'idle' | 'loading' | 'playing';
    mode: PlaybackMode;
  }>({ key: currentKey, status: 'idle', mode: 'normal' });
  const [noticeState, setNoticeState] = useState<{ key: string; message: string } | null>(null);
  const audioCacheRef = useRef<{ url: string; element: HTMLAudioElement } | null>(null);
  const fallbackAttemptedRef = useRef<Set<string>>(new Set());

  const status = playbackState.key === currentKey ? playbackState.status : 'idle';
  const activeMode = playbackState.key === currentKey ? playbackState.mode : 'normal';
  const notice = noticeState?.key === currentKey ? noticeState.message : null;

  const stopMediaPlayback = useCallback((dispose: boolean = false) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors on unsupported browsers
      }
    }
    const cached = audioCacheRef.current;
    if (cached) {
      cached.element.onended = null;
      cached.element.onerror = null;
      cached.element.onplaying = null;
      cached.element.pause();
      try {
        cached.element.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
      if (dispose) {
        audioCacheRef.current = null;
      }
    }
  }, []);

  const stopPlayback = useCallback(() => {
    stopMediaPlayback(false);
    setPlaybackState({ key: currentKey, status: 'idle', mode: 'normal' });
  }, [currentKey, stopMediaPlayback]);

  // Preload CDN-cached audio only (never prefetch live /api/tts endpoints to save quota)
  useEffect(() => {
    const isMockMode = process.env.NEXT_PUBLIC_AI_MODE === 'mock';
    if (!audioUrl || isMockMode || typeof Audio === 'undefined') {
      return;
    }

    if (!audioCacheRef.current || audioCacheRef.current.url !== audioUrl) {
      const preloaded = new Audio(audioUrl);
      preloaded.preload = 'auto';
      audioCacheRef.current = { url: audioUrl, element: preloaded };
    }
  }, [audioUrl]);

  useEffect(() => {
    fallbackAttemptedRef.current.clear();
    return () => {
      stopMediaPlayback(true);
    };
  }, [currentKey, stopMediaPlayback]);

  const playBrowserSpeech = useCallback(
    (trimmed: string, mode: PlaybackMode): boolean => {
      const hasBrowserTts =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined';

      if (!hasBrowserTts || !trimmed) {
        return false;
      }

      const voices = window.speechSynthesis.getVoices();
      const exactVoice = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
      const gulfFallbackVoice = voices.find((v) => v.lang.toLowerCase() === 'ar-ae');
      const anyArabicVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

      if (!exactVoice && !gulfFallbackVoice && !anyArabicVoice && voices.length > 0) {
        return false;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(trimmed);
        utterance.lang = exactVoice?.lang || lang;
        utterance.rate = mode === 'slow' ? 0.62 : 0.88;
        if (exactVoice || gulfFallbackVoice || anyArabicVoice) {
          utterance.voice = exactVoice || gulfFallbackVoice || anyArabicVoice || null;
        }

        utterance.onend = () => setPlaybackState({ key: currentKey, status: 'idle', mode: 'normal' });
        utterance.onerror = () => {
          setPlaybackState({ key: currentKey, status: 'idle', mode: 'normal' });
          setNoticeState({
            key: currentKey,
            message: 'Arabic voice unavailable in this browser.',
          });
        };

        setPlaybackState({ key: currentKey, status: 'playing', mode });
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        return false;
      }
    },
    [currentKey, lang]
  );

  const playDirectUrl = useCallback(
    (targetUrl: string, trimmed: string, mode: PlaybackMode, fallbackUrl: string | null) => {
      const targetRate = mode === 'slow' ? 0.75 : 1.0;

      // Start/reuse HTMLAudioElement synchronously inside the tap gesture for iOS Safari
      stopMediaPlayback(false);
      setPlaybackState({ key: currentKey, status: 'loading', mode });

      const reusable =
        audioCacheRef.current && audioCacheRef.current.url === targetUrl
          ? audioCacheRef.current.element
          : null;
      const audio = reusable || new Audio(targetUrl);
      if (!reusable) {
        audio.preload = 'auto';
        audioCacheRef.current = { url: targetUrl, element: audio };
      }

      applyPitchPreservingRate(audio, targetRate);
      try {
        audio.currentTime = 0;
      } catch {
        // Safe before metadata loads
      }

      let settled = false;
      const handleFailure = () => {
        if (settled) return;
        settled = true;

        if (fallbackUrl && !fallbackAttemptedRef.current.has(fallbackUrl)) {
          fallbackAttemptedRef.current.add(fallbackUrl);
          stopMediaPlayback(true);
          playDirectUrl(fallbackUrl, trimmed, mode, null);
          return;
        }

        stopMediaPlayback(true);
        const browserOk = playBrowserSpeech(trimmed, mode);
        if (!browserOk) {
          setPlaybackState({ key: currentKey, status: 'idle', mode: 'normal' });
          setNoticeState({
            key: currentKey,
            message: 'Audio playback unavailable right now.',
          });
        }
      };

      audio.onplaying = () => {
        settled = true;
        applyPitchPreservingRate(audio, targetRate);
        setPlaybackState({ key: currentKey, status: 'playing', mode });
      };
      audio.onended = () => {
        settled = true;
        stopPlayback();
      };
      audio.onerror = handleFailure;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(handleFailure);
      }
    },
    [currentKey, playBrowserSpeech, stopMediaPlayback, stopPlayback]
  );

  const handleToggle = (mode: PlaybackMode) => {
    setNoticeState(null);
    if (status !== 'idle' && activeMode === mode) {
      stopPlayback();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed && !audioUrl && !presetId) return;

    const isMockMode = process.env.NEXT_PUBLIC_AI_MODE === 'mock';
    let primaryUrl: string | null = null;
    let secondaryUrl: string | null = null;

    const voiceQuery = voice ? `&voice=${encodeURIComponent(voice)}` : '';
    if (!isMockMode) {
      if (audioUrl) {
        primaryUrl = audioUrl;
        if (presetId) {
          secondaryUrl = `/api/tts/preset?id=${encodeURIComponent(presetId)}`;
        } else if (!disableServerFallback && trimmed) {
          secondaryUrl = `/api/tts?text=${encodeURIComponent(trimmed)}&lang=${encodeURIComponent(lang)}${voiceQuery}`;
        }
      } else if (presetId) {
        primaryUrl = `/api/tts/preset?id=${encodeURIComponent(presetId)}`;
      } else if (!disableServerFallback && trimmed) {
        primaryUrl = `/api/tts?text=${encodeURIComponent(trimmed)}&lang=${encodeURIComponent(lang)}${voiceQuery}`;
      }
    }

    if (primaryUrl) {
      try {
        playDirectUrl(primaryUrl, trimmed, mode, secondaryUrl);
        return;
      } catch {
        stopMediaPlayback(true);
      }
    }

    const browserOk = playBrowserSpeech(trimmed, mode);
    if (!browserOk) {
      setPlaybackState({ key: currentKey, status: 'idle', mode: 'normal' });
      setNoticeState({
        key: currentKey,
        message: 'Arabic voice unavailable on this device.',
      });
    }
  };

  const isNormalActive = status !== 'idle' && activeMode === 'normal';
  const isSlowActive = status !== 'idle' && activeMode === 'slow';

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => handleToggle('normal')}
        aria-label={isNormalActive && status === 'playing' ? `Stop ${label}` : label}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition-colors min-h-[42px] touch-manipulation ${
          isNormalActive && status === 'playing'
            ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)] border-[var(--danger-border)]'
            : 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-border)] hover:bg-[var(--bg-subtle)]'
        } ${className}`}
      >
        {isNormalActive && status === 'loading' ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : isNormalActive && status === 'playing' ? (
          <Square className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Volume2 className="w-4 h-4" aria-hidden="true" />
        )}
        <span>
          {isNormalActive && status === 'playing'
            ? 'Stop'
            : isNormalActive && status === 'loading'
              ? 'Loading…'
              : label}
        </span>
      </button>

      {showSlowToggle && (
        <button
          type="button"
          onClick={() => handleToggle('slow')}
          aria-label={isSlowActive && status === 'playing' ? 'Stop slow playback' : 'Play slowly at 0.75 speed'}
          title="Play slowly (0.75×)"
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-semibold border transition-colors min-h-[42px] touch-manipulation tabular-nums ${
            isSlowActive && status === 'playing'
              ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)] border-[var(--danger-border)]'
              : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-border)]'
          }`}
        >
          {isSlowActive && status === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : isSlowActive && status === 'playing' ? (
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
          ) : null}
          <span>{isSlowActive && status === 'playing' ? 'Stop' : '0.75×'}</span>
        </button>
      )}

      {notice && (
        <span className="text-sm text-[var(--warning-ink)]" aria-live="polite">
          {notice}
        </span>
      )}
    </span>
  );
}
