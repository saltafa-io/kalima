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
import type { AIQuotaStatus } from '@/types/agent';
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

  let speechLang = 'ar-SA';
  try {
    const { profile } = await getProfile(supabase, user);
    speechLang = getSpeechLanguageForDialect(profile.dialect);
  } catch (err) {
    console.warn('Could not load dialect preference:', err);
  }

  let practiceData: LessonPracticeData | null = null;
  let loadError: string | null = null;
  let initialTurns: PersistedConversationTurn[] = [];
  let initialQuota: AIQuotaStatus | null = null;

  const validLessonId = lessonId && isUuid(lessonId) ? lessonId : null;
  const validEnrollmentId = enrollmentId && isUuid(enrollmentId) ? enrollmentId : null;
  const shouldTrackQuota =
    hasLiveAIProvider() || process.env.AI_ENFORCE_QUOTA_IN_MOCK === 'true';

  if (validLessonId) {
    try {
      const [loadedPractice, loadedTurns, loadedQuota] = await Promise.all([
        getLessonForPractice(supabase, user.id, validLessonId, validEnrollmentId),
        loadLessonConversation(supabase, user.id, validLessonId),
        shouldTrackQuota ? getRemainingDailyQuota(supabase, user.id) : Promise.resolve(null),
      ]);
      practiceData = loadedPractice;
      initialTurns = loadedTurns;
      initialQuota = loadedQuota;
    } catch (err) {
      loadError = err instanceof Error ? err.message : 'Failed to load lesson content.';
    }
  } else if (lessonId) {
    loadError = 'Invalid lesson identifier.';
  }

  // Backward-compatible fallback for legacy ?lessons=[...] URLs when no DB items loaded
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
      <main className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-700 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-xl p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-3">No Lesson Content Available</h1>
          <p className="text-sm text-gray-600 mb-6">
            {loadError || 'Choose a curriculum or continue from your dashboard to start practicing.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/dashboard"
              className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700"
            >
              Go to Dashboard
            </Link>
            <Link
              href="/curricula"
              className="px-4 py-2 bg-gray-100 text-gray-800 font-semibold rounded-lg hover:bg-gray-200"
            >
              Browse Curricula
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <LearnClient
      practiceData={practiceData}
      speechLang={speechLang}
      initialTurns={initialTurns}
      initialQuota={initialQuota}
    />
  );
}
