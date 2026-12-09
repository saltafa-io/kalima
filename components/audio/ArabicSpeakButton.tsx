'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';

interface ArabicSpeakButtonProps {
  text: string;
  audioUrl?: string | null;
  presetId?: string | null;
  lang?: string;
  label?: string;
  className?: string;
  disableServerFallback?: boolean;
}

export default function ArabicSpeakButton({
  text,
  audioUrl = null,
  presetId = null,
  lang = 'ar-AE',
  label = 'Listen',
  className = '',
  disableServerFallback = false,
}: ArabicSpeakButtonProps) {
  const currentKey = `${audioUrl || ''}::${presetId || ''}::${text}`;
  const [playbackState, setPlaybackState] = useState<{
    key: string;
    status: 'idle' | 'loading' | 'playing';
  }>({ key: currentKey, status: 'idle' });
  const [noticeState, setNoticeState] = useState<{ key: string; message: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const status = playbackState.key === currentKey ? playbackState.status : 'idle';
  const notice = noticeState?.key === currentKey ? noticeState.message : null;

  const stopMediaPlayback = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors on unsupported browsers
      }
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.onplaying = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    stopMediaPlayback();
    setPlaybackState({ key: currentKey, status: 'idle' });
  }, [currentKey, stopMediaPlayback]);

  useEffect(() => {
    return () => {
      stopMediaPlayback();
    };
  }, [currentKey, stopMediaPlayback]);

  const playBrowserSpeech = useCallback(
    (trimmed: string): boolean => {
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
        utterance.rate = 0.88;
        if (exactVoice || gulfFallbackVoice || anyArabicVoice) {
          utterance.voice = exactVoice || gulfFallbackVoice || anyArabicVoice || null;
        }

        utterance.onend = () => setPlaybackState({ key: currentKey, status: 'idle' });
        utterance.onerror = () => {
          setPlaybackState({ key: currentKey, status: 'idle' });
          setNoticeState({
            key: currentKey,
            message: 'Arabic voice unavailable in this browser.',
          });
        };

        setPlaybackState({ key: currentKey, status: 'playing' });
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        return false;
      }
    },
    [currentKey, lang]
  );

  const handleToggle = () => {
    setNoticeState(null);
    if (status !== 'idle') {
      stopPlayback();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed && !audioUrl && !presetId) return;

    const isMockMode = process.env.NEXT_PUBLIC_AI_MODE === 'mock';
    let directAudioUrl: string | null = null;

    if (audioUrl) {
      directAudioUrl = audioUrl;
    } else if (!isMockMode) {
      if (presetId) {
        directAudioUrl = `/api/tts/preset?id=${encodeURIComponent(presetId)}`;
      } else if (!disableServerFallback && trimmed) {
        directAudioUrl = `/api/tts?text=${encodeURIComponent(trimmed)}&lang=${encodeURIComponent(lang)}`;
      }
    }

    if (directAudioUrl) {
      // Start HTMLAudioElement playback synchronously within click gesture for iOS Safari
      try {
        stopMediaPlayback();
        setPlaybackState({ key: currentKey, status: 'loading' });

        const audio = new Audio(directAudioUrl);
        audio.preload = 'auto';
        audioRef.current = audio;

        let settled = false;
        const fallbackToBrowser = () => {
          if (settled) return;
          settled = true;
          stopMediaPlayback();
          const browserOk = playBrowserSpeech(trimmed);
          if (!browserOk) {
            setPlaybackState({ key: currentKey, status: 'idle' });
            setNoticeState({
              key: currentKey,
              message: 'Audio playback unavailable right now.',
            });
          }
        };

        audio.onplaying = () => {
          settled = true;
          setPlaybackState({ key: currentKey, status: 'playing' });
        };
        audio.onended = () => {
          settled = true;
          stopPlayback();
        };
        audio.onerror = fallbackToBrowser;

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(fallbackToBrowser);
        }
        return;
      } catch {
        stopMediaPlayback();
      }
    }

    const browserOk = playBrowserSpeech(trimmed);
    if (!browserOk) {
      setPlaybackState({ key: currentKey, status: 'idle' });
      setNoticeState({
        key: currentKey,
        message: 'Arabic voice unavailable on this device.',
      });
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={status === 'playing' ? `Stop ${label}` : label}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition-colors min-h-[42px] touch-manipulation ${
          status === 'playing'
            ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)] border-[var(--danger-border)]'
            : 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-border)] hover:bg-[var(--bg-subtle)]'
        } ${className}`}
      >
        {status === 'loading' ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : status === 'playing' ? (
          <Square className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Volume2 className="w-4 h-4" aria-hidden="true" />
        )}
        <span>{status === 'playing' ? 'Stop' : status === 'loading' ? 'Loading…' : label}</span>
      </button>
      {notice && (
        <span className="text-sm text-[var(--warning-ink)]" aria-live="polite">
          {notice}
        </span>
      )}
    </span>
  );
}
