import {
  clearDashboardSnapshot,
  DASHBOARD_SNAPSHOT_KEY,
  DASHBOARD_SNAPSHOT_MAX_AGE_MS,
  readDashboardSnapshotForSession,
  writeDashboardSnapshot,
  type StorageLike,
} from './dashboardSnapshot';
import { parseCookieHeader, readActiveAuthUserId } from '@/lib/supabase/middlewareAuth';
import type { DashboardTabData } from './tabTypes';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

function makeAuthCookie(userId: string, expSec: number): string {
  const token = makeFakeJwt({ sub: userId, exp: expSec });
  const encoded = Buffer.from(JSON.stringify({ access_token: token, expires_at: expSec })).toString(
    'base64url'
  );
  return `sb-demo-auth-token=base64-${encoded}`;
}

const SAMPLE_DATA: DashboardTabData = {
  initialDashboardData: [],
  initialUserName: 'Nora',
  initialStreak: 4,
  initialWeekActivity: [],
  initialRecentActivity: [],
  initialReviewQueue: { items: [], totalDue: 1 },
  initialMissionQueue: { nextMissions: [], completedCount: 2, totalCount: 9 },
};

describe('readActiveAuthUserId', () => {
  it('reads sub from valid base64 auth cookie and rejects expired cookies', () => {
    const cookie = makeAuthCookie('user-1', 2_000);
    expect(readActiveAuthUserId(parseCookieHeader(cookie), 1_500)).toBe('user-1');
    expect(readActiveAuthUserId(parseCookieHeader(cookie), 2_000)).toBeNull();
    expect(readActiveAuthUserId(parseCookieHeader('other=value'), 1_500)).toBeNull();
  });

  it('supports chunked sb-*-auth-token cookies', () => {
    const token = makeFakeJwt({ sub: 'user-chunked', exp: 5_000 });
    const full = `base64-${Buffer.from(JSON.stringify({ access_token: token })).toString('base64url')}`;
    const mid = Math.floor(full.length / 2);
    const cookieHeader = `sb-demo-auth-token.1=${full.slice(mid)}; sb-demo-auth-token.0=${full.slice(0, mid)}`;
    expect(readActiveAuthUserId(parseCookieHeader(cookieHeader), 1_000)).toBe('user-chunked');
  });
});

describe('dashboardSnapshot', () => {
  it('writes and reads snapshot only for matching non-expired session user', () => {
    const storage = createMemoryStorage();
    const nowMs = 1_000_000;
    const validCookie = makeAuthCookie('user-a', 2_000);

    writeDashboardSnapshot('user-a', SAMPLE_DATA, storage, nowMs);
    expect(readDashboardSnapshotForSession(validCookie, storage, nowMs)?.initialStreak).toBe(4);

    // Expired cookie returns null without wiping (server handles auth redirect)
    const expiredCookie = makeAuthCookie('user-a', 500);
    expect(readDashboardSnapshotForSession(expiredCookie, storage, nowMs)).toBeNull();

    // Mismatched user wipes stored snapshot immediately
    const otherUserCookie = makeAuthCookie('user-b', 2_000);
    expect(readDashboardSnapshotForSession(otherUserCookie, storage, nowMs)).toBeNull();
    expect(storage.getItem(DASHBOARD_SNAPSHOT_KEY)).toBeNull();
  });

  it('evicts snapshots older than 24h and supports explicit clear', () => {
    const storage = createMemoryStorage();
    const nowMs = 10_000_000;
    const cookie = makeAuthCookie('user-a', 99_999);

    writeDashboardSnapshot('user-a', SAMPLE_DATA, storage, nowMs);
    expect(
      readDashboardSnapshotForSession(cookie, storage, nowMs + DASHBOARD_SNAPSHOT_MAX_AGE_MS - 1)
    ).not.toBeNull();
    expect(
      readDashboardSnapshotForSession(cookie, storage, nowMs + DASHBOARD_SNAPSHOT_MAX_AGE_MS)
    ).toBeNull();
    expect(storage.getItem(DASHBOARD_SNAPSHOT_KEY)).toBeNull();

    writeDashboardSnapshot('user-a', SAMPLE_DATA, storage, nowMs);
    clearDashboardSnapshot(storage);
    expect(storage.getItem(DASHBOARD_SNAPSHOT_KEY)).toBeNull();
  });
});
