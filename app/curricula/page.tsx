import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import type { Curriculum } from '@/types/curriculum';
import CurriculaClient from './CurriculaClient';

export const dynamic = 'force-dynamic';

export default async function CurriculaPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    redirect('/auth');
  }

  const [curriculaResult, enrollmentsResult] = await Promise.all([
    supabase
      .from('curricula')
      .select('*')
      .eq('is_active', true)
      .order('order_index', { ascending: true })
      .order('name', { ascending: true }),
    supabase.from('user_enrollments').select('curriculum_id').eq('user_id', user.id),
  ]);

  let curriculaData = curriculaResult.data;
  let curriculaError = curriculaResult.error;

  if (
    curriculaError &&
    (curriculaError.code === '42703' ||
      curriculaError.code === 'PGRST204' ||
      /column/i.test(curriculaError.message || ''))
  ) {
    const legacyCurricula = await supabase.from('curricula').select('*').order('name');
    curriculaData = legacyCurricula.data;
    curriculaError = legacyCurricula.error;
  }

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
