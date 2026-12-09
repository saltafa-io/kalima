import type { SupabaseClient, User } from '@supabase/supabase-js';
import type {
  ArabicDialect,
  GCCCountry,
  GCCTimezone,
  UserLevel,
  UserProfile,
  UserTrack,
} from '@/types/agent';

export interface DialectMeta {
  value: ArabicDialect;
  label: string;
  shortLabel: string;
  description: string;
  speechLang: string;
  promptInstruction: string;
}

export const DIALECT_OPTIONS: DialectMeta[] = [
  {
    value: 'gulf',
    label: 'Gulf (Khaleeji)',
    shortLabel: 'Gulf',
    description: 'Everyday spoken Arabic across the UAE, Saudi Arabia, Qatar, Kuwait, and Bahrain.',
    speechLang: 'ar-AE',
    promptInstruction:
      'Use natural Gulf Arabic (Khaleeji everyday expressions like شلونك، أبغي، وين، يعطيك العافية) alongside clear transliteration.',
  },
  {
    value: 'omani',
    label: 'Omani Arabic',
    shortLabel: 'Omani',
    description: 'Spoken Arabic of Muscat and Oman (mo akhbarak, wajid, baghayt, hayn, taw).',
    speechLang: 'ar-OM',
    promptInstruction:
      'Use warm, polite Omani spoken Arabic (such as مو أخبارك، واجد، بغيت، هين، تو، حياكم الله) alongside clear transliteration.',
  },
  {
    value: 'msa',
    label: 'Modern Standard Arabic (MSA)',
    shortLabel: 'MSA / Signs',
    description: 'Formal Arabic used on airport signs, official forms, receipts, and menus.',
    speechLang: 'ar-SA',
    promptInstruction: 'Use clear Modern Standard Arabic (MSA / Fusha) suitable for signs, forms, and formal contexts.',
  },
  {
    value: 'egyptian',
    label: 'Egyptian (Masri)',
    shortLabel: 'Egyptian',
    description: 'Widely understood everyday spoken dialect from Egypt.',
    speechLang: 'ar-EG',
    promptInstruction: 'Use natural Egyptian spoken Arabic (Masri) alongside clear transliteration.',
  },
  {
    value: 'levantine',
    label: 'Levantine (Shami)',
    shortLabel: 'Levantine',
    description: 'Conversational dialect spoken across Jordan, Lebanon, Syria, and Palestine.',
    speechLang: 'ar-JO',
    promptInstruction: 'Use natural Levantine spoken Arabic (Shami) alongside clear transliteration.',
  },
];

export interface GCCCountryMeta {
  value: GCCCountry;
  label: string;
  timezone: GCCTimezone;
  timezoneLabel: string;
}

export const GCC_COUNTRY_OPTIONS: GCCCountryMeta[] = [
  { value: 'AE', label: 'United Arab Emirates (UAE)', timezone: 'Asia/Dubai', timezoneLabel: 'Asia/Dubai (UTC+4)' },
  { value: 'OM', label: 'Oman', timezone: 'Asia/Muscat', timezoneLabel: 'Asia/Muscat (UTC+4)' },
  { value: 'SA', label: 'Saudi Arabia', timezone: 'Asia/Riyadh', timezoneLabel: 'Asia/Riyadh (UTC+3)' },
  { value: 'QA', label: 'Qatar', timezone: 'Asia/Qatar', timezoneLabel: 'Asia/Qatar (UTC+3)' },
  { value: 'KW', label: 'Kuwait', timezone: 'Asia/Kuwait', timezoneLabel: 'Asia/Kuwait (UTC+3)' },
  { value: 'BH', label: 'Bahrain', timezone: 'Asia/Bahrain', timezoneLabel: 'Asia/Bahrain (UTC+3)' },
  { value: 'OTHER', label: 'Visiting / Outside GCC', timezone: 'UTC', timezoneLabel: 'UTC' },
];

export interface UserTrackMeta {
  value: UserTrack;
  label: string;
  description: string;
}

export const USER_TRACK_OPTIONS: UserTrackMeta[] = [
  {
    value: 'expat',
    label: 'GCC Expat / Resident',
    description: 'Living or working in the Gulf — daily errands, building security, clinic & office Arabic.',
  },
  {
    value: 'visitor',
    label: 'Visitor / Traveler',
    description: 'Visiting for a week or a trip — taxis, cafés, souqs, greetings, and quick directions.',
  },
];

