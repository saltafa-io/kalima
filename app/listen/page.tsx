import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveListeningPool } from '@/lib/services/curriculumService';
import { loadListenTabData } from '@/lib/services/tabDataLoader';
import { TabCacheSeed } from '@/components/tabs/TabShellContext';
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

  const pool = await poolPromise;
  const tabData = await loadListenTabData(supabase, user, {
    isReviewMode,
    isWarmupMode,
    preloadedPool: pool,
    preloadedPoolError: loadError,
  });

  if (tabData.items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <div className="max-w-md w-full surface-card rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            No Listening Phrases Available
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            {tabData.loadError || 'Check back soon once active GCC lesson tracks are loaded.'}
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

  // Build randomized rounds once on the server so SSR and client hydration match (prevents React #418)
  const initialRounds = buildListeningQuizRounds(filterQuizItems(tabData.items, 'all'), {
    count: isWarmupMode ? WARMUP_ROUND_COUNT : DEFAULT_QUIZ_ROUND_COUNT,
    priorityIds: tabData.initialPriorityIds,
  });

  return (
    <>
      {!isReviewMode && !isWarmupMode && (
        <TabCacheSeed userId={user.id} tab="listen" data={tabData} />
      )}
      <ListenQuizClient
        items={tabData.items}
        initialRounds={initialRounds}
        initialPriorityIds={tabData.initialPriorityIds}
        initialReviewMode={tabData.initialReviewMode}
        initialWarmupMode={tabData.initialWarmupMode}
      />
    </>
  );
}
