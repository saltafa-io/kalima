import type { SupabaseClient } from '@supabase/supabase-js';
import type { AgentResponse, AIQuotaStatus, ConversationExchange } from '@/types/agent';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_DAILY_TURN_LIMIT = 15;
const MAX_DAILY_TURN_LIMIT = 100;

export interface PersistedConversationTurn {
  id: string;
  itemId: string | null;
  userText: string;
  hasAudio: boolean;
  agentResponse: AgentResponse;
  pronunciationScore: number | null;
  createdAt: string;
}

export interface QuotaConsumptionResult extends AIQuotaStatus {
  allowed: boolean;
}

export function isUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function getDailyTurnLimit(): number {
  const raw = process.env.AI_DAILY_TURN_LIMIT;
  if (!raw) return DEFAULT_DAILY_TURN_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_DAILY_TURN_LIMIT;
  return Math.min(Math.max(parsed, 1), MAX_DAILY_TURN_LIMIT);
}

function getUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeStoredAgentResponse(raw: unknown): AgentResponse {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pronunciationRaw =
    obj.pronunciationFeedback && typeof obj.pronunciationFeedback === 'object'
      ? (obj.pronunciationFeedback as Record<string, unknown>)
      : null;

  const hintRaw =
    obj.hint && typeof obj.hint === 'object' ? (obj.hint as Record<string, unknown>) : null;
  const chunks = Array.isArray(obj.chunks)
    ? obj.chunks.filter(
        (c): c is NonNullable<AgentResponse['chunks']>[number] =>
          Boolean(c) &&
          typeof (c as { arabic?: unknown }).arabic === 'string' &&
          typeof (c as { meaning?: unknown }).meaning === 'string'
      )
    : undefined;

  return {
    response: typeof obj.response === 'string' ? obj.response : 'أهلاً! لنواصل المحادثة.',
    responseVocalized:
      typeof obj.responseVocalized === 'string' ? obj.responseVocalized : undefined,
    transliteration:
      typeof obj.transliteration === 'string' ? obj.transliteration : undefined,
    translation: typeof obj.translation === 'string' ? obj.translation : undefined,
    chunks: chunks && chunks.length > 0 ? chunks : undefined,
    hint:
      hintRaw && typeof hintRaw.arabic === 'string' && typeof hintRaw.english === 'string'
        ? {
            arabic: hintRaw.arabic,
            english: hintRaw.english,
            transliteration:
              typeof hintRaw.transliteration === 'string' ? hintRaw.transliteration : undefined,
          }
        : undefined,
    understood: typeof obj.understood === 'boolean' ? obj.understood : undefined,
    teaching: Array.isArray(obj.teaching)
      ? obj.teaching.filter(
          (item): item is AgentResponse['teaching'][number] =>
            Boolean(item) &&
            typeof (item as { type?: unknown }).type === 'string' &&
            typeof (item as { content?: unknown }).content === 'string'
        )
      : [],
    nextPrompts: Array.isArray(obj.nextPrompts)
      ? obj.nextPrompts.filter((p): p is string => typeof p === 'string')
      : undefined,
    suggestedTopics: Array.isArray(obj.suggestedTopics)
      ? obj.suggestedTopics.filter((t): t is string => typeof t === 'string')
      : undefined,
    transcribedText: typeof obj.transcribedText === 'string' ? obj.transcribedText : undefined,
    pronunciationFeedback: pronunciationRaw
      ? {
          score: typeof pronunciationRaw.score === 'number' ? pronunciationRaw.score : 0,
          corrections: Array.isArray(pronunciationRaw.corrections)
            ? pronunciationRaw.corrections.filter((c): c is string => typeof c === 'string')
            : [],
          tips: Array.isArray(pronunciationRaw.tips)
            ? pronunciationRaw.tips.filter((t): t is string => typeof t === 'string')
            : [],
        }
      : undefined,
  };
}

export async function getRemainingDailyQuota(
  supabase: SupabaseClient,
  userId: string,
  limit: number = getDailyTurnLimit()
): Promise<AIQuotaStatus> {
  const today = getUtcDateString();
  const { data, error } = await supabase
    .from('daily_usage_quotas')
    .select('ai_turns')
    .eq('user_id', userId)
    .eq('quota_date', today)
    .maybeSingle();

  if (error) {
    console.warn('Could not read daily usage quota:', error.message);
    return { remaining: limit, limit };
  }

  const used = typeof data?.ai_turns === 'number' ? data.ai_turns : 0;
  return {
    remaining: Math.max(0, limit - used),
    limit,
  };
}

export async function consumeDailyQuota(
  supabase: SupabaseClient,
  hasAudio: boolean,
  limit: number = getDailyTurnLimit(),
  options?: {
    adminClient?: SupabaseClient | null;
    userId?: string;
  }
): Promise<QuotaConsumptionResult> {
  const { data, error } =
    options?.adminClient && options?.userId
      ? await options.adminClient.rpc('consume_ai_quota_for_user', {
          p_user_id: options.userId,
          p_has_audio: hasAudio,
          p_max_ai_turns: limit,
          p_max_stt_turns: limit,
        })
      : await supabase.rpc('consume_ai_quota', {
          p_has_audio: hasAudio,
          p_max_ai_turns: limit,
          p_max_stt_turns: limit,
        });

  if (error) {
    throw new Error(`Failed to verify daily quota: ${error.message}`, { cause: error });
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return { allowed: false, remaining: 0, limit };
  }

  const record = row as {
    allowed?: boolean;
    remaining_ai?: number;
    daily_limit?: number;
  };

  return {
    allowed: Boolean(record.allowed),
    remaining: typeof record.remaining_ai === 'number' ? record.remaining_ai : 0,
    limit: typeof record.daily_limit === 'number' ? record.daily_limit : limit,
  };
}

