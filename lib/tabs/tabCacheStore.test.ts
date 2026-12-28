import { createTabCacheStore, TAB_STALE_MS } from './tabCacheStore';
import { getTabKeyFromPathname, isTabKey } from './tabTypes';
import type { CurriculaTabData, DashboardTabData } from './tabTypes';

const SAMPLE_DASHBOARD: DashboardTabData = {
  initialDashboardData: [],
  initialUserName: 'Nora',
  initialStreak: 3,
  initialWeekActivity: [],
  initialRecentActivity: [],
  initialReviewQueue: { items: [], totalDue: 0 },
  initialMissionQueue: { nextMissions: [], completedCount: 0, totalCount: 9 },
};

const SAMPLE_CURRICULA: CurriculaTabData = {
  initialCurricula: [],
  initialEnrolledIds: ['c1'],
  userId: 'user-a',
};

describe('tabTypes helpers', () => {
  it('matches only the 5 exact root tab routes', () => {
    expect(getTabKeyFromPathname('/dashboard')).toBe('dashboard');
    expect(getTabKeyFromPathname('/curricula')).toBe('curricula');
    expect(getTabKeyFromPathname('/listen')).toBe('listen');
    expect(getTabKeyFromPathname('/practice')).toBe('practice');
    expect(getTabKeyFromPathname('/settings')).toBe('settings');
    expect(getTabKeyFromPathname('/curricula/123')).toBeNull();
    expect(getTabKeyFromPathname('/learn')).toBeNull();
    expect(getTabKeyFromPathname('/demo')).toBeNull();
    expect(getTabKeyFromPathname('/')).toBeNull();
  });

  it('validates tab keys strictly', () => {
    expect(isTabKey('dashboard')).toBe(true);
    expect(isTabKey('settings')).toBe(true);
    expect(isTabKey('admin')).toBe(false);
    expect(isTabKey(null)).toBe(false);
  });
});

describe('createTabCacheStore', () => {
  it('seeds, retrieves, and tracks staleness by TTL and dirty flag', () => {
    const store = createTabCacheStore(TAB_STALE_MS);
    store.seedTab('user-a', 'dashboard', SAMPLE_DASHBOARD, 1_000);

    expect(store.getEntry('user-a', 'dashboard')?.data.initialUserName).toBe('Nora');
    expect(store.isStale('user-a', 'dashboard', 1_000)).toBe(false);
    expect(store.isStale('user-a', 'dashboard', 1_000 + TAB_STALE_MS - 1)).toBe(false);
    expect(store.isStale('user-a', 'dashboard', 1_000 + TAB_STALE_MS)).toBe(true);

    store.invalidateTabs(['dashboard']);
    expect(store.isStale('user-a', 'dashboard', 1_500)).toBe(true);
    // Retains last good data so instant switch can paint while revalidating
    expect(store.getEntry('user-a', 'dashboard')?.data.initialUserName).toBe('Nora');
  });

  it('wipes all cached tabs immediately when owner changes or clears', () => {
    const store = createTabCacheStore();
    store.seedTab('user-a', 'dashboard', SAMPLE_DASHBOARD, 1_000);
    store.seedTab('user-a', 'curricula', SAMPLE_CURRICULA, 1_000);

    expect(store.getEntry('user-b', 'dashboard')).toBeNull();

    store.seedTab('user-b', 'dashboard', { ...SAMPLE_DASHBOARD, initialUserName: 'Tariq' }, 2_000);
    expect(store.getOwner()).toBe('user-b');
    expect(store.getEntry('user-b', 'curricula')).toBeNull();
    expect(store.getEntry('user-a', 'dashboard')).toBeNull();

    store.clear();
    expect(store.getOwner()).toBeNull();
    expect(store.getEntry('user-b', 'dashboard')).toBeNull();
  });

  it('drops stale in-flight bulk and single updates when a tab version changed', () => {
    const store = createTabCacheStore();
    store.seedTab('user-a', 'dashboard', SAMPLE_DASHBOARD, 1_000);
    const snapshot = store.snapshotVersions('user-a');

    // Simulate a mutation invalidating dashboard while GET /api/tabs is in flight
    store.invalidateTabs(['dashboard']);

    const updated = store.seedManyIfVersionsMatch(
      'user-a',
      {
        dashboard: { ...SAMPLE_DASHBOARD, initialStreak: 0 },
        curricula: SAMPLE_CURRICULA,
      },
      snapshot,
      2_000
    );

    expect(updated).toEqual(['curricula']);
    expect(store.getEntry('user-a', 'dashboard')?.data.initialStreak).toBe(3);
    expect(store.getEntry('user-a', 'dashboard')?.dirty).toBe(true);
    expect(store.getEntry('user-a', 'curricula')?.data.initialEnrolledIds).toEqual(['c1']);

    const singleApplied = store.seedTabIfVersionMatches(
      'user-a',
      'dashboard',
      { ...SAMPLE_DASHBOARD, initialStreak: 99 },
      snapshot.dashboard,
      3_000
    );
    expect(singleApplied).toBe(false);
    expect(store.getEntry('user-a', 'dashboard')?.data.initialStreak).toBe(3);
  });

  it('rejects cross-user conditional writes', () => {
    const store = createTabCacheStore();
    store.seedTab('user-a', 'dashboard', SAMPLE_DASHBOARD, 1_000);
    const snapshot = store.snapshotVersions('user-b');

    expect(
      store.seedManyIfVersionsMatch('user-b', { curricula: SAMPLE_CURRICULA }, snapshot, 2_000)
    ).toEqual([]);
    expect(store.getOwner()).toBe('user-a');
  });
});
