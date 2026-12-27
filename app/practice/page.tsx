import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getProfile } from '@/lib/services/profileService';
import { listUserMissionProgress } from '@/lib/services/missionProgressService';
import { getRemainingDailyQuota } from '@/lib/services/conversationService';
import { hasLiveAIProvider } from '@/lib/ai/providers';
import type { BuilderDialect } from '@/lib/content/sentenceFrames';
import PracticeClient from './PracticeClient';

export const dynamic = 'force-dynamic';

interface PracticePageProps {
  searchParams: Promise<{
    tab?: string | string[];
    mission?: string | string[];
    prefill?: string | string[];
  }>;
}

function firstParam(val?: string | string[]): string | null {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return null;
}

export default async function PracticePage({ searchParams }: PracticePageProps) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/auth');
  }

  const resolved = await searchParams;
  const tabParam = firstParam(resolved.tab);
  const missionId = firstParam(resolved.mission);
  const prefill = firstParam(resolved.prefill) || '';
  const initialTab: 'builder' | 'missions' =
    tabParam === 'missions' || missionId ? 'missions' : 'builder';

  const shouldTrackQuota =
    hasLiveAIProvider() || process.env.AI_ENFORCE_QUOTA_IN_MOCK === 'true';

  const [profileRes, missionProgress, quota] = await Promise.all([
    getProfile(supabase, user).catch((err) => {
      console.warn('Could not load profile on /practice:', err);
      return null;
    }),
    listUserMissionProgress(supabase, user.id).catch((err) => {
      console.warn('Could not load mission progress:', err);
      return [];
    }),
    shouldTrackQuota ? getRemainingDailyQuota(supabase, user.id) : Promise.resolve(null),
  ]);

  const initialDialect: BuilderDialect =
    profileRes?.profile.dialect === 'omani' ? 'omani' : 'gulf';

  return (
    <PracticeClient
      initialTab={initialTab}
      initialMissionId={missionId}
      initialPrefill={prefill}
      initialDialect={initialDialect}
      initialProgress={missionProgress}
      initialQuota={quota}
    />
  );
}
