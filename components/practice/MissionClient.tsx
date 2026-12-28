'use client';

import React, { useEffect, useRef, useState } from 'react';
import VoiceRecorder from '@/components/audio/VoiceRecorder';
import TutorReplyCard from '@/components/conversation/TutorReplyCard';
import ArabicChunkPills from '@/components/conversation/ArabicChunkPills';
import { useLearningPrefs } from '@/lib/hooks/useLearningPrefs';
import { useTabCacheActions } from '@/components/tabs/TabShellContext';
import { trackEvent } from '@/lib/analytics/trackEvent';
import {
  getMissionById,
  getMissionOpenerAudioUrl,
  ROLEPLAY_MISSIONS,
  type RoleplayMission,
} from '@/lib/content/missions';
import type { MissionProgressRecord } from '@/lib/services/missionProgressService';
import type { AgentResponse, AIQuotaStatus } from '@/types/agent';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Lightbulb,
  Mic,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';

interface MissionClientProps {
  initialMissionId?: string | null;
  initialPrefill?: string;
  initialProgress: MissionProgressRecord[];
  initialQuota?: AIQuotaStatus | null;
  onSwitchToBuilder: () => void;
}

type MissionTurn = {
  user: { text: string; hasAudio: boolean };
  agent: AgentResponse;
};

