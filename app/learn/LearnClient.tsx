'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import VoiceRecorder from '@/components/audio/VoiceRecorder';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import PronunciationFeedback from '@/components/feedback/PronunciationFeedback';
import type { LessonPracticeData } from '@/lib/services/curriculumService';
import type { PersistedConversationTurn } from '@/lib/services/conversationService';
import type { AgentResponse, AIQuotaStatus, TeachingAction } from '@/types/agent';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Eye,
  EyeOff,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

interface LearnClientProps {
  practiceData: LessonPracticeData;
  speechLang: string;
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

const TEACHING_BADGE_STYLES: Record<TeachingAction['type'], string> = {
  explain: 'bg-blue-100 text-blue-800',
  correct: 'bg-amber-100 text-amber-800',
  encourage: 'bg-green-100 text-green-800',
  challenge: 'bg-purple-100 text-purple-800',
  suggest: 'bg-indigo-100 text-indigo-800',
};

export default function LearnClient({
  practiceData,
  speechLang,
  initialTurns = [],
  initialQuota = null,
}: LearnClientProps) {
  const router = useRouter();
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

  const [showEnglish, setShowEnglish] = useState(true);
  const [showTransliteration, setShowTransliteration] = useState(true);

  const [practicedTurnCount, setPracticedTurnCount] = useState(() => initialTurns.length);
  const [sessionScores, setSessionScores] = useState<number[]>(() =>
    extractInitialScores(initialTurns)
  );
  const [quota, setQuota] = useState<AIQuotaStatus | null>(initialQuota);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completionSummary, setCompletionSummary] = useState<CompletionSummary | null>(null);

