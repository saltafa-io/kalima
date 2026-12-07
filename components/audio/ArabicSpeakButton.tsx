'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Loader2 } from 'lucide-react';

interface ArabicSpeakButtonProps {
  text: string;
  lang?: string;
  label?: string;
  className?: string;
  disableServerFallback?: boolean;
}

export default function ArabicSpeakButton({
  text,
  lang = 'ar-SA',
  label = 'Listen',
  className = '',
  disableServerFallback = false,
}: ArabicSpeakButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const stopPlayback = () => {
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
    setStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  const playServerTts = async (): Promise<boolean> => {
    if (disableServerFallback) {
      return false;
    }
    setStatus('loading');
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
        setNotice('Audio playback failed.');
      };

      setStatus('playing');
      await audio.play();
      return true;
    } catch {
      stopPlayback();
      return false;
    }
  };

  const handleToggle = async () => {
    setNotice(null);
    if (status !== 'idle') {
      stopPlayback();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    const hasBrowserTts =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    if (hasBrowserTts) {
      const voices = window.speechSynthesis.getVoices();
      const exactVoice = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
      const anyArabicVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

      // Use browser synthesis if an Arabic voice is available, or if voice list hasn't populated yet
      if (exactVoice || anyArabicVoice || voices.length === 0) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(trimmed);
          utterance.lang = lang;
          utterance.rate = 0.9;
          if (exactVoice || anyArabicVoice) {
            utterance.voice = exactVoice || anyArabicVoice || null;
          }

          utterance.onend = () => setStatus('idle');
          utterance.onerror = async () => {
            const ok = await playServerTts();
            if (!ok) {
              setStatus('idle');
              setNotice('Arabic voice unavailable in this browser.');
            }
          };

          setStatus('playing');
          window.speechSynthesis.speak(utterance);
          return;
        } catch {
          // Fall through to server TTS
        }
      }
    }

    const serverOk = await playServerTts();
    if (!serverOk) {
      setStatus('idle');
      setNotice(
        disableServerFallback
          ? 'Arabic browser voice unavailable on this device.'
          : 'Arabic voice unavailable (browser lacks Arabic TTS and OpenAI TTS is inactive).'
      );
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={status === 'playing' ? `Stop ${label}` : label}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
          status === 'playing'
            ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
            : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
        } ${className}`}
      >
        {status === 'loading' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : status === 'playing' ? (
          <Square className="w-3.5 h-3.5" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
        <span>{status === 'playing' ? 'Stop' : status === 'loading' ? 'Loading...' : label}</span>
      </button>
      {notice && <span className="text-xs text-amber-700">{notice}</span>}
    </span>
  );
}
