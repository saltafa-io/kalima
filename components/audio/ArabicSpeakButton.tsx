'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';

interface ArabicSpeakButtonProps {
  text: string;
  audioUrl?: string | null;
  lang?: string;
  label?: string;
  className?: string;
  disableServerFallback?: boolean;
}

export default function ArabicSpeakButton({
  text,
  audioUrl = null,
  lang = 'ar-AE',
  label = 'Listen',
  className = '',
  disableServerFallback = false,
}: ArabicSpeakButtonProps) {
  const currentKey = `${audioUrl || ''}::${text}`;
  const [playbackState, setPlaybackState] = useState<{
    key: string;
    status: 'idle' | 'loading' | 'playing';
  }>({ key: currentKey, status: 'idle' });
  const [noticeState, setNoticeState] = useState<{ key: string; message: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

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
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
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

  const playAudioUrl = async (url: string): Promise<boolean> => {
    try {
      setPlaybackState({ key: currentKey, status: 'loading' });
      const audio = new Audio(url);
      audioRef.current = audio;

      return await new Promise<boolean>((resolve) => {
        audio.onended = () => {
          stopPlayback();
        };
        audio.onerror = () => {
          stopMediaPlayback();
          resolve(false);
        };
        audio.onplaying = () => {
          setPlaybackState({ key: currentKey, status: 'playing' });
          resolve(true);
        };
        audio
          .play()
          .then(() => {
            setPlaybackState({ key: currentKey, status: 'playing' });
            resolve(true);
          })
          .catch(() => {
            stopMediaPlayback();
            resolve(false);
          });
      });
    } catch {
      stopMediaPlayback();
      return false;
    }
  };

  const playServerTts = async (): Promise<boolean> => {
    if (disableServerFallback) {
      return false;
    }
    setPlaybackState({ key: currentKey, status: 'loading' });
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        return false;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopPlayback();
      audio.onerror = () => {
        stopPlayback();
        setNoticeState({ key: currentKey, message: 'Audio playback failed.' });
      };

      setPlaybackState({ key: currentKey, status: 'playing' });
      await audio.play();
      return true;
    } catch {
      stopPlayback();
      return false;
    }
  };

  const playBrowserSpeech = (trimmed: string): Promise<boolean> => {
    const hasBrowserTts =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    if (!hasBrowserTts) {
      return Promise.resolve(false);
    }

    const voices = window.speechSynthesis.getVoices();
    const exactVoice = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    const gulfFallbackVoice = voices.find((v) => v.lang.toLowerCase() === 'ar-ae');
    const anyArabicVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

    if (!exactVoice && !gulfFallbackVoice && !anyArabicVoice && voices.length > 0) {
      return Promise.resolve(false);
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = exactVoice?.lang || lang;
      utterance.rate = 0.9;
      if (exactVoice || gulfFallbackVoice || anyArabicVoice) {
        utterance.voice = exactVoice || gulfFallbackVoice || anyArabicVoice || null;
      }

      utterance.onend = () => setPlaybackState({ key: currentKey, status: 'idle' });
      utterance.onerror = async () => {
        const ok = await playServerTts();
        if (!ok) {
          setPlaybackState({ key: currentKey, status: 'idle' });
          setNoticeState({
            key: currentKey,
            message: 'Arabic voice unavailable in this browser.',
          });
        }
      };

      setPlaybackState({ key: currentKey, status: 'playing' });
      window.speechSynthesis.speak(utterance);
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  };

  const handleToggle = async () => {
    setNoticeState(null);
    if (status !== 'idle') {
      stopPlayback();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed && !audioUrl) return;

    if (audioUrl) {
      const cachedOk = await playAudioUrl(audioUrl);
      if (cachedOk) return;
    }

    if (trimmed) {
      const browserOk = await playBrowserSpeech(trimmed);
      if (browserOk) return;

      const serverOk = await playServerTts();
      if (serverOk) return;
    }

    setPlaybackState({ key: currentKey, status: 'idle' });
    setNoticeState({
      key: currentKey,
      message: disableServerFallback
        ? 'Arabic browser voice unavailable on this device.'
        : 'Arabic voice unavailable on this browser.',
    });
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={status === 'playing' ? `Stop ${label}` : label}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors min-h-[32px] touch-manipulation ${
          status === 'playing'
            ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)] border-[var(--danger-border)]'
            : 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-border)] hover:bg-[var(--bg-subtle)]'
        } ${className}`}
      >
        {status === 'loading' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        ) : status === 'playing' ? (
          <Square className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span>{status === 'playing' ? 'Stop' : status === 'loading' ? 'Loading…' : label}</span>
      </button>
      {notice && (
        <span className="text-xs text-[var(--warning-ink)]" aria-live="polite">
          {notice}
        </span>
      )}
    </span>
  );
}
