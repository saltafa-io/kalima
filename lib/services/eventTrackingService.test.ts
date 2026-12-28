import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isValidUserEventName,
  recordUserEvent,
  sanitizeEventMetadata,
} from './eventTrackingService';

describe('eventTrackingService', () => {
  it('accepts only whitelisted funnel event names', () => {
    expect(isValidUserEventName('warmup_started')).toBe(true);
    expect(isValidUserEventName('mission_completed')).toBe(true);
    expect(isValidUserEventName('offline_audio_cached')).toBe(true);
    expect(isValidUserEventName('drop_tables')).toBe(false);
    expect(isValidUserEventName('')).toBe(false);
    expect(isValidUserEventName(null)).toBe(false);
  });

  it('sanitizes metadata to flat primitive keys and caps key count and length', () => {
    const cleaned = sanitizeEventMetadata({
      missionId: '  muscat-cafe  ',
      score: 9,
      warm: true,
      nested: { secret: 'ignored' },
      'bad-key': 'ignored',
      nanVal: Number.NaN,
      longText: 'x'.repeat(200),
      k1: 1,
      k2: 2,
      k3: 3,
      k4: 4,
      k5: 5,
    });

    expect(cleaned.missionId).toBe('muscat-cafe');
    expect(cleaned.score).toBe(9);
    expect(cleaned.warm).toBe(true);
    expect(cleaned.nested).toBeUndefined();
    expect(cleaned['bad-key']).toBeUndefined();
    expect(cleaned.nanVal).toBeUndefined();
    expect((cleaned.longText as string).length).toBe(120);
    expect(Object.keys(cleaned)).toHaveLength(8);
  });

  it('persists validated events through user_events insert', async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    const supabase = {
      from: jest.fn(() => ({ insert })),
    } as unknown as SupabaseClient;

    await expect(
      recordUserEvent(supabase, {
        userId: '11111111-1111-4111-8111-111111111111',
        eventName: 'warmup_completed',
        metadata: { totalRounds: 3, correct: 2 },
      })
    ).resolves.toBe(true);

    expect(supabase.from).toHaveBeenCalledWith('user_events');
    expect(insert).toHaveBeenCalledWith({
      user_id: '11111111-1111-4111-8111-111111111111',
      event_name: 'warmup_completed',
      metadata: { totalRounds: 3, correct: 2 },
    });
  });
});
