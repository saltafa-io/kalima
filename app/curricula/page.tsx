import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getActiveCurricula } from '@/lib/services/curriculumService';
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

  const [curriculaResult, enrollmentsResult] = await Promise.all([
    curriculaPromise,
    supabase.from('user_enrollments').select('curriculum_id').eq('user_id', user.id),
  ]);

  const { data: curriculaData, error: curriculaError } = curriculaResult;
  const { data: enrollmentsData, error: enrollmentsError } = enrollmentsResult;

  if (curriculaError || enrollmentsError) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex justify-center items-center p-6 text-[var(--danger-ink)]">
        <div className="surface-card rounded-2xl p-6 max-w-md text-center">
          Error loading tracks: {curriculaError?.message || enrollmentsError?.message}
        </div>
      </div>
    );
  }

  const initialCurricula: Curriculum[] = curriculaData || [];
  const initialEnrolledIds: string[] = enrollmentsData?.map((e) => e.curriculum_id) || [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12">
      <CurriculaClient
        initialCurricula={initialCurricula}
        initialEnrolledIds={initialEnrolledIds}
        user={user}
      />
    </div>
  );
}