export default function MissionClient({
  initialMissionId = null,
  initialPrefill = '',
  initialProgress,
  initialQuota = null,
  onSwitchToBuilder,
}: MissionClientProps) {
  const [progressMap, setProgressMap] = useState<Map<string, MissionProgressRecord>>(
    () => new Map(initialProgress.map((p) => [p.missionId, p]))
  );
  const [activeMission, setActiveMission] = useState<RoleplayMission | null>(() =>
    getMissionById(initialMissionId)
  );
  const [turns, setTurns] = useState<MissionTurn[]>([]);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [inputText, setInputText] = useState(initialPrefill);
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const { prefs, updatePref } = useLearningPrefs();
  const { invalidateTabs } = useTabCacheActions();
  const showHarakat = prefs.showHarakat;
  const [openerEnglishRevealed, setOpenerEnglishRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isSavingCompletion, setIsSavingCompletion] = useState(false);
  const [missionSaved, setMissionSaved] = useState(false);
  const [quota, setQuota] = useState<AIQuotaStatus | null>(initialQuota);
  const [error, setError] = useState<string | null>(null);
  const latestReplyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (turns.length > 0) {
      latestReplyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [turns.length]);

  useEffect(() => {
    const matched = getMissionById(initialMissionId);
    if (matched) {
      setActiveMission(matched);
      setTurns([]);
      setCompletedSteps([]);
      setMissionSaved(false);
      setOpenerEnglishRevealed(false);
      setShowHint(false);
      setError(null);
      setLastAudio(null);
    }
    if (initialPrefill) {
      setInputText(initialPrefill);
    }
  }, [initialMissionId, initialPrefill]);

  const startMission = (mission: RoleplayMission, prefill = '') => {
    setActiveMission(mission);
    setTurns([]);
    setCompletedSteps([]);
    setInputText(prefill);
    setLastAudio(null);
    setOpenerEnglishRevealed(false);
    setShowHint(false);
    setMissionSaved(false);
    setError(null);
    trackEvent('mission_started', { missionId: mission.id, dialect: mission.dialect });
  };

  const persistCompletion = async (missionId: string, turnsUsed: number) => {
    setIsSavingCompletion(true);
    try {
      const res = await fetch('/api/missions/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId, turnsUsed }),
      });
      const payload = (await res.json()) as {
        progress?: MissionProgressRecord;
        error?: string;
      };
      if (res.ok && payload.progress) {
        const saved = payload.progress;
        setProgressMap((prev) => {
          const next = new Map(prev);
          next.set(saved.missionId, saved);
          return next;
        });
        setMissionSaved(true);
        invalidateTabs(['dashboard', 'practice']);
        trackEvent('mission_completed', { missionId, turnsUsed });
      }
    } catch (err) {
      console.warn('Could not save mission completion:', err);
    } finally {
      setIsSavingCompletion(false);
    }
  };

  const sendTurn = async (text: string, audio?: Blob | null) => {
    if (!activeMission) return;
    const trimmedText = text.trim();
    const hasAudio = Boolean(audio && audio.size > 0);
    if (!trimmedText && !hasAudio) return;

    setError(null);
    setIsReplying(true);

    try {
      const formData = new FormData();
      formData.append('input', trimmedText);
      formData.append('missionId', activeMission.id);
      formData.append('missionCompletedSteps', JSON.stringify(completedSteps));

      const nextUnfinished = activeMission.steps.find((_, idx) => !completedSteps.includes(idx));
      if (nextUnfinished?.sampleArabic) {
        formData.append('expectedText', nextUnfinished.sampleArabic);
      }

      const historyPayload = [
        { userText: '(Mission started)', assistantText: activeMission.opener.arabic },
        ...turns.map((t) => ({ userText: t.user.text, assistantText: t.agent.response })),
      ];
      formData.append('history', JSON.stringify(historyPayload));

      if (hasAudio && audio) {
        const ext = audio.type?.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
        formData.append('audio', audio, `recording.${ext}`);
      }

      const res = await fetch('/api/agent', { method: 'POST', body: formData });
      const data: AgentResponse = await res.json();
      if (data.quota) {
        setQuota(data.quota);
        invalidateTabs(['practice']);
      }
      if (!res.ok || data.error) {
        const base = data.error || 'Roleplay request failed';
        throw new Error(data.details ? `${base}: ${data.details}` : base);
      }

      const displayedUser = trimmedText || data.transcribedText || '(Voice recording)';
      const updatedTurns = [
        ...turns,
        { user: { text: displayedUser, hasAudio }, agent: data },
      ];
      setTurns(updatedTurns);
      setInputText('');
      setLastAudio(null);
      setShowHint(false);

      const mergedSteps = Array.from(
        new Set([...completedSteps, ...(data.completedStepIndices || [])])
      ).sort((a, b) => a - b);
      setCompletedSteps(mergedSteps);

      if (mergedSteps.length === activeMission.steps.length && !missionSaved) {
        await persistCompletion(activeMission.id, updatedTurns.length);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsReplying(false);
    }
  };

  if (!activeMission) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">
          Pick a real GCC scene. Complete all 3 communication goals — each local speaks with their own voice.
        </p>

        <div className="grid grid-cols-1 gap-3">
          {ROLEPLAY_MISSIONS.map((mission) => {
            const done = progressMap.get(mission.id);
            return (
              <button
                key={mission.id}
                type="button"
                onClick={() => startMission(mission)}
                className="text-left w-full rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-default)] hover:border-[var(--accent-border)] p-5 transition-colors touch-manipulation space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]">
                      {mission.dialectLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-default)]">
                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                      {mission.voiceLabel}
                    </span>
                  </div>
                  {done && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Done ×{done.completions}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-[var(--ink-primary)]">{mission.title}</h3>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    {mission.personaRole} · {mission.setting}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {mission.steps.map((step, idx) => (
                    <span
                      key={step.id}
                      className="text-xs px-2.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-muted)]"
                    >
                      {idx + 1}. {step.label}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const allStepsDone = completedSteps.length === activeMission.steps.length;
  const latestTurn = turns[turns.length - 1];
  const activeHint = latestTurn?.agent.hint || activeMission.opener.hint;
  const promptSuggestions =
    latestTurn?.agent.nextPrompts && latestTurn.agent.nextPrompts.length > 0
      ? latestTurn.agent.nextPrompts
      : activeMission.starterReplies;

  return (
    <div className="space-y-5">
      {/* Top mission bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveMission(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          All Missions
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {quota && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] tabular-nums">
              AI turns left: {quota.remaining}/{quota.limit}
            </span>
          )}
          <button
            type="button"
            onClick={() => updatePref('showHarakat', !showHarakat)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-secondary)]"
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

      {/* 3-step mission checklist */}
      <div className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-default)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[var(--ink-primary)]">{activeMission.title}</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Speaking with {activeMission.personaName} ({activeMission.personaRole}) ·{' '}
              {activeMission.dialectLabel}
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] tabular-nums">
            {completedSteps.length} / {activeMission.steps.length} goals
          </span>
        </div>

        <ul className="space-y-1.5" aria-label="Mission checklist">
          {activeMission.steps.map((step, idx) => {
            const checked = completedSteps.includes(idx);
            return (
              <li key={step.id} className="flex items-center gap-2 text-sm">
                {checked ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--success-ink)] shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--border-strong)] shrink-0" aria-hidden="true" />
                )}
                <span
                  className={
                    checked
                      ? 'text-[var(--success-ink)] font-semibold line-through decoration-[var(--success-ink)]/50'
                      : 'text-[var(--ink-secondary)]'
                  }
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Mission Complete banner */}
      {allStepsDone && (
        <div className="rounded-2xl bg-[var(--success-soft)] border border-[var(--success-border)] p-5 space-y-3 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--bg-surface)] text-[var(--success-ink)] border border-[var(--success-border)]">
            <Award className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-[var(--success-ink)]">Mission Complete!</h3>
            <p className="text-sm text-[var(--ink-secondary)] mt-0.5">
              You finished {activeMission.title} in {turns.length} turn
              {turns.length === 1 ? '' : 's'}
              {isSavingCompletion ? ' · Saving…' : missionSaved ? ' · Saved to your profile!' : '.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveMission(null)}
              className="px-4 py-2 min-h-[40px] rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] text-sm font-semibold"
            >
              Try Another Mission
            </button>
            <button
              type="button"
              onClick={onSwitchToBuilder}
              className="px-4 py-2 min-h-[40px] rounded-full bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] text-sm font-semibold"
            >
              Back to Sentence Builder
            </button>
          </div>
        </div>
      )}

      {/* Natural full-page conversation thread */}
      <div className="space-y-4">
        {/* Pre-cached opener bubble */}
        <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl rounded-bl-sm p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
            <p
              className="text-xl sm:text-2xl font-arabic font-semibold text-[var(--ink-primary)] leading-[1.8]"
              dir="rtl"
            >
              {showHarakat ? activeMission.opener.arabicVocalized : activeMission.opener.arabic}
            </p>
            <ArabicSpeakButton
              text={activeMission.opener.arabicVocalized}
              audioUrl={getMissionOpenerAudioUrl(activeMission.id)}
              voice={activeMission.voice}
              lang={activeMission.speechLang}
              label="Listen"
              showSlowToggle
            />
          </div>
          <p className="text-sm italic text-[var(--ink-muted)]">
            {activeMission.opener.transliteration}
          </p>
          <ArabicChunkPills
            chunks={activeMission.opener.chunks}
            lang={activeMission.speechLang}
            ariaLabel="Mission opener breakdown"
          />
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setOpenerEnglishRevealed((prev) => !prev)}
              aria-expanded={openerEnglishRevealed}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-border)] transition-colors touch-manipulation"
            >
              {openerEnglishRevealed ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{openerEnglishRevealed ? 'Hide English' : 'Show English'}</span>
            </button>
            {openerEnglishRevealed && (
              <p className="text-base text-[var(--ink-secondary)] leading-relaxed">
                {activeMission.opener.english}
              </p>
            )}
          </div>
        </div>

        {turns.map((turn, idx) => (
          <div
            key={idx}
            ref={idx === turns.length - 1 ? latestReplyRef : null}
            className="space-y-2.5 scroll-mt-20"
          >
            <div className="flex justify-end">
              <div className="bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] rounded-2xl rounded-br-sm px-4 py-3 max-w-[85%] text-base">
                <p className="font-arabic text-lg" dir="rtl">{turn.user.text}</p>
                {turn.user.hasAudio && (
                  <span className="block text-xs opacity-85 mt-0.5">Voice recording analyzed</span>
                )}
              </div>
            </div>
            <TutorReplyCard
              agent={turn.agent}
              speechLang={activeMission.speechLang}
              voice={activeMission.voice}
              showHarakat={showHarakat}
            />
          </div>
        ))}
      </div>

      {/* Composer */}
      <div className="space-y-3 pt-2 border-t border-[var(--border-default)]">
        <div className="flex gap-2">
          <input
            type="text"
            aria-label="Roleplay reply input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isReplying) {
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
            disabled={isReplying || (!inputText.trim() && !lastAudio)}
            className="inline-flex items-center px-5 py-3 min-h-[46px] text-base bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 text-[var(--accent-primary-ink)] font-semibold rounded-xl transition-colors shrink-0 touch-manipulation"
          >
            <Send className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Send
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <VoiceRecorder
            onResult={(t) => setInputText(t)}
            onRecordingChange={() => {}}
            onRecordingComplete={(blob) => setLastAudio(blob)}
            onSendRecording={(blob) => sendTurn(inputText, blob)}
            isSending={isReplying}
            recordedAudio={lastAudio}
            onDiscardRecording={() => setLastAudio(null)}
            expectedText={activeMission.steps[completedSteps.length]?.sampleArabic}
            language={activeMission.speechLang}
          />
          {lastAudio && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] tabular-nums">
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              Ready ({Math.max(1, Math.round(lastAudio.size / 1024))} KB)
              <button
                type="button"
                onClick={() => setLastAudio(null)}
                aria-label="Discard attached audio"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </span>
          )}
        </div>

        {/* Starter chips & Hint */}
        <div className="space-y-2.5">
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
                  className="text-sm px-3 py-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] font-arabic"
                >
                {prompt}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              aria-expanded={showHint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)]"
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showHint ? 'Hide hint' : "I'm stuck — show hint"}</span>
            </button>
            {showHint && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] px-4 py-3">
                <div>
                  <p className="font-arabic text-lg font-semibold text-[var(--ink-primary)]" dir="rtl">
                    {activeHint.arabic}
                  </p>
                  <p className="text-sm text-[var(--accent-secondary-ink)]">
                    {activeHint.english}
                    {activeHint.transliteration ? ` · ${activeHint.transliteration}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <ArabicSpeakButton
                    text={activeHint.arabic}
                    lang={activeMission.speechLang}
                    label="Listen"
                    disableServerFallback
                    compact
                  />
                  <button
                    type="button"
                    onClick={() => setInputText(activeHint.arabic)}
                    className="px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-semibold bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] shrink-0"
                  >
                    Use hint
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {isReplying && (
          <p className="text-sm text-[var(--ink-muted)] text-center" aria-live="polite">
            {lastAudio ? 'Understanding your reply…' : `${activeMission.personaName} is replying…`}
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
      </div>
    </div>
  );
}