export const VALID_LEVELS = new Set<UserLevel>(['beginner', 'intermediate', 'advanced']);
export const VALID_DIALECTS = new Set<ArabicDialect>(['gulf', 'omani', 'msa', 'egyptian', 'levantine']);
export const VALID_TRACKS = new Set<UserTrack>(['visitor', 'expat']);
export const VALID_GCC_COUNTRIES = new Set<GCCCountry>(['AE', 'SA', 'OM', 'QA', 'KW', 'BH', 'OTHER']);
export const VALID_TIMEZONES = new Set<GCCTimezone>([
  'Asia/Dubai',
  'Asia/Muscat',
  'Asia/Riyadh',
  'Asia/Qatar',
  'Asia/Kuwait',
  'Asia/Bahrain',
  'UTC',
]);

export const SUGGESTED_GOALS = [
  'Airport & taxis',
  'Cafés & souqs',
  'Office & meetings',
  'Building & errands',
  'Reading signs & menus',
];

export function getDialectMeta(dialect?: string | null): DialectMeta {
  return DIALECT_OPTIONS.find((d) => d.value === dialect) || DIALECT_OPTIONS[0];
}

export function getSpeechLanguageForDialect(dialect?: string | null): string {
  return getDialectMeta(dialect).speechLang;
}

export function getCountryMeta(country?: string | null): GCCCountryMeta {
  return GCC_COUNTRY_OPTIONS.find((c) => c.value === country) || GCC_COUNTRY_OPTIONS[0];
}

export function getTimezoneForCountry(country?: string | null): GCCTimezone {
  return getCountryMeta(country).timezone;
}

export function resolvePracticeDialect(options: {
  itemDialect?: string | null;
  curriculumDialectScope?: string | null;
  profileDialect?: string | null;
}): ArabicDialect {
  const { itemDialect, curriculumDialectScope, profileDialect } = options;

  if (itemDialect === 'omani' || itemDialect === 'gulf' || itemDialect === 'msa') {
    return itemDialect;
  }

  if (curriculumDialectScope === 'omani' || curriculumDialectScope === 'gulf') {
    return curriculumDialectScope;
  }
  if (curriculumDialectScope === 'msa_bridge') {
    return 'msa';
  }
  if (curriculumDialectScope === 'gcc_shared' || itemDialect === 'shared') {
    if (profileDialect === 'omani' || profileDialect === 'gulf') {
      return profileDialect;
    }
    return 'gulf';
  }

  if (VALID_DIALECTS.has(profileDialect as ArabicDialect)) {
    return profileDialect as ArabicDialect;
  }
  return 'gulf';
}

