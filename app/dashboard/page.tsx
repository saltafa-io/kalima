import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getNextLesson } from '../../lib/services/curriculumService';
import DashboardClient, { DashboardData, RecentLesson } from './DashboardClient';

export const dynamic = 'force-dynamic';
export default async function DashboardPage() {
  const supabase = await createClient();

  // Safely get the user from the session
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    redirect('/auth');
  }

  // Fetch all data on the server in parallel
  const [dashboardResult, activityResult, profileResult] = await Promise.all([
    supabase.rpc('get_user_dashboard_data'),
    supabase.rpc('get_user_activity_stats', { p_user_id: authData.user.id }),
    supabase.from('profiles').select('id, name, level').eq('id', authData.user.id).maybeSingle(),
  ]);

  // First-time signed-in users without a profile row or with NULL level are guided once through onboarding
  if (!profileResult.error && (!profileResult.data || !profileResult.data.level)) {
    redirect('/settings?onboarding=1');
  }

  // Process and enrich data
  const { data: rpcData, error: rpcError } = dashboardResult;
  if (rpcError) {
    // Wrap the Supabase error in a standard Error object
    throw new Error(rpcError.message, { cause: rpcError });
  }
  const data = rpcData || [];
  const enrichedData: DashboardData[] = await Promise.all(
    data.map(async (item: Omit<DashboardData, 'next_lesson_title'>) => {
      const nextLesson = await getNextLesson(supabase, item.enrollment_id);
      return {
        ...item,
        next_lesson_title: nextLesson?.title || (item.completed_lessons === item.total_lessons ? 'Completed!' : 'No upcoming lesson'),
      };
    })
  );

  const { data: activityData, error: activityError } = activityResult;
  if (activityError) {
    // Wrap the Supabase error in a standard Error object
    throw new Error(activityError.message, { cause: activityError });
  }

  const streak = activityData?.[0]?.current_streak || 0;
  const recentActivity: RecentLesson[] = activityData?.[0]?.recent_lessons || [];
  const userName = profileResult.data?.name || '';

  return (
    <DashboardClient
      initialDashboardData={enrichedData}
      initialUserName={userName}
      initialStreak={streak}
      initialRecentActivity={recentActivity}
    />
  );
}
