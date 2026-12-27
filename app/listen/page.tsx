import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveListeningPool } from '@/lib/services/curriculumService';
import type { ListeningQuizItem } from '@/lib/services/listeningQuiz';
import ListenQuizClient from './ListenQuizClient';

export const dynamic = 'force-dynamic';

export default async function ListenPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/auth');
  }

  let items: ListeningQuizItem[] = [];
  let loadError: string | null = null;

  try {
    items = await getActiveListeningPool(supabase);
  } catch (err) {
    loadError = err instanceof Error ? err.message : 'Could not load listening phrases.';
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <div className="max-w-md w-full surface-card rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            No Listening Phrases Available
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            {loadError || 'Check back soon once active GCC lesson tracks are loaded.'}
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <ListenQuizClient items={items} />;
}
