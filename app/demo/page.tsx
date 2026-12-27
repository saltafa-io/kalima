'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { AgentResponse } from '@/types/agent';
import { DEMO_SCENARIOS, type DemoScenario } from '@/lib/ai/demoResponder';
import { getPresetAudioUrl } from '@/lib/ai/speechPresets';
import VoiceRecorder from '@/components/audio/VoiceRecorder';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import TutorReplyCard from '@/components/conversation/TutorReplyCard';
import { ArrowRight, Eye, EyeOff, Lightbulb, Mic, Send, Sparkles, X } from 'lucide-react';

type DemoTurn = {
  user: { text: string; hasAudio: boolean };
  agent: AgentResponse;
};

export default function DemoPage() {
  const [selectedScenario, setSelectedScenario] = useState<DemoScenario>(DEMO_SCENARIOS[0]);
  const [showHarakat, setShowHarakat] = useState<boolean>(true);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [inputText, setInputText] = useState('');
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<DemoTurn[]>([]);
  const latestReplyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (history.length > 0) {
      latestReplyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [history.length]);

  const sendTurn = async (text: string, audio?: Blob | null) => {
    const trimmed = text.trim();
    const hasAudio = Boolean(audio && audio.size > 0);
    if (!trimmed && !hasAudio) return;

    setError(null);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('input', trimmed);
      formData.append('expectedText', selectedScenario.arabic);
      formData.append(
        'history',
        JSON.stringify(
          history.map((turn) => ({
            userText: turn.user.text,
            assistantText: turn.agent.response,
          }))
        )
      );
      if (hasAudio && audio) {
        formData.append('audio', audio, 'recording.webm');
      }

      const res = await fetch('/api/demo', {
        method: 'POST',
        body: formData,
      });

      const data: AgentResponse = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Demo request failed');
      }

      setHistory((prev) => [
        ...prev,
        {
          user: { text: trimmed || '(Voice recording)', hasAudio },
          agent: data,
        },
      ]);
      setInputText('');
      setLastAudio(null);
      setShowHint(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRecordingComplete = (blob: Blob) => {
    setLastAudio(blob);
  };

  const latestTurn = history[history.length - 1];
  const replySuggestions = latestTurn?.agent.nextPrompts || [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-2xl mx-auto surface-card rounded-3xl p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-primary)] bg-[var(--accent-soft)] border border-[var(--accent-border)] px-2.5 py-1 rounded-full whitespace-nowrap">
              Voice Sandbox · No Sign-In
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
              Try the Arabic AI Tutor
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Choose a GCC, Omani, or workplace phrase, listen, and practice by voice or text.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHarakat((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-default)] hover:text-[var(--ink-primary)] transition-colors shrink-0 touch-manipulation"
          >
            {showHarakat ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{showHarakat ? 'Hide Harakat' : 'Show Harakat'}</span>
          </button>
        </div>

        {/* Starter Scenarios */}
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
            {DEMO_SCENARIOS.map((scenario) => {
              const active = selectedScenario.id === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedScenario(scenario)}
                  className={`px-3.5 py-2 min-h-[38px] rounded-full text-sm font-semibold border transition-colors touch-manipulation ${
                    active
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-default)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {scenario.label}
                </button>
              );
            })}
          </div>

          <div className="bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-2xl p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-[var(--ink-muted)]">{selectedScenario.label}</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border border-[var(--accent-secondary-border)] font-semibold">
                {selectedScenario.dialectLabel}
              </span>
            </div>

            <div className="text-center space-y-1.5">
              <p className="text-[2rem] sm:text-[2.5rem] font-arabic font-semibold text-[var(--ink-primary)] leading-[1.85]" dir="rtl">
                {showHarakat ? selectedScenario.arabicVocalized : selectedScenario.arabic}
              </p>
              <p className="text-lg font-semibold text-[var(--ink-primary)]">{selectedScenario.english}</p>
              <p className="text-base italic text-[var(--ink-muted)]">
                {selectedScenario.transliteration}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <ArabicSpeakButton
                text={selectedScenario.arabicVocalized}
                audioUrl={getPresetAudioUrl(selectedScenario.id)}
                presetId={selectedScenario.id}
                lang={selectedScenario.speechLang}
                label="Listen"
                showSlowToggle
              />
              <button
                type="button"
                onClick={() => setInputText(selectedScenario.arabic)}
                className="text-sm px-4 py-2 min-h-[42px] rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-semibold transition-colors"
              >
                Use phrase in input
              </button>
            </div>

            {selectedScenario.culturalNote && (
              <p className="text-sm text-[var(--accent-secondary-ink)] bg-[var(--accent-secondary-soft)]/70 border border-[var(--accent-secondary-border)] rounded-xl px-4 py-3 text-left leading-relaxed">
                <span className="font-semibold">Tip:</span> {selectedScenario.culturalNote}
              </p>
            )}
          </div>
        </div>

        {/* Input Composer */}
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Arabic reply input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !loading) {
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
              disabled={loading || (!inputText.trim() && !lastAudio)}
              className="inline-flex items-center px-5 py-3 min-h-[46px] text-base bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 text-[var(--accent-primary-ink)] font-semibold rounded-xl transition-colors shrink-0 touch-manipulation"
            >
              <Send className="w-4 h-4 mr-1.5" aria-hidden="true" />
              {loading ? 'Sending…' : 'Send'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <VoiceRecorder
              onResult={(t) => setInputText(t)}
              onRecordingChange={() => {}}
              onRecordingComplete={handleRecordingComplete}
              recordedAudio={lastAudio}
              onDiscardRecording={() => setLastAudio(null)}
              expectedText={selectedScenario.arabic}
              language={selectedScenario.speechLang}
            />
            {lastAudio && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--success-soft)] text-[var(--success-ink)] border border-[var(--success-border)] tabular-nums">
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                Ready ({Math.max(1, Math.round(lastAudio.size / 1024))} KB)
                <button
                  type="button"
                  onClick={() => setLastAudio(null)}
                  aria-label="Remove attached recording"
                  className="hover:opacity-75"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        </div>

        {(replySuggestions.length > 0 || latestTurn?.agent.hint) && (
          <div className="space-y-2.5">
            {replySuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--ink-muted)] inline-flex items-center">
                  <Sparkles className="w-3.5 h-3.5 mr-1 text-[var(--accent-secondary)]" aria-hidden="true" />
                  Next replies:
                </span>
                {replySuggestions.map((prompt, idx) => (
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
                    <button
                      type="button"
                      onClick={() => setInputText(latestTurn.agent.hint!.arabic)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-default)] hover:border-[var(--accent-border)] transition-colors shrink-0"
                    >
                      Use hint
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {loading && (
          <p className="text-sm text-[var(--ink-muted)] text-center" aria-live="polite">
            Processing…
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
        {history.length > 0 && (
          <div className="space-y-4 pt-3 border-t border-[var(--border-default)]">
            {history.map((turn, idx) => (
              <div
                key={idx}
                ref={idx === history.length - 1 ? latestReplyRef : null}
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
                  speechLang={selectedScenario.speechLang}
                  showHarakat={showHarakat}
                  disableServerFallback
                />
              </div>
            ))}
          </div>
        )}

        {/* Sign-in CTA */}
        <div className="pt-5 border-t border-[var(--border-default)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-[var(--ink-secondary)]">
            Ready for structured GCC &amp; Omani lessons, saved chats, and local timezone streaks?
          </p>
          <Link
            href="/auth"
            className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] text-sm font-semibold rounded-full transition-colors shrink-0"
          >
            Sign in with Google
            <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
