import {
  buildWordCorrections,
  calculatePronunciationScore,
  generateFeedback,
  normalizeArabicText,
  simulateTranscription,
} from './pronunciation';

describe('normalizeArabicText', () => {
  it('strips diacritics (tashkeel), tatweel, and punctuation while collapsing spaces', () => {
    expect(normalizeArabicText('  مَرْحَبًا،   بِكُمْ! ')).toBe('مرحبا بكم');
    expect(normalizeArabicText('شُكْــرًا')).toBe('شكرا');
  });

  it('folds hamza, alif maqsura, and ta marbuta when foldOrthography is enabled', () => {
    expect(normalizeArabicText('أهلاً على قهوة', { foldOrthography: true })).toBe('اهلا علي قهوه');
  });
});

describe('calculatePronunciationScore', () => {
  it('returns 0.95 for identical normalized Arabic strings differing only in diacritics or punctuation', () => {
    expect(calculatePronunciationScore('مرحبا', 'مرحبا')).toBe(0.95);
    expect(calculatePronunciationScore('مرحباً', 'مرحبا')).toBe(0.95);
    expect(calculatePronunciationScore('مَرْحَبًا، كَيْفَ حَالُكَ؟', 'مرحبا كيف حالك')).toBe(0.95);
  });

  it('awards graded partial credit for hamza/alif orthographic variations without reaching 0.95', () => {
    const score = calculatePronunciationScore('اهلا', 'أهلا');
    expect(score).toBeGreaterThan(0.88);
    expect(score).toBeLessThan(0.95);
  });

  it('returns lower score on genuine letter substitutions like مرحبة vs مرحبا', () => {
    expect(calculatePronunciationScore('مرحبة', 'مرحبا')).toBeCloseTo(4 / 5);
  });

  it('returns the minimum score (0.3) for very different strings', () => {
    expect(calculatePronunciationScore('hello', 'مرحبا')).toBe(0.3);
  });

  it('handles empty strings gracefully', () => {
    expect(calculatePronunciationScore('', '')).toBe(0.95);
    expect(calculatePronunciationScore('abc', '')).toBe(0.3);
  });
});

describe('buildWordCorrections', () => {
  it('returns empty array when phrases match after diacritic normalization', () => {
    expect(buildWordCorrections('شكراً جزيلاً!', 'شكرا جزيلا')).toEqual([]);
  });

  it('returns only mismatched words for multi-word phrases of equal length', () => {
    expect(buildWordCorrections('كيف حالك', 'كيف الحال')).toEqual(["'حالك' -> 'الحال'"]);
  });

  it('falls back to full normalized phrase comparison when word counts differ', () => {
    expect(buildWordCorrections('مرحبا', 'مرحبا كيف الحال')).toEqual([
      "'مرحبا' -> 'مرحبا كيف الحال'",
    ]);
  });
});

describe('generateFeedback', () => {
  it.each([
    [0.95, 'Excellent pronunciation! 🎉'],
    [0.9, 'Excellent pronunciation! 🎉'],
    [0.85, 'Very good! Small improvements possible. 👍'],
    [0.8, 'Very good! Small improvements possible. 👍'],
    [0.75, 'Good effort! Keep practicing. 😊'],
    [0.7, 'Good effort! Keep practicing. 😊'],
    [0.65, 'Not bad! Focus on clarity. 🤔'],
    [0.6, 'Not bad! Focus on clarity. 🤔'],
    [0.59, 'Keep trying! Listen to the pronunciation guide. 💪'],
    [0.3, 'Keep trying! Listen to the pronunciation guide. 💪'],
  ])('should return the correct feedback for a score of %f', (score, expectedFeedback) => {
    expect(generateFeedback(score)).toBe(expectedFeedback);
  });
});

describe('simulateTranscription', () => {
  it('should return a valid transcription object structure', () => {
    const result = simulateTranscription('شكرا');
    expect(result).toHaveProperty('transcribed');
    expect(result).toHaveProperty('confidence');
    expect(result).toHaveProperty('phonemes');
    expect(typeof result.transcribed).toBe('string');
    expect(typeof result.confidence).toBe('number');
    expect(typeof result.phonemes).toBe('object');
  });

  it('should return a transcription from the known variations for "مرحبا"', () => {
    const variations = ['مرحبا', 'مرحباً', 'مرحبة'];
    const result = simulateTranscription('مرحبا');
    expect(variations).toContain(result.transcribed);
  });
});
