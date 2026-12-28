import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildExchangesFromPersistedTurns,
  clearLessonConversation,
  consumeDailyQuota,
  isUuid,
  loadLessonConversation,
  saveConversationTurn,
} from './conversationService';

describe('conversationService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const lessonId = '22222222-2222-4222-8222-222222222222';
  const itemId = '33333333-3333-4333-8333-333333333333';

  it('validates UUIDs strictly and ignores legacy strings', async () => {
    expect(isUuid(lessonId)).toBe(true);
    expect(isUuid('legacy')).toBe(false);
    expect(isUuid('')).toBe(false);

    const mockSupabase = {} as SupabaseClient;
    await expect(loadLessonConversation(mockSupabase, userId, 'legacy')).resolves.toEqual([]);
    await expect(clearLessonConversation(mockSupabase, userId, 'not-a-uuid')).resolves.toBe(false);
  });

  it('parses consumeDailyQuota RPC array and denial responses', async () => {
    const rpcMock = jest
      .fn()
      .mockResolvedValueOnce({
        data: [{ allowed: true, remaining_ai: 14, remaining_stt: 14, daily_limit: 15 }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ allowed: false, remaining_ai: 0, remaining_stt: 0, daily_limit: 15 }],
        error: null,
      });

    const supabase = { rpc: rpcMock } as unknown as SupabaseClient;

    await expect(consumeDailyQuota(supabase, true, 15)).resolves.toEqual({
      allowed: true,
      remaining: 14,
      limit: 15,
    });
    await expect(consumeDailyQuota(supabase, false, 15)).resolves.toEqual({
      allowed: false,
      remaining: 0,
      limit: 15,
    });
  });

  it('prefers service-role consume_ai_quota_for_user RPC when adminClient and userId are provided', async () => {
    const userRpc = jest.fn();
    const adminRpc = jest.fn().mockResolvedValue({
      data: [{ allowed: true, remaining_ai: 12, remaining_stt: 13, daily_limit: 15 }],
      error: null,
    });

    const userSupabase = { rpc: userRpc } as unknown as SupabaseClient;
    const adminSupabase = { rpc: adminRpc } as unknown as SupabaseClient;

    await expect(
      consumeDailyQuota(userSupabase, true, 15, {
        adminClient: adminSupabase,
        userId,
      })
    ).resolves.toEqual({
      allowed: true,
      remaining: 12,
      limit: 15,
    });

    expect(userRpc).not.toHaveBeenCalled();
    expect(adminRpc).toHaveBeenCalledWith('consume_ai_quota_for_user', {
      p_user_id: userId,
      p_has_audio: true,
      p_max_ai_turns: 15,
      p_max_stt_turns: 15,
    });
  });

  it('loads turns cleanly, normalizes malformed fields, and scopes multi-turn history by itemId', async () => {
    const sessionChain = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'sess-1' }, error: null }),
    };
    const turnsChain = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({
        data: [
          {
            id: 't1',
            item_id: itemId,
            user_text: 'مرحبا',
            has_audio: true,
            agent_response: { response: 'أهلا!', translation: 'Hi!', teaching: null },
            pronunciation_score: 0.9,
            created_at: '2026-12-09T10:00:00Z',
          },
          {
            id: 't2',
            item_id: '44444444-4444-4444-8444-444444444444',
            user_text: 'شكرا',
            has_audio: false,
            agent_response: { response: 'عفوا!', teaching: [] },
            pronunciation_score: null,
            created_at: '2026-12-09T10:01:00Z',
          },
        ],
        error: null,
      }),
    };

    const supabase = {
      from: jest.fn((table: string) =>
        table === 'conversation_sessions' ? sessionChain : turnsChain
      ),
    } as unknown as SupabaseClient;

    const loaded = await loadLessonConversation(supabase, userId, lessonId);
    expect(loaded).toHaveLength(2);
    expect(loaded[0].agentResponse.teaching).toEqual([]);
    expect(loaded[0].agentResponse.chunks).toBeUndefined();

    const scoped = buildExchangesFromPersistedTurns(loaded, itemId);
    expect(scoped).toHaveLength(1);
    expect(scoped[0].userInput.text).toBe('مرحبا');
  });

  it('preserves comprehension fields in saveConversationTurn and normalizeStoredAgentResponse', async () => {
    const insertedPayloads: Array<Record<string, unknown>> = [];
    const upsertSelectSingle = jest.fn().mockResolvedValue({ data: { id: 'sess-10' }, error: null });
    const turnInsertSelectSingle = jest.fn().mockResolvedValue({ data: { id: 'turn-10' }, error: null });

    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'conversation_sessions') {
          return {
            upsert: jest.fn(() => ({
              select: jest.fn(() => ({ single: upsertSelectSingle })),
            })),
          };
        }
        return {
          insert: jest.fn((row: Record<string, unknown>) => {
            insertedPayloads.push(row);
            return {
              select: jest.fn(() => ({ single: turnInsertSelectSingle })),
            };
          }),
        };
      }),
    } as unknown as SupabaseClient;

    await saveConversationTurn(supabase, {
      userId,
      lessonId,
      itemId,
      userText: 'مو أخبارك',
      hasAudio: true,
      agentResponse: {
        response: 'تمام الحمد لله',
        responseVocalized: 'تَمَام الْحَمْدُ لِلَّه',
        transliteration: 'Tamam al-hamdulillah',
        translation: 'All good, praise God',
        chunks: [{ arabic: 'تمام', meaning: 'all good' }],
        hint: { arabic: 'واجد زين', english: 'very good' },
        understood: true,
        teaching: [{ type: 'encourage', content: 'Nice!' }],
      },
    });

    const saved = insertedPayloads[0].agent_response as Record<string, unknown>;
    expect(saved.responseVocalized).toBe('تَمَام الْحَمْدُ لِلَّه');
    expect(saved.transliteration).toBe('Tamam al-hamdulillah');
    expect(saved.chunks).toEqual([{ arabic: 'تمام', meaning: 'all good' }]);
    expect(saved.hint).toEqual({ arabic: 'واجد زين', english: 'very good' });
    expect(saved.understood).toBe(true);
  });

  it('saves session upsert and conversation turn cleanly', async () => {
    const upsertSelectSingle = jest.fn().mockResolvedValue({ data: { id: 'sess-9' }, error: null });
    const turnInsertSelectSingle = jest.fn().mockResolvedValue({ data: { id: 'turn-9' }, error: null });

    const supabase = {
      from: jest.fn((table: string) => {
        if (table === 'conversation_sessions') {
          return {
            upsert: jest.fn(() => ({
              select: jest.fn(() => ({ single: upsertSelectSingle })),
            })),
          };
        }
        return {
          insert: jest.fn(() => ({
            select: jest.fn(() => ({ single: turnInsertSelectSingle })),
          })),
        };
      }),
    } as unknown as SupabaseClient;

    const savedId = await saveConversationTurn(supabase, {
      userId,
      lessonId,
      itemId,
      userText: 'شلونك',
      hasAudio: false,
      agentResponse: {
        response: 'الحمد لله',
        teaching: [{ type: 'encourage', content: 'Nice!' }],
      },
    });

    expect(savedId).toBe('turn-9');
  });
});
