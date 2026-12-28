import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs, stubSpeechSynthesis } from './support/testHelpers';

test.describe('Wave 2 & Phase E — Habit Polish & Expanded GCC Content', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('serves OpenGraph share image metadata and PNG asset', async ({ page, request }) => {
    await page.goto('/');
    const ogUrl = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogUrl).toBeTruthy();

    const parsedPath = ogUrl ? new URL(ogUrl).pathname : '/opengraph-image.png';
    const imgRes = await request.get(parsedPath);
    expect(imgRes.status()).toBe(200);
    expect(imgRes.headers()['content-type'] || '').toContain('image/png');
  });

  test('shows 7-day activity strip on /dashboard and 9 missions + 10 builder frames on /practice', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/dashboard');

    await expect(page.getByLabel('7-day activity')).toBeVisible();
    await expect(page.getByText('0 / 9 missions done')).toBeVisible();

    await page.goto('/practice');
    await expect(page.getByRole('button', { name: 'Time & Plans' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Health & Pharmacy' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prices & Paying' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Office Follow-ups' })).toBeVisible();

    await page.getByRole('tab', { name: 'Missions' }).click();
    await expect(page.getByText('Airport & Immigration')).toBeVisible();
    await expect(page.getByText('Pharmacy & Clinic')).toBeVisible();
    await expect(page.getByText('Lulwa (Female)')).toBeVisible();
    await expect(page.getByText('Restaurant & Dinner')).toBeVisible();
    await expect(page.getByText('Friends & Weekend Majlis')).toBeVisible();
  });

  test('toggles zero-quota Flashcards flip mode inside /learn', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(
      page,
      'e2e-onboarded-user',
      '/learn?lessonId=00000000-0000-4000-9100-000000000001'
    );

    await page.getByRole('tab', { name: 'Flashcards' }).click();
    await expect(page.getByText('Card 1 / 2')).toBeVisible();
    await expect(page.getByText('Hello')).toHaveCount(0);

    await page.getByRole('button', { name: 'Flip', exact: true }).click();
    await expect(page.getByText('Hello')).toBeVisible();

    await page.getByRole('button', { name: 'Practice with AI' }).click();
    await expect(page.getByPlaceholder('Type or tap Speak…')).toBeVisible();
  });

  test('validates and persists authenticated beta funnel events via POST /api/events', async ({
    page,
    request,
  }) => {
    const unauthRes = await request.post('/api/events', {
      data: { eventName: 'warmup_started' },
    });
    expect(unauthRes.status()).toBe(401);

    await signInAs(page, 'e2e-onboarded-user', '/dashboard');

    const badRes = await page.evaluate(async () => {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventName: 'not_a_real_event' }),
      });
      return res.status;
    });
    expect(badRes).toBe(400);

    const okRes = await page.evaluate(async () => {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventName: 'warmup_started',
          metadata: { source: 'dashboard_hero' },
        }),
      });
      return { status: res.status, body: await res.json() };
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ ok: true });
  });
});
