import { test, expect } from '@playwright/test';
import {
  getSpokenTexts,
  resetMockBackend,
  signInAs,
  stubSpeechSynthesis,
} from './support/testHelpers';

test.describe('Listening Quiz (/listen)', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('redirects unauthenticated visitors to /auth', async ({ page }) => {
    await page.goto('/listen');
    await expect(page).toHaveURL(/\/auth$/);
  });

  test('runs ear-first audio rounds on mobile without overflow and completes a summary', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);

    // 5th mobile bottom tab navigates straight to /listen
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileNav.getByRole('link', { name: 'Listen' })).toBeVisible();
    await mobileNav.getByRole('link', { name: 'Listen' }).click();
    await expect(page).toHaveURL(/\/listen$/);

    await expect(page.getByRole('heading', { name: 'Listening Quiz' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // Mock pool has 5 active items -> rounds cap gracefully at 5
    await expect(page.getByText('Round 1 / 5')).toBeVisible();

    // Audio plays via stub without revealing Arabic before answering
    await page.getByRole('button', { name: /Play Phrase/i }).click();
    const spoken = await getSpokenTexts(page);
    expect(spoken.length).toBeGreaterThanOrEqual(1);

    // Finish all 5 rounds
    for (let round = 1; round <= 5; round += 1) {
      await expect(page.getByText(`Round ${round} / 5`)).toBeVisible();
      const firstChoice = page.getByRole('group', { name: 'Meaning choices' }).getByRole('button').first();
      await firstChoice.click();
      await expect(page.getByRole('link', { name: /Practice in Lesson/i })).toBeVisible();

      if (round < 5) {
        await page.getByRole('button', { name: 'Next Clip' }).click();
      } else {
        await page.getByRole('button', { name: 'See Results' }).click();
      }
    }

    await expect(page.getByRole('heading', { name: 'Round Complete!' })).toBeVisible();
    await expect(page.getByText(/on first listen/i)).toBeVisible();
    await page.getByRole('button', { name: /Play Another 5-Clip Round/i }).click();
    await expect(page.getByText('Round 1 / 5')).toBeVisible();
  });
});
