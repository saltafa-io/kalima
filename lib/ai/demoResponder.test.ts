import { DEMO_SCENARIOS, buildDemoResponse } from './demoResponder';

describe('demoResponder', () => {
  it('provides starter scenarios with Arabic, English, and transliteration', () => {
    expect(DEMO_SCENARIOS.length).toBeGreaterThanOrEqual(3);
    for (const scenario of DEMO_SCENARIOS) {
      expect(scenario.arabic).toBeTruthy();
      expect(scenario.english).toBeTruthy();
      expect(scenario.transliteration).toBeTruthy();
    }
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

  it('adapts fallback guidance across multiple turns', () => {
    const turn1 = buildDemoResponse('جملة أخرى', 0);
    const turn2 = buildDemoResponse('جملة أخرى', 1);
    const turn3 = buildDemoResponse('جملة أخرى', 2);

    expect(turn1.response).not.toEqual(turn2.response);
    expect(turn3.teaching[0].type).toBe('challenge');
  });
});
