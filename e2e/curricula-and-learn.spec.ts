import { test, expect } from '@playwright/test';
import {
  getSpokenTexts,
  recordFakeAudioSample,
  resetMockBackend,
  signInAs,
  stubSpeechSynthesis,
} from './support/testHelpers';

test.describe('Curricula Enrollment, Lesson Practice & Progress Persistence', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockBackend();
    await stubSpeechSynthesis(page);
  });

  test('enrolls, guards completion until practiced, records audio + text turns, and completes curriculum', async ({
    page,
  }) => {
    await signInAs(page, 'e2e-onboarded-user', '/curricula');
    await expect(page).toHaveURL(/\/curricula$/);

    // Hidden legacy tracks stay excluded while active tracks including Omani appear
    await expect(page.getByText('Hidden Legacy MSA Track')).toHaveCount(0);
    await expect(page.getByText('Everyday Omani Arabic')).toBeVisible();

    // Test Focus chip filtering for Omani track then reset to All Tracks
    await page.getByRole('button', { name: 'Omani', exact: true }).click();
    await expect(page.getByText('Everyday Omani Arabic')).toBeVisible();
    await expect(page.getByText('Everyday Arabic Basics')).toHaveCount(0);
    await page.getByRole('button', { name: 'All Tracks', exact: true }).click();

    // Search & filter curricula (extra filters live inside the collapsible Filters toggle)
    await page.getByRole('button', { name: /Filters/i }).click();
    await page.getByRole('button', { name: 'Beginner', exact: true }).click();
    await page.getByPlaceholder('Search by name or description...').fill('Everyday Arabic');
    await expect(page.getByText('Everyday Arabic Basics')).toBeVisible();
    await expect(page.getByText('Levantine Cafe Conversation')).toHaveCount(0);

    // Open syllabus page and enroll
    await page.getByRole('link', { name: 'Syllabus' }).click();
    await expect(page).toHaveURL(/\/curricula\/00000000-0000-4000-9000-000000000001$/);
    await expect(page.getByRole('heading', { name: 'Everyday Arabic Basics' })).toBeVisible();
    await expect(page.getByText('Lessons (2)')).toBeVisible();

    await page.getByRole('button', { name: 'Enroll & Start Learning' }).click();
    await expect(page).toHaveURL(/\/learn\?lessonId=.*&enrollmentId=/);

    // Verify lesson header, Harakat toggle, cultural note, and TTS button
    await expect(page.getByRole('heading', { name: 'Greetings & Introductions' })).toBeVisible();
    await expect(page.getByText('Phrase 1 of 2')).toBeVisible();
    await expect(page.getByText('مَرْحَبًا')).toBeVisible();
    await expect(page.getByText('Warm, friendly welcome used across the GCC.')).toBeVisible();
    await page.getByRole('button', { name: 'Harakat' }).click();
    await expect(page.getByText('مرحبا')).toBeVisible();
    await page.getByRole('button', { name: 'Harakat' }).click();
    await expect(page.getByText('مَرْحَبًا')).toBeVisible();

    await expect(page.getByText('Hello')).toBeVisible();
    await expect(page.getByText('Marhaban')).toBeVisible();

    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByText('Hello')).toHaveCount(0);
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByText('Hello')).toBeVisible();

    await page.getByRole('button', { name: /Listen/i }).first().click();
    const spoken = await getSpokenTexts(page);
    expect(spoken.some((entry) => entry.text.includes('مَرْحَبًا') || entry.text.includes('مرحبا'))).toBe(true);

    // Advance to final phrase and verify completion stays disabled prior to practice
    await page.getByRole('button', { name: 'Next Phrase' }).click();
    await expect(page.getByText('Phrase 2 of 2')).toBeVisible();

    const completeBtn = page.getByRole('button', { name: 'Complete Lesson' });
    await expect(completeBtn).toBeDisabled();
    await expect(
      page.getByText('Practice at least 1 spoken or typed turn to unlock completion.')
    ).toBeVisible();

    // Practice with fake mic audio recording and verify feedback unlocks completion
    await recordFakeAudioSample(page);
    await page.getByPlaceholder('Type or tap Speak…').fill('كيف الحال');
    await page.getByRole('button', { name: 'Send', exact: true }).click();

    await expect(page.getByText('Practiced turns this session: 1')).toBeVisible();
    await expect(page.getByText('Voice recording analyzed')).toBeVisible();
    await expect(page.getByText(/Understood!/i)).toBeVisible();
    await expect(page.getByText('Pronunciation Match')).toHaveCount(0);
    await page.getByRole('button', { name: 'Details' }).click();
    await expect(page.getByText('Pronunciation Match')).toBeVisible();
    await expect(completeBtn).toBeEnabled();

    await completeBtn.click();

    await expect(page.getByRole('heading', { name: 'Lesson Completed!' })).toBeVisible();
    await expect(page.getByText('Best Score')).toBeVisible();
    await expect(page.getByText('Total Turns')).toBeVisible();

    // Advance directly to lesson 2 and finish the curriculum
    await page.getByRole('link', { name: /Continue to Next Lesson: Polite Requests/ }).click();
    await expect(page.getByRole('heading', { name: 'Polite Requests' })).toBeVisible();

    await page.getByPlaceholder('Type or tap Speak…').fill('شكرا');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Practiced turns this session: 1')).toBeVisible();

    await page.getByRole('button', { name: 'Complete Lesson' }).click();
    await expect(
      page.getByRole('heading', { name: /Curriculum Completed!/ })
    ).toBeVisible();

    // Confirm syllabus & dashboard reflect 100% completion and streak
    await page.getByRole('link', { name: 'Back to Everyday Arabic Basics' }).click();
    await expect(page.getByText('2 / 2 Lessons (100%)')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Review' })).toHaveCount(2);

    await page.getByRole('link', { name: 'Back to Dashboard' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText('1 Day')).toBeVisible();
    await expect(page.getByText('Polite Requests')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Review Lessons' })).toBeVisible();
  });

  test('persists /learn conversation turns across reloads and clears history with Clear Chat', async ({
    page,
  }) => {
    await signInAs(page, 'e2e-onboarded-user', '/curricula/00000000-0000-4000-9000-000000000001');
    await page.getByRole('button', { name: 'Enroll & Start Learning' }).click();
    await expect(page).toHaveURL(/\/learn\?lessonId=.*&enrollmentId=/);

    await page.getByPlaceholder('Type or tap Speak…').fill('مرحبا');
    await page.getByRole('button', { name: 'Send', exact: true }).click();

    await expect(page.getByText('Practiced turns this session: 1')).toBeVisible();
    // Chunk breakdown and tap-to-peek English translation on tutor reply
    await expect(page.getByLabel('Phrase breakdown')).toBeVisible();
    await expect(page.getByText('Welcome! Happy to speak with you today. What would you like to learn?')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show English' }).last().click();
    await expect(page.getByText('Welcome! Happy to speak with you today. What would you like to learn?')).toBeVisible();

    // "I'm stuck" hint rescue flow
    await page.getByRole('button', { name: "I'm stuck — show hint" }).click();
    await expect(page.getByRole('button', { name: 'Use hint' })).toBeVisible();

    // Reloading /learn restores saved turns from Supabase persistence (English resets to tap-to-peek)
    await page.reload();
    await expect(page.getByText('Practiced turns this session: 1')).toBeVisible();
    await expect(page.getByLabel('Phrase breakdown')).toBeVisible();
    await page.getByRole('button', { name: 'Show English' }).last().click();
    await expect(page.getByText('Welcome! Happy to speak with you today. What would you like to learn?')).toBeVisible();

    // Clear Chat removes persisted turns and keeps deletion after reload
    await page.getByRole('button', { name: 'Clear Chat' }).click();
    await expect(page.getByText('Practiced turns this session: 0')).toBeVisible();
    await expect(page.getByText('Welcome! Happy to speak with you today. What would you like to learn?')).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('Practiced turns this session: 0')).toBeVisible();
    await expect(page.getByText('Welcome! Happy to speak with you today. What would you like to learn?')).toHaveCount(0);
  });
});
