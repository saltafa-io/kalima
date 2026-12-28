import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  getLessonForPractice,
  type LessonPracticeData,
} from '@/lib/services/curriculumService';
import {
  getRemainingDailyQuota,
  isUuid,
  loadLessonConversation,
  type PersistedConversationTurn,
} from '@/lib/services/conversationService';
import { hasLiveAIProvider } from '@/lib/ai/providers';
import {
  getProfile,
  getSpeechLanguageForDialect,
} from '@/lib/services/profileService';
import type { AIQuotaStatus, ArabicDialect } from '@/types/agent';
import LearnClient from './LearnClient';

export const dynamic = 'force-dynamic';

interface LearnPageProps {
  searchParams: Promise<{
    lessonId?: string | string[];
    enrollmentId?: string | string[];
    lessons?: string | string[];
  }>;
}

function firstParam(val?: string | string[]): string | null {
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return null;
}

export default async function LearnPage({ searchParams }: LearnPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/auth');
  }

  const resolved = await searchParams;
  const lessonId = firstParam(resolved.lessonId);
  const enrollmentId = firstParam(resolved.enrollmentId);
  const legacyLessonsParam = firstParam(resolved.lessons);

  let profileDialect: ArabicDialect = 'gulf';
  let speechLang = 'ar-AE';
  let practiceData: LessonPracticeData | null = null;
  let loadError: string | null = null;
  let initialTurns: PersistedConversationTurn[] = [];
  let initialQuota: AIQuotaStatus | null = null;

  const validLessonId = lessonId && isUuid(lessonId) ? lessonId : null;
  const validEnrollmentId = enrollmentId && isUuid(enrollmentId) ? enrollmentId : null;
  const shouldTrackQuota =
    hasLiveAIProvider() || process.env.AI_ENFORCE_QUOTA_IN_MOCK === 'true';

  const profilePromise = getProfile(supabase, user).catch((err) => {
    console.warn('Could not load dialect preference:', err);
    return null;
  });

  if (validLessonId) {
    try {
      const [profileRes, loadedPractice, loadedTurns, loadedQuota] = await Promise.all([
        profilePromise,
        getLessonForPractice(supabase, user.id, validLessonId, validEnrollmentId),
        loadLessonConversation(supabase, user.id, validLessonId),
        shouldTrackQuota ? getRemainingDailyQuota(supabase, user.id) : Promise.resolve(null),
      ]);
      if (profileRes?.profile) {
        profileDialect = profileRes.profile.dialect;
        speechLang = getSpeechLanguageForDialect(profileRes.profile.dialect);
      }
      practiceData = loadedPractice;
      initialTurns = loadedTurns;
      initialQuota = loadedQuota;
    } catch (err) {
      loadError = err instanceof Error ? err.message : 'Failed to load lesson content.';
    }
  } else {
    const profileRes = await profilePromise;
    if (profileRes?.profile) {
      profileDialect = profileRes.profile.dialect;
      speechLang = getSpeechLanguageForDialect(profileRes.profile.dialect);
    }
    if (lessonId) {
      loadError = 'Invalid lesson identifier.';
    }
  }

  if ((!practiceData || practiceData.items.length === 0) && legacyLessonsParam) {
    try {
      const decoded = JSON.parse(legacyLessonsParam);
      if (
        Array.isArray(decoded) &&
        decoded.length > 0 &&
        decoded.every((item) => typeof item === 'string')
      ) {
        practiceData = {
          lesson: {
            id: lessonId || 'legacy',
            curriculum_id: '',
            curriculum_name: 'Practice Session',
            order: 1,
            title: practiceData?.lesson.title || 'Practice Lesson',
            objective: practiceData?.lesson.objective || '',
          },
          items: decoded.map((arabic, idx) => ({
            id: `legacy-${idx}`,
            lesson_id: lessonId || 'legacy',
            order: idx + 1,
            content_arabic: arabic,
            content_english: '',
            created_at: '',
          })),
          enrollmentId,
          progress: practiceData?.progress ?? null,
        };
      }
    } catch {
      loadError = loadError || 'Failed to parse lesson items.';
    }
  }

  if (!practiceData || practiceData.items.length === 0) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <div className="max-w-md w-full surface-card rounded-3xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            No Lesson Content Available
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            {loadError || 'Choose a curriculum or continue from your dashboard to start practicing.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              href="/dashboard"
              className="px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors"
            >
              Go to Dashboard
            </Link>
            <Link
              href="/curricula"
              className="px-5 py-2.5 bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--ink-primary)] font-semibold rounded-full hover:border-[var(--border-strong)] transition-colors"
            >
              Browse Curricula
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LearnClient
      practiceData={practiceData}
      speechLang={speechLang}
      profileDialect={profileDialect}
      initialTurns={initialTurns}
      initialQuota={initialQuota}
    />
  );
}