export async function loadLessonConversation(
  supabase: SupabaseClient,
  userId: string,
  lessonId: string | null | undefined
): Promise<PersistedConversationTurn[]> {
  if (!isUuid(lessonId)) {
    return [];
  }

  const { data: session, error: sessionError } = await supabase
    .from('conversation_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('lesson_id', lessonId)
    .maybeSingle();

  if (sessionError) {
    console.warn('Could not load conversation session:', sessionError.message);
    return [];
  }
  if (!session?.id) {
    return [];
  }

  const { data: turnRows, error: turnsError } = await supabase
    .from('conversation_turns')
    .select('id, item_id, user_text, has_audio, agent_response, pronunciation_score, created_at')
    .eq('session_id', session.id)
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(60);

  if (turnsError) {
    console.warn('Could not load conversation turns:', turnsError.message);
    return [];
  }

  return (turnRows || []).map((row) => ({
    id: row.id,
    itemId: row.item_id ?? null,
    userText: row.user_text,
    hasAudio: Boolean(row.has_audio),
    agentResponse: normalizeStoredAgentResponse(row.agent_response),
    pronunciationScore:
      typeof row.pronunciation_score === 'number' ? row.pronunciation_score : null,
    createdAt: row.created_at,
  }));
}

export function buildExchangesFromPersistedTurns(
  turns: PersistedConversationTurn[],
  itemId?: string | null,
  limit: number = 5
): ConversationExchange[] {
  const scoped = itemId ? turns.filter((turn) => turn.itemId === itemId) : turns;
  return scoped.slice(-limit).map((turn, idx) => ({
    userInput: {
      text: turn.userText,
      timestamp: idx,
    },
    agentResponse: {
      text: turn.agentResponse.response,
      rawResponse: JSON.stringify({
        arabic: turn.agentResponse.response,
        translation: turn.agentResponse.translation,
      }),
      timestamp: idx,
    },
  }));
}

export async function saveConversationTurn(
  supabase: SupabaseClient,
  params: {
    userId: string;
    lessonId: string;
    enrollmentId?: string | null;
    itemId?: string | null;
    userText: string;
    hasAudio: boolean;
    agentResponse: AgentResponse;
  }
): Promise<string | null> {
  if (!isUuid(params.lessonId)) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const sessionPayload: {
    user_id: string;
    lesson_id: string;
    enrollment_id?: string | null;
    updated_at: string;
  } = {
    user_id: params.userId,
    lesson_id: params.lessonId,
    updated_at: nowIso,
  };
  if (isUuid(params.enrollmentId)) {
    sessionPayload.enrollment_id = params.enrollmentId;
  }

  const { data: sessionRow, error: sessionError } = await supabase
    .from('conversation_sessions')
    .upsert(sessionPayload, { onConflict: 'user_id,lesson_id' })
    .select('id')
    .single();

  if (sessionError || !sessionRow?.id) {
    console.warn('Could not upsert conversation session:', sessionError?.message);
    return null;
  }

  const storedResponse: AgentResponse = {
    response: params.agentResponse.response,
    responseVocalized: params.agentResponse.responseVocalized,
    transliteration: params.agentResponse.transliteration,
    translation: params.agentResponse.translation,
    chunks: params.agentResponse.chunks,
    hint: params.agentResponse.hint,
    understood: params.agentResponse.understood,
    teaching: params.agentResponse.teaching,
    nextPrompts: params.agentResponse.nextPrompts,
    suggestedTopics: params.agentResponse.suggestedTopics,
    transcribedText: params.agentResponse.transcribedText,
    pronunciationFeedback: params.agentResponse.pronunciationFeedback,
  };

  const { data: turnRow, error: turnError } = await supabase
    .from('conversation_turns')
    .insert({
      session_id: sessionRow.id,
      user_id: params.userId,
      item_id: isUuid(params.itemId) ? params.itemId : null,
      user_text: params.userText,
      has_audio: params.hasAudio,
      agent_response: storedResponse,
      pronunciation_score:
        typeof params.agentResponse.pronunciationFeedback?.score === 'number'
          ? params.agentResponse.pronunciationFeedback.score
          : null,
    })
    .select('id')
    .single();

  if (turnError) {
    console.warn('Could not save conversation turn:', turnError.message);
    return null;
  }

  return turnRow?.id ?? null;
}

export async function clearLessonConversation(
  supabase: SupabaseClient,
  userId: string,
  lessonId: string
): Promise<boolean> {
  if (!isUuid(lessonId)) {
    return false;
  }

  const { data: session, error: lookupError } = await supabase
    .from('conversation_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('lesson_id', lessonId)
    .maybeSingle();

  if (lookupError) {
    throw new Error(lookupError.message, { cause: lookupError });
  }
  if (!session?.id) {
    return true;
  }

  const { error: deleteTurnsError } = await supabase
    .from('conversation_turns')
    .delete()
    .eq('session_id', session.id)
    .eq('user_id', userId);

  if (deleteTurnsError) {
    throw new Error(deleteTurnsError.message, { cause: deleteTurnsError });
  }

  const { error: deleteSessionError } = await supabase
    .from('conversation_sessions')
    .delete()
    .eq('id', session.id)
    .eq('user_id', userId);

  if (deleteSessionError) {
    throw new Error(deleteSessionError.message, { cause: deleteSessionError });
  }

  return true;
}
