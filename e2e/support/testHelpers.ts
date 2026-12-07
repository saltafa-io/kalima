import { expect, type Page } from '@playwright/test';

export const MOCK_SUPABASE_URL =
  process.env.MOCK_SUPABASE_URL || 'http://127.0.0.1:54325';

export type E2EPersona = 'e2e-new-user' | 'e2e-onboarded-user';

/**
 * Resets the local stateful mock Supabase database before a test runs.
 */
export async function resetMockBackend() {
  const res = await fetch(`${MOCK_SUPABASE_URL}/__e2e__/reset`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(`Failed to reset mock Supabase backend: ${res.status}`);
  }
}

/**
 * Authenticates the Playwright browser context through the real `/auth/callback` PKCE route.
 */
export async function signInAs(
  page: Page,
  persona: E2EPersona,
  nextPath = '/dashboard'
) {
  const params = new URLSearchParams({ code: persona, next: nextPath });
  await page.goto(`/auth/callback?${params.toString()}`);
}

/**
 * Captures `window.speechSynthesis.speak()` calls deterministically in headless Chromium.
 */
export async function stubSpeechSynthesis(page: Page) {
  await page.addInitScript(() => {
    const spokenTexts: Array<{ text: string; lang: string }> = [];
    (window as unknown as { __spokenTexts: typeof spokenTexts }).__spokenTexts = spokenTexts;

    class MockSpeechSynthesisUtterance {
      text: string;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text = '') {
        this.text = text;
      }
    }

    (window as unknown as { SpeechSynthesisUtterance: typeof MockSpeechSynthesisUtterance }).SpeechSynthesisUtterance =
      MockSpeechSynthesisUtterance;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: () => {},
        speak: (utterance: { text?: string; lang?: string; onend?: (() => void) | null }) => {
          spokenTexts.push({
            text: utterance.text || '',
            lang: utterance.lang || '',
          });
          setTimeout(() => utterance.onend?.(), 10);
        },
        getVoices: () => [],
      },
    });
  });
}

/**
 * Reads recorded `window.speechSynthesis.speak()` calls from the page.
 */
export async function getSpokenTexts(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __spokenTexts?: Array<{ text: string; lang: string }> }).__spokenTexts || []
  );
}

/**
 * Expects VoiceRecorder audio capture, playback preview, and optional send/discard.
 */
export async function recordFakeAudioSample(page: Page, holdMs = 350) {
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop recording' })).toBeVisible();
  await page.waitForTimeout(holdMs);
  await page.getByRole('button', { name: 'Stop recording' }).click();
  await expect(page.getByLabel('Recorded audio preview')).toBeVisible();
}
