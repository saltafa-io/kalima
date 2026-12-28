import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveListeningPool } from '@/lib/services/curriculumService';
import { getDueListeningQueue } from '@/lib/services/listeningReviewService';
import {
  buildListeningQuizRounds,
  DEFAULT_QUIZ_ROUND_COUNT,
  filterQuizItems,
  type ListeningQuizItem,
} from '@/lib/services/listeningQuiz';
import ListenQuizClient from './ListenQuizClient';

export const dynamic = 'force-dynamic';

const WARMUP_ROUND_COUNT = 3;

interface ListenPageProps {
  searchParams: Promise<{
    mode?: string | string[];
  }>;
}

export default async function ListenPage({ searchParams }: ListenPageProps) {
  const supabase = await createClient();
  const resolvedParams = await searchParams;
  const modeRaw = Array.isArray(resolvedParams.mode) ? resolvedParams.mode[0] : resolvedParams.mode;
  const isReviewMode = modeRaw === 'review';
  const isWarmupMode = modeRaw === 'warmup';

  let items: ListeningQuizItem[] = [];
  let dueItemIds: string[] = [];
  let loadError: string | null = null;

  // Kick off the public/cached catalog fetch in parallel with auth verification
  const poolPromise = getActiveListeningPool(supabase).catch((err) => {
    loadError = err instanceof Error ? err.message : 'Could not load listening phrases.';
    return [] as ListeningQuizItem[];
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/auth');
  }

  const [pool, dueQueue] = await Promise.all([
    poolPromise,
    getDueListeningQueue(supabase, user.id, { limit: 10, pool: await poolPromise }).catch((err) => {
      console.warn('Could not load due listening reviews:', err);
      return { items: [], totalDue: 0 };
    }),
  ]);
  items = pool;
  dueItemIds = dueQueue.items.map((item) => item.itemId);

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

  const priorityIds = isReviewMode || isWarmupMode ? dueItemIds : [];
  // Build randomized rounds once on the server so SSR and client hydration match (prevents React #418)
  const initialRounds = buildListeningQuizRounds(filterQuizItems(items, 'all'), {
    count: isWarmupMode ? WARMUP_ROUND_COUNT : DEFAULT_QUIZ_ROUND_COUNT,
    priorityIds,
  });

  return (
    <ListenQuizClient
      items={items}
      initialRounds={initialRounds}
      initialPriorityIds={priorityIds}
      initialReviewMode={isReviewMode && dueItemIds.length > 0}
      initialWarmupMode={isWarmupMode}
    />
  );
}
