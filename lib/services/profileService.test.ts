import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  getProfile,
  upsertProfile,
  normalizeGoals,
  getSpeechLanguageForDialect,
} from './profileService';

const mockUser = {
  id: 'user-1',
  email: 'sara@example.com',
  user_metadata: { full_name: 'Sara' },
} as unknown as User;

describe('profileService helpers', () => {
  it('deduplicates and trims goals case-insensitively', () => {
    expect(normalizeGoals(['  Travel ', 'travel', '', 'Business', 'TRAVEL'])).toEqual([
      'Travel',
      'Business',
    ]);
  });

  it('maps dialects to BCP-47 speech languages', () => {
    expect(getSpeechLanguageForDialect('msa')).toBe('ar-SA');
    expect(getSpeechLanguageForDialect('egyptian')).toBe('ar-EG');
    expect(getSpeechLanguageForDialect('levantine')).toBe('ar-JO');
    expect(getSpeechLanguageForDialect('gulf')).toBe('ar-AE');
    expect(getSpeechLanguageForDialect(undefined)).toBe('ar-SA');
  });
});

describe('getProfile', () => {
  it('returns prefilled defaults when no profile row exists', async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const result = await getProfile(supabase, mockUser);
    expect(result.exists).toBe(false);
    expect(result.hasCompletedOnboarding).toBe(false);
    expect(result.dialectColumnAvailable).toBe(true);
    expect(result.profile).toEqual({
      id: 'user-1',
      name: 'Sara',
      email: 'sara@example.com',
      level: 'beginner',
      dialect: 'msa',
      goals: [],
    });
  });

  it('marks hasCompletedOnboarding false when handle_new_user created row with null level', async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: 'user-1',
                name: 'Anonymous',
                email: 'sara@example.com',
                level: null,
                dialect: 'msa',
                goals: [],
              },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const result = await getProfile(supabase, mockUser);
    expect(result.exists).toBe(true);
    expect(result.hasCompletedOnboarding).toBe(false);
    expect(result.profile.name).toBe('Sara');
    expect(result.profile.level).toBe('beginner');
  });

  it('falls back cleanly when dialect column is missing (42703)', async () => {
    let callCount = 0;
    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              callCount += 1;
              if (callCount === 1) {
                return {
                  data: null,
                  error: { code: '42703', message: 'column profiles.dialect does not exist' },
                };
              }
              return {
                data: {
                  id: 'user-1',
                  name: 'Sara',
                  email: 'sara@example.com',
                  level: 'intermediate',
                  goals: ['Travel'],
                },
                error: null,
              };
            },
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const result = await getProfile(supabase, mockUser);
    expect(result.exists).toBe(true);
    expect(result.hasCompletedOnboarding).toBe(true);
    expect(result.dialectColumnAvailable).toBe(false);
    expect(result.profile.level).toBe('intermediate');
    expect(result.profile.dialect).toBe('msa');
    expect(result.profile.goals).toEqual(['Travel']);
  });
});

describe('upsertProfile', () => {
  it('retries without dialect if column is missing in remote schema', async () => {
    const payloads: Array<Record<string, unknown>> = [];
    const supabase = {
      from: () => ({
        upsert: async (payload: Record<string, unknown>) => {
          payloads.push(payload);
          if ('dialect' in payload) {
            return {
              error: { code: 'PGRST204', message: "Could not find the 'dialect' column" },
            };
          }
          return { error: null };
        },
      }),
    } as unknown as SupabaseClient;

    const result = await upsertProfile(supabase, {
      id: 'user-1',
      name: '  Sara  ',
      email: 'sara@example.com',
      level: 'advanced',
      dialect: 'egyptian',
      goals: ['Fluency', 'fluency'],
    });

    expect(payloads).toHaveLength(2);
    expect(result.dialectSaved).toBe(false);
    expect(result.profile.name).toBe('Sara');
    expect(result.profile.dialect).toBe('msa');
    expect(result.profile.goals).toEqual(['Fluency']);
  });
});
