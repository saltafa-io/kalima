import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { ArabicDialect, UserLevel, UserProfile } from '@/types/agent';

export interface DialectMeta {
  value: ArabicDialect;
  label: string;
  description: string;
  speechLang: string;
  promptInstruction: string;
}

export const DIALECT_OPTIONS: DialectMeta[] = [
  {
    value: 'msa',
    label: 'Modern Standard Arabic (MSA)',
    description: 'Formal Arabic used in news, books, and across the Arab world.',
    speechLang: 'ar-SA',
    promptInstruction: 'Use Modern Standard Arabic (MSA / Fusha).',
  },
  {
    value: 'egyptian',
    label: 'Egyptian (Masri)',
    description: 'Widely understood everyday spoken dialect from Egypt.',
    speechLang: 'ar-EG',
    promptInstruction: 'Use natural Egyptian spoken Arabic (Masri) alongside clear transliteration.',
  },
  {
    value: 'levantine',
    label: 'Levantine (Shami)',
    description: 'Conversational dialect spoken across Jordan, Lebanon, Syria, and Palestine.',
    speechLang: 'ar-JO',
    promptInstruction: 'Use natural Levantine spoken Arabic (Shami) alongside clear transliteration.',
  },
  {
    value: 'gulf',
    label: 'Gulf (Khaleeji)',
    description: 'Everyday spoken dialect used across the Gulf region.',
    speechLang: 'ar-AE',
    promptInstruction: 'Use natural Gulf Arabic (Khaleeji) alongside clear transliteration.',
  },
];

export const VALID_LEVELS = new Set<UserLevel>(['beginner', 'intermediate', 'advanced']);
export const VALID_DIALECTS = new Set<ArabicDialect>(['msa', 'egyptian', 'levantine', 'gulf']);

export const SUGGESTED_GOALS = [
  'Daily conversation',
  'Travel & directions',
  'Business & work',
  'Pronunciation & fluency',
  'Family & social phrases',
];

export function getDialectMeta(dialect?: string | null): DialectMeta {
  return DIALECT_OPTIONS.find((d) => d.value === dialect) || DIALECT_OPTIONS[0];
}

export function getSpeechLanguageForDialect(dialect?: string | null): string {
  return getDialectMeta(dialect).speechLang;
}

export function normalizeGoals(goals: unknown): string[] {
  if (!Array.isArray(goals)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of goals) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function isMissingDialectColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /dialect/i.test(error.message || '')
  );
}

export function buildDefaultProfile(user: User): UserProfile {
  const metadata = (user.user_metadata || {}) as Record<string, unknown>;
  const rawName =
    (typeof metadata.full_name === 'string' && metadata.full_name) ||
    (typeof metadata.name === 'string' && metadata.name) ||
    '';

  return {
    id: user.id,
    name: rawName.trim(),
    email: user.email || '',
    level: 'beginner',
    dialect: 'msa',
    goals: [],
  };
}

export interface GetProfileResult {
  profile: UserProfile;
  exists: boolean;
  hasCompletedOnboarding: boolean;
  dialectColumnAvailable: boolean;
}

/**
 * Fetches the authenticated user's profile row, returning defaults if none exists yet.
 * Gracefully falls back when the remote `profiles.dialect` column has not been migrated yet.
 */
export async function getProfile(
  supabase: SupabaseClient,
  user: User
): Promise<GetProfileResult> {
  const defaults = buildDefaultProfile(user);

  const primary = await supabase
    .from('profiles')
    .select('id, name, email, level, dialect, goals')
    .eq('id', user.id)
    .maybeSingle();

  let data = primary.data as Record<string, unknown> | null;
  let dialectColumnAvailable = true;

  if (primary.error) {
    if (isMissingDialectColumnError(primary.error)) {
      dialectColumnAvailable = false;
      const fallback = await supabase
        .from('profiles')
        .select('id, name, email, level, goals')
        .eq('id', user.id)
        .maybeSingle();

      if (fallback.error) {
        throw new Error(fallback.error.message, { cause: fallback.error });
      }
      data = fallback.data as Record<string, unknown> | null;
    } else {
      throw new Error(primary.error.message, { cause: primary.error });
    }
  }

  if (!data) {
    return {
      profile: defaults,
      exists: false,
      hasCompletedOnboarding: false,
      dialectColumnAvailable,
    };
  }

  const hasValidLevel = VALID_LEVELS.has(data.level as UserLevel);
  const level = hasValidLevel ? (data.level as UserLevel) : 'beginner';
  const dialect = VALID_DIALECTS.has(data.dialect as ArabicDialect)
    ? (data.dialect as ArabicDialect)
    : 'msa';
  const rawDbName = typeof data.name === 'string' && data.name !== 'Anonymous' ? data.name : '';

  return {
    profile: {
      id: user.id,
      name: rawDbName || defaults.name,
      email: typeof data.email === 'string' && data.email ? data.email : defaults.email,
      level,
      dialect,
      goals: normalizeGoals(data.goals),
    },
    exists: true,
    hasCompletedOnboarding: hasValidLevel,
    dialectColumnAvailable,
  };
}

export interface UpsertProfileResult {
  profile: UserProfile;
  dialectSaved: boolean;
}

/**
 * Creates or updates a user's profile in Supabase.
 * Falls back cleanly if the `dialect` column has not been added to `profiles` yet.
 */
export async function upsertProfile(
  supabase: SupabaseClient,
  profile: UserProfile
): Promise<UpsertProfileResult> {
  const normalized: UserProfile = {
    id: profile.id,
    name: profile.name.trim(),
    email: profile.email.trim(),
    level: VALID_LEVELS.has(profile.level) ? profile.level : 'beginner',
    dialect: VALID_DIALECTS.has(profile.dialect) ? profile.dialect : 'msa',
    goals: normalizeGoals(profile.goals),
  };

  const primary = await supabase
    .from('profiles')
    .upsert(
      {
        id: normalized.id,
        name: normalized.name,
        email: normalized.email,
        level: normalized.level,
        dialect: normalized.dialect,
        goals: normalized.goals,
      },
      { onConflict: 'id' }
    );

  if (!primary.error) {
    return { profile: normalized, dialectSaved: true };
  }

  if (isMissingDialectColumnError(primary.error)) {
    const fallback = await supabase
      .from('profiles')
      .upsert(
        {
          id: normalized.id,
          name: normalized.name,
          email: normalized.email,
          level: normalized.level,
          goals: normalized.goals,
        },
        { onConflict: 'id' }
      );

    if (fallback.error) {
      throw new Error(fallback.error.message, { cause: fallback.error });
    }
    return { profile: { ...normalized, dialect: 'msa' }, dialectSaved: false };
  }

  throw new Error(primary.error.message, { cause: primary.error });
}
