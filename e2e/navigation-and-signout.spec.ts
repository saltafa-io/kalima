import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs } from './support/testHelpers';

test.describe('Navigation & Sign Out', () => {
  test.beforeEach(async () => {
    await resetMockBackend();
  });

  test('renders sticky internal navigation bar and signs user out cleanly', async ({ page }) => {
    await signInAs(page, 'e2e-onboarded-user', '/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);

    const primaryNav = page.getByRole('navigation', { name: 'Primary navigation' });
    await expect(primaryNav.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(primaryNav.getByRole('link', { name: 'Curricula' })).toBeVisible();
    await expect(primaryNav.getByRole('link', { name: 'Demo' })).toBeVisible();

    await primaryNav.getByRole('link', { name: 'Curricula' }).click();
    await expect(page).toHaveURL(/\/curricula$/);
    await expect(page.getByRole('heading', { name: 'Available Curricula' })).toBeVisible();

    await page.getByRole('button', { name: 'User menu' }).click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/auth$/);

    // Protected route is inaccessible after sign-out
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/auth$/);
  });
});
