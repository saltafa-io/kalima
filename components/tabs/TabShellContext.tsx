'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { AuthChangeEvent } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { createTabCacheStore, type TabCacheStore } from '@/lib/tabs/tabCacheStore';
import {
  clearDashboardSnapshot,
  writeDashboardSnapshot,
} from '@/lib/tabs/dashboardSnapshot';
import {
  getTabKeyFromPathname,
  TAB_PATHS,
  type CurriculaTabData,
  type DashboardTabData,
  type ListenTabData,
  type PracticeTabData,
  type SettingsTabData,
  type TabBootstrapResponse,
  type TabDataMap,
  type TabKey,
} from '@/lib/tabs/tabTypes';
import DashboardClient from '@/app/dashboard/DashboardClient';
import CurriculaClient from '@/app/curricula/CurriculaClient';
import ListenQuizClient from '@/app/listen/ListenQuizClient';
import PracticeClient from '@/app/practice/PracticeClient';
import SettingsClient from '@/app/settings/SettingsClient';

interface OverlayState {
  tab: TabKey;
  href: string;
  userId: string;
  data: TabDataMap[TabKey];
  mountId: number;
}

interface TabShellContextValue {
  seedTab: <K extends TabKey>(
    userId: string,
    tab: K,
    data: TabDataMap[K],
    options?: { needsOnboarding?: boolean }
  ) => void;
  applyBootstrap: (
    payload: TabBootstrapResponse,
    expectedVersions?: Partial<Record<TabKey, number>>
  ) => void;
  snapshotVersions: (userId: string) => Record<TabKey, number>;
  navigateToTab: (tab: TabKey, href: string) => boolean;
  invalidateTabs: (tabs: readonly TabKey[]) => void;
  clearTabCache: () => void;
  overlay: OverlayState | null;
  clearOverlay: () => void;
}

const NOOP_ACTIONS = {
  invalidateTabs: () => undefined,
  clearTabCache: () => undefined,
};

const TabShellContext = createContext<TabShellContextValue | null>(null);

function isLiveRefreshSafeTab(tab: TabKey): boolean {
  return tab === 'dashboard' || tab === 'curricula';
}

