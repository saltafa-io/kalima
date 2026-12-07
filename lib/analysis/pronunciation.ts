// Utility functions for Arabic pronunciation analysis and simulation

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const PUNCTUATION_REGEX = /[.,!?;:'"«»()[\]{}،؛؟\-_/\\]/g;

export interface NormalizeArabicOptions {
  /** Also fold hamza/alif variants, alif maqsura -> ya, and ta marbuta -> ha. */
  foldOrthography?: boolean;
}

/**
 * Normalizes Arabic text for pronunciation comparison by stripping optional
 * diacritics (tashkeel), tatweel, punctuation, and extra whitespace.
 */
export function normalizeArabicText(
  text: string,
  options: NormalizeArabicOptions = {}
): string {
  let normalized = (text || '')
    .normalize('NFC')
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(PUNCTUATION_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (options.foldOrthography) {
    normalized = normalized
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
  }

  return normalized;
}

/**
 * Simulates a transcription by picking a random variation of the expected text.
 * @param expectedText The text the user was prompted to say.
 * @returns A simulated transcription result.
 */
export function simulateTranscription(expectedText: string) {
  const variations: { [key: string]: string[] } = {
    'مرحبا': ['مرحبا', 'مرحبا', 'مرحباً', 'مرحبة'],
    'شكرا': ['شكرا', 'شكراً', 'شكرة'],
    'كيف الحال': ['كيف الحال', 'كيف الحالة', 'كيف حالك'],
  };

  const possibleTranscriptions = variations[expectedText] || [expectedText];
  const randomTranscription =
    possibleTranscriptions[Math.floor(Math.random() * possibleTranscriptions.length)];

  return {
    transcribed: randomTranscription,
    confidence: 0.85 + Math.random() * 0.1, // Random confidence 85-95%
    phonemes: generatePhonemeAnalysis(expectedText, randomTranscription),
  };
}

/**
 * Calculates an Arabic-aware pronunciation score (0.3 to 0.95).
 * Ignores optional Arabic diacritics and punctuation, and awards graded
 * partial credit for hamza/alif-maqsura/ta-marbuta orthographic variations.
 */
export function calculatePronunciationScore(transcribed: string, expected: string): number {
  const normTranscribed = normalizeArabicText(transcribed);
  const normExpected = normalizeArabicText(expected);

  if (normTranscribed === normExpected) {
    return 0.95;
  }

  if (!normTranscribed || !normExpected) {
    return 0.3;
  }

  const strictSimilarity = calculateStringSimilarity(normTranscribed, normExpected);
  const foldedTranscribed = normalizeArabicText(transcribed, { foldOrthography: true });
  const foldedExpected = normalizeArabicText(expected, { foldOrthography: true });
  const foldedSimilarity = calculateStringSimilarity(foldedTranscribed, foldedExpected);

  const rawScore =
    foldedSimilarity > strictSimilarity
      ? Math.min(0.92, 0.35 * strictSimilarity + 0.65 * foldedSimilarity)
      : Math.min(0.94, strictSimilarity);

  return Math.max(0.3, Number(rawScore.toFixed(4)));
}

/**
 * Builds concise word-level correction hints while ignoring diacritic-only differences.
 */
export function buildWordCorrections(transcribed: string, expected: string): string[] {
  const normTranscribed = normalizeArabicText(transcribed);
  const normExpected = normalizeArabicText(expected);

  if (!normTranscribed || !normExpected || normTranscribed === normExpected) {
    return [];
  }

  const spokenWords = normTranscribed.split(' ');
  const expectedWords = normExpected.split(' ');

  if (spokenWords.length === expectedWords.length) {
    const diffs = expectedWords
      .map((want, index) => {
        const said = spokenWords[index];
        return said !== want ? `'${said}' -> '${want}'` : null;
      })
      .filter((entry): entry is string => entry !== null);

    return diffs.slice(0, 3);
  }

  return [`'${normTranscribed}' -> '${normExpected}'`];
}

/**
 * Generates feedback text based on a pronunciation score.
 * @param score The pronunciation score.
 * @returns A feedback string.
 */
export function generateFeedback(score: number): string {
  if (score >= 0.9) return 'Excellent pronunciation! 🎉';
  if (score >= 0.8) return 'Very good! Small improvements possible. 👍';
  if (score >= 0.7) return 'Good effort! Keep practicing. 😊';
  if (score >= 0.6) return 'Not bad! Focus on clarity. 🤔';
  return 'Keep trying! Listen to the pronunciation guide. 💪';
}

/**
 * Calculates string similarity using Levenshtein distance.
 */
function calculateStringSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 1.0;

  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;

  if (longer.length === 0) return 1.0;

  const editDistance = levenshteinDistance(longer, shorter);
  return (longer.length - editDistance) / longer.length;
}

/**
 * Generates a simplified phoneme analysis using normalized Arabic characters.
 */
function generatePhonemeAnalysis(expected: string, transcribed: string) {
  const normExpected = normalizeArabicText(expected);
  const normTranscribed = normalizeArabicText(transcribed);
  const similarity = calculateStringSimilarity(normExpected, normTranscribed);

  return {
    total_phonemes: normExpected.length,
    correct_phonemes: Math.floor(normExpected.length * similarity),
    problem_areas: normTranscribed !== normExpected ? ['vowel_sounds'] : [],
  };
}

function levenshteinDistance(a: string, b: string): number {
  const matrix = Array.from({ length: b.length + 1 }, () => Array(a.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
  for (let i = 0; i <= b.length; i++) matrix[i][0] = i;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[b.length][a.length];
}
