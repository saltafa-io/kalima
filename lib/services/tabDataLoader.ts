import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  getActiveCurricula,
  getActiveListeningPool,
  getNextLessonsByEnrollment,
} from '@/lib/services/curriculumService';
import { buildDefaultProfile, getProfile } from '@/lib/services/profileService';
import { listUserMissionProgress } from '@/lib/services/missionProgressService';
import {
  buildDashboardMissionQueue,
  getDueListeningQueue,
} from '@/lib/services/listeningReviewService';
import {
  buildSevenDayActivity,
  getRecentActivityTimestamps,
} from '@/lib/services/activityStrip';
import { getRemainingDailyQuota } from '@/lib/services/conversationService';
import { hasLiveAIProvider } from '@/lib/ai/providers';
import type { BuilderDialect } from '@/lib/content/sentenceFrames';
import type { Curriculum } from '@/types/curriculum';
import type { ListeningQuizItem } from '@/lib/services/listeningQuiz';
import type {
  CurriculaTabData,
  DashboardTabData,
  DashboardTabEnrollmentItem,
  DashboardTabRecentLesson,
  ListenTabData,
  PracticeTabData,
  SettingsTabData,
  TabDataMap,
  TabKey,
} from '@/lib/tabs/tabTypes';

function shouldTrackQuota(): boolean {
  return hasLiveAIProvider() || process.env.AI_ENFORCE_QUOTA_IN_MOCK === 'true';
}

export async function loadDashboardTabData(
  supabase: SupabaseClient,
  user: User,
  preloadedPool?: ListeningQuizItem[]
): Promise<{ data: DashboardTabData | null; needsOnboarding: boolean }> {
  const pool =
    preloadedPool !== undefined
      ? preloadedPool
      : await getActiveListeningPool(supabase).catch(() => undefined);

  const [
    dashboardResult,
    activityResult,
    profileResult,
    dueQueue,
    missionProgress,
    activityTimestamps,
  ] = await Promise.all([
    supabase.rpc('get_user_dashboard_data'),
    supabase.rpc('get_user_activity_stats', { p_user_id: user.id }),
    getProfile(supabase, user).catch((err) => {
      console.warn('Could not load dashboard profile context:', err);
      return null;
    }),
    getDueListeningQueue(supabase, user.id, { limit: 3, pool }).catch((err) => {
      console.warn('Could not load due listening queue:', err);
      return { items: [], totalDue: 0 };
    }),
    listUserMissionProgress(supabase, user.id).catch((err) => {
      console.warn('Could not load mission progress on dashboard:', err);
      return [];
    }),
    getRecentActivityTimestamps(supabase, user.id).catch((err) => {
      console.warn('Could not load 7-day activity timestamps:', err);
      return [] as string[];
    }),
  ]);

  if (profileResult && !profileResult.hasCompletedOnboarding) {
    return { data: null, needsOnboarding: true };
  }

  const { data: rpcData, error: rpcError } = dashboardResult;
  if (rpcError) {
    throw new Error(rpcError.message, { cause: rpcError });
  }
  const rawRows = (rpcData || []) as Array<
    Omit<DashboardTabEnrollmentItem, 'next_lesson_title'>
  >;
  const nextLessonsMap = await getNextLessonsByEnrollment(supabase, rawRows);
  const enrichedData: DashboardTabEnrollmentItem[] = rawRows.map((item) => {
    const nextLesson = nextLessonsMap.get(item.enrollment_id);
    return {
      ...item,
      next_lesson_title:
        nextLesson?.title ||
        (item.completed_lessons === item.total_lessons
          ? 'Completed!'
          : 'No upcoming lesson'),
    };
  });

  const { data: activityData, error: activityError } = activityResult;
  if (activityError) {
    throw new Error(activityError.message, { cause: activityError });
  }

  const streak = activityData?.[0]?.current_streak || 0;
  const recentActivity: DashboardTabRecentLesson[] =
    activityData?.[0]?.recent_lessons || [];
  const profile = profileResult?.profile;
  const missionQueue = buildDashboardMissionQueue(missionProgress, 2);
  const weekActivity = buildSevenDayActivity(
    activityTimestamps,
    profile?.timezone || 'Asia/Dubai'
  );

  return {
    needsOnboarding: false,
    data: {
      initialDashboardData: enrichedData,
      initialUserName: profile?.name || '',
      initialStreak: streak,
      initialWeekActivity: weekActivity,
      initialRecentActivity: recentActivity,
      initialProfileContext: profile
        ? {
            dialect: profile.dialect,
            track: profile.track || 'expat',
            gccCountry: profile.gccCountry || 'AE',
            timezone: profile.timezone || 'Asia/Dubai',
          }
        : undefined,
      initialReviewQueue: {
        items: dueQueue.items,
        totalDue: dueQueue.totalDue,
      },
      initialMissionQueue: {
        nextMissions: missionQueue.nextMissions.map((m) => ({
          id: m.id,
          title: m.title,
          personaName: m.personaName,
          dialectLabel: m.dialectLabel,
          setting: m.setting,
        })),
        completedCount: missionQueue.completedCount,
        totalCount: missionQueue.totalCount,
      },
    },
  };
}

