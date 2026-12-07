import type { SupabaseClient } from '@supabase/supabase-js';
import { completeLessonProgress } from './progressService';

describe('completeLessonProgress', () => {
  it('preserves higher historical best_score, accumulates attempts, and completes enrollment on final lesson', async () => {
    let updatedEnrollment: Record<string, unknown> | null = null;
    let upsertedProgress: Record<string, unknown> | null = null;

    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'user_enrollments') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: 'enroll-1',
                      curriculum_id: 'curr-1',
                      status: 'in-progress',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => ({
              eq: () => ({
                eq: async () => {
                  updatedEnrollment = payload;
                  return { error: null };
                },
              }),
            }),
          };
        }

        if (table === 'user_lesson_progress') {
          return {
            select: (cols: string) => {
              if (cols.includes('best_score')) {
                return {
                  eq: () => ({
                    eq: () => ({
                      maybeSingle: async () => ({
                        data: { best_score: 0.9, attempts: 2 },
                        error: null,
                      }),
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  eq: async () => ({
                    data: [{ lesson_id: 'l-1' }, { lesson_id: 'l-2' }],
                    error: null,
                  }),
                }),
              };
            },
            upsert: async (payload: Record<string, unknown>) => {
              upsertedProgress = payload;
              return { error: null };
            },
          };
        }

        if (table === 'lessons') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    { id: 'l-1', title: 'Lesson 1' },
                    { id: 'l-2', title: 'Lesson 2' },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }

        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await completeLessonProgress(supabase, 'user-1', {
      lessonId: 'l-2',
      enrollmentId: 'enroll-1',
      bestScore: 0.75,
      attempts: 3,
    });

    expect(upsertedProgress).toMatchObject({
      enrollment_id: 'enroll-1',
      lesson_id: 'l-2',
      status: 'completed',
      best_score: 0.9,
      attempts: 5,
    });
    expect(updatedEnrollment).toMatchObject({ status: 'completed' });
    expect(result).toEqual({
      bestScore: 0.9,
      attempts: 5,
      curriculumCompleted: true,
      nextLessonId: null,
      nextLessonTitle: null,
    });
  });

  it('returns nextLessonId when curriculum still has remaining lessons', async () => {
    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'user_enrollments') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: 'enroll-1',
                      curriculum_id: 'curr-1',
                      status: 'in-progress',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'user_lesson_progress') {
          return {
            select: (cols: string) => {
              if (cols.includes('best_score')) {
                return {
                  eq: () => ({
                    eq: () => ({
                      maybeSingle: async () => ({ data: null, error: null }),
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  eq: async () => ({ data: [{ lesson_id: 'l-1' }], error: null }),
                }),
              };
            },
            upsert: async () => ({ error: null }),
          };
        }
        if (table === 'lessons') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    { id: 'l-1', title: 'Lesson 1' },
                    { id: 'l-2', title: 'Lesson 2' },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await completeLessonProgress(supabase, 'user-1', {
      lessonId: 'l-1',
      enrollmentId: 'enroll-1',
      bestScore: 0.82,
      attempts: 2,
    });

    expect(result).toEqual({
      bestScore: 0.82,
      attempts: 2,
      curriculumCompleted: false,
      nextLessonId: 'l-2',
      nextLessonTitle: 'Lesson 2',
    });
  });
});