export function getSpeechLanguageForPractice(options: {
  itemDialect?: string | null;
  curriculumDialectScope?: string | null;
  profileDialect?: string | null;
}): string {
  return getSpeechLanguageForDialect(resolvePracticeDialect(options));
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

function isMissingColumnError(
  error: { code?: string; message?: string } | null,
  pattern?: RegExp
): boolean {
  if (!error) return false;
  if (pattern && pattern.test(error.message || '')) return true;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column/i.test(error.message || '')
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
    dialect: 'gulf',
    track: 'expat',
    gccCountry: 'AE',
    timezone: 'Asia/Dubai',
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
 * Fetches the authenticated user's profile row, returning GCC defaults if none exists yet.
 * Falls back cleanly across partial/unmigrated schemas (`track`/`gcc_country`/`timezone` or `dialect`).
 */
export async function getProfile(
  supabase: SupabaseClient,
  user: User
): Promise<GetProfileResult> {
  const defaults = buildDefaultProfile(user);

  const primary = await supabase
    .from('profiles')
    .select('id, name, email, level, dialect, track, gcc_country, timezone, goals')
    .eq('id', user.id)
    .maybeSingle();

  let data = primary.data as Record<string, unknown> | null;
  let dialectColumnAvailable = true;

  if (primary.error) {
    if (isMissingColumnError(primary.error)) {
      const mentionsDialectDirectly = /\bdialect\b/i.test(primary.error.message || '');

      if (!mentionsDialectDirectly) {
        const phase1Fallback = await supabase
          .from('profiles')
          .select('id, name, email, level, dialect, goals')
          .eq('id', user.id)
          .maybeSingle();

        if (!phase1Fallback.error) {
          data = phase1Fallback.data as Record<string, unknown> | null;
        } else if (isMissingColumnError(phase1Fallback.error)) {
          dialectColumnAvailable = false;
          const legacyFallback = await supabase
            .from('profiles')
            .select('id, name, email, level, goals')
            .eq('id', user.id)
            .maybeSingle();

          if (legacyFallback.error) {
            throw new Error(legacyFallback.error.message, { cause: legacyFallback.error });
          }
          data = legacyFallback.data as Record<string, unknown> | null;
        } else {
          throw new Error(phase1Fallback.error.message, { cause: phase1Fallback.error });
        }
      } else {
        dialectColumnAvailable = false;
        const legacyFallback = await supabase
          .from('profiles')
          .select('id, name, email, level, goals')
          .eq('id', user.id)
          .maybeSingle();

        if (legacyFallback.error) {
          throw new Error(legacyFallback.error.message, { cause: legacyFallback.error });
        }
        data = legacyFallback.data as Record<string, unknown> | null;
      }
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
    : dialectColumnAvailable
      ? 'gulf'
      : 'msa';
  const track = VALID_TRACKS.has(data.track as UserTrack) ? (data.track as UserTrack) : 'expat';
  const gccCountry = VALID_GCC_COUNTRIES.has(data.gcc_country as GCCCountry)
    ? (data.gcc_country as GCCCountry)
    : 'AE';
  const timezone = VALID_TIMEZONES.has(data.timezone as GCCTimezone)
    ? (data.timezone as GCCTimezone)
    : getTimezoneForCountry(gccCountry);
  const rawDbName = typeof data.name === 'string' && data.name !== 'Anonymous' ? data.name : '';

  return {
    profile: {
      id: user.id,
      name: rawDbName || defaults.name,
      email: typeof data.email === 'string' && data.email ? data.email : defaults.email,
      level,
      dialect,
      track,
      gccCountry,
      timezone,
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
 * Falls back cleanly across partial/unmigrated schemas.
 */
export async function upsertProfile(
  supabase: SupabaseClient,
  profile: UserProfile
): Promise<UpsertProfileResult> {
  const gccCountry: GCCCountry = VALID_GCC_COUNTRIES.has(profile.gccCountry as GCCCountry)
    ? (profile.gccCountry as GCCCountry)
    : 'AE';
  const timezone: GCCTimezone = VALID_TIMEZONES.has(profile.timezone as GCCTimezone)
    ? (profile.timezone as GCCTimezone)
    : getTimezoneForCountry(gccCountry);

  const normalized: UserProfile = {
    id: profile.id,
    name: profile.name.trim(),
    email: profile.email.trim(),
    level: VALID_LEVELS.has(profile.level) ? profile.level : 'beginner',
    dialect: VALID_DIALECTS.has(profile.dialect) ? profile.dialect : 'gulf',
    track: VALID_TRACKS.has(profile.track as UserTrack) ? (profile.track as UserTrack) : 'expat',
    gccCountry,
    timezone,
    goals: normalizeGoals(profile.goals),
  };

  const primary = await supabase.from('profiles').upsert(
    {
      id: normalized.id,
      name: normalized.name,
      email: normalized.email,
      level: normalized.level,
      dialect: normalized.dialect,
      track: normalized.track,
      gcc_country: normalized.gccCountry,
      timezone: normalized.timezone,
      goals: normalized.goals,
    },
    { onConflict: 'id' }
  );

  if (!primary.error) {
    return { profile: normalized, dialectSaved: true };
  }

  if (isMissingColumnError(primary.error)) {
    const mentionsDialectDirectly = /\bdialect\b/i.test(primary.error.message || '');

    if (!mentionsDialectDirectly) {
      const phase1Fallback = await supabase.from('profiles').upsert(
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

      if (!phase1Fallback.error) {
        return { profile: normalized, dialectSaved: true };
      }

      if (!isMissingColumnError(phase1Fallback.error)) {
        throw new Error(phase1Fallback.error.message, { cause: phase1Fallback.error });
      }
    }

    const legacyFallback = await supabase.from('profiles').upsert(
      {
        id: normalized.id,
        name: normalized.name,
        email: normalized.email,
        level: normalized.level,
        goals: normalized.goals,
      },
      { onConflict: 'id' }
    );

    if (legacyFallback.error) {
      throw new Error(legacyFallback.error.message, { cause: legacyFallback.error });
    }
    return { profile: { ...normalized, dialect: 'msa' }, dialectSaved: false };
  }

  throw new Error(primary.error.message, { cause: primary.error });
}
