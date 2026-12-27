import { test, expect } from '@playwright/test';
import { resetMockBackend, signInAs } from './support/testHelpers';

test.describe('First-Time Onboarding & Profile Settings', () => {
  test.beforeEach(async () => {
    await resetMockBackend();
  });

  test('guides a new user through GCC & Omani onboarding, persists dialect/timezone/goals, and updates settings', async ({
    page,
  }) => {
    await signInAs(page, 'e2e-new-user', '/dashboard');

    // New user (level = null) redirects automatically from /dashboard to /settings?onboarding=1
    await expect(page).toHaveURL(/\/settings\?onboarding=1/);
    await expect(page.getByText("Welcome to Kalima! Let's personalize your Arabic tutor")).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Complete Your Profile' })).toBeVisible();

    await page.getByLabel(/Display Name/).fill('Zayd Al-Mansoor');
    await page.getByRole('button', { name: /Visitor \/ Traveler/ }).click();
    await page.getByLabel('Country & Streak Timezone').selectOption('OM');
    await expect(page.getByText('Daily streaks reset at midnight in Asia/Muscat (UTC+4).')).toBeVisible();

    await page.getByRole('button', { name: /Omani Arabic/ }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByText('Step 2 of 2')).toBeVisible();
    await page.getByRole('button', { name: /Intermediate/ }).click();

    await page.getByLabel('Learning Goals').fill('Order comfortably at Muttrah Souq');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('button', { name: '+ Cafés & souqs' }).click();

    await page.getByRole('button', { name: 'Save & Continue to Dashboard' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText('Welcome back, Zayd Al-Mansoor!')).toBeVisible();
    await expect(page.getByText('Visitor Track')).toBeVisible();
    await expect(page.getByText('Midnight reset: Asia/Muscat')).toBeVisible();

    // Open Profile & Settings via UserMenu and verify SSR reload persistence
    await page.getByRole('button', { name: 'User menu' }).click();
    await page.getByRole('link', { name: 'Profile & Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    await page.reload();
    await expect(page.getByLabel(/Display Name/)).toHaveValue('Zayd Al-Mansoor');
    await expect(page.getByLabel('Country & Streak Timezone')).toHaveValue('OM');
    await expect(page.getByText('Order comfortably at Muttrah Souq')).toBeVisible();
    await expect(page.getByText('Cafés & souqs')).toBeVisible();

    // Remove one goal and save changes
    await page
      .getByRole('button', { name: 'Remove goal Cafés & souqs' })
      .click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Profile and learning preferences saved!')).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Remove goal Cafés & souqs' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '+ Cafés & souqs' })
    ).toBeVisible();
    await expect(page.getByText('Order comfortably at Muttrah Souq')).toBeVisible();
  });

  test('allows skipping onboarding with default beginner/Gulf profile', async ({ page }) => {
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
