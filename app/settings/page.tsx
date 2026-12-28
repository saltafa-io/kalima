import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { loadSettingsTabData } from '@/lib/services/tabDataLoader';
import { TabCacheSeed } from '@/components/tabs/TabShellContext';
import SettingsClient from './SettingsClient';

export const dynamic = 'force-dynamic';

interface SettingsPageProps {
  searchParams: Promise<{ onboarding?: string | string[] }>;
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    redirect('/auth');
  }

  const resolvedParams = await searchParams;
  const isOnboarding = resolvedParams.onboarding === '1';

  const data = await loadSettingsTabData(supabase, user, isOnboarding);

  return (
    <>
      <TabCacheSeed
        userId={user.id}
        tab="settings"
        data={data}
        needsOnboarding={isOnboarding || !data.hasCompletedOnboarding}
      />
      <SettingsClient {...data} />
    </>
  );
}
