import { test, expect } from '@playwright/test';
import {
  getSpokenTexts,
  recordFakeAudioSample,
  stubSpeechSynthesis,
} from './support/testHelpers';

test.describe('Public Interactive AI Demo (/demo)', () => {
  test.beforeEach(async ({ page }) => {
    await stubSpeechSynthesis(page);
  });

  test('supports starter scenarios, TTS playback, text multi-turn replies, and fake mic recording', async ({
    page,
  }) => {
    await page.goto('/demo');

    await expect(
      page.getByRole('heading', { name: 'Try the Arabic AI Tutor' })
    ).toBeVisible();

    // Switch to Omani scenario & inspect Harakat toggle
    await page.getByRole('button', { name: 'Omani Greeting' }).click();
    await expect(page.getByText('Hey there, how are things with you?')).toBeVisible();
    await expect(page.getByText('هَلَا وَاللَّه، مُو أَخْبَارَك؟')).toBeVisible();

    // Switch starter scenario and trigger browser TTS stub
    await page.getByRole('button', { name: 'Ordering Coffee' }).click();
    await expect(page.getByText('I would like coffee, please.')).toBeVisible();

    await page.getByRole('button', { name: /Listen/i }).first().click();
    const spoken = await getSpokenTexts(page);
    expect(spoken.some((entry) => entry.text.includes('أُرِيدُ قَهْوَةً') || entry.text.includes('أريد قهوة'))).toBe(true);

    // Send first typed turn
    await page.getByRole('button', { name: 'Use phrase in input' }).click();
    await page.getByRole('button', { name: 'Send' }).click();

    // Tap-to-peek English translation + phrase breakdown on tutor reply
    await expect(page.getByLabel('Phrase breakdown')).toBeVisible();
    await expect(
      page.getByText('With pleasure! Arabic coffee or coffee with milk?')
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Show English' }).last().click();
    await expect(
      page.getByText('With pleasure! Arabic coffee or coffee with milk?')
    ).toBeVisible();

    // "I'm stuck" hint rescue flow
    await page.getByRole('button', { name: "I'm stuck — show hint" }).click();
    await expect(page.getByRole('button', { name: 'Use hint' })).toBeVisible();

    // Use generated follow-up reply chip for turn 2
    const nextRepliesLabel = page.getByText('Next replies:');
    await expect(nextRepliesLabel).toBeVisible();
    await page.getByRole('button', { name: 'قهوة بالحليب، من فضلك.' }).click();
    await page.getByRole('button', { name: 'Send' }).click();

    // Verify self-playback audio preview, discard, and recorded audio submission
    await recordFakeAudioSample(page);
    await expect(page.getByText(/Ready \(/)).toBeVisible();
    await page.getByRole('button', { name: 'Discard recording' }).click();
    await expect(page.getByLabel('Recorded audio preview')).toHaveCount(0);

    await recordFakeAudioSample(page);
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.getByText('Voice recording analyzed').last()).toBeVisible();
    await expect(page.getByText(/Understood!/i).last()).toBeVisible();
    await page.getByRole('button', { name: 'Details' }).last().click();
    await expect(page.getByText('Pronunciation Match').last()).toBeVisible();
  });
});
