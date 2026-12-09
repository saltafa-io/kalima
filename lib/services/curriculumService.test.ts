import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getNextLesson,
  getCurriculumWithProgress,
  getLessonForPractice,
} from './curriculumService';

type QueryResult = { data: unknown; error: { message: string } | null };

function createMockSupabase(options: {
  enrollment?: { curriculum_id: string } | null;
  completed?: Array<{ lesson_id: string }>;
  lessons?: Array<{ id: string; title: string; objective: string }>;
}): SupabaseClient {
  const from = jest.fn((table: string) => {
    if (table === 'user_enrollments') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async (): Promise<QueryResult> => ({
              data: options.enrollment ?? null,
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === 'user_lesson_progress') {
      return {
        select: () => ({
          eq: () => ({
            eq: async (): Promise<QueryResult> => ({
              data: options.completed ?? [],
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === 'lessons') {
      return {
        select: () => ({
          eq: jest.fn((col: string, val: string) => {
            expect(col).toBe('curriculum_id');
            expect(val).toBe(options.enrollment?.curriculum_id);
            return {
              order: async (): Promise<QueryResult> => ({
                data: options.lessons ?? [],
                error: null,
              }),
            };
          }),
        }),
      };
    }

    throw new Error(`Unexpected table query: ${table}`);
  });

  return { from } as unknown as SupabaseClient;
}

describe('getNextLesson', () => {
  it('filters lessons by the enrollment curriculum_id and skips completed lessons', async () => {
    const supabase = createMockSupabase({
      enrollment: { curriculum_id: 'curr-1' },
      completed: [{ lesson_id: 'lesson-1' }],
      lessons: [
        { id: 'lesson-1', title: 'Greetings', objective: 'Say hello' },
        { id: 'lesson-2', title: 'Introductions', objective: 'Introduce yourself' },
      ],
    });

    const result = await getNextLesson(supabase, 'enroll-1');
    expect(result).toEqual({
      lessonId: 'lesson-2',
      title: 'Introductions',
      objective: 'Introduce yourself',
    });
  });

  it('returns null when all lessons in the curriculum are completed', async () => {
    const supabase = createMockSupabase({
      enrollment: { curriculum_id: 'curr-1' },
      completed: [{ lesson_id: 'lesson-1' }],
      lessons: [{ id: 'lesson-1', title: 'Greetings', objective: 'Say hello' }],
    });

    const result = await getNextLesson(supabase, 'enroll-1');
    expect(result).toBeNull();
  });

  it('returns null when enrollment is not found', async () => {
    const supabase = createMockSupabase({ enrollment: null });
    const result = await getNextLesson(supabase, 'missing-enroll');
    expect(result).toBeNull();
  });
});

describe('getCurriculumWithProgress', () => {
  it('merges ordered lessons with enrollment and user lesson progress', async () => {
    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'curricula') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'curr-1',
                    name: 'Daily Routines',
                    description: 'Everyday schedule',
                    target_level: 'beginner',
                    created_at: '2025-10-01T00:00:00Z',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'lessons') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    {
                      id: 'l-1',
                      curriculum_id: 'curr-1',
                      order: 1,
                      title: 'Morning Routine',
                      objective: 'Talk about morning',
                    },
                    {
                      id: 'l-2',
                      curriculum_id: 'curr-1',
                      order: 2,
                      title: 'Evening Routine',
                      objective: 'Talk about evening',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'user_enrollments') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: 'enroll-1',
                      user_id: 'user-1',
                      curriculum_id: 'curr-1',
                      status: 'in-progress',
                      enrolled_at: '2025-10-02T00:00:00Z',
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
            select: () => ({
              eq: async () => ({
                data: [
                  {
                    lesson_id: 'l-1',
                    status: 'completed',
                    best_score: 0.92,
                    attempts: 3,
                    completed_at: '2025-10-03T12:00:00Z',
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await getCurriculumWithProgress(supabase, 'user-1', 'curr-1');
    expect(result).not.toBeNull();
    expect(result?.lessons).toEqual([
      {
        id: 'l-1',
        curriculum_id: 'curr-1',
        order: 1,
        title: 'Morning Routine',
        objective: 'Talk about morning',
        status: 'completed',
        best_score: 0.92,
        attempts: 3,
        completed_at: '2025-10-03T12:00:00Z',
      },
      {
        id: 'l-2',
        curriculum_id: 'curr-1',
        order: 2,
        title: 'Evening Routine',
        objective: 'Talk about evening',
        status: 'not-started',
        best_score: null,
        attempts: 0,
        completed_at: null,
      },
    ]);
  });
});

describe('getLessonForPractice', () => {
  it('loads Harakat, dialect, audio_url, cultural_note, and curriculum_dialect_scope', async () => {
    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'lessons') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'l-om',
                    curriculum_id: 'c-om',
                    order: 1,
                    title: 'Muscat Greetings',
                    objective: 'Greet warmly',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'lesson_items') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [
                    {
                      id: 'i-1',
                      lesson_id: 'l-om',
                      order: 1,
                      content_arabic: 'مو أخبارك؟',
                      content_arabic_vocalized: 'مُو أَخْبَارَك؟',
                      content_english: 'How are things?',
                      content_transliteration: 'Mū akhbārak?',
                      dialect: 'omani',
                      audio_url: 'https://cdn.example/lesson-audio/i-1.wav',
                      cultural_note: 'Signature Omani opener.',
                      created_at: '2026-12-10T00:00:00Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'curricula') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'c-om',
                    name: 'Everyday Omani Arabic',
                    dialect_scope: 'omani',
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'user_enrollments') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: 'enr-1' }, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === 'user_lesson_progress') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const result = await getLessonForPractice(supabase, 'user-1', 'l-om');
    expect(result?.lesson.curriculum_dialect_scope).toBe('omani');
    expect(result?.items[0].content_arabic_vocalized).toBe('مُو أَخْبَارَك؟');
    expect(result?.items[0].cultural_note).toBe('Signature Omani opener.');
    expect(result?.items[0].audio_url).toBe('https://cdn.example/lesson-audio/i-1.wav');
  });
});
