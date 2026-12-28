'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ArabicSpeakButton, { playArabicImmediate } from '@/components/audio/ArabicSpeakButton';
import OfflineAudioCard from '@/components/pwa/OfflineAudioCard';
import { useLearningPrefs } from '@/lib/hooks/useLearningPrefs';
import { useTabCacheActions } from '@/components/tabs/TabShellContext';
import { trackEvent } from '@/lib/analytics/trackEvent';
import {
  buildListeningQuizRounds,
  DEFAULT_QUIZ_ROUND_COUNT,
  filterQuizItems,
  QUIZ_FILTER_OPTIONS,
  type ListeningQuizChoice,
  type ListeningQuizItem,
  type ListeningQuizRound,
  type QuizFilterKey,
} from '@/lib/services/listeningQuiz';
import { getSpeechLanguageForDialect } from '@/lib/services/profileService';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';

const WARMUP_ROUND_COUNT = 3;

interface ListenQuizClientProps {
  items: ListeningQuizItem[];
  initialRounds?: ListeningQuizRound[];
  initialPriorityIds?: string[];
  initialReviewMode?: boolean;
  initialWarmupMode?: boolean;
}

interface RoundResult {
  item: ListeningQuizItem;
  correct: boolean;
  usedArabicHint: boolean;
}

