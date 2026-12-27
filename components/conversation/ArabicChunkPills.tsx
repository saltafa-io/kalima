'use client';

import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { playArabicImmediate } from '@/components/audio/ArabicSpeakButton';
import type { ArabicChunk } from '@/types/agent';

interface ArabicChunkPillsProps {
  chunks: ArabicChunk[];
  lang: string;
  centered?: boolean;
  ariaLabel?: string;
}

/**
 * Interactive literal word/chunk pills. Uses instant free browser SpeechSynthesis
 * so learners can tap any individual chunk without burning Groq Orpheus TTS quota.
 */
export default function ArabicChunkPills({
  chunks,
  lang,
  centered = false,
  ariaLabel = 'Phrase breakdown',
}: ArabicChunkPillsProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!chunks || chunks.length === 0) return null;

  const handleTap = (chunk: ArabicChunk, idx: number) => {
    setActiveIndex(idx);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    } catch {
      // Progressive enhancement only
    }
    playArabicImmediate(chunk.arabic, {
      lang,
      disableServerFallback: true,
      onEnded: () => {
        setActiveIndex((prev) => (prev === idx ? null : prev));
      },
    });
  };

  return (
    <div
      className={`flex flex-wrap gap-1.5 pt-0.5 ${centered ? 'justify-center' : ''}`}
      aria-label={ariaLabel}
    >
      {chunks.map((chunk, idx) => {
        const isActive = activeIndex === idx;
        return (
          <button
            key={idx}
            type="button"
            onClick={() => handleTap(chunk, idx)}
            aria-label={`Hear ${chunk.arabic} meaning ${chunk.meaning}`}
            title="Tap to hear this chunk"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-full border text-xs transition-colors touch-manipulation ${
              isActive
                ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--ink-primary)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-default)] hover:border-[var(--accent-border)] text-[var(--ink-secondary)]'
            }`}
          >
            <Volume2
              className={`w-3 h-3 shrink-0 ${
                isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--ink-muted)]'
              }`}
              aria-hidden="true"
            />
            <span
              className="font-arabic text-sm font-semibold text-[var(--ink-primary)]"
              dir="rtl"
            >
              {chunk.arabic}
            </span>
            <span className="text-[var(--ink-muted)]">=</span>
            <span className="font-medium">{chunk.meaning}</span>
          </button>
        );
      })}
    </div>
  );
}
