import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurriculumWithProgress } from '@/lib/services/curriculumService';
import CurriculumDetailClient from './CurriculumDetailClient';

export const dynamic = 'force-dynamic';

interface CurriculumDetailPageProps {
  params: Promise<{ curriculumId: string }>;
}

export default async function CurriculumDetailPage({ params }: CurriculumDetailPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/auth');
  }

  const { curriculumId } = await params;
  const data = await getCurriculumWithProgress(supabase, user.id, curriculumId);

  if (!data) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="surface-card rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Curriculum Not Found</h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            The curriculum you requested does not exist or could not be loaded.
          </p>
          <Link
            href="/curricula"
            className="inline-block px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors"
          >
            Browse Curricula
          </Link>
        </div>
      </div>
    );
  }

  return <CurriculumDetailClient data={data} userId={user.id} />;
}
