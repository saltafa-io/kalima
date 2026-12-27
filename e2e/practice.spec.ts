import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs, stubSpeechSynthesis } from './support/testHelpers';

test.describe('Sentence Builder & Roleplay Missions (/practice)', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('redirects unauthenticated visitors to /auth', async ({ page }) => {
    await page.goto('/practice');
    await expect(page).toHaveURL(/\/auth$/);
  });

  test('builds sentences with Gulf/Omani swap, hands off to Muscat Cafe mission, and persists DB completion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);

    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileNav.getByRole('link', { name: 'Practice' })).toBeVisible();
    await mobileNav.getByRole('link', { name: 'Practice' }).click();
    await expect(page).toHaveURL(/\/practice$/);

    await expect(page.getByRole('heading', { name: 'Build & Roleplay' })).toBeVisible();
    const overflowBuilder = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowBuilder).toBe(false);

    // Default Gulf frame: أبغي شاي كرك -> swap to Omani: بغيت شاي كرك
    await expect(page.getByText('أَبْغِي شَاي كَرَك')).toBeVisible();
    await page.getByRole('button', { name: 'Swap dialect between Gulf and Omani' }).click();
    await expect(page.getByText('بَغَيْتْ شَاي كَرَك')).toBeVisible();

    // Swap slot to water
    await page.getByRole('button', { name: /water/i }).click();
    await expect(page.getByText('بَغَيْتْ مَاي')).toBeVisible();

    // Jump straight to linked Muscat Café mission with prefill
    await page.getByRole('button', { name: 'Use in Roleplay' }).click();
    await expect(page.getByRole('heading', { name: 'Muscat Café & Karak' })).toBeVisible();
    await expect(page.getByText('0 / 3 goals')).toBeVisible();
    await expect(page.getByLabel('Roleplay reply input')).toHaveValue('بغيت ماي');

    // Step 1 + 2 + 3 -> Mission Complete!
    await page.getByLabel('Roleplay reply input').fill('هلا والله، بغيت شاي كرك، كم الحساب؟ مشكور');
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.getByText('3 / 3 goals')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mission Complete!' })).toBeVisible();
    await expect(page.getByText(/Saved to your profile!/i)).toBeVisible();

    // Verify completion persisted in Supabase user_mission_progress across reload
    await page.reload();
    await page.getByRole('tab', { name: 'Missions' }).click();
    await expect(page.getByText('Done ×1')).toBeVisible();
  });
});
