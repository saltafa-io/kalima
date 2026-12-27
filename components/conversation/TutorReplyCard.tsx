'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import PronunciationFeedback from '@/components/feedback/PronunciationFeedback';
import type { AgentResponse, TeachingAction } from '@/types/agent';

const TEACHING_BADGE_STYLES: Record<TeachingAction['type'], string> = {
  explain: 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]',
  correct: 'bg-[var(--warning-soft)] text-[var(--warning-ink)] border border-[var(--warning-border)]',
  encourage: 'bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)]',
  challenge: 'bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]',
  suggest: 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)]',
};

interface TutorReplyCardProps {
  agent: AgentResponse;
  speechLang: string;
  voice?: string | null;
  showHarakat: boolean;
  showTransliteration?: boolean;
  disableServerFallback?: boolean;
}

export default function TutorReplyCard({
  agent,
  speechLang,
  voice = null,
  showHarakat,
  showTransliteration = true,
  disableServerFallback = false,
}: TutorReplyCardProps) {
  const [translationRevealed, setTranslationRevealed] = useState(false);

  const displayedArabic =
    showHarakat && agent.responseVocalized ? agent.responseVocalized : agent.response;
  const ttsArabic = agent.responseVocalized || agent.response;

  return (
    <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl rounded-bl-sm p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
        <p
          className="text-xl sm:text-2xl text-[var(--ink-primary)] font-arabic font-semibold leading-[1.8]"
          dir="rtl"
        >
          {displayedArabic}
        </p>
        <div className="shrink-0">
          <ArabicSpeakButton
            text={ttsArabic}
            voice={voice}
            lang={speechLang}
            label="Listen"
            disableServerFallback={disableServerFallback}
            showSlowToggle
          />
        </div>
      </div>

      {showTransliteration && agent.transliteration && (
        <p className="text-sm italic text-[var(--ink-muted)]">{agent.transliteration}</p>
      )}

      {/* Literal word/chunk breakdown for instant comprehension */}
      {agent.chunks && agent.chunks.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5" aria-label="Phrase breakdown">
          {agent.chunks.map((chunk, cIdx) => (
            <span
              key={cIdx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)] text-xs"
            >
              <span className="font-arabic text-sm font-semibold text-[var(--ink-primary)]" dir="rtl">
                {chunk.arabic}
              </span>
              <span className="text-[var(--ink-muted)]">=</span>
              <span className="text-[var(--ink-secondary)] font-medium">{chunk.meaning}</span>
            </span>
          ))}
        </div>
      )}

      {/* Tap-to-peek English translation so learners decode Arabic first */}
      {agent.translation && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setTranslationRevealed((prev) => !prev)}
            aria-expanded={translationRevealed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-border)] transition-colors touch-manipulation"
          >
            {translationRevealed ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{translationRevealed ? 'Hide English' : 'Show English'}</span>
          </button>

          {translationRevealed && (
            <p className="text-base text-[var(--ink-secondary)] leading-relaxed">
              {agent.translation}
            </p>
          )}
        </div>
      )}

      {agent.teaching && agent.teaching.length > 0 && (
        <div className="space-y-2 pt-0.5">
          {agent.teaching.map((tip, tIdx) => (
            <div key={tIdx} className="flex items-start gap-2 text-sm text-[var(--ink-secondary)]">
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize shrink-0 ${
                  TEACHING_BADGE_STYLES[tip.type] || 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {tip.type}
              </span>
              <span>{tip.content}</span>
            </div>
          ))}
        </div>
      )}

      {agent.pronunciationFeedback && (
        <PronunciationFeedback
          feedback={agent.pronunciationFeedback}
          understood={agent.understood}
        />
      )}
    </div>
  );
}