export async function loadCurriculaTabData(
  supabase: SupabaseClient,
  user: User,
  preloadedCurricula?: Curriculum[]
): Promise<{ data: CurriculaTabData | null; error: Error | null }> {
  const curriculaPromise =
    preloadedCurricula !== undefined
      ? Promise.resolve({ data: preloadedCurricula, error: null as Error | null })
      : getActiveCurricula(supabase).then(
          (data) => ({ data, error: null as Error | null }),
          (err: unknown) => ({
            data: [] as Curriculum[],
            error: err instanceof Error ? err : new Error('Failed to load curricula'),
          })
        );

  const [curriculaResult, enrollmentsResult] = await Promise.all([
    curriculaPromise,
    supabase.from('user_enrollments').select('curriculum_id').eq('user_id', user.id),
  ]);

  if (curriculaResult.error) {
    return { data: null, error: curriculaResult.error };
  }
  if (enrollmentsResult.error) {
    return { data: null, error: new Error(enrollmentsResult.error.message) };
  }

  return {
    error: null,
    data: {
      initialCurricula: curriculaResult.data || [],
      initialEnrolledIds: enrollmentsResult.data?.map((e) => e.curriculum_id) || [],
      userId: user.id,
    },
  };
}

export async function loadListenTabData(
  supabase: SupabaseClient,
  user: User,
  opts: {
    isReviewMode?: boolean;
    isWarmupMode?: boolean;
    preloadedPool?: ListeningQuizItem[];
    preloadedPoolError?: string | null;
  } = {}
): Promise<ListenTabData> {
  let loadError: string | null = opts.preloadedPoolError ?? null;
  const pool =
    opts.preloadedPool !== undefined
      ? opts.preloadedPool
      : await getActiveListeningPool(supabase).catch((err) => {
          loadError =
            err instanceof Error ? err.message : 'Could not load listening phrases.';
          return [] as ListeningQuizItem[];
        });

  const dueQueue = await getDueListeningQueue(supabase, user.id, {
    limit: 10,
    pool,
  }).catch((err) => {
    console.warn('Could not load due listening reviews:', err);
    return { items: [], totalDue: 0 };
  });

  const dueItemIds = dueQueue.items.map((item) => item.itemId);
  const priorityIds = opts.isReviewMode || opts.isWarmupMode ? dueItemIds : [];

  return {
    items: pool,
    initialPriorityIds: priorityIds,
    initialReviewMode: Boolean(opts.isReviewMode && dueItemIds.length > 0),
    initialWarmupMode: Boolean(opts.isWarmupMode),
    loadError,
  };
}

