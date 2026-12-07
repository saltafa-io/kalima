import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs } from './support/testHelpers';

test.describe('First-Time Onboarding & Profile Settings', () => {
  test.beforeEach(async () => {
    await resetMockBackend();
  });

  test('guides a new user through onboarding, persists dialect/goals, and updates settings', async ({
    page,
  }) => {
    await signInAs(page, 'e2e-new-user', '/dashboard');

    // New user (level = null) redirects automatically from /dashboard to /settings?onboarding=1
    await expect(page).toHaveURL(/\/settings\?onboarding=1/);
    await expect(page.getByText("Welcome to Kalima! Let's personalize your Arabic tutor")).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Complete Your Profile' })).toBeVisible();

    await page.getByLabel(/Display Name/).fill('Zayd Al-Mansoor');
    await page.getByRole('button', { name: /Intermediate/ }).click();
    await page.getByRole('button', { name: /Egyptian \(Masri\)/ }).click();

    await page.getByLabel('Learning Goals').fill('Speak comfortably with Cairo locals');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('button', { name: '+ Travel & directions' }).click();

    await page.getByRole('button', { name: 'Save & Continue to Dashboard' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText('Welcome back, Zayd Al-Mansoor!')).toBeVisible();

    // Open Profile & Settings via sticky UserMenu and verify SSR reload persistence
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.getByRole('link', { name: 'Profile & Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    await page.reload();
    await expect(page.getByLabel(/Display Name/)).toHaveValue('Zayd Al-Mansoor');
    await expect(page.getByText('Speak comfortably with Cairo locals')).toBeVisible();
    await expect(page.getByText('Travel & directions')).toBeVisible();

    // Remove one goal and save changes
    await page
      .getByRole('button', { name: 'Remove goal Travel & directions' })
      .click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Profile and learning preferences saved!')).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Remove goal Travel & directions' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '+ Travel & directions' })
    ).toBeVisible();
    await expect(page.getByText('Speak comfortably with Cairo locals')).toBeVisible();
  });

  test('allows skipping onboarding with default beginner/MSA profile', async ({ page }) => {
    await signInAs(page, 'e2e-new-user', '/dashboard');
    await expect(page).toHaveURL(/\/settings\?onboarding=1/);

    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'My Dashboard' })).toBeVisible();

    // Revisiting /dashboard no longer redirects back to /settings?onboarding=1
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
