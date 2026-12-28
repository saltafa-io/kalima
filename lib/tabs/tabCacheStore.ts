import { ALL_TAB_KEYS, type TabDataMap, type TabKey } from './tabTypes';

export const TAB_STALE_MS = 30_000;

export interface TabCacheEntry<K extends TabKey> {
  data: TabDataMap[K];
  fetchedAt: number;
  dirty: boolean;
  version: number;
}

type EntriesMap = { [K in TabKey]?: TabCacheEntry<K> };

export interface TabCacheStore {
  getOwner: () => string | null;
  ensureOwner: (userId: string | null) => void;
  seedTab: <K extends TabKey>(
    userId: string,
    tab: K,
    data: TabDataMap[K],
    nowMs?: number
  ) => void;
  seedTabIfVersionMatches: <K extends TabKey>(
    userId: string,
    tab: K,
    data: TabDataMap[K],
    expectedVersion: number,
    nowMs?: number
  ) => boolean;
  seedManyIfVersionsMatch: (
    userId: string,
    tabs: Partial<TabDataMap>,
    expectedVersions: Partial<Record<TabKey, number>>,
    nowMs?: number
  ) => TabKey[];
  snapshotVersions: (userId: string | null) => Record<TabKey, number>;
  getEntry: <K extends TabKey>(userId: string | null, tab: K) => TabCacheEntry<K> | null;
  isStale: (userId: string | null, tab: TabKey, nowMs?: number) => boolean;
  invalidateTabs: (tabs: readonly TabKey[]) => void;
  clear: () => void;
}

function zeroVersions(): Record<TabKey, number> {
  return {
    dashboard: 0,
    curricula: 0,
    listen: 0,
    practice: 0,
    settings: 0,
  };
}

/**
 * Pure, user-scoped in-memory cache for the 5 primary authenticated tabs.
 * Prevents cross-user leaks (wipes immediately on owner change or sign-out)
 * and guards against stale in-flight GET responses via per-tab versions.
 */
export function createTabCacheStore(staleMs: number = TAB_STALE_MS): TabCacheStore {
  let ownerUserId: string | null = null;
  let entries: EntriesMap = {};
  let versions: Record<TabKey, number> = zeroVersions();

  const clear = () => {
    ownerUserId = null;
    entries = {};
    versions = zeroVersions();
  };

  const ensureOwner = (userId: string | null) => {
    if (!userId) {
      if (ownerUserId !== null || Object.keys(entries).length > 0) {
        clear();
      }
      return;
    }
    if (ownerUserId !== null && ownerUserId !== userId) {
      clear();
    }
    ownerUserId = userId;
  };

  const seedTab = <K extends TabKey>(
    userId: string,
    tab: K,
    data: TabDataMap[K],
    nowMs: number = Date.now()
  ) => {
    ensureOwner(userId);
    const nextVersion = versions[tab] + 1;
    versions[tab] = nextVersion;
    entries[tab] = {
      data,
      fetchedAt: nowMs,
      dirty: false,
      version: nextVersion,
    } as EntriesMap[K];
  };

  const seedTabIfVersionMatches = <K extends TabKey>(
    userId: string,
    tab: K,
    data: TabDataMap[K],
    expectedVersion: number,
    nowMs: number = Date.now()
  ): boolean => {
    if (!userId) return false;
    if (ownerUserId !== null && ownerUserId !== userId) return false;
    if (versions[tab] !== expectedVersion) return false;
    seedTab(userId, tab, data, nowMs);
    return true;
  };

  const seedManyIfVersionsMatch = (
    userId: string,
    tabs: Partial<TabDataMap>,
    expectedVersions: Partial<Record<TabKey, number>>,
    nowMs: number = Date.now()
  ): TabKey[] => {
    if (!userId) return [];
    if (ownerUserId !== null && ownerUserId !== userId) return [];
    const updated: TabKey[] = [];
    for (const tab of ALL_TAB_KEYS) {
      const payload = tabs[tab];
      if (payload === undefined) continue;
      const expected = expectedVersions[tab];
      if (expected === undefined || versions[tab] !== expected) continue;
      seedTab(userId, tab, payload as TabDataMap[typeof tab], nowMs);
      updated.push(tab);
    }
    return updated;
  };

  const snapshotVersions = (userId: string | null): Record<TabKey, number> => {
    if (!userId || (ownerUserId !== null && ownerUserId !== userId)) {
      return zeroVersions();
    }
    return { ...versions };
  };

  const getEntry = <K extends TabKey>(
    userId: string | null,
    tab: K
  ): TabCacheEntry<K> | null => {
    if (!userId || ownerUserId !== userId) return null;
    return (entries[tab] as TabCacheEntry<K> | undefined) ?? null;
  };

  const isStale = (
    userId: string | null,
    tab: TabKey,
    nowMs: number = Date.now()
  ): boolean => {
    const entry = getEntry(userId, tab);
    if (!entry) return true;
    if (entry.dirty) return true;
    return nowMs - entry.fetchedAt >= staleMs;
  };

  const invalidateTabs = (tabs: readonly TabKey[]) => {
    for (const tab of tabs) {
      versions[tab] += 1;
      const existing = entries[tab];
      if (existing) {
        existing.dirty = true;
        existing.version = versions[tab];
      }
    }
  };

  return {
    getOwner: () => ownerUserId,
    ensureOwner,
    seedTab,
    seedTabIfVersionMatches,
    seedManyIfVersionsMatch,
    snapshotVersions,
    getEntry,
    isStale,
    invalidateTabs,
    clear,
  };
}
