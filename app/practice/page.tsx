import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { loadPracticeTabData } from '@/lib/services/tabDataLoader';
import { TabCacheSeed } from '@/components/tabs/TabShellContext';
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

  const data = await loadPracticeTabData(supabase, user, {
    initialTab,
    initialMissionId: missionId,
    initialPrefill: prefill,
  });

  const isDefaultView = !tabParam && !missionId && !prefill;

  return (
    <>
      {isDefaultView && <TabCacheSeed userId={user.id} tab="practice" data={data} />}
      <PracticeClient {...data} />
    </>
  );
}
