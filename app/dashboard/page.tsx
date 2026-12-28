import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getActiveListeningPool } from '@/lib/services/curriculumService';
import { loadDashboardTabData } from '@/lib/services/tabDataLoader';
import { TabCacheSeed } from '@/components/tabs/TabShellContext';
import DashboardClient from './DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createClient();

  const poolPromise = getActiveListeningPool(supabase).catch(() => undefined);

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    redirect('/auth');
  }

  const pool = await poolPromise;
  const { data, needsOnboarding } = await loadDashboardTabData(
    supabase,
    authData.user,
    pool
  );

  if (needsOnboarding || !data) {
    redirect('/settings?onboarding=1');
  }

  return (
    <>
      <TabCacheSeed userId={authData.user.id} tab="dashboard" data={data} />
      <DashboardClient {...data} />
    </>
  );
}
