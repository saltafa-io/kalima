import { buildSevenDayActivity } from './activityStrip';

describe('buildSevenDayActivity', () => {
  it('marks matching local GCC timezone days and highlights today', () => {
    // 2026-12-28 02:00 UTC+4 (Asia/Dubai) is still 2026-12-27 22:00 UTC
    const now = new Date('2026-12-27T22:00:00.000Z');
    const days = buildSevenDayActivity(
      [
        '2026-12-27T21:00:00.000Z', // 2026-12-28 in Asia/Dubai (today)
        '2026-12-25T12:00:00.000Z', // 2026-12-25 in Asia/Dubai (3 days ago)
        'not-a-date',
        null,
      ],
      'Asia/Dubai',
      now
    );

    expect(days).toHaveLength(7);
    expect(days[6].dayKey).toBe('2026-12-28');
    expect(days[6].isToday).toBe(true);
    expect(days[6].active).toBe(true);

    expect(days.find((d) => d.dayKey === '2026-12-25')?.active).toBe(true);
    expect(days.filter((d) => d.active)).toHaveLength(2);
  });
});