export default function ListenQuizClient({
  items,
  initialRounds,
  initialPriorityIds = [],
  initialReviewMode = false,
  initialWarmupMode = false,
}: ListenQuizClientProps) {
  const { prefs, updatePref } = useLearningPrefs();
  const { invalidateTabs } = useTabCacheActions();
  const showHarakat = prefs.showHarakat;
  const autoPlay = prefs.autoPlayQuiz;

  const [filter, setFilter] = useState<QuizFilterKey>('all');
  const [reviewModeActive, setReviewModeActive] = useState(
    initialReviewMode && initialPriorityIds.length > 0
  );
  const [warmupModeActive, setWarmupModeActive] = useState(initialWarmupMode);
  const [rounds, setRounds] = useState<ListeningQuizRound[]>(
    () =>
      initialRounds ??
      buildListeningQuizRounds(filterQuizItems(items, 'all'), {
        count: initialWarmupMode ? WARMUP_ROUND_COUNT : DEFAULT_QUIZ_ROUND_COUNT,
        priorityIds: initialPriorityIds,
      })
  );
  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [arabicPeeked, setArabicPeeked] = useState(false);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [completed, setCompleted] = useState(false);

  const filteredPool = useMemo(() => filterQuizItems(items, filter), [items, filter]);

  const startNewQuiz = (nextFilter: QuizFilterKey = filter, priorityIds: string[] = []) => {
    const pool = filterQuizItems(items, nextFilter);
    setFilter(nextFilter);
    setReviewModeActive(false);
    setWarmupModeActive(false);
    setRounds(
      buildListeningQuizRounds(pool, {
        count: DEFAULT_QUIZ_ROUND_COUNT,
        priorityIds,
      })
    );
    setRoundIndex(0);
    setSelectedChoiceId(null);
    setArabicPeeked(false);
    setResults([]);
    setCompleted(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const currentRound = rounds[roundIndex];
  const isAnswered = selectedChoiceId !== null;
  const firstListenCorrectCount = results.filter((r) => r.correct && !r.usedArabicHint).length;
  const totalCorrectCount = results.filter((r) => r.correct).length;
  const missedItems = results.filter((r) => !r.correct).map((r) => r.item);

  const speechLangForItem = useCallback(
    (item: ListeningQuizItem) =>
      getSpeechLanguageForDialect(
        item.dialect === 'omani' ? 'omani' : item.dialect === 'msa' ? 'msa' : 'gulf'
      ),
    []
  );

  const handleSelectChoice = useCallback(
    (choice: ListeningQuizChoice) => {
      if (!currentRound || isAnswered) return;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(choice.isCorrect ? 10 : 22);
        }
      } catch {
        // Progressive enhancement only
      }
      setSelectedChoiceId(choice.id);
      setResults((prev) => [
        ...prev,
        {
          item: currentRound.item,
          correct: choice.isCorrect,
          usedArabicHint: arabicPeeked,
        },
      ]);
      // Persist spaced-review state in the background without blocking offline quiz flow
      fetch('/api/listen/attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: currentRound.item.id,
          correct: choice.isCorrect,
          usedArabicHint: arabicPeeked,
        }),
      })
        .then((res) => {
          if (res.ok) invalidateTabs(['dashboard', 'listen']);
        })
        .catch(() => undefined);
    },
    [arabicPeeked, currentRound, invalidateTabs, isAnswered]
  );

  const handleNext = useCallback(() => {
    if (roundIndex + 1 >= rounds.length) {
      setCompleted(true);
      trackEvent(warmupModeActive ? 'warmup_completed' : 'listen_round_completed', {
        totalRounds: rounds.length,
        correct: totalCorrectCount,
        firstListen: firstListenCorrectCount,
        filter,
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const nextIdx = roundIndex + 1;
    const nextRound = rounds[nextIdx];
    setRoundIndex(nextIdx);
    setSelectedChoiceId(null);
    setArabicPeeked(false);

    // Trigger next clip synchronously inside the tap gesture so iOS Safari allows autoplay
    if (autoPlay && nextRound) {
      playArabicImmediate(
        nextRound.item.contentArabicVocalized || nextRound.item.contentArabic,
        {
          audioUrl: nextRound.item.audioUrl,
          lang: speechLangForItem(nextRound.item),
        }
      );
    }
  }, [autoPlay, filter, firstListenCorrectCount, roundIndex, rounds, speechLangForItem, totalCorrectCount, warmupModeActive]);

  // Desktop keyboard shortcuts: 1-4 pick choice, R replay, Enter next
  useEffect(() => {
    if (completed || !currentRound) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        playArabicImmediate(
          currentRound.item.contentArabicVocalized || currentRound.item.contentArabic,
          {
            audioUrl: currentRound.item.audioUrl,
            lang: speechLangForItem(currentRound.item),
          }
        );
        return;
      }

      if (!isAnswered && ['1', '2', '3', '4'].includes(event.key)) {
        const idx = Number.parseInt(event.key, 10) - 1;
        const choice = currentRound.choices[idx];
        if (choice) {
          event.preventDefault();
          handleSelectChoice(choice);
        }
        return;
      }

      if (isAnswered && event.key === 'Enter') {
        event.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completed, currentRound, handleNext, handleSelectChoice, isAnswered, speechLangForItem]);

  const progressPct =
    rounds.length > 0 ? Math.round(((roundIndex + (isAnswered ? 1 : 0)) / rounds.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Header Card */}
        <section className="surface-card rounded-3xl p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-primary)] bg-[var(--accent-soft)] border border-[var(--accent-border)] px-2.5 py-1 rounded-full">
                <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                {warmupModeActive
                  ? '3-Min Warmup · Step 1 of 2'
                  : reviewModeActive
                    ? `Reviewing ${initialPriorityIds.length} Due Today`
                    : 'Ear Training · Zero Quota'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
                Listening Quiz
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                Hear real GCC &amp; Omani phrases first — pick what they mean before seeing the text.
              </p>
            </div>
            {rounds.length > 0 && !completed && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => updatePref('autoPlayQuiz', !autoPlay)}
                  aria-pressed={autoPlay}
                  title="Play next clip automatically when you tap Next Clip"
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold border transition-colors touch-manipulation ${
                    autoPlay
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Autoplay</span>
                </button>
                <span className="inline-flex items-center text-xs font-semibold px-3 py-2 min-h-[40px] rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] tabular-nums shrink-0">
                  Round {roundIndex + 1} / {rounds.length}
                </span>
              </div>
            )}
          </div>

          {/* Track Filter Pills */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter listening tracks">
            {QUIZ_FILTER_OPTIONS.map((option) => {
              const active = filter === option.id;
              const count = filterQuizItems(items, option.id).length;
              if (option.id !== 'all' && count === 0) return null;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => startNewQuiz(option.id)}
                  className={`px-3.5 py-2 min-h-[40px] rounded-full text-xs sm:text-sm font-semibold border transition-colors touch-manipulation tabular-nums ${
                    active
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {option.label} ({count})
                </button>
              );
            })}
          </div>
        </section>

        {/* Results Summary */}
        {completed ? (
          <section className="surface-card rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-full bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-bold text-[var(--ink-primary)]">
                Round Complete!
              </h2>
              <p className="text-base text-[var(--ink-secondary)] tabular-nums">
                You understood <span className="font-bold text-[var(--ink-primary)]">{firstListenCorrectCount} / {rounds.length}</span> on first listen
                {totalCorrectCount !== firstListenCorrectCount
                  ? ` (${totalCorrectCount} total with text hint).`
                  : '.'}
              </p>
            </div>

            {missedItems.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-[var(--border-default)]">
                <h3 className="text-sm font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  Phrases to Catch Next Time
                </h3>
                <ul className="space-y-2.5">
                  {missedItems.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-default)] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-arabic text-xl font-semibold text-[var(--ink-primary)]" dir="rtl">
                          {item.contentArabicVocalized || item.contentArabic}
                        </p>
                        <ArabicSpeakButton
                          text={item.contentArabicVocalized || item.contentArabic}
                          audioUrl={item.audioUrl}
                          lang={speechLangForItem(item)}
                          label="Replay"
                          showSlowToggle
                        />
                      </div>
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        {item.contentEnglish}
                      </p>
                      {item.contentTransliteration && (
                        <p className="text-xs italic text-[var(--ink-muted)]">
                          {item.contentTransliteration}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {warmupModeActive ? (
                <>
                  <Link
                    href="/practice?tab=missions"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors touch-manipulation"
                  >
                    <span>Step 2: Try a Roleplay Mission</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      startNewQuiz(
                        filter,
                        missedItems.map((m) => m.id)
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold hover:border-[var(--border-strong)] transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Play {Math.min(DEFAULT_QUIZ_ROUND_COUNT, filteredPool.length)}-Clip Round</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      startNewQuiz(
                        filter,
                        missedItems.map((m) => m.id)
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold transition-colors touch-manipulation"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Play Another {Math.min(DEFAULT_QUIZ_ROUND_COUNT, filteredPool.length)}-Clip Round</span>
                  </button>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center px-5 py-3 min-h-[46px] rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold hover:border-[var(--border-strong)] transition-colors"
                  >
                    Back to Dashboard
                  </Link>
                </>
              )}
            </div>
          </section>
        ) : currentRound ? (
          <section className="surface-card rounded-3xl p-5 sm:p-7 space-y-5">
            {/* Progress bar */}
            <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2 overflow-hidden">
              <div
                className="h-2 rounded-full transition-[width] duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-primary)' }}
              />
            </div>

            {/* Audio Prompt Area */}
            <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl p-5 sm:p-6 text-center space-y-4">
              <div className="space-y-1">
                <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]">
                  {currentRound.item.curriculumName}
                </span>
                <p className="text-sm text-[var(--ink-muted)] pt-1">
                  {isAnswered ? 'Here is what you heard:' : 'Listen carefully — what does this mean?'}
                </p>
              </div>

              {(isAnswered || arabicPeeked) && (
                <p
                  className="text-[2rem] sm:text-[2.5rem] font-arabic font-semibold text-[var(--ink-primary)] leading-[1.8]"
                  dir="rtl"
                >
                  {showHarakat && currentRound.item.contentArabicVocalized
                    ? currentRound.item.contentArabicVocalized
                    : currentRound.item.contentArabic}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <ArabicSpeakButton
                  text={currentRound.item.contentArabicVocalized || currentRound.item.contentArabic}
                  audioUrl={currentRound.item.audioUrl}
                  lang={speechLangForItem(currentRound.item)}
                  label="Play Phrase"
                  showSlowToggle
                />

                {!isAnswered && (
                  <button
                    type="button"
                    onClick={() => setArabicPeeked((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-full text-sm font-semibold bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors touch-manipulation"
                  >
                    {arabicPeeked ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{arabicPeeked ? 'Hide Arabic' : 'Show Arabic hint'}</span>
                  </button>
                )}

                {isAnswered && currentRound.item.contentArabicVocalized && (
                  <button
                    type="button"
                    onClick={() => updatePref('showHarakat', !showHarakat)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-full text-sm font-semibold bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
                  >
                    {showHarakat ? 'Hide Harakat' : 'Show Harakat'}
                  </button>
                )}
              </div>
            </div>

            {/* Multiple-Choice Meaning Options */}
            <div className="grid grid-cols-1 gap-2.5" role="group" aria-label="Meaning choices">
              {currentRound.choices.map((choice) => {
                const isSelected = selectedChoiceId === choice.id;
                let styleClass =
                  'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--ink-primary)] hover:border-[var(--accent-border)]';
                if (isAnswered) {
                  if (choice.isCorrect) {
                    styleClass =
                      'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-ink)] font-semibold';
                  } else if (isSelected && !choice.isCorrect) {
                    styleClass =
                      'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning-ink)]';
                  } else {
                    styleClass =
                      'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--ink-muted)] opacity-65';
                  }
                }

                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleSelectChoice(choice)}
                    className={`w-full text-left px-4 py-3.5 min-h-[52px] rounded-2xl border text-base transition-colors touch-manipulation flex items-center justify-between gap-3 ${styleClass}`}
                  >
                    <span>{choice.english}</span>
                    <span className="hidden sm:inline text-xs font-semibold text-[var(--ink-muted)] tabular-nums shrink-0">
                      {currentRound.choices.indexOf(choice) + 1}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Answer Reveal & Next Step */}
            {isAnswered && (
              <div className="rounded-2xl bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent-secondary-ink)]">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    {currentRound.choices.find((c) => c.id === selectedChoiceId)?.isCorrect
                      ? arabicPeeked
                        ? 'Got it!'
                        : 'Got it on first listen!'
                      : "Close — here's what they said"}
                  </span>
                </div>

                {currentRound.item.contentTransliteration && (
                  <p className="text-sm italic text-[var(--ink-secondary)]">
                    {currentRound.item.contentTransliteration}
                  </p>
                )}

                {currentRound.item.culturalNote && (
                  <p className="text-sm text-[var(--accent-secondary-ink)] leading-relaxed">
                    <span className="font-semibold">Local tip:</span> {currentRound.item.culturalNote}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <Link
                    href={`/learn?lessonId=${currentRound.item.lessonId}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    <span>Practice in Lesson</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold text-sm transition-colors touch-manipulation"
                  >
                    <span>
                      {roundIndex + 1 >= rounds.length ? 'See Results' : 'Next Clip'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="surface-card rounded-3xl p-8 text-center space-y-3">
            <p className="text-base text-[var(--ink-secondary)]">
              No phrases match this track filter yet.
            </p>
            <button
              type="button"
              onClick={() => startNewQuiz('all')}
              className="px-5 py-2.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] font-semibold text-sm"
            >
              Show All GCC Phrases
            </button>
          </section>
        )}

        <OfflineAudioCard compact />
      </div>
    </div>
  );
}