export async function loadPracticeTabData(
  supabase: SupabaseClient,
  user: User,
  opts: {
    initialTab?: 'builder' | 'missions';
    initialMissionId?: string | null;
    initialPrefill?: string;
  } = {}
): Promise<PracticeTabData> {
  const [profileRes, missionProgress, quota] = await Promise.all([
    getProfile(supabase, user).catch((err) => {
      console.warn('Could not load profile on /practice:', err);
      return null;
    }),
    listUserMissionProgress(supabase, user.id).catch((err) => {
      console.warn('Could not load mission progress:', err);
      return [];
    }),
    shouldTrackQuota() ? getRemainingDailyQuota(supabase, user.id) : Promise.resolve(null),
  ]);

  const initialDialect: BuilderDialect =
    profileRes?.profile.dialect === 'omani' ? 'omani' : 'gulf';

  return {
    initialTab: opts.initialTab ?? 'builder',
    initialMissionId: opts.initialMissionId ?? null,
    initialPrefill: opts.initialPrefill ?? '',
    initialDialect,
    initialProgress: missionProgress,
    initialQuota: quota,
  };
}

export async function loadSettingsTabData(
  supabase: SupabaseClient,
  user: User,
  isOnboarding = false
): Promise<SettingsTabData> {
  let initialProfile = buildDefaultProfile(user);
  let hasCompletedOnboarding = false;
  let dialectColumnAvailable = true;
  let loadError: string | null = null;

  try {
    const result = await getProfile(supabase, user);
    initialProfile = result.profile;
    hasCompletedOnboarding = result.hasCompletedOnboarding;
    dialectColumnAvailable = result.dialectColumnAvailable;
  } catch (err) {
    loadError =
      err instanceof Error
        ? `Failed to load profile: ${err.message}`
        : 'Failed to load profile.';
  }

  return {
    initialProfile,
    hasCompletedOnboarding,
    isOnboarding,
    dialectColumnAvailable,
    loadError,
  };
}

/**
 * Loads one tab payload for background revalidation.
 */
export async function loadSingleTabData(
  supabase: SupabaseClient,
  user: User,
  tab: TabKey
): Promise<{ needsOnboarding: boolean; tabs: Partial<TabDataMap> }> {
  switch (tab) {
    case 'dashboard': {
      const res = await loadDashboardTabData(supabase, user);
      if (res.needsOnboarding || !res.data) {
        return { needsOnboarding: true, tabs: {} };
      }
      return { needsOnboarding: false, tabs: { dashboard: res.data } };
    }
    case 'curricula': {
      const res = await loadCurriculaTabData(supabase, user);
      if (res.error) throw res.error;
      return {
        needsOnboarding: false,
        tabs: res.data ? { curricula: res.data } : {},
      };
    }
    case 'listen': {
      const data = await loadListenTabData(supabase, user);
      return { needsOnboarding: false, tabs: { listen: data } };
    }
    case 'practice': {
      const data = await loadPracticeTabData(supabase, user);
      return { needsOnboarding: false, tabs: { practice: data } };
    }
    case 'settings': {
      const data = await loadSettingsTabData(supabase, user, false);
      return { needsOnboarding: false, tabs: { settings: data } };
    }
  }
}

/**
 * Loads all 5 tabs in a single parallel wave so profile, catalog, listening pool,
 * due queue, and mission progress are each fetched only once.
 */
