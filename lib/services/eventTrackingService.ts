import type { SupabaseClient } from '@supabase/supabase-js';

export const ALLOWED_USER_EVENTS = [
  'warmup_started',
  'warmup_completed',
  'listen_round_completed',
  'mission_started',
  'mission_completed',
  'flashcards_flipped',
  'offline_audio_cached',
] as const;

export type UserEventName = (typeof ALLOWED_USER_EVENTS)[number];

const ALLOWED_EVENT_SET = new Set<string>(ALLOWED_USER_EVENTS);
const MAX_METADATA_KEYS = 8;
const MAX_STRING_LEN = 120;

export function isValidUserEventName(value: unknown): value is UserEventName {
  return typeof value === 'string' && ALLOWED_EVENT_SET.has(value);
}

/**
 * Keeps event metadata compact, flat, and safe for JSONB storage.
 */
export function sanitizeEventMetadata(
  raw: unknown
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const out: Record<string, string | number | boolean> = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [key, value] of entries) {
    if (Object.keys(out).length >= MAX_METADATA_KEYS) break;
    const cleanKey = key.trim().slice(0, 40);
    if (!cleanKey || !/^[a-zA-Z0-9_]+$/.test(cleanKey)) continue;

    if (typeof value === 'boolean') {
      out[cleanKey] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[cleanKey] = value;
    } else if (typeof value === 'string') {
      out[cleanKey] = value.trim().slice(0, MAX_STRING_LEN);
    }
  }
  return out;
}

export async function recordUserEvent(
  supabase: SupabaseClient,
  params: {
    userId: string;
    eventName: UserEventName;
    metadata?: unknown;
  }
): Promise<boolean> {
  const { error } = await supabase.from('user_events').insert({
    user_id: params.userId,
    event_name: params.eventName,
    metadata: sanitizeEventMetadata(params.metadata),
  });

  if (error) {
    throw new Error(`Failed to record user event: ${error.message}`, { cause: error });
  }
  return true;
}