  // Sync state when navigating to a different lesson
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
        formData.append('audio', audio, 'recording.webm');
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
        throw new Error(data.error || 'Agent API request failed');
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
    setError(null);
    if (currentItemIndex < items.length - 1) {
      setCurrentItemIndex((prev) => prev + 1);
    }
  };

  const handlePreviousItem = () => {
    setLastAudio(null);
    setInputText('');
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
      <main className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 py-10 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
            <Award className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {completionSummary.curriculumCompleted
              ? 'Curriculum Completed! 🎉'
              : 'Lesson Completed!'}
          </h1>
          <p className="text-gray-600 mt-1">{lesson.title}</p>

          <div className="grid grid-cols-2 gap-4 my-6">
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="text-xs uppercase text-gray-500 font-semibold">Best Score</div>
              <div className="text-2xl font-bold text-blue-700 mt-1">
                {completionSummary.bestScore !== null
                  ? `${Math.round(completionSummary.bestScore * 100)}%`
                  : 'Text Practice'}
              </div>
            </div>
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
              <div className="text-xs uppercase text-gray-500 font-semibold">Total Turns</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {completionSummary.attempts}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {completionSummary.nextLessonId && enrollmentId && (
              <Link
                href={`/learn?lessonId=${completionSummary.nextLessonId}&enrollmentId=${enrollmentId}`}
                className="w-full inline-flex items-center justify-center px-5 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors"
              >
                Continue to Next Lesson
                {completionSummary.nextLessonTitle
                  ? `: ${completionSummary.nextLessonTitle}`
                  : ''}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            )}
            {lesson.curriculum_id && (
              <Link
                href={`/curricula/${lesson.curriculum_id}`}
                className="w-full inline-flex items-center justify-center px-5 py-2.5 bg-gray-100 text-gray-800 font-semibold rounded-lg hover:bg-gray-200 transition-colors"
              >
                Back to {lesson.curriculum_name}
              </Link>
            )}
            <Link
              href="/dashboard"
              className="text-sm font-medium text-blue-600 hover:text-blue-800 mt-1"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const latestTurn = conversationHistory[conversationHistory.length - 1];
  const promptSuggestions =
    latestTurn?.agent.nextPrompts && latestTurn.agent.nextPrompts.length > 0
      ? latestTurn.agent.nextPrompts
      : latestTurn?.agent.suggestedTopics || [];

  const progressPct = items.length > 0 ? Math.round(((currentItemIndex + 1) / items.length) * 100) : 0;

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-xl p-6 sm:p-8">
        {/* Lesson Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            {lesson.curriculum_id ? (
              <Link
                href={`/curricula/${lesson.curriculum_id}`}
                className="text-xs font-semibold uppercase tracking-wide text-blue-600 hover:underline"
              >
                {lesson.curriculum_name}
              </Link>
            ) : (
              <span className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                {lesson.curriculum_name}
              </span>
            )}
            <h1 className="text-2xl font-bold text-gray-900">{lesson.title}</h1>
            {lesson.objective && <p className="text-sm text-gray-600 mt-0.5">{lesson.objective}</p>}
          </div>
          {progress?.best_score !== null && progress?.best_score !== undefined && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-green-100 text-green-800">
              Best Score: {Math.round(progress.best_score * 100)}%
            </span>
          )}
        </div>

        {/* Item Progress Bar */}
        <div className="mb-6">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-gray-500 mb-1">
            <span>
              Phrase {currentItemIndex + 1} of {items.length}
            </span>
            <div className="flex items-center gap-3">
              {quota && (
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
                  AI turns left today: {quota.remaining}/{quota.limit}
                </span>
              )}
              <span>Practiced turns this session: {practicedTurnCount}</span>
              {totalSavedTurns > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={isClearingChat}
                  className="inline-flex items-center gap-1 text-gray-500 hover:text-red-600 disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isClearingChat ? 'Clearing...' : 'Clear Chat'}</span>
                </button>
              )}
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Active Prompt Card */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 mb-5 text-center">
          <p className="text-3xl sm:text-4xl text-gray-900 font-arabic mb-3" dir="rtl">
            {currentItem.content_arabic}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
            <ArabicSpeakButton
              text={currentItem.content_arabic}
              lang={speechLang}
              label="Listen"
            />
            {currentItem.content_english && (
              <button
                type="button"
                onClick={() => setShowEnglish((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
              >
                {showEnglish ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showEnglish ? 'Hide English' : 'Show English'}
              </button>
            )}
            {currentItem.content_transliteration && (
              <button
                type="button"
                onClick={() => setShowTransliteration((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
              >
                {showTransliteration ? 'Hide Pronunciation' : 'Show Pronunciation'}
              </button>
            )}
          </div>

          {showEnglish && currentItem.content_english && (
            <p className="text-base text-gray-700 font-medium">{currentItem.content_english}</p>
          )}
          {showTransliteration && currentItem.content_transliteration && (
            <p className="text-sm text-gray-500 italic mt-1">
              {currentItem.content_transliteration}
            </p>
          )}
        </div>

        {/* Practice Composer */}
        <div className="space-y-3 mb-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isAgentReplying) {
                  e.preventDefault();
                  sendTurn(inputText, lastAudio);
                }
              }}
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="اكتب ردك بالعربية أو استخدم الميكروفون"
            />
            <button
              type="button"
              onClick={() => sendTurn(inputText, lastAudio)}
              disabled={isAgentReplying || (!inputText.trim() && !lastAudio)}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
            >
              <Send className="w-4 h-4 mr-1.5" />
              Send
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <VoiceRecorder
              onResult={(t) => setInputText(t)}
              onRecordingComplete={handleRecordingComplete}
              onRecordingChange={() => {}}
              recordedAudio={lastAudio}
              onDiscardRecording={() => setLastAudio(null)}
              expectedText={currentItem.content_arabic}
              language={speechLang}
            />
            {lastAudio && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Mic className="w-3.5 h-3.5" />
                Audio attached ({Math.max(1, Math.round(lastAudio.size / 1024))} KB)
                <button
                  type="button"
                  onClick={() => setLastAudio(null)}
                  className="hover:text-emerald-950"
                  aria-label="Discard attached audio"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
        </div>

        {/* Suggested Reply Prompts */}
        {promptSuggestions.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500 inline-flex items-center">
              <Sparkles className="w-3.5 h-3.5 mr-1 text-amber-500" />
              Try replying:
            </span>
            {promptSuggestions.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setInputText(prompt)}
                className="text-xs px-3 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 transition-colors font-arabic"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {isAgentReplying && (
          <p className="text-sm text-gray-500 text-center my-3">AI tutor is replying...</p>
        )}
        {error && (
          <div className="my-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Conversation History */}
        {conversationHistory.length > 0 && (
          <div className="mt-5 space-y-4 max-h-96 overflow-y-auto pr-1">
            {conversationHistory.map((turn, idx) => (
              <div key={idx} className="space-y-2">
                <div className="flex justify-end">
                  <div className="bg-blue-600 text-white rounded-2xl rounded-br-sm px-4 py-2 max-w-[85%] text-sm">
                    <p className="font-arabic">{turn.user.text}</p>
                    {turn.user.hasAudio && (
                      <span className="block text-[11px] text-blue-100 mt-0.5">
                        Voice recording analyzed
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-gray-100 border border-gray-200 rounded-2xl rounded-bl-sm p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-base text-gray-900 font-arabic font-medium" dir="rtl">
                      {turn.agent.response}
                    </p>
                    <ArabicSpeakButton
                      text={turn.agent.response}
                      lang={speechLang}
                      label="Listen"
                    />
                  </div>

                  {turn.agent.translation && (
                    <p className="text-sm text-gray-600">{turn.agent.translation}</p>
                  )}

                  {turn.agent.teaching && turn.agent.teaching.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {turn.agent.teaching.map((tip, tIdx) => (
                        <div key={tIdx} className="flex items-start gap-2 text-xs text-gray-700">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold capitalize shrink-0 ${
                              TEACHING_BADGE_STYLES[tip.type] || 'bg-gray-200 text-gray-800'
                            }`}
                          >
                            {tip.type}
                          </span>
                          <span>{tip.content}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {turn.agent.pronunciationFeedback && (
                    <PronunciationFeedback feedback={turn.agent.pronunciationFeedback} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Item Navigation & Lesson Completion */}
        <div className="mt-6 pt-4 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={handlePreviousItem}
            disabled={currentItemIndex === 0}
            className="inline-flex items-center text-sm font-medium text-gray-600 hover:text-gray-900 disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Previous Phrase
          </button>

          {isLastItem ? (
            <div className="flex flex-col sm:items-end gap-1">
              <button
                type="button"
                onClick={handleCompleteLesson}
                disabled={isCompleting || !canCompleteLesson}
                className="inline-flex items-center justify-center bg-green-600 text-white font-semibold py-2.5 px-5 rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:text-gray-600 transition-colors"
              >
                <Check className="w-4 h-4 mr-2" />
                {isCompleting ? 'Completing...' : 'Complete Lesson'}
              </button>
              {!canCompleteLesson && (
                <span className="text-xs text-amber-700">
                  Practice at least 1 spoken or typed turn to unlock completion.
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleNextItem}
              className="inline-flex items-center justify-center px-4 py-2 bg-blue-50 text-blue-700 font-semibold rounded-lg hover:bg-blue-100 transition-colors text-sm"
            >
              Next Phrase
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
