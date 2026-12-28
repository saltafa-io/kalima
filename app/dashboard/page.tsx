import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import {
  getActiveListeningPool,
  getNextLessonsByEnrollment,
} from '@/lib/services/curriculumService';
import { getProfile } from '@/lib/services/profileService';
import { listUserMissionProgress } from '@/lib/services/missionProgressService';
import {
  buildDashboardMissionQueue,
  getDueListeningQueue,
} from '@/lib/services/listeningReviewService';
import {
  buildSevenDayActivity,
  getRecentActivityTimestamps,
} from '@/lib/services/activityStrip';
import DashboardClient, { DashboardData, RecentLesson } from './DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createClient();

  const poolPromise = getActiveListeningPool(supabase).catch(() => undefined);

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    redirect('/auth');
  }

  const pool = await poolPromise;

  const [dashboardResult, activityResult, profileResult, dueQueue, missionProgress, activityTimestamps] =
    await Promise.all([
      supabase.rpc('get_user_dashboard_data'),
      supabase.rpc('get_user_activity_stats', { p_user_id: authData.user.id }),
      getProfile(supabase, authData.user).catch((err) => {
        console.warn('Could not load dashboard profile context:', err);
        return null;
      }),
      getDueListeningQueue(supabase, authData.user.id, { limit: 3, pool }).catch((err) => {
        console.warn('Could not load due listening queue:', err);
        return { items: [], totalDue: 0 };
      }),
      listUserMissionProgress(supabase, authData.user.id).catch((err) => {
        console.warn('Could not load mission progress on dashboard:', err);
        return [];
      }),
      getRecentActivityTimestamps(supabase, authData.user.id).catch((err) => {
        console.warn('Could not load 7-day activity timestamps:', err);
        return [] as string[];
      }),
    ]);

  if (profileResult && !profileResult.hasCompletedOnboarding) {
    redirect('/settings?onboarding=1');
  }

  const { data: rpcData, error: rpcError } = dashboardResult;
  if (rpcError) {
    throw new Error(rpcError.message, { cause: rpcError });
  }
  const data = (rpcData || []) as Array<Omit<DashboardData, 'next_lesson_title'>>;
  const nextLessonsMap = await getNextLessonsByEnrollment(supabase, data);
  const enrichedData: DashboardData[] = data.map((item) => {
    const nextLesson = nextLessonsMap.get(item.enrollment_id);
    return {
      ...item,
      next_lesson_title:
        nextLesson?.title ||
        (item.completed_lessons === item.total_lessons ? 'Completed!' : 'No upcoming lesson'),
    };
  });

  const { data: activityData, error: activityError } = activityResult;
  if (activityError) {
    throw new Error(activityError.message, { cause: activityError });
  }

  const streak = activityData?.[0]?.current_streak || 0;
  const recentActivity: RecentLesson[] = activityData?.[0]?.recent_lessons || [];
  const profile = profileResult?.profile;
  const missionQueue = buildDashboardMissionQueue(missionProgress, 2);
  const weekActivity = buildSevenDayActivity(
    activityTimestamps,
    profile?.timezone || 'Asia/Dubai'
  );

  return (
    <DashboardClient
      initialDashboardData={enrichedData}
      initialUserName={profile?.name || ''}
      initialStreak={streak}
      initialWeekActivity={weekActivity}
      initialRecentActivity={recentActivity}
      initialProfileContext={
        profile
          ? {
              dialect: profile.dialect,
              track: profile.track || 'expat',
              gccCountry: profile.gccCountry || 'AE',
              timezone: profile.timezone || 'Asia/Dubai',
            }
          : undefined
      }
      initialReviewQueue={{
        items: dueQueue.items,
        totalDue: dueQueue.totalDue,
      }}
      initialMissionQueue={{
        nextMissions: missionQueue.nextMissions.map((m) => ({
          id: m.id,
          title: m.title,
          personaName: m.personaName,
          dialectLabel: m.dialectLabel,
          setting: m.setting,
        })),
        completedCount: missionQueue.completedCount,
        totalCount: missionQueue.totalCount,
      }}
    />
  );
}
