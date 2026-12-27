'use client';

import React, { useState } from 'react';
import { CheckCircle, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

interface PronunciationFeedbackProps {
  feedback: {
    score: number;
    corrections: string[];
    tips: string[];
  };
  understood?: boolean;
}

const PronunciationFeedback: React.FC<PronunciationFeedbackProps> = ({
  feedback,
  understood,
}) => {
  const { score, corrections, tips } = feedback;
  const [showDetails, setShowDetails] = useState(false);

  const isUnderstood = typeof understood === 'boolean' ? understood : score >= 0.6;
  const isClear = score >= 0.9;

  const badgeTone = isUnderstood
    ? 'bg-[var(--success-soft)] text-[var(--success-ink)] border-[var(--success-border)]'
    : 'bg-[var(--warning-soft)] text-[var(--warning-ink)] border-[var(--warning-border)]';

  const statusText = isClear
    ? 'Clear & understood!'
    : isUnderstood
      ? 'Understood!'
      : 'Almost — try once more';

  const helperNote = isClear
    ? 'Sounds natural — keep the chat moving.'
    : isUnderstood
      ? 'Your meaning came through.'
      : 'Focus on the key word and try again when ready.';

  return (
    <div className="pt-2 border-t border-[var(--border-default)] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeTone}`}
          >
            {isUnderstood ? (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{statusText}</span>
          </span>
          <span className="text-xs text-[var(--ink-muted)]">{helperNote}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          aria-expanded={showDetails}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-default)] transition-colors"
        >
          <span>Details</span>
          {showDetails ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {showDetails && (
        <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              Pronunciation Match
            </span>
            <span className="text-sm font-bold text-[var(--ink-primary)] tabular-nums">
              {Math.round(score * 100)}%
            </span>
          </div>

          {corrections && corrections.length > 0 && (
            <div>
              <h5 className="text-xs font-semibold text-[var(--ink-secondary)]">
                Words to notice:
              </h5>
              <ul className="list-disc list-inside text-sm text-[var(--ink-secondary)] mt-0.5 space-y-0.5">
                {corrections.map((correction, i) => (
                  <li key={i}>{correction}</li>
                ))}
              </ul>
            </div>
          )}

          {tips && tips.length > 0 && (
            <div>
              <h5 className="text-xs font-semibold text-[var(--ink-secondary)]">Tip:</h5>
              <ul className="list-disc list-inside text-sm text-[var(--ink-secondary)] mt-0.5 space-y-0.5">
                {tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PronunciationFeedback;
