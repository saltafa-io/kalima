import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs, stubSpeechSynthesis } from './support/testHelpers';

test.describe('Wave 1 — P0 Bug Fixes & P1 UX Hierarchy', () => {
  test.beforeEach(async () => {
    await resetMockBackend();
  });

  test('/listen hydrates cleanly with zero page errors (fixes React #418)', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await stubSpeechSynthesis(page);
    await signInAs(page, 'e2e-onboarded-user', '/listen');
    await expect(page.getByRole('heading', { name: 'Listening Quiz' })).toBeVisible();
    await expect(page.getByText(/Round 1 \/ \d+/)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('renders branded 404 page with Go to Dashboard and Back Home actions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const res = await page.goto('/does-not-exist-wave1');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: "We couldn't find that page" })).toBeVisible();
    await expect(page.getByRole('link', { name: /Go to Dashboard/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Back Home/i })).toBeVisible();
  });

  test('/curricula collapses extra filters behind Filters toggle so courses sit above the fold', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/curricula');
    await expect(page.getByRole('heading', { name: 'Available Curricula' })).toBeVisible();

    const searchInput = page.getByLabel('Search tracks');
    await expect(searchInput).toHaveCount(0);

    await page.getByRole('button', { name: /Filters/i }).click();
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Omani');
    await expect(page.getByText('Everyday Omani Arabic')).toBeVisible();
    await expect(page.getByRole('button', { name: /Filters \(1\)/i })).toBeVisible();
  });

  test('/demo uses concise unclipped placeholder and scrolls tutor reply into view', async ({
    page,
  }) => {
    await stubSpeechSynthesis(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/demo');

    const input = page.getByPlaceholder('Type or tap Speak…');
    await expect(input).toBeVisible();
    await input.fill('هلا والله');
    await page.getByRole('button', { name: 'Send', exact: true }).click();

    await expect(page.getByLabel('Phrase breakdown')).toBeInViewport();
  });
});
