import { test, expect } from '@playwright/test';

test.describe('Landing Page & Authentication Guards', () => {
  test('renders landing page sections, Beta modal, and Sign In CTA', async ({ page }) => {
    await page.goto('/');

    // Wait past the 1-second landing splash screen
    await expect(
      page.getByRole('heading', { name: 'Speak Arabic with confidence' })
    ).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Features' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Try a Demo' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Free during Beta' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign In' })).toBeVisible();

    await page.getByRole('button', { name: 'Join Beta' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Join the Beta!')).toBeVisible();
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
