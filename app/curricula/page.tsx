import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getActiveCurricula } from '@/lib/services/curriculumService';
import { loadCurriculaTabData } from '@/lib/services/tabDataLoader';
import { TabCacheSeed } from '@/components/tabs/TabShellContext';
import type { Curriculum } from '@/types/curriculum';
import CurriculaClient from './CurriculaClient';

export const dynamic = 'force-dynamic';

export default async function CurriculaPage() {
  const supabase = await createClient();

  // Start public/cached catalog fetch in parallel with auth verification
  const curriculaPromise = getActiveCurricula(supabase).then(
    (data) => ({ data, error: null as Error | null }),
    (err: unknown) => ({
      data: [] as Curriculum[],
      error: err instanceof Error ? err : new Error('Failed to load curricula'),
    })
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    redirect('/auth');
  }

  const curriculaResult = await curriculaPromise;
  if (curriculaResult.error) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex justify-center items-center p-6 text-[var(--danger-ink)]">
        <div className="surface-card rounded-2xl p-6 max-w-md text-center">
          Error loading tracks: {curriculaResult.error.message}
        </div>
      </div>
    );
  }

  const { data, error } = await loadCurriculaTabData(supabase, user, curriculaResult.data);
  if (error || !data) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex justify-center items-center p-6 text-[var(--danger-ink)]">
        <div className="surface-card rounded-2xl p-6 max-w-md text-center">
          Error loading tracks: {error?.message || 'Unable to load enrollments.'}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <TabCacheSeed userId={user.id} tab="curricula" data={data} />
      <CurriculaClient
        initialCurricula={data.initialCurricula}
        initialEnrolledIds={data.initialEnrolledIds}
        userId={data.userId}
      />
    </div>
  );
}
