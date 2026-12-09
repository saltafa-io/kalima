import { test, expect } from '@playwright/test';
import { resetMockBackend } from './support/testHelpers';

test.describe('Landing Page & Authentication Guards', () => {
  test.beforeEach(async () => {
    await resetMockBackend();
  });

  test('renders landing page immediately, validates and saves Join Beta waitlist signups, and handles duplicates', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'Speak Arabic with confidence' })
    ).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Features', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Try a Demo', exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Designed for Expats & Visitors in the GCC' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Free during Beta' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign In' })).toBeVisible();

    // Test interactive landing phrase deck & Harakat toggle
    await page.getByRole('button', { name: 'Oman · Souq' }).click();
    await expect(page.getByText('هَلَا وَاللَّه، مُو أَخْبَارَك؟ وَاجِدْ زَيْن.')).toBeVisible();
    await page.getByRole('button', { name: 'Hide Harakat' }).click();
    await expect(page.getByText('هلا والله، مو أخبارك؟ واجد زين.')).toBeVisible();

    // Test live Theme Switcher dropdown & reload persistence
    const htmlEl = page.locator('html');
    await expect(htmlEl).toHaveAttribute('data-theme', 'editorial');
    await page.getByLabel('Color theme').selectOption('studio');
    await expect(htmlEl).toHaveAttribute('data-theme', 'studio');
    await page.reload();
    await expect(htmlEl).toHaveAttribute('data-theme', 'studio');
    await page.getByLabel('Color theme').selectOption('utility');
    await expect(htmlEl).toHaveAttribute('data-theme', 'utility');
    await page.getByLabel('Color theme').selectOption('editorial');
    await expect(htmlEl).toHaveAttribute('data-theme', 'editorial');

    await page.getByRole('button', { name: 'Join Beta' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Join the Beta!')).toBeVisible();

    // Client-side validation rejects invalid email
    await dialog.getByLabel(/Email address/).fill('not-an-email');
    await dialog.getByRole('button', { name: 'Join Waitlist' }).click();
    await expect(dialog.getByText('Please enter a valid email address.')).toBeVisible();

    // Valid signup hits /api/waitlist -> Supabase beta_waitlist
    await dialog.getByLabel(/Name/).fill('Beta Tester');
    await dialog.getByLabel(/Email address/).fill('tester@kalima.test');
    await dialog.getByRole('button', { name: 'Join Waitlist' }).click();
    await expect(
      dialog.getByText("You're on the Kalima beta waitlist! We'll be in touch soon.")
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();

    // Duplicate email is handled idempotently
    await page.getByRole('button', { name: 'Join Beta' }).first().click();
    await dialog.getByLabel(/Email address/).fill('tester@kalima.test');
    await dialog.getByRole('button', { name: 'Join Waitlist' }).click();
    await expect(
      dialog.getByText("You're already on the Kalima beta waitlist!")
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('redirects unauthenticated visitors on protected routes to /auth', async ({ page }) => {
    for (const protectedPath of ['/dashboard', '/curricula', '/settings', '/learn']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/auth$/);
      await expect(
        page.getByRole('heading', { name: /كليمة - تسجيل الدخول/ })
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
    }
  });

  test('forwards OAuth callback error onto /auth and hides UserMenu', async ({ page }) => {
    await page.goto('/auth/callback?error=access_denied&error_description=Cancelled+by+user');
    await expect(page).toHaveURL(/\/auth\?error=/);

    const alert = page.getByRole('alert').filter({ hasText: 'Authentication Error' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Cancelled by user');

    // Global UserMenu is hidden on /auth
    await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'User menu' })).toHaveCount(0);
  });
});
