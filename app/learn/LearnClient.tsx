'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import VoiceRecorder from '@/components/audio/VoiceRecorder';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import TutorReplyCard from '@/components/conversation/TutorReplyCard';
import LessonFlashcards from '@/components/learn/LessonFlashcards';
import { useLearningPrefs } from '@/lib/hooks/useLearningPrefs';
import { useTabCacheActions } from '@/components/tabs/TabShellContext';
import {
  getDialectMeta,
  getSpeechLanguageForDialect,
  resolvePracticeDialect,
} from '@/lib/services/profileService';
import type { LessonPracticeData } from '@/lib/services/curriculumService';
import type { PersistedConversationTurn } from '@/lib/services/conversationService';
import type {
  AgentResponse,
  AIQuotaStatus,
  ArabicDialect,
} from '@/types/agent';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Eye,
  EyeOff,
  Lightbulb,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

interface LearnClientProps {
  practiceData: LessonPracticeData;
  speechLang: string;
  profileDialect?: ArabicDialect;
  initialTurns?: PersistedConversationTurn[];
  initialQuota?: AIQuotaStatus | null;
}

type ConversationTurn = {
  user: { text: string; hasAudio: boolean };
  agent: AgentResponse;
};

const LESSON_FALLBACK_TURN_KEY = '_lesson';

function buildTurnsByItem(turns: PersistedConversationTurn[]): Record<string, ConversationTurn[]> {
  const grouped: Record<string, ConversationTurn[]> = {};
  for (const turn of turns) {
    const key = turn.itemId || LESSON_FALLBACK_TURN_KEY;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push({
      user: {
        text: turn.userText,
        hasAudio: turn.hasAudio,
      },
      agent: turn.agentResponse,
    });
  }
  return grouped;
}

function extractInitialScores(turns: PersistedConversationTurn[]): number[] {
  const scores: number[] = [];
  for (const turn of turns) {
    if (typeof turn.pronunciationScore === 'number') {
      scores.push(turn.pronunciationScore);
    } else if (typeof turn.agentResponse.pronunciationFeedback?.score === 'number') {
      scores.push(turn.agentResponse.pronunciationFeedback.score);
    }
  }
  return scores;
}

interface CompletionSummary {
  bestScore: number | null;
  attempts: number;
  curriculumCompleted: boolean;
  nextLessonId: string | null;
  nextLessonTitle: string | null;
}

