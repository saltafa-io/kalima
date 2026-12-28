import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { readActiveAuthUserId } from '@/lib/supabase/middlewareAuth';
import DashboardInstantSnapshot from '@/components/dashboard/DashboardInstantSnapshot';

export const dynamic = 'force-dynamic';

/**
 * Fast shell for /dashboard:
 * - Unauthenticated/expired cookie requests verify authoritatively and redirect to /auth.
 * - Returning signed-in users receive the HTML + script shell immediately (< 20 ms) so
 *   DashboardInstantSnapshot paints cached UI in < 200 ms while GET /api/tabs verifies
 *   the session authoritatively, refreshes live data, and prewarms all 5 tabs in one batch.
 */
export default async function DashboardPage() {
  const cookieStore = await cookies();
  const activeUserId = readActiveAuthUserId(cookieStore.getAll());

  if (!activeUserId) {
    const supabase = await createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      redirect('/auth');
    }
    return <DashboardInstantSnapshot expectedUserId={authData.user.id} />;
  }

  return <DashboardInstantSnapshot expectedUserId={activeUserId} />;
}