export function TabShellProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [supabase] = useState(() => createClient());
  const storeRef = useRef<TabCacheStore>(createTabCacheStore());
  const needsOnboardingRef = useRef(false);
  const prewarmedUserRef = useRef<string | null>(null);
  const prewarmAbortRef = useRef<AbortController | null>(null);
  const tabAbortRefs = useRef<Map<TabKey, AbortController>>(new Map());
  const mountCounterRef = useRef(0);
  const [overlay, setOverlay] = useState<OverlayState | null>(null);

  const abortAllRequests = useCallback(() => {
    if (prewarmAbortRef.current) {
      prewarmAbortRef.current.abort();
      prewarmAbortRef.current = null;
    }
    for (const controller of tabAbortRefs.current.values()) {
      controller.abort();
    }
    tabAbortRefs.current.clear();
  }, []);

  const clearTabCache = useCallback(() => {
    abortAllRequests();
    storeRef.current.clear();
    clearDashboardSnapshot();
    needsOnboardingRef.current = false;
    prewarmedUserRef.current = null;
    setOverlay(null);
  }, [abortAllRequests]);

  const clearOverlay = useCallback(() => {
    setOverlay(null);
  }, []);

  const invalidateTabs = useCallback((tabs: readonly TabKey[]) => {
    storeRef.current.invalidateTabs(tabs);
    if (tabs.includes('dashboard')) {
      clearDashboardSnapshot();
    }
    for (const tab of tabs) {
      const controller = tabAbortRefs.current.get(tab);
      if (controller) {
        controller.abort();
        tabAbortRefs.current.delete(tab);
      }
    }
  }, []);

  const prewarmAllTabs = useCallback((userId: string) => {
    if (needsOnboardingRef.current) return;
    if (prewarmedUserRef.current === userId) return;
    prewarmedUserRef.current = userId;

    if (prewarmAbortRef.current) {
      prewarmAbortRef.current.abort();
    }
    const controller = new AbortController();
    prewarmAbortRef.current = controller;
    const expectedVersions = storeRef.current.snapshotVersions(userId);

    fetch('/api/tabs', {
      method: 'GET',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const payload = (await res.json()) as TabBootstrapResponse;
        if (controller.signal.aborted) return;
        if (payload.userId !== userId) {
          clearTabCache();
          return;
        }
        if (payload.needsOnboarding) {
          needsOnboardingRef.current = true;
          return;
        }
        const updated = storeRef.current.seedManyIfVersionsMatch(
          userId,
          payload.tabs,
          expectedVersions
        );
        if (updated.length > 0) {
          if (updated.includes('dashboard')) {
            const latestDash = storeRef.current.getEntry(userId, 'dashboard');
            if (latestDash) writeDashboardSnapshot(userId, latestDash.data);
          }
          setOverlay((prev) => {
            if (!prev || prev.userId !== userId) return prev;
            if (!isLiveRefreshSafeTab(prev.tab) || !updated.includes(prev.tab)) return prev;
            const latest = storeRef.current.getEntry(userId, prev.tab);
            return latest ? { ...prev, data: latest.data } : prev;
          });
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        // Allow retry on next SSR seed if prewarm failed transiently
        if (prewarmedUserRef.current === userId) {
          prewarmedUserRef.current = null;
        }
      })
      .finally(() => {
        if (prewarmAbortRef.current === controller) {
          prewarmAbortRef.current = null;
        }
      });
  }, [clearTabCache]);

  const revalidateTab = useCallback(
    (userId: string, tab: TabKey) => {
      if (needsOnboardingRef.current) return;
      const existingController = tabAbortRefs.current.get(tab);
      if (existingController) {
        existingController.abort();
      }
      const controller = new AbortController();
      tabAbortRefs.current.set(tab, controller);
      const expectedVersion = storeRef.current.snapshotVersions(userId)[tab];

      fetch(`/api/tabs?tab=${encodeURIComponent(tab)}`, {
        method: 'GET',
        credentials: 'same-origin',
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 401) {
            clearTabCache();
            return;
          }
          if (!res.ok) return;
          const payload = (await res.json()) as TabBootstrapResponse;
          if (controller.signal.aborted) return;
          if (payload.userId !== userId) {
            clearTabCache();
            return;
          }
          if (payload.needsOnboarding) {
            needsOnboardingRef.current = true;
            window.location.assign('/settings?onboarding=1');
            return;
          }
          const nextData = payload.tabs[tab];
          if (nextData === undefined) return;
          const applied = storeRef.current.seedTabIfVersionMatches(
            userId,
            tab,
            nextData as TabDataMap[typeof tab],
            expectedVersion
          );
          if (applied && tab === 'dashboard') {
            writeDashboardSnapshot(userId, nextData as DashboardTabData);
          }
          if (applied && isLiveRefreshSafeTab(tab)) {
            setOverlay((prev) =>
              prev && prev.userId === userId && prev.tab === tab
                ? { ...prev, data: nextData }
                : prev
            );
          }
        })
        .catch(() => {
          // Non-fatal background revalidation failure
        })
        .finally(() => {
          if (tabAbortRefs.current.get(tab) === controller) {
            tabAbortRefs.current.delete(tab);
          }
        });
    },
    [clearTabCache]
  );

  const applyBootstrap = useCallback(
    (
      payload: TabBootstrapResponse,
      expectedVersions?: Partial<Record<TabKey, number>>
    ) => {
      if (!payload.userId) return;
      if (storeRef.current.getOwner() && storeRef.current.getOwner() !== payload.userId) {
        clearTabCache();
      }
      storeRef.current.ensureOwner(payload.userId);
      if (payload.needsOnboarding) {
        needsOnboardingRef.current = true;
        return;
      }
      needsOnboardingRef.current = false;
      prewarmedUserRef.current = payload.userId;

      if (expectedVersions) {
        const updated = storeRef.current.seedManyIfVersionsMatch(
          payload.userId,
          payload.tabs,
          expectedVersions
        );
        if (updated.includes('dashboard')) {
          const latestDash = storeRef.current.getEntry(payload.userId, 'dashboard');
          if (latestDash) writeDashboardSnapshot(payload.userId, latestDash.data);
        }
        return;
      }

      for (const [tabKey, tabData] of Object.entries(payload.tabs) as Array<
        [TabKey, TabDataMap[TabKey] | undefined]
      >) {
        if (tabData === undefined) continue;
        storeRef.current.seedTab(payload.userId, tabKey, tabData);
        if (tabKey === 'dashboard') {
          writeDashboardSnapshot(payload.userId, tabData as DashboardTabData);
        }
      }
    },
    [clearTabCache]
  );

  const snapshotVersions = useCallback(
    (userId: string) => storeRef.current.snapshotVersions(userId),
    []
  );

  const seedTab = useCallback(
    <K extends TabKey>(
      userId: string,
      tab: K,
      data: TabDataMap[K],
      options?: { needsOnboarding?: boolean }
    ) => {
      if (storeRef.current.getOwner() && storeRef.current.getOwner() !== userId) {
        clearTabCache();
      }
      storeRef.current.seedTab(userId, tab, data);
      if (tab === 'dashboard' && !options?.needsOnboarding) {
        writeDashboardSnapshot(userId, data as DashboardTabData);
      }
      if (options?.needsOnboarding !== undefined) {
        needsOnboardingRef.current = options.needsOnboarding;
      }
      if (!needsOnboardingRef.current) {
        prewarmAllTabs(userId);
      }
    },
    [clearTabCache, prewarmAllTabs]
  );

  const navigateToTab = useCallback(
    (tab: TabKey, href: string): boolean => {
      if (typeof window === 'undefined') return false;
      const currentTab = getTabKeyFromPathname(window.location.pathname);
      if (!currentTab || needsOnboardingRef.current) return false;

      const owner = storeRef.current.getOwner();
      if (!owner) return false;

      const entry = storeRef.current.getEntry(owner, tab);
      if (!entry) return false;

      if (tab === 'settings' && (entry.data as SettingsTabData).isOnboarding) {
        return false;
      }

      mountCounterRef.current += 1;
      setOverlay({
        tab,
        href,
        userId: owner,
        data: entry.data,
        mountId: mountCounterRef.current,
      });

      // Omit Next.js internal state markers so App Router tracks the shallow URL cleanly
      window.history.pushState({ kalimaTab: tab }, '', href);
      window.scrollTo({ top: 0 });

      if (storeRef.current.isStale(owner, tab)) {
        revalidateTab(owner, tab);
      }
      return true;
    },
    [revalidateTab]
  );

  // Clear cached tab data immediately on sign-out or account switch
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, nextSession) => {
      const nextUserId = nextSession?.user?.id ?? null;
      const owner = storeRef.current.getOwner();
      if (!nextUserId || (owner && owner !== nextUserId)) {
        clearTabCache();
      }
    });
    return () => subscription.unsubscribe();
  }, [clearTabCache, supabase.auth]);

  // Clear overlay only when Next.js pathname actually navigates away from the overlay route
  const prevPathnameRef = useRef(pathname);
  useEffect(() => {
    const prevPath = prevPathnameRef.current;
    prevPathnameRef.current = pathname;
    if (!overlay || prevPath === pathname) return;
    const overlayPath = overlay.href.split('?')[0];
    if (pathname !== overlayPath) {
      setOverlay(null);
    }
  }, [overlay, pathname]);

  // Keep instant tab overlay in sync with browser Back/Forward history navigation
  useEffect(() => {
    const handlePopState = () => {
      const locPath = window.location.pathname;
      const locHref = `${locPath}${window.location.search}`;
      const tabFromPath = getTabKeyFromPathname(locPath);
      const historyTab = window.history.state?.kalimaTab as TabKey | undefined;
      const owner = storeRef.current.getOwner();

      if (
        tabFromPath &&
        tabFromPath === historyTab &&
        locHref === TAB_PATHS[tabFromPath] &&
        owner &&
        !needsOnboardingRef.current
      ) {
        const entry = storeRef.current.getEntry(owner, tabFromPath);
        if (entry) {
          mountCounterRef.current += 1;
          setOverlay({
            tab: tabFromPath,
            href: locHref,
            userId: owner,
            data: entry.data,
            mountId: mountCounterRef.current,
          });
          if (storeRef.current.isStale(owner, tabFromPath)) {
            revalidateTab(owner, tabFromPath);
          }
          return;
        }
      }
      setOverlay(null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [revalidateTab]);

  useEffect(() => {
    return () => {
      abortAllRequests();
    };
  }, [abortAllRequests]);

  const value = useMemo<TabShellContextValue>(
    () => ({
      seedTab,
      applyBootstrap,
      snapshotVersions,
      navigateToTab,
      invalidateTabs,
      clearTabCache,
      overlay,
      clearOverlay,
    }),
    [
      applyBootstrap,
      clearOverlay,
      clearTabCache,
      invalidateTabs,
      navigateToTab,
      overlay,
      seedTab,
      snapshotVersions,
    ]
  );

  return <TabShellContext.Provider value={value}>{children}</TabShellContext.Provider>;
}

export function useTabShell(): TabShellContextValue | null {
  return useContext(TabShellContext);
}

/**
 * Safe hook for mutation components to invalidate or wipe cached tab payloads.
 * Returns no-ops if rendered outside TabShellProvider (e.g. unit tests).
 */
export function useTabCacheActions(): {
  invalidateTabs: (tabs: readonly TabKey[]) => void;
  clearTabCache: () => void;
} {
  const ctx = useContext(TabShellContext);
  if (!ctx) return NOOP_ACTIONS;
  return {
    invalidateTabs: ctx.invalidateTabs,
    clearTabCache: ctx.clearTabCache,
  };
}

/**
 * Zero-DOM client seed rendered by the 5 SSR tab pages so direct loads,
 * reloads, and deep links always hydrate fresh server data into memory.
 */
export function TabCacheSeed<K extends TabKey>({
  userId,
  tab,
  data,
  needsOnboarding = false,
}: {
  userId: string;
  tab: K;
  data: TabDataMap[K];
  needsOnboarding?: boolean;
}) {
  const shell = useTabShell();
  const seedTab = shell?.seedTab;

  useEffect(() => {
    if (!seedTab) return;
    seedTab(userId, tab, data, { needsOnboarding });
  }, [data, needsOnboarding, seedTab, tab, userId]);

  return null;
}

/**
 * Renders the cached target tab synchronously during instant in-shell switches,
 * otherwise passes through normal SSR/App Router children unchanged.
 */
export function TabShellViewport({ children }: { children: React.ReactNode }) {
  const shell = useTabShell();
  const overlay = shell?.overlay ?? null;
  const clearOverlay = shell?.clearOverlay;

  // Release overlay before Next.js handles any in-page <Link> to another route or query string
  const handleClickCapture = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!overlay || !clearOverlay) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as HTMLElement | null)?.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== '_self') return;

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const destHref = `${dest.pathname}${dest.search}`;
        if (destHref !== overlay.href) {
          clearOverlay();
        }
      } catch {
        // Ignore malformed hrefs
      }
    },
    [clearOverlay, overlay]
  );

  if (!overlay) {
    return <>{children}</>;
  }

  let content: React.ReactNode = null;
  switch (overlay.tab) {
    case 'dashboard': {
      const data = overlay.data as DashboardTabData;
      content = <DashboardClient key={`dash-${overlay.mountId}`} {...data} />;
      break;
    }
    case 'curricula': {
      const data = overlay.data as CurriculaTabData;
      content = (
        <div
          key={`curricula-${overlay.mountId}`}
          className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] py-6 sm:py-10 px-4 pb-24 md:pb-12"
        >
          <CurriculaClient
            initialCurricula={data.initialCurricula}
            initialEnrolledIds={data.initialEnrolledIds}
            userId={data.userId}
          />
        </div>
      );
      break;
    }
    case 'listen': {
      const data = overlay.data as ListenTabData;
      content =
        data.items.length === 0 ? (
          <div
            key={`listen-empty-${overlay.mountId}`}
            className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full surface-card rounded-3xl p-8 text-center space-y-4">
              <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
                No Listening Phrases Available
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                {data.loadError ||
                  'Check back soon once active GCC lesson tracks are loaded.'}
              </p>
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center px-5 py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)] font-semibold rounded-full transition-colors"
              >
                Go to Dashboard
              </Link>
            </div>
          </div>
        ) : (
          <ListenQuizClient
            key={`listen-${overlay.mountId}`}
            items={data.items}
            initialPriorityIds={data.initialPriorityIds}
            initialReviewMode={data.initialReviewMode}
            initialWarmupMode={data.initialWarmupMode}
          />
        );
      break;
    }
    case 'practice': {
      const data = overlay.data as PracticeTabData;
      content = <PracticeClient key={`practice-${overlay.mountId}`} {...data} />;
      break;
    }
    case 'settings': {
      const data = overlay.data as SettingsTabData;
      content = <SettingsClient key={`settings-${overlay.mountId}`} {...data} />;
      break;
    }
  }

  return <div onClickCapture={handleClickCapture}>{content}</div>;
}
