'use client';

import React, { useState } from 'react';
import SentenceBuilder from '@/components/practice/SentenceBuilder';
import MissionClient from '@/components/practice/MissionClient';
import type { BuilderDialect } from '@/lib/content/sentenceFrames';
import type { MissionProgressRecord } from '@/lib/services/missionProgressService';
import type { AIQuotaStatus } from '@/types/agent';
import { Blocks, MessageCircle } from 'lucide-react';

interface PracticeClientProps {
  initialTab: 'builder' | 'missions';
  initialMissionId?: string | null;
  initialPrefill?: string;
  initialDialect: BuilderDialect;
  initialProgress: MissionProgressRecord[];
  initialQuota?: AIQuotaStatus | null;
}

export default function PracticeClient({
  initialTab,
  initialMissionId = null,
  initialPrefill = '',
  initialDialect,
  initialProgress,
  initialQuota = null,
}: PracticeClientProps) {
  const [activeTab, setActiveTab] = useState<'builder' | 'missions'>(initialTab);
  const [missionId, setMissionId] = useState<string | null>(initialMissionId);
  const [prefill, setPrefill] = useState(initialPrefill);

  const handleSendToMission = (targetMissionId: string, phraseArabic: string) => {
    setMissionId(targetMissionId);
    setPrefill(phraseArabic);
    setActiveTab('missions');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <div className="max-w-2xl mx-auto surface-card rounded-3xl p-5 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink-primary)]">
            Build &amp; Roleplay
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Snap core GCC &amp; Omani blocks into your own sentences, then practice them in real-life 3-step missions.
          </p>
        </div>

        {/* Segmented mode tabs */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)]"
          role="tablist"
          aria-label="Practice mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'builder'}
            onClick={() => setActiveTab('builder')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-sm font-semibold transition-colors touch-manipulation ${
              activeTab === 'builder'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs border border-[var(--border-default)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Blocks className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Build</span>
            <span className="hidden sm:inline">Sentence Builder</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'missions'}
            onClick={() => setActiveTab('missions')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-sm font-semibold transition-colors touch-manipulation ${
              activeTab === 'missions'
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs border border-[var(--border-default)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Missions</span>
          </button>
        </div>

        {activeTab === 'builder' ? (
          <SentenceBuilder
            initialDialect={initialDialect}
            onSendToMission={handleSendToMission}
          />
        ) : (
          <MissionClient
            initialMissionId={missionId}
            initialPrefill={prefill}
            initialProgress={initialProgress}
            initialQuota={initialQuota}
            onSwitchToBuilder={() => setActiveTab('builder')}
          />
        )}
      </div>
    </div>
  );
}