export async function loadAllTabsData(
  supabase: SupabaseClient,
  user: User
): Promise<{ needsOnboarding: boolean; tabs: Partial<TabDataMap> }> {
  let listeningLoadError: string | null = null;
  let profileError: string | null = null;

  const [
    profileResult,
    curriculaResult,
    poolResult,
    dashboardResult,
    activityResult,
    enrollmentsResult,
    missionProgress,
    activityTimestamps,
    quota,
  ] = await Promise.all([
    getProfile(supabase, user).catch((err) => {
      profileError =
        err instanceof Error
          ? `Failed to load profile: ${err.message}`
          : 'Failed to load profile.';
      return null;
    }),
    getActiveCurricula(supabase).catch((err) => {
      console.warn('Could not preload curricula for tab bootstrap:', err);
      return null;
    }),
    getActiveListeningPool(supabase).catch((err) => {
      listeningLoadError =
        err instanceof Error ? err.message : 'Could not load listening phrases.';
      return [] as ListeningQuizItem[];
    }),
    supabase.rpc('get_user_dashboard_data'),
    supabase.rpc('get_user_activity_stats', { p_user_id: user.id }),
    supabase.from('user_enrollments').select('curriculum_id').eq('user_id', user.id),
    listUserMissionProgress(supabase, user.id).catch((err) => {
      console.warn('Could not load mission progress for tab bootstrap:', err);
      return [];
    }),
    getRecentActivityTimestamps(supabase, user.id).catch((err) => {
      console.warn('Could not load activity timestamps for tab bootstrap:', err);
      return [] as string[];
    }),
    shouldTrackQuota() ? getRemainingDailyQuota(supabase, user.id) : Promise.resolve(null),
  ]);

  if (profileResult && !profileResult.hasCompletedOnboarding) {
    return { needsOnboarding: true, tabs: {} };
  }

  const rawRows = (!dashboardResult.error && Array.isArray(dashboardResult.data)
    ? dashboardResult.data
    : []) as Array<Omit<DashboardTabEnrollmentItem, 'next_lesson_title'>>;

  const [dueQueue, nextLessonsMap] = await Promise.all([
    getDueListeningQueue(supabase, user.id, { limit: 10, pool: poolResult }).catch((err) => {
      console.warn('Could not load due listening queue for tab bootstrap:', err);
      return { items: [], totalDue: 0 };
    }),
    rawRows.length > 0
      ? getNextLessonsByEnrollment(supabase, rawRows)
      : Promise.resolve(new Map<string, { title: string }>()),
  ]);

  const profile = profileResult?.profile ?? buildDefaultProfile(user);
  const tabs: Partial<TabDataMap> = {};

  if (!dashboardResult.error && !activityResult.error) {
    const enrichedData: DashboardTabEnrollmentItem[] = rawRows.map((item) => {
      const nextLesson = nextLessonsMap.get(item.enrollment_id);
      return {
        ...item,
        next_lesson_title:
          nextLesson?.title ||
          (item.completed_lessons === item.total_lessons
            ? 'Completed!'
            : 'No upcoming lesson'),
      };
    });
    const missionQueue = buildDashboardMissionQueue(missionProgress, 2);
    tabs.dashboard = {
      initialDashboardData: enrichedData,
      initialUserName: profileResult?.profile.name || '',
      initialStreak: activityResult.data?.[0]?.current_streak || 0,
      initialWeekActivity: buildSevenDayActivity(
        activityTimestamps,
        profile.timezone || 'Asia/Dubai'
      ),
      initialRecentActivity: (activityResult.data?.[0]?.recent_lessons ||
        []) as DashboardTabRecentLesson[],
      initialProfileContext: profileResult
        ? {
            dialect: profile.dialect,
            track: profile.track || 'expat',
            gccCountry: profile.gccCountry || 'AE',
            timezone: profile.timezone || 'Asia/Dubai',
          }
        : undefined,
      initialReviewQueue: {
        items: dueQueue.items.slice(0, 3),
        totalDue: dueQueue.totalDue,
      },
      initialMissionQueue: {
        nextMissions: missionQueue.nextMissions.map((m) => ({
          id: m.id,
          title: m.title,
          personaName: m.personaName,
          dialectLabel: m.dialectLabel,
          setting: m.setting,
        })),
        completedCount: missionQueue.completedCount,
        totalCount: missionQueue.totalCount,
      },
    };
  }

  if (curriculaResult && !enrollmentsResult.error) {
    tabs.curricula = {
      initialCurricula: curriculaResult,
      initialEnrolledIds: enrollmentsResult.data?.map((e) => e.curriculum_id) || [],
      userId: user.id,
    };
  }

  tabs.listen = {
    items: poolResult,
    initialPriorityIds: [],
    initialReviewMode: false,
    initialWarmupMode: false,
    loadError: listeningLoadError,
  };

  tabs.practice = {
    initialTab: 'builder',
    initialMissionId: null,
    initialPrefill: '',
    initialDialect: profile.dialect === 'omani' ? 'omani' : 'gulf',
    initialProgress: missionProgress,
    initialQuota: quota,
  };

  tabs.settings = {
    initialProfile: profile,
    hasCompletedOnboarding: profileResult?.hasCompletedOnboarding ?? false,
    isOnboarding: false,
    dialectColumnAvailable: profileResult?.dialectColumnAvailable ?? true,
    loadError: profileError,
  };

  return { needsOnboarding: false, tabs };
}
