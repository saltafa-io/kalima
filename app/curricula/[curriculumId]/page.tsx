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
      <main className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl shadow-md p-8 max-w-md w-full text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Curriculum Not Found</h1>
          <p className="text-gray-600 mb-6">
            The curriculum you requested does not exist or could not be loaded.
          </p>
          <Link
            href="/curricula"
            className="inline-block px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700"
          >
            Browse Curricula
          </Link>
        </div>
      </main>
    );
  }

  return <CurriculumDetailClient data={data} userId={user.id} />;
}