export default function LearnClient({
  practiceData,
  speechLang,
  profileDialect = 'gulf',
  initialTurns = [],
  initialQuota = null,
}: LearnClientProps) {
  const router = useRouter();
  const { invalidateTabs } = useTabCacheActions();
  const { lesson, items, enrollmentId, progress } = practiceData;

  const [currentItemIndex, setCurrentItemIndex] = useState(0);
  const [turnsByItem, setTurnsByItem] = useState<Record<string, ConversationTurn[]>>(() =>
    buildTurnsByItem(initialTurns)
  );
  const [isAgentReplying, setIsAgentReplying] = useState(false);
  const [isClearingChat, setIsClearingChat] = useState(false);
  const [inputText, setInputText] = useState('');
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { prefs, updatePref } = useLearningPrefs();
  const showHarakat = prefs.showHarakat;
  const showTransliteration = prefs.showTransliteration;
  const [showEnglish, setShowEnglish] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [mode, setMode] = useState<'practice' | 'flashcards'>('practice');

  const [practicedTurnCount, setPracticedTurnCount] = useState(() => initialTurns.length);
  const [sessionScores, setSessionScores] = useState<number[]>(() =>
    extractInitialScores(initialTurns)
  );
  const [quota, setQuota] = useState<AIQuotaStatus | null>(initialQuota);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completionSummary, setCompletionSummary] = useState<CompletionSummary | null>(null);
  const latestReplyRef = useRef<HTMLDivElement | null>(null);
  const prevTurnCountRef = useRef<number>(initialTurns.length);

  useEffect(() => {
    setCurrentItemIndex(0);
    setTurnsByItem(buildTurnsByItem(initialTurns));
    setPracticedTurnCount(initialTurns.length);
    setSessionScores(extractInitialScores(initialTurns));
    setQuota(initialQuota);
    setCompletionSummary(null);
    setError(null);
    setInputText('');
    setLastAudio(null);
    setIsCompleting(false);
    setIsClearingChat(false);
  }, [lesson.id, initialTurns, initialQuota]);

  const currentItem = items[currentItemIndex];
  const activeTurnKey = currentItem?.id || LESSON_FALLBACK_TURN_KEY;
  const conversationHistory = turnsByItem[activeTurnKey] || [];
  const totalSavedTurns = Object.values(turnsByItem).reduce(
    (sum, list) => sum + list.length,
    0
  );
  const isLastItem = currentItemIndex === items.length - 1;
  const canCompleteLesson = practicedTurnCount >= 1;

  useEffect(() => {
    if (practicedTurnCount > prevTurnCountRef.current) {
      latestReplyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    prevTurnCountRef.current = practicedTurnCount;
  }, [practicedTurnCount]);

  const activeDialect = resolvePracticeDialect({
    itemDialect: currentItem?.dialect,
    curriculumDialectScope: lesson.curriculum_dialect_scope,
    profileDialect,
  });
  const activeDialectMeta = getDialectMeta(activeDialect);
  const activeSpeechLang = getSpeechLanguageForDialect(activeDialect) || speechLang;

  const displayedArabic =
    showHarakat && currentItem?.content_arabic_vocalized
      ? currentItem.content_arabic_vocalized
      : currentItem?.content_arabic || '';
  const ttsArabic = currentItem?.content_arabic_vocalized || currentItem?.content_arabic || '';

  const handleRecordingComplete = (blob: Blob) => {
    setLastAudio(blob);
  };

  const sendTurn = async (text: string, audio?: Blob | null) => {
    const trimmedText = text.trim();
    const hasAudio = Boolean(audio && audio.size > 0);
    if (!trimmedText && !hasAudio) return;

    setError(null);
    setIsAgentReplying(true);

    try {
      const formData = new FormData();
      formData.append('input', trimmedText);
      if (currentItem?.content_arabic) {
        formData.append('expectedText', currentItem.content_arabic);
      }
      if (enrollmentId) formData.append('enrollmentId', enrollmentId);
      if (lesson.id && lesson.id !== 'legacy') formData.append('lessonId', lesson.id);
      if (currentItem?.id && !currentItem.id.startsWith('legacy-')) {
        formData.append('itemId', currentItem.id);
      }

      const historyPayload = conversationHistory.map((turn) => ({
        userText: turn.user.text,
        assistantText: turn.agent.response,
      }));
      formData.append('history', JSON.stringify(historyPayload));

      if (hasAudio && audio) {
        const ext = audio.type?.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
        formData.append('audio', audio, `recording.${ext}`);
      }

      const res = await fetch('/api/agent', {
        method: 'POST',
        body: formData,
      });

      const data: AgentResponse = await res.json();
      if (data.quota) {
        setQuota(data.quota);
      }
      if (!res.ok || data.error) {
        const baseMsg = data.error || 'Agent API request failed';
        throw new Error(data.details ? `${baseMsg}: ${data.details}` : baseMsg);
      }

      const displayedUserText = trimmedText || data.transcribedText || '(Voice recording)';
      setTurnsByItem((prev) => ({
        ...prev,
        [activeTurnKey]: [
          ...(prev[activeTurnKey] || []),
          {
            user: { text: displayedUserText, hasAudio },
            agent: data,
          },
        ],
      }));
      setPracticedTurnCount((count) => count + 1);
      if (typeof data.pronunciationFeedback?.score === 'number') {
        const score = data.pronunciationFeedback.score;
        setSessionScores((prev) => [...prev, score]);
      }

      setLastAudio(null);
      setInputText('');
      setShowHint(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAgentReplying(false);
    }
  };

  const handleClearChat = async () => {
    if (isClearingChat || isAgentReplying) return;
    setError(null);

    if (!lesson.id || lesson.id === 'legacy') {
      setTurnsByItem({});
      setPracticedTurnCount(0);
      setSessionScores([]);
      return;
    }

    setIsClearingChat(true);
    try {
      const res = await fetch(`/api/agent?lessonId=${encodeURIComponent(lesson.id)}`, {
        method: 'DELETE',
      });
      const payload = (await res.json()) as { error?: string; quota?: AIQuotaStatus };
      if (!res.ok) {
        throw new Error(payload.error || 'Could not clear saved chat.');
      }
      if (payload.quota && quota) {
        setQuota(payload.quota);
      }
      setTurnsByItem({});
      setPracticedTurnCount(0);
      setSessionScores([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear saved chat.');
    } finally {
      setIsClearingChat(false);
    }
  };

  const handleNextItem = () => {
    setLastAudio(null);
    setInputText('');
    setShowHint(false);
    setError(null);
    if (currentItemIndex < items.length - 1) {
      setCurrentItemIndex((prev) => prev + 1);
    }
  };

  const handlePreviousItem = () => {
    setLastAudio(null);
    setInputText('');
    setShowHint(false);
    setError(null);
    if (currentItemIndex > 0) {
      setCurrentItemIndex((prev) => prev - 1);
    }
  };

  const handleCompleteLesson = async () => {
    if (!canCompleteLesson) {
      setError('Practice at least 1 spoken or typed turn before completing this lesson.');
      return;
    }

    if (!lesson.id || lesson.id === 'legacy' || !enrollmentId) {
      router.push('/dashboard');
      return;
    }

    setError(null);
    setIsCompleting(true);
    const sessionBestScore =
      sessionScores.length > 0 ? Math.max(...sessionScores) : null;

    try {
      const response = await fetch('/api/progress/complete-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonId: lesson.id,
          enrollmentId,
          bestScore: sessionBestScore,
          attempts: practicedTurnCount,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to complete lesson.');
      }

      invalidateTabs(['dashboard', 'curricula']);
      setCompletionSummary({
        bestScore: typeof payload.bestScore === 'number' ? payload.bestScore : sessionBestScore,
        attempts: typeof payload.attempts === 'number' ? payload.attempts : practicedTurnCount,
        curriculumCompleted: Boolean(payload.curriculumCompleted),
        nextLessonId: payload.nextLessonId ?? null,
        nextLessonTitle: payload.nextLessonTitle ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete lesson.');
    } finally {
      setIsCompleting(false);
    }
  };

  if (completionSummary) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-10 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full surface-card rounded-3xl p-7 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] flex items-center justify-center">
            <Award className="w-8 h-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
              {completionSummary.curriculumCompleted
                ? 'Curriculum Completed! 🎉'
                : 'Lesson Completed!'}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">{lesson.title}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[var(--bg-subtle)] rounded-2xl p-4 border border-[var(--border-default)]">
              <div className="text-xs uppercase text-[var(--ink-muted)] font-semibold">
                Best Score
              </div>
              <div className="text-2xl font-bold text-[var(--accent-primary)] tabular-nums mt-1">
                {completionSummary.bestScore !== null
                  ? `${Math.round(completionSummary.bestScore * 100)}%`
                  : 'Text Practice'}
              </div>
            </div>
            <div className="bg-[var(--bg-subtle)] rounded-2xl p-4 border border-[var(--border-default)]">
              <div className="text-xs uppercase text-[var(--ink-muted)] font-semibold">
                Total Turns
              </div>
              <div className="text-2xl font-bold text-[var(--ink-primary)] tabular-nums mt-1">
                {completionSummary.attempts}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-1">
            {completionSummary.nextLessonId && enrollmentId && (
              <Link
                href={`/learn?lessonId=${completionSummary.nextLessonId}&enrollmentId=${enrollmentId}`}
                className="w-full inline-flex items-center justify-center px-5 py-3 min-h-[46px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors"
              >
                Continue to Next Lesson
                {completionSummary.nextLessonTitle
                  ? `: ${completionSummary.nextLessonTitle}`
                  : ''}
                <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
              </Link>
            )}
            {lesson.curriculum_id && (
              <Link
                href={`/curricula/${lesson.curriculum_id}`}
                className="w-full inline-flex items-center justify-center px-5 py-3 min-h-[44px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold rounded-full hover:border-[var(--border-strong)] transition-colors"
              >
                Back to {lesson.curriculum_name}
              </Link>
            )}
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-[var(--accent-primary)] hover:underline mt-1"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const latestTurn = conversationHistory[conversationHistory.length - 1];
  const promptSuggestions =
    latestTurn?.agent.nextPrompts && latestTurn.agent.nextPrompts.length > 0
      ? latestTurn.agent.nextPrompts
      : latestTurn?.agent.suggestedTopics || [];

  const progressPct =
    items.length > 0 ? Math.round(((currentItemIndex + 1) / items.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-5 sm:py-8 px-4 pb-12">
      <div className="max-w-2xl mx-auto surface-card rounded-3xl p-5 sm:p-8 space-y-5">
        {/* Lesson Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {lesson.curriculum_id ? (
                <Link
                  href={`/curricula/${lesson.curriculum_id}`}
                  className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-primary)] hover:underline"
                >
                  {lesson.curriculum_name}
                </Link>
              ) : (
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-primary)]">
                  {lesson.curriculum_name}
                </span>
              )}
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]">
                {activeDialectMeta.shortLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-[var(--ink-primary)]">{lesson.title}</h1>
            {lesson.objective && (
              <p className="text-sm text-[var(--ink-secondary)]">{lesson.objective}</p>
            )}
          </div>
          {progress?.best_score !== null && progress?.best_score !== undefined && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] tabular-nums">
              Best Score: {Math.round(progress.best_score * 100)}%
            </span>
          )}
        </div>

        {/* Item Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
            <span className="font-semibold text-[var(--ink-secondary)]">
              Phrase {currentItemIndex + 1} of {items.length}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {quota && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] font-semibold">
                  AI turns left today: {quota.remaining}/{quota.limit}
                </span>
              )}
              <span>Practiced turns this session: {practicedTurnCount}</span>
              {totalSavedTurns > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={isClearingChat}
                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--danger-ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>{isClearingChat ? 'Clearing…' : 'Clear Chat'}</span>
                </button>
              )}
            </div>
          </div>
          <div className="w-full bg-[var(--bg-subtle)] rounded-full h-2 overflow-hidden">
            <div
              className="h-2 rounded-full transition-[width] duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        {/* Practice vs Flashcards segmented mode toggle */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)]"
          role="tablist"
          aria-label="Lesson mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'practice'}
            onClick={() => setMode('practice')}
            className={`py-2 px-3 min-h-[40px] rounded-full text-sm font-semibold transition-colors touch-manipulation ${
              mode === 'practice'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            AI Practice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'flashcards'}
            onClick={() => setMode('flashcards')}
            className={`py-2 px-3 min-h-[40px] rounded-full text-sm font-semibold transition-colors touch-manipulation ${
              mode === 'flashcards'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Flashcards
          </button>
        </div>

        {mode === 'flashcards' ? (
          <LessonFlashcards
            items={items}
            currentIndex={currentItemIndex}
            showHarakat={showHarakat}
            speechLang={activeSpeechLang}
            onIndexChange={(idx) => setCurrentItemIndex(idx)}
            onPracticeWithAI={(idx) => {
              setCurrentItemIndex(idx);
              setMode('practice');
            }}
          />
        ) : (
        <>
        {/* Active Prompt Card */}
        <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl p-4 sm:p-6 text-center space-y-3">
          <p className="text-[2rem] sm:text-[2.65rem] text-[var(--ink-primary)] font-arabic font-semibold leading-[1.75]" dir="rtl">
            {displayedArabic}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <ArabicSpeakButton
              text={ttsArabic}
              audioUrl={currentItem.audio_url}
              lang={activeSpeechLang}
              label="Listen"
              showSlowToggle
            />
          </div>

          {/* Compact single-row view toggles so Speak & input stay above the fold */}
          <div
            className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)]"
            role="group"
            aria-label="Phrase display toggles"
          >
            {currentItem.content_arabic_vocalized && (
              <button
                type="button"
                aria-pressed={showHarakat}
                onClick={() => updatePref('showHarakat', !showHarakat)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors touch-manipulation ${
                  showHarakat
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {showHarakat ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>Harakat</span>
              </button>
            )}
            {currentItem.content_english && (
              <button
                type="button"
                aria-pressed={showEnglish}
                onClick={() => setShowEnglish((v) => !v)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors touch-manipulation ${
                  showEnglish
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>EN</span>
              </button>
            )}
            {currentItem.content_transliteration && (
              <button
                type="button"
                aria-pressed={showTransliteration}
                onClick={() => updatePref('showTransliteration', !showTransliteration)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold transition-colors touch-manipulation ${
                  showTransliteration
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>Pronunciation</span>
              </button>
            )}
          </div>

          {showEnglish && currentItem.content_english && (
            <p className="text-lg sm:text-xl text-[var(--ink-primary)] font-semibold">
              {currentItem.content_english}
            </p>
          )}
          {showTransliteration && currentItem.content_transliteration && (
            <p className="text-base text-[var(--ink-muted)] italic">
              {currentItem.content_transliteration}
            </p>
          )}

          {currentItem.cultural_note && (
            <div className="mt-2 rounded-xl bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] px-4 py-3 text-sm text-[var(--accent-secondary-ink)] text-left leading-relaxed">
              <span className="font-semibold">Cultural note:</span> {currentItem.cultural_note}
            </div>
          )}
        </div>

        {/* Practice Composer */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Practice response input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isAgentReplying) {
                  e.preventDefault();
                  sendTurn(inputText, lastAudio);
                }
              }}
              dir="auto"
              className="flex-1 min-w-0 px-3.5 py-3 text-base bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl text-[var(--ink-primary)]"
              placeholder="Type or tap Speak…"
            />
            <button
              type="button"
              onClick={() => sendTurn(inputText, lastAudio)}
              disabled={isAgentReplying || (!inputText.trim() && !lastAudio)}
              className="inline-flex items-center px-5 py-3 min-h-[46px] text-base bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 text-[var(--accent-primary-ink)] font-semibold rounded-xl transition-colors shrink-0 touch-manipulation"
            >
              <Send className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Send
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <VoiceRecorder
              onResult={(t) => setInputText(t)}
              onRecordingComplete={handleRecordingComplete}
              onSendRecording={(blob) => sendTurn(inputText, blob)}
              isSending={isAgentReplying}
              onRecordingChange={() => {}}
              recordedAudio={lastAudio}
              onDiscardRecording={() => setLastAudio(null)}
              expectedText={currentItem.content_arabic}
              language={activeSpeechLang}
            />
            {lastAudio && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] tabular-nums">
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                Audio attached ({Math.max(1, Math.round(lastAudio.size / 1024))} KB)
                <button
                  type="button"
                  onClick={() => setLastAudio(null)}
                  className="hover:opacity-75"
                  aria-label="Discard attached audio"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        </div>

        {/* Suggested Reply Prompts & "I'm stuck" Hint */}
        {(promptSuggestions.length > 0 || latestTurn?.agent.hint) && (
          <div className="space-y-2.5">
            {promptSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--ink-muted)] inline-flex items-center">
                  <Sparkles className="w-3.5 h-3.5 mr-1 text-[var(--accent-secondary)]" aria-hidden="true" />
                  Try replying:
                </span>
                {promptSuggestions.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    dir="rtl"
                    onClick={() => setInputText(prompt)}
                    className="text-sm sm:text-base px-3.5 py-2 min-h-[40px] rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] hover:opacity-85 transition-opacity font-arabic"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {latestTurn?.agent.hint && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowHint((prev) => !prev)}
                  aria-expanded={showHint}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] hover:opacity-90 transition-opacity touch-manipulation"
                >
                  <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showHint ? 'Hide hint' : "I'm stuck — show hint"}</span>
                </button>

                {showHint && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] px-4 py-3">
                    <div className="space-y-0.5">
                      <p className="font-arabic text-lg font-semibold text-[var(--ink-primary)]" dir="rtl">
                        {latestTurn.agent.hint.arabic}
                      </p>
                      <p className="text-sm text-[var(--accent-secondary-ink)]">
                        {latestTurn.agent.hint.english}
                        {latestTurn.agent.hint.transliteration
                          ? ` · ${latestTurn.agent.hint.transliteration}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <ArabicSpeakButton
                        text={latestTurn.agent.hint.arabic}
                        lang={activeSpeechLang}
                        label="Listen"
                        disableServerFallback
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => setInputText(latestTurn.agent.hint!.arabic)}
                        className="px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-semibold bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] hover:border-[var(--accent-border)] transition-colors shrink-0"
                      >
                        Use hint
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isAgentReplying && (
          <p className="text-sm text-[var(--ink-muted)] text-center" aria-live="polite">
            {lastAudio ? 'Understanding your reply…' : 'Tutor is replying…'}
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-xl text-sm text-[var(--danger-ink)]"
          >
            {error}
          </div>
        )}

        {/* Conversation History (natural full-page scroll) */}
        {conversationHistory.length > 0 && (
          <div className="space-y-4 pt-3 border-t border-[var(--border-default)]">
            {conversationHistory.map((turn, idx) => (
              <div
                key={idx}
                ref={idx === conversationHistory.length - 1 ? latestReplyRef : null}
                className="space-y-2 scroll-mt-20"
              >
                <div className="flex justify-end">
                  <div className="bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] rounded-2xl rounded-br-sm px-4 py-3 max-w-[85%] text-base">
                    <p className="font-arabic text-lg" dir="rtl">{turn.user.text}</p>
                    {turn.user.hasAudio && (
                      <span className="block text-xs opacity-85 mt-0.5">
                        Voice recording analyzed
                      </span>
                    )}
                  </div>
                </div>

                <TutorReplyCard
                  agent={turn.agent}
                  speechLang={activeSpeechLang}
                  showHarakat={showHarakat}
                  showTransliteration={showTransliteration}
                />
              </div>
            ))}
          </div>
        )}

        {/* Item Navigation & Lesson Completion */}
        <div className="pt-4 border-t border-[var(--border-default)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={handlePreviousItem}
            disabled={currentItemIndex === 0}
            className="inline-flex items-center text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Previous Phrase
          </button>

          {isLastItem ? (
            <div className="flex flex-col sm:items-end gap-1.5">
              <button
                type="button"
                onClick={handleCompleteLesson}
                disabled={isCompleting || !canCompleteLesson}
                className="inline-flex items-center justify-center bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 text-[var(--accent-primary-ink)] font-semibold py-2.5 px-5 min-h-[44px] rounded-full transition-colors touch-manipulation"
              >
                <Check className="w-4 h-4 mr-2" aria-hidden="true" />
                {isCompleting ? 'Completing…' : 'Complete Lesson'}
              </button>
              {!canCompleteLesson && (
                <span className="text-xs text-[var(--warning-ink)]">
                  Practice at least 1 spoken or typed turn to unlock completion.
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleNextItem}
              className="inline-flex items-center justify-center px-5 py-2.5 min-h-[42px] bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] font-semibold rounded-full hover:opacity-90 transition-opacity text-sm"
            >
              Next Phrase
              <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
            </button>
          )}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
