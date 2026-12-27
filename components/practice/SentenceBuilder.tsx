'use client';

import React, { useState } from 'react';
import ArabicSpeakButton, { playArabicImmediate } from '@/components/audio/ArabicSpeakButton';
import ArabicChunkPills from '@/components/conversation/ArabicChunkPills';
import { useLearningPrefs } from '@/lib/hooks/useLearningPrefs';
import {
  buildFrameSentence,
  SENTENCE_FRAMES,
  type BuilderDialect,
} from '@/lib/content/sentenceFrames';
import { ArrowRight, Eye, EyeOff, RefreshCw, Volume2 } from 'lucide-react';

interface SentenceBuilderProps {
  initialDialect?: BuilderDialect;
  onSendToMission: (missionId: string, phraseArabic: string) => void;
}

export default function SentenceBuilder({
  initialDialect = 'gulf',
  onSendToMission,
}: SentenceBuilderProps) {
  const [selectedFrameId, setSelectedFrameId] = useState(SENTENCE_FRAMES[0].id);
  const [slotIndex, setSlotIndex] = useState(0);
  const [dialect, setDialect] = useState<BuilderDialect>(initialDialect);
  const { prefs, updatePref } = useLearningPrefs();
  const showHarakat = prefs.showHarakat;
  const autoHear = prefs.autoHearBuilder;

  const frame =
    SENTENCE_FRAMES.find((f) => f.id === selectedFrameId) || SENTENCE_FRAMES[0];
  const built = buildFrameSentence(frame, slotIndex, dialect);

  const maybeHearBuilt = (nextSlotIdx: number, nextDialect: BuilderDialect) => {
    if (!autoHear) return;
    const nextBuilt = buildFrameSentence(frame, nextSlotIdx, nextDialect);
    playArabicImmediate(nextBuilt.arabicVocalized, {
      lang: nextBuilt.speechLang,
      disableServerFallback: true,
    });
  };

  const handleSelectFrame = (frameId: string) => {
    setSelectedFrameId(frameId);
    setSlotIndex(0);
  };

  const handleSwapDialect = () => {
    const nextDialect: BuilderDialect = dialect === 'gulf' ? 'omani' : 'gulf';
    setDialect(nextDialect);
    maybeHearBuilt(slotIndex, nextDialect);
  };

  const handleSelectSlot = (idx: number) => {
    setSlotIndex(idx);
    maybeHearBuilt(idx, dialect);
  };

  return (
    <div className="space-y-5">
      {/* Frame selector pills */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          1. Pick a core pattern
        </p>
        <div className="flex flex-wrap gap-2">
          {SENTENCE_FRAMES.map((item) => {
            const active = item.id === frame.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectFrame(item.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-full text-sm font-semibold border transition-colors touch-manipulation ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live built sentence card */}
      <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-[var(--ink-secondary)]">{frame.subtitle}</p>

          <div className="flex flex-wrap items-center gap-2">
            {frame.hasDialectSwap && (
              <button
                type="button"
                onClick={handleSwapDialect}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] hover:opacity-90 transition-opacity touch-manipulation"
                aria-label="Swap dialect between Gulf and Omani"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{dialect === 'omani' ? 'Omani' : 'Gulf'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => updatePref('autoHearBuilder', !autoHear)}
              aria-pressed={autoHear}
              title="Automatically speak when swapping blocks (free device voice)"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold border transition-colors touch-manipulation ${
                autoHear
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Auto-hear</span>
            </button>
            <button
              type="button"
              onClick={() => updatePref('showHarakat', !showHarakat)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-default)] hover:text-[var(--ink-primary)] transition-colors touch-manipulation"
            >
              {showHarakat ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showHarakat ? 'Hide Harakat' : 'Show Harakat'}</span>
            </button>
          </div>
        </div>

        <div className="text-center space-y-2 py-2">
          <p
            className="text-[2rem] sm:text-[2.6rem] font-arabic font-semibold text-[var(--ink-primary)] leading-[1.85]"
            dir="rtl"
          >
            {showHarakat ? built.arabicVocalized : built.arabic}
          </p>
          <p className="text-lg font-semibold text-[var(--ink-primary)]">{built.english}</p>
          <p className="text-base italic text-[var(--ink-muted)]">{built.transliteration}</p>
        </div>

        {/* Live interactive chunk breakdown */}
        <ArabicChunkPills
          chunks={built.chunks}
          lang={built.speechLang}
          centered
          ariaLabel="Sentence chunks"
        />

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-[var(--border-default)]">
          <ArabicSpeakButton
            text={built.arabicVocalized}
            voice={built.voice}
            lang={built.speechLang}
            label="Listen"
            showSlowToggle
          />
          <button
            type="button"
            onClick={() => onSendToMission(built.linkedMissionId, built.arabic)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] text-sm font-semibold transition-colors touch-manipulation"
          >
            <span>Use in Roleplay</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Swappable Lego-block slots */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          2. Swap a piece to make a new sentence
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {frame.slots.map((slot, idx) => {
            const active = idx === slotIndex;
            const slotAr =
              dialect === 'omani' && slot.arabicOmani ? slot.arabicOmani : slot.arabic;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => handleSelectSlot(idx)}
                className={`flex items-center justify-between gap-3 px-4 py-3 min-h-[52px] rounded-2xl border text-left transition-colors touch-manipulation ${
                  active
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--ink-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--ink-secondary)] hover:border-[var(--accent-border)]'
                }`}
              >
                <span className="text-sm font-semibold">{slot.english}</span>
                <span
                  className="font-arabic text-lg font-semibold text-[var(--ink-primary)] shrink-0"
                  dir="rtl"
                >
                  {slotAr}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
