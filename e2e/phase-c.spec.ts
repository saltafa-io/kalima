import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs, stubSpeechSynthesis } from './support/testHelpers';

test.describe('Phase C (PWA, Smart Today Queue) & Item 3 Polish', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('serves PWA manifest, service worker, offline page, and icons cleanly', async ({
    request,
  }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.name).toContain('Kalima');
    expect(manifest.start_url).toBe('/dashboard');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons) && manifest.icons.length >= 3).toBe(true);

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()['cache-control'] || '').toContain('no-cache');
    expect(await swRes.text()).toContain('kalima-audio-v1');

    const offlineRes = await request.get('/offline.html');
    expect(offlineRes.status()).toBe(200);
    expect(await offlineRes.text()).toContain('offline');

    const iconRes = await request.get('/icons/icon-192.png');
    expect(iconRes.status()).toBe(200);
    expect(iconRes.headers()['content-type'] || '').toContain('image/png');
  });

  test('returns 400 instead of 500 for non-FormData POST /api/demo requests and guards new APIs', async ({
    request,
  }) => {
    const demoRes = await request.post('/api/demo', {
      data: { input: 'hello' },
    });
    expect(demoRes.status()).toBe(400);

    const attemptRes = await request.post('/api/listen/attempt', {
      data: { itemId: '00000000-0000-4000-9200-000000000001', correct: false },
    });
    expect(attemptRes.status()).toBe(401);

    const manifestApiRes = await request.get('/api/audio/manifest');
    expect(manifestApiRes.status()).toBe(401);

    const tabsApiRes = await request.get('/api/tabs');
    expect(tabsApiRes.status()).toBe(401);
  });

  test('renders single-line Build/Missions tabs on 390px and surfaces missed /listen phrases on /dashboard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/practice');
    await expect(page).toHaveURL(/\/practice$/);

    const buildTab = page.getByRole('tab', { name: 'Build' });
    const missionsTab = page.getByRole('tab', { name: 'Missions' });
    await expect(buildTab).toBeVisible();
    await expect(missionsTab).toBeVisible();
    const buildBox = await buildTab.boundingBox();
    const missionsBox = await missionsTab.boundingBox();
    expect(buildBox).not.toBeNull();
    expect(missionsBox).not.toBeNull();
    // Both tabs fit cleanly on a single line (height < 52px)
    expect((buildBox?.height ?? 999) < 52).toBe(true);
    expect((missionsBox?.height ?? 999) < 52).toBe(true);

    // Go to /listen and pick answers until at least one miss is saved (5 choices, max 1 right per round)
    await page.goto('/listen');
    await expect(page.getByText('Round 1 / 5')).toBeVisible();

    let missedAny = false;
    for (let i = 0; i < 5; i += 1) {
      const responsePromise = page.waitForResponse(
        (res) => res.url().includes('/api/listen/attempt') && res.request().method() === 'POST'
      );
      const firstChoice = page
        .getByRole('group', { name: 'Meaning choices' })
        .getByRole('button')
        .first();
      await firstChoice.click();
      const attemptRes = await responsePromise;
      expect(attemptRes.status()).toBe(200);
      const body = (await attemptRes.json()) as {
        review?: { lastResult?: string };
      };
      if (body.review?.lastResult === 'missed') {
        missedAny = true;
        break;
      }
      if (i < 4) {
        await page.getByRole('button', { name: 'Next Clip' }).click();
      }
    }

    // Visit /dashboard and check Today's Queue + mission handoff + offline audio card
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: "Today's Queue" })).toBeVisible();
    await expect(page.getByText('0 / 9 missions done')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Offline Audio Cache' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    if (missedAny) {
      await expect(page.getByText(/to catch again/i)).toBeVisible();
      await page.getByRole('link', { name: /Review Now/i }).click();
      await expect(page).toHaveURL(/\/listen\?mode=review$/);
      await expect(page.getByText(/Reviewing \d+ Due Today/i)).toBeVisible();
    }

    await page.goto('/dashboard');
    await page.getByRole('link', { name: /Start Muscat Café & Karak/i }).click();
    await expect(page).toHaveURL(/\/practice\?tab=missions&mission=muscat-cafe$/);
    await expect(page.getByRole('heading', { name: 'Muscat Café & Karak' })).toBeVisible();
  });
});
