import { DEMO_SCENARIOS, buildDemoResponse } from './demoResponder';
import { getShowcaseSpeechPreset, LANDING_SHOWCASE_PRESETS } from './speechPresets';

describe('demoResponder', () => {
  it('provides starter scenarios with vocalized Arabic, cultural notes, and Omani/Office packs', () => {
    expect(DEMO_SCENARIOS.length).toBeGreaterThanOrEqual(5);
    expect(DEMO_SCENARIOS.some((s) => s.id === 'omani-greeting')).toBe(true);
    expect(DEMO_SCENARIOS.some((s) => s.id === 'gcc-office')).toBe(true);
    for (const scenario of DEMO_SCENARIOS) {
      expect(scenario.arabic).toBeTruthy();
      expect(scenario.arabicVocalized).toBeTruthy();
      expect(scenario.english).toBeTruthy();
      expect(scenario.transliteration).toBeTruthy();
      expect(scenario.culturalNote).toBeTruthy();
    }
  });

  it('handles Omani greeting and GCC office replies accurately', () => {
    const omani = buildDemoResponse('هلا والله، مو أخبارك؟');
    expect(omani.response).toContain('مسقط');
    expect(omani.teaching[0].type).toBe('encourage');

    const office = buildDemoResponse('عندنا اجتماع الساعة عشرة.');
    expect(office.response).toContain('قهوة');
    expect(office.teaching[0].type).toBe('explain');
  });

  it('returns greeting response, translation, teaching tip, and nextPrompts for مرحبا', () => {
    const res = buildDemoResponse('مرحبا');
    expect(res.response).toContain('أهلًا');
    expect(res.translation).toBeTruthy();
    expect(res.teaching.length).toBeGreaterThan(0);
    expect(res.nextPrompts?.length).toBeGreaterThan(0);
  });

  it('handles coffee and directions scenarios accurately', () => {
    const coffee = buildDemoResponse('أريد قهوة، من فضلك');
    expect(coffee.response).toContain('قهوة');
    expect(coffee.teaching[0].type).toBe('explain');

    const directions = buildDemoResponse('أين أقرب مطعم؟');
    expect(directions.response).toContain('المطعم');
  });

  it('resolves whitelisted landing and demo speech presets cleanly', () => {
    for (const preset of LANDING_SHOWCASE_PRESETS) {
      expect(getShowcaseSpeechPreset(preset.id)?.arabicVocalized).toBeTruthy();
    }
    expect(getShowcaseSpeechPreset('omani-greeting')?.speechLang).toBe('ar-OM');
    expect(getShowcaseSpeechPreset('does-not-exist')).toBeNull();
  });

  it('adapts fallback guidance across multiple turns', () => {
    const turn1 = buildDemoResponse('جملة أخرى', 0);
    const turn2 = buildDemoResponse('جملة أخرى', 1);
    const turn3 = buildDemoResponse('جملة أخرى', 2);

    expect(turn1.response).not.toEqual(turn2.response);
    expect(turn3.teaching[0].type).toBe('challenge');
  });
});
