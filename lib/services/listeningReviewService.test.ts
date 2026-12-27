import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildDashboardMissionQueue,
  computeNextReviewState,
  getDueListeningQueue,
} from './listeningReviewService';

describe('computeNextReviewState', () => {
  const baseNow = new Date('2026-12-28T00:00:00.000Z');

  it('schedules missed phrases for immediate review and resets streak', () => {
    const result = computeNextReviewState({
      existing: { misses: 1, correctStreak: 3 },
      correct: false,
      usedArabicHint: false,
      now: baseNow,
    });
    expect(result).toEqual({
      misses: 2,
      correctStreak: 0,
      lastResult: 'missed',
      nextReviewAt: '2026-12-28T00:00:00.000Z',
      lastPracticedAt: '2026-12-28T00:00:00.000Z',
    });
  });

  it('caps streak and schedules 1-day review when answered with Arabic hint', () => {
    const result = computeNextReviewState({
      existing: { misses: 1, correctStreak: 3 },
      correct: true,
      usedArabicHint: true,
      now: baseNow,
    });
    expect(result).toEqual({
      misses: 1,
      correctStreak: 1,
      lastResult: 'hint',
      nextReviewAt: '2026-12-29T00:00:00.000Z',
      lastPracticedAt: '2026-12-28T00:00:00.000Z',
    });
  });

  it('expands first-listen streak intervals across 1, 3, 7, and 14 days', () => {
    const s1 = computeNextReviewState({
      existing: { misses: 0, correctStreak: 0 },
      correct: true,
      usedArabicHint: false,
      now: baseNow,
    });
    expect(s1.nextReviewAt).toBe('2026-12-29T00:00:00.000Z');
    expect(s1.correctStreak).toBe(1);

    const s2 = computeNextReviewState({
      existing: { misses: 0, correctStreak: 1 },
      correct: true,
      usedArabicHint: false,
      now: baseNow,
    });
    expect(s2.nextReviewAt).toBe('2026-12-31T00:00:00.000Z');

    const s3 = computeNextReviewState({
      existing: { misses: 0, correctStreak: 2 },
      correct: true,
      usedArabicHint: false,
      now: baseNow,
    });
    expect(s3.nextReviewAt).toBe('2027-01-04T00:00:00.000Z');

    const s4 = computeNextReviewState({
      existing: { misses: 0, correctStreak: 4 },
      correct: true,
      usedArabicHint: false,
      now: baseNow,
    });
    expect(s4.nextReviewAt).toBe('2027-01-11T00:00:00.000Z');
  });
});

describe('buildDashboardMissionQueue', () => {
  it('excludes completed missions and returns total counts', () => {
    const queue = buildDashboardMissionQueue(
      [
        {
          missionId: 'muscat-cafe',
          completions: 2,
          turnsUsed: 3,
          firstCompletedAt: '2026-12-27T00:00:00Z',
          lastCompletedAt: '2026-12-28T00:00:00Z',
        },
      ],
      2
    );

    expect(queue.completedCount).toBe(1);
    expect(queue.totalCount).toBe(9);
    expect(queue.nextMissions.map((m) => m.id)).toEqual(['dubai-taxi', 'muttrah-souq']);
  });
});

describe('getDueListeningQueue', () => {
  it('merges flat Supabase queries cleanly without !inner joins', async () => {
    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'user_listening_reviews') {
          return {
            select: () => ({
              eq: () => ({
                lte: () => ({
                  order: async () => ({
                    data: [
                      {
                        item_id: 'i-1',
                        misses: 2,
                        last_result: 'missed',
                        next_review_at: '2026-12-27T12:00:00.000Z',
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'lesson_items') {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  {
                    id: 'i-1',
                    lesson_id: 'l-1',
                    content_arabic: 'مو أخبارك؟',
                    content_arabic_vocalized: 'مُو أَخْبَارَك؟',
                    content_english: 'How are things?',
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === 'lessons') {
          return {
            select: () => ({
              in: async () => ({
                data: [{ id: 'l-1', curriculum_id: 'c-1' }],
                error: null,
              }),
            }),
          };
        }
        if (table === 'curricula') {
          return {
            select: () => ({
              in: async () => ({
                data: [{ id: 'c-1', name: 'Everyday Omani Arabic' }],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await getDueListeningQueue(supabase, 'user-1', {
      limit: 5,
      now: new Date('2026-12-28T00:00:00.000Z'),
    });

    expect(result.totalDue).toBe(1);
    expect(result.items).toEqual([
      {
        itemId: 'i-1',
        lessonId: 'l-1',
        curriculumName: 'Everyday Omani Arabic',
        contentArabic: 'مو أخبارك؟',
        contentArabicVocalized: 'مُو أَخْبَارَك؟',
        contentEnglish: 'How are things?',
        misses: 2,
        lastResult: 'missed',
        nextReviewAt: '2026-12-27T12:00:00.000Z',
      },
    ]);
  });
});
