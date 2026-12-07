import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { buildDefaultProfile, getProfile } from '@/lib/services/profileService';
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

  let initialProfile = buildDefaultProfile(user);
  let hasCompletedOnboarding = false;
  let dialectColumnAvailable = true;
  let loadError: string | null = null;

  try {
    const result = await getProfile(supabase, user);
    initialProfile = result.profile;
    hasCompletedOnboarding = result.hasCompletedOnboarding;
    dialectColumnAvailable = result.dialectColumnAvailable;
  } catch (err) {
    loadError =
      err instanceof Error ? `Failed to load profile: ${err.message}` : 'Failed to load profile.';
  }

  return (
    <SettingsClient
      initialProfile={initialProfile}
      hasCompletedOnboarding={hasCompletedOnboarding}
      isOnboarding={isOnboarding}
      dialectColumnAvailable={dialectColumnAvailable}
      loadError={loadError}
    />
  );
}
