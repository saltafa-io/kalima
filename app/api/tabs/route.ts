import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadAllTabsData, loadSingleTabData } from '@/lib/services/tabDataLoader';
import { isTabKey, type TabBootstrapResponse } from '@/lib/tabs/tabTypes';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const tabParam = request.nextUrl.searchParams.get('tab');
    if (tabParam !== null && !isTabKey(tabParam)) {
      return NextResponse.json({ error: 'Invalid tab parameter.' }, { status: 400 });
    }

    const result = tabParam
      ? await loadSingleTabData(supabase, user, tabParam)
      : await loadAllTabsData(supabase, user);

    const payload: TabBootstrapResponse = {
      userId: user.id,
      needsOnboarding: result.needsOnboarding,
      tabs: result.tabs,
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('Tab bootstrap API error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load tab data.' },
      { status: 500 }
    );
  }
}
