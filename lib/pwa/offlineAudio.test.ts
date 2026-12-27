import {
  computeOfflineProgressPct,
  normalizeOfflineAudioUrls,
} from './offlineAudio';

describe('offlineAudio helpers', () => {
  it('filters invalid entries and deduplicates public audio URLs', () => {
    const result = normalizeOfflineAudioUrls([
      'https://cdn.example/lesson-audio/a.wav',
      'https://cdn.example/lesson-audio/a.wav',
      '  ',
      null,
      undefined,
      'javascript:alert(1)',
      '/api/tts?text=private',
      '/api/tts/preset?id=omani',
    ]);

    expect(result).toEqual([
      'https://cdn.example/lesson-audio/a.wav',
      '/api/tts/preset?id=omani',
    ]);
  });

  it('computes safe bounded progress percentages', () => {
    expect(computeOfflineProgressPct(0, 0)).toBe(0);
    expect(computeOfflineProgressPct(18, 71)).toBe(25);
    expect(computeOfflineProgressPct(80, 71)).toBe(100);
  });
});
