'use client';

import React from 'react';
import { CheckCircle, XCircle, AlertTriangle } from 'lucide-react';

interface PronunciationFeedbackProps {
  feedback: {
    score: number;
    corrections: string[];
    tips: string[];
  };
}

const PronunciationFeedback: React.FC<PronunciationFeedbackProps> = ({ feedback }) => {
  const { score, corrections, tips } = feedback;

  const getScoreColor = (s: number) => {
    if (s >= 0.9) return 'text-[var(--success-ink)]';
    if (s >= 0.7) return 'text-[var(--warning-ink)]';
    return 'text-[var(--danger-ink)]';
  };

  const getScoreIcon = (s: number) => {
    if (s >= 0.9) return <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    if (s >= 0.7) return <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    return <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="mt-3 p-3 border-l-4 rounded-r-xl bg-[var(--bg-subtle)] border-[var(--accent-primary)]">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
          Pronunciation Feedback
        </h4>
        <div className={`inline-flex items-center gap-1.5 text-sm font-bold tabular-nums ${getScoreColor(score)}`}>
          {getScoreIcon(score)}
          <span>Score: {Math.round(score * 100)}%</span>
        </div>
      </div>

      {corrections && corrections.length > 0 && (
        <div className="mt-2">
          <h5 className="text-sm font-semibold text-[var(--ink-secondary)]">Corrections:</h5>
          <ul className="list-disc list-inside text-sm text-[var(--ink-secondary)] font-mono mt-0.5">
            {corrections.map((correction, i) => (
              <li key={i}>{correction}</li>
            ))}
          </ul>
        </div>
      )}

      {tips && tips.length > 0 && (
        <div className="mt-2">
          <h5 className="text-sm font-semibold text-[var(--ink-secondary)]">Coaching Note:</h5>
          <ul className="list-disc list-inside text-sm text-[var(--ink-secondary)] mt-0.5">
            {tips.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default PronunciationFeedback;
