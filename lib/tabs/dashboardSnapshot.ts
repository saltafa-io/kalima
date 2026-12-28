import {
  parseCookieHeader,
  readActiveAuthUserId,
} from '@/lib/supabase/middlewareAuth';
import type { DashboardTabData } from './tabTypes';

export const DASHBOARD_SNAPSHOT_KEY = 'kalima.dashboard.snapshot.v1';
export const DASHBOARD_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

interface StoredDashboardSnapshot {
  userId: string;
  savedAt: number;
  data: DashboardTabData;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Persists a lightweight, non-token UI snapshot of the signed-in user's dashboard
 * so cold standalone PWA launches paint real content immediately while live SSR loads.
 */
export function writeDashboardSnapshot(
  userId: string,
  data: DashboardTabData,
  storage: StorageLike | null = getBrowserStorage(),
  nowMs: number = Date.now()
): void {
  if (!storage || !userId) return;
  try {
    const payload: StoredDashboardSnapshot = { userId, savedAt: nowMs, data };
    storage.setItem(DASHBOARD_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private-mode storage errors
  }
}

/**
 * Reads the persisted dashboard snapshot only when:
 * - A non-expired Supabase auth cookie matches `snapshot.userId`, AND
 * - The snapshot is younger than 24 hours.
 * Clears stale or mismatched snapshots automatically.
 */
export function readDashboardSnapshotForSession(
  cookieHeader: string = typeof document !== 'undefined' ? document.cookie : '',
  storage: StorageLike | null = getBrowserStorage(),
  nowMs: number = Date.now()
): DashboardTabData | null {
  if (!storage) return null;
  const activeUserId = readActiveAuthUserId(
    parseCookieHeader(cookieHeader),
    Math.floor(nowMs / 1000)
  );
  if (!activeUserId) return null;

  try {
    const raw = storage.getItem(DASHBOARD_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDashboardSnapshot>;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.savedAt !== 'number' ||
      !parsed.data ||
      typeof parsed.data !== 'object'
    ) {
      storage.removeItem(DASHBOARD_SNAPSHOT_KEY);
      return null;
    }
    if (parsed.userId !== activeUserId) {
      storage.removeItem(DASHBOARD_SNAPSHOT_KEY);
      return null;
    }
    if (nowMs - parsed.savedAt >= DASHBOARD_SNAPSHOT_MAX_AGE_MS || parsed.savedAt > nowMs + 60_000) {
      storage.removeItem(DASHBOARD_SNAPSHOT_KEY);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function clearDashboardSnapshot(
  storage: StorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(DASHBOARD_SNAPSHOT_KEY);
  } catch {
    // Ignore storage errors
  }
}
