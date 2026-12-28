'use client';

import React, { useState } from 'react';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import { trackEvent } from '@/lib/analytics/trackEvent';
import type { LessonItem } from '@/types/curriculum';
import { ArrowLeft, ArrowRight, MessageCircle, RotateCw } from 'lucide-react';

interface LessonFlashcardsProps {
  items: LessonItem[];
  currentIndex: number;
  showHarakat: boolean;
  speechLang: string;
  onIndexChange: (nextIndex: number) => void;
  onPracticeWithAI: (index: number) => void;
}

export default function LessonFlashcards({
  items,
  currentIndex,
  showHarakat,
  speechLang,
  onIndexChange,
  onPracticeWithAI,
}: LessonFlashcardsProps) {
  const [flipped, setFlipped] = useState(false);

  const item = items[currentIndex] || items[0];
  if (!item) return null;

  const displayedArabic =
    showHarakat && item.content_arabic_vocalized
      ? item.content_arabic_vocalized
      : item.content_arabic;
  const ttsArabic = item.content_arabic_vocalized || item.content_arabic;

  const goTo = (nextIdx: number) => {
    setFlipped(false);
    onIndexChange(nextIdx);
  };

  const toggleFlip = () => {
    setFlipped((prev) => {
      const next = !prev;
      if (next) {
        trackEvent('flashcards_flipped', { itemId: item.id, index: currentIndex });
      }
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <span className="font-semibold text-[var(--accent-primary)]">
          Zero-Quota Flashcards · Hear → Guess → Flip
        </span>
        <span className="font-semibold px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] tabular-nums whitespace-nowrap shrink-0">
          Card {currentIndex + 1} / {items.length}
        </span>
      </div>

      {/* Flip Surface */}
      <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-3xl p-6 sm:p-8 text-center space-y-5 min-h-[260px] flex flex-col justify-between">
        <div
          role="button"
          tabIndex={0}
          aria-pressed={flipped}
          aria-label={flipped ? 'Hide English meaning' : 'Flip card to reveal meaning'}
          onClick={toggleFlip}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleFlip();
            }
          }}
          className="cursor-pointer space-y-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-2xl"
        >
          <p
            className="text-[2.1rem] sm:text-[2.75rem] text-[var(--ink-primary)] font-arabic font-semibold leading-[1.8]"
            dir="rtl"
          >
            {displayedArabic}
          </p>

          {flipped ? (
            <div className="space-y-2 pt-3 border-t border-[var(--border-default)]">
              <p className="text-xl font-bold text-[var(--ink-primary)]">
                {item.content_english}
              </p>
              {item.content_transliteration && (
                <p className="text-base italic text-[var(--ink-muted)]">
                  {item.content_transliteration}
                </p>
              )}
              {item.cultural_note && (
                <p className="text-sm text-[var(--accent-secondary-ink)] bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] rounded-xl px-4 py-2.5 text-left leading-relaxed mt-2">
                  <span className="font-semibold">Local tip:</span> {item.cultural_note}
                </p>
              )}
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] pt-2">
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tap card to reveal meaning</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 border-t border-[var(--border-default)]">
          <ArabicSpeakButton
            text={ttsArabic}
            audioUrl={item.audio_url}
            lang={speechLang}
            label="Listen"
            showSlowToggle
          />
          <button
            type="button"
            onClick={() => onPracticeWithAI(currentIndex)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] text-sm font-semibold transition-colors touch-manipulation"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>Practice with AI</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goTo(Math.max(0, currentIndex - 1))}
          disabled={currentIndex === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-sm font-semibold text-[var(--ink-primary)] disabled:opacity-40 touch-manipulation"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Prev</span>
        </button>

        <button
          type="button"
          onClick={toggleFlip}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full bg-[var(--accent-secondary-soft)] border border-[var(--accent-secondary-border)] text-sm font-semibold text-[var(--accent-secondary-ink)] touch-manipulation"
        >
          <RotateCw className="w-4 h-4" aria-hidden="true" />
          <span>{flipped ? 'Hide' : 'Flip'}</span>
        </button>

        <button
          type="button"
          onClick={() => goTo(Math.min(items.length - 1, currentIndex + 1))}
          disabled={currentIndex === items.length - 1}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-sm font-semibold text-[var(--ink-primary)] disabled:opacity-40 touch-manipulation"
        >
          <span>Next</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
