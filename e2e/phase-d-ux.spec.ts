import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs, stubSpeechSynthesis } from './support/testHelpers';

test.describe('Phase D — Max UX Polish', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('exposes PWA quick shortcuts in /manifest.webmanifest', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      shortcuts?: Array<{ name: string; url: string }>;
    };
    expect(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 3).toBe(true);
    expect(manifest.shortcuts?.some((s) => s.url === '/listen?mode=warmup')).toBe(true);
  });

  test('runs 3-Min Daily Warmup from /dashboard and hands off to missions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole('link', { name: /Start 3-Min Warmup/i }).click();
    await expect(page).toHaveURL(/\/listen\?mode=warmup$/);
    await expect(page.getByText('3-Min Warmup · Step 1 of 2')).toBeVisible();
    await expect(page.getByText('Round 1 / 3')).toBeVisible();

    // Autoplay toggle defaults OFF on first visit
    const autoplayBtn = page.getByRole('button', { name: 'Autoplay' });
    await expect(autoplayBtn).toHaveAttribute('aria-pressed', 'false');
    await autoplayBtn.click();
    await expect(autoplayBtn).toHaveAttribute('aria-pressed', 'true');

    for (let round = 1; round <= 3; round += 1) {
      await page.getByRole('group', { name: 'Meaning choices' }).getByRole('button').first().click();
      if (round < 3) {
        await page.getByRole('button', { name: 'Next Clip' }).click();
      } else {
        await page.getByRole('button', { name: 'See Results' }).click();
      }
    }

    await expect(page.getByRole('link', { name: /Step 2: Try a Roleplay Mission/i })).toBeVisible();
  });

  test('persists Hide Harakat pref across reload and supports Mission opener tap-to-peek & chunk pills', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, 'e2e-onboarded-user', '/practice');
    await expect(page).toHaveURL(/\/practice$/);

    await page.getByRole('button', { name: 'Hide Harakat' }).click();
    await expect(page.getByRole('button', { name: 'Show Harakat' })).toBeVisible();

    // Chunk pills are interactive buttons
    await expect(page.getByRole('group', { name: 'Sentence chunks' }).or(page.getByLabel('Sentence chunks')).getByRole('button').first()).toBeVisible();

    // Reload preserves Harakat preference
    await page.reload();
    await expect(page.getByRole('button', { name: 'Show Harakat' })).toBeVisible();

    // Mission opener tap-to-peek English & hint Listen button
    await page.goto('/practice?tab=missions&mission=muscat-cafe');
    await expect(page.getByRole('heading', { name: 'Muscat Café & Karak' })).toBeVisible();
    await expect(page.getByText('Hey there! Welcome to the café')).not.toBeVisible();
    await page.getByRole('button', { name: 'Show English' }).click();
    await expect(page.getByText('Hey there! Welcome to the café')).toBeVisible();

    await page.getByRole('button', { name: "I'm stuck — show hint" }).click();
    await expect(page.getByRole('button', { name: 'Use hint' })).toBeVisible();

    // Zero horizontal overflow at 390px
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});
