import {
  evaluateMissionStepsMock,
  getMissionById,
  getMissionOpenerAudioUrl,
  ROLEPLAY_MISSIONS,
} from './missions';

describe('roleplay missions catalog', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  });

  it('defines 9 distinct missions covering all 6 allow-listed voices and 3 steps each', () => {
    expect(ROLEPLAY_MISSIONS).toHaveLength(9);
    const voices = new Set(ROLEPLAY_MISSIONS.map((m) => m.voice));
    expect(voices.size).toBe(6);
    for (const mission of ROLEPLAY_MISSIONS) {
      expect(mission.steps).toHaveLength(3);
      expect(mission.opener.chunks.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('looks up missions safely and builds CDN opener URLs only for real Supabase URLs', () => {
    expect(getMissionById('muscat-cafe')?.personaName).toBe('Noura');
    expect(getMissionById('not-real')).toBeNull();

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    expect(getMissionOpenerAudioUrl('muscat-cafe')).toBeNull();

    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co/';
    expect(getMissionOpenerAudioUrl('muscat-cafe')).toBe(
      'https://proj.supabase.co/storage/v1/object/public/lesson-audio/missions/muscat-cafe.wav'
    );
  });

  it('evaluates 3-step checklist completion cumulatively in mock mode', () => {
    expect(evaluateMissionStepsMock('muscat-cafe', ['هلا والله'])).toEqual([0]);
    expect(
      evaluateMissionStepsMock('muscat-cafe', ['هلا والله', 'بغيت شاي كرك'])
    ).toEqual([0, 1]);
    expect(
      evaluateMissionStepsMock('muscat-cafe', ['هلا والله', 'بغيت شاي كرك', 'كم الحساب؟ مشكور'])
    ).toEqual([0, 1, 2]);
  });
});
