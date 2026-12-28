'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import TabSkeleton from '@/components/ui/TabSkeleton';
import DashboardClient from '@/app/dashboard/DashboardClient';
import { useTabShell } from '@/components/tabs/TabShellContext';
import {
  clearDashboardSnapshot,
  readDashboardSnapshotForSession,
} from '@/lib/tabs/dashboardSnapshot';
import type { DashboardTabData, TabBootstrapResponse } from '@/lib/tabs/tabTypes';

interface DashboardInstantSnapshotProps {
  expectedUserId?: string;
}

/**
 * Cold-launch fast loader for /dashboard:
 * 1. Renders neutral skeleton during SSR/first hydration (zero React #418 mismatch).
 * 2. Synchronously hydrates the signed-in user's localStorage snapshot before paint
 *    so returning shortcut opens show real content under 200 ms.
 * 3. Immediately fetches authoritative GET /api/tabs in the background to refresh
 *    live DB data, enforce auth (401 -> /auth) & onboarding, and prewarm all 5 tabs.
 */
export default function DashboardInstantSnapshot({
  expectedUserId,
}: DashboardInstantSnapshotProps) {
  const router = useRouter();
  const tabShell = useTabShell();
  const tabShellRef = useRef(tabShell);
  tabShellRef.current = tabShell;

  const [data, setData] = useState<DashboardTabData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useLayoutEffect(() => {
    const cached = readDashboardSnapshotForSession();
    if (cached) {
      setData(cached);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const expectedVersions = expectedUserId
      ? tabShellRef.current?.snapshotVersions(expectedUserId)
      : undefined;

    fetch('/api/tabs', {
      method: 'GET',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (controller.signal.aborted) return;
        if (res.status === 401) {
          clearDashboardSnapshot();
          tabShellRef.current?.clearTabCache();
          router.replace('/auth');
          return;
        }
        if (!res.ok) {
          throw new Error(`Failed to load dashboard (${res.status})`);
        }
        const payload = (await res.json()) as TabBootstrapResponse;
        if (controller.signal.aborted) return;
        if (expectedUserId && payload.userId !== expectedUserId) {
          clearDashboardSnapshot();
          tabShellRef.current?.clearTabCache();
        }
        tabShellRef.current?.applyBootstrap(payload, expectedVersions);
        if (payload.needsOnboarding) {
          router.replace('/settings?onboarding=1');
          return;
        }
        if (payload.tabs.dashboard) {
          setData(payload.tabs.dashboard);
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError((prev) =>
          prev || (err instanceof Error ? err.message : 'Could not load dashboard.')
        );
      });

    return () => controller.abort();
  }, [expectedUserId, router]);

  if (data) {
    return <DashboardClient {...data} />;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6 text-[var(--danger-ink)]">
        <div className="surface-card rounded-2xl p-6 max-w-md text-center space-y-3">
          <p className="text-sm font-medium">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-full text-sm font-semibold bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return <TabSkeleton variant="dashboard" />;
}
