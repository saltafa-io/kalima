'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { AgentResponse, TeachingAction } from '@/types/agent';
import { DEMO_SCENARIOS, type DemoScenario } from '@/lib/ai/demoResponder';
import VoiceRecorder from '@/components/audio/VoiceRecorder';
import ArabicSpeakButton from '@/components/audio/ArabicSpeakButton';
import PronunciationFeedback from '@/components/feedback/PronunciationFeedback';
import { ArrowRight, Mic, Send, Sparkles, X } from 'lucide-react';

type DemoTurn = {
  user: { text: string; hasAudio: boolean };
  agent: AgentResponse;
};

const TEACHING_BADGE_STYLES: Record<TeachingAction['type'], string> = {
  explain: 'bg-blue-100 text-blue-800',
  correct: 'bg-amber-100 text-amber-800',
  encourage: 'bg-green-100 text-green-800',
  challenge: 'bg-purple-100 text-purple-800',
  suggest: 'bg-indigo-100 text-indigo-800',
};

export default function DemoPage() {
  const [selectedScenario, setSelectedScenario] = useState<DemoScenario>(DEMO_SCENARIOS[0]);
  const [inputText, setInputText] = useState('');
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<DemoTurn[]>([]);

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
    <main className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white/95 backdrop-blur-md rounded-2xl shadow-xl p-6 sm:p-8">
        <div className="mb-6">
          <span className="inline-block text-xs font-semibold uppercase tracking-wide text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full mb-2">
            Interactive Demo (Simulated Backend)
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Try the Arabic AI Tutor</h1>
          <p className="text-sm text-gray-600 mt-1">
            Pick a phrase below, listen to its pronunciation, and reply by voice or text — no account required.
          </p>
        </div>

        {/* Starter Scenarios */}
        <div className="mb-4">
          <div className="flex flex-wrap gap-2 mb-3">
            {DEMO_SCENARIOS.map((scenario) => {
              const active = selectedScenario.id === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedScenario(scenario)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {scenario.label}
                </button>
              );
            })}
          </div>

          <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-center">
            <p className="text-2xl sm:text-3xl font-arabic text-gray-900 mb-2" dir="rtl">
              {selectedScenario.arabic}
            </p>
            <p className="text-sm font-medium text-gray-700">{selectedScenario.english}</p>
            <p className="text-xs italic text-gray-500 mt-0.5 mb-3">
              {selectedScenario.transliteration}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <ArabicSpeakButton
                text={selectedScenario.arabic}
                lang="ar-SA"
                label="Listen"
                disableServerFallback
              />
              <button
                type="button"
                onClick={() => setInputText(selectedScenario.arabic)}
                className="text-xs px-3 py-1 rounded-full bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium"
              >
                Use phrase in input
              </button>
            </div>
          </div>
        </div>

        {/* Input Composer */}
        <div className="space-y-3 mb-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !loading) {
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
              disabled={loading || (!inputText.trim() && !lastAudio)}
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
            >
              <Send className="w-4 h-4 mr-1.5" />
              {loading ? 'Sending...' : 'Send'}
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
              language="ar-SA"
            />
            {lastAudio && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Mic className="w-3.5 h-3.5" />
                Ready ({Math.max(1, Math.round(lastAudio.size / 1024))} KB)
                <button
                  type="button"
                  onClick={() => setLastAudio(null)}
                  aria-label="Remove attached recording"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
        </div>

        {replySuggestions.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500 inline-flex items-center">
              <Sparkles className="w-3.5 h-3.5 mr-1 text-amber-500" />
              Next replies:
            </span>
            {replySuggestions.map((prompt, idx) => (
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

        {loading && <p className="text-sm text-gray-500 text-center my-3">Processing...</p>}
        {error && (
          <div className="my-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Conversation History */}
        {history.length > 0 && (
          <div className="mt-5 space-y-4 max-h-96 overflow-y-auto pr-1">
            {history.map((turn, idx) => (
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
                      lang="ar-SA"
                      label="Listen"
                      disableServerFallback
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

        {/* Sign-in CTA */}
        <div className="mt-6 pt-5 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-gray-600">
            Ready for structured lessons, dialect tuning, and progress tracking?
          </p>
          <Link
            href="/auth"
            className="inline-flex items-center justify-center px-4 py-2 bg-gradient-to-r from-orange-500 to-red-500 text-white text-sm font-semibold rounded-lg hover:from-orange-600 hover:to-red-600 transition-colors shrink-0"
          >
            Sign in with Google
            <ArrowRight className="w-4 h-4 ml-1.5" />
          </Link>
        </div>
      </div>
    </main>
  );
}
