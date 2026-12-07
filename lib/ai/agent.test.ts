import type { SupabaseClient } from '@supabase/supabase-js';
import { ArabicAIAgent } from './agent';
import * as openaiModule from './openai';
import * as curriculumService from '../services/curriculumService';
import type { AgentConfig, ConversationContext } from '../../types/agent';

describe('ArabicAIAgent', () => {
  const originalAiMode = process.env.NEXT_PUBLIC_AI_MODE;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_AI_MODE = 'mock';
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_AI_MODE = originalAiMode;
    jest.restoreAllMocks();
  });

  const baseConfig: AgentConfig = {
    personality: {
      role: 'conversationPartner',
      teachingStyle: 'encouraging',
      traits: ['patient'],
    },
    contextWindow: 5,
    temperature: 0.7,
    maxResponseTokens: 250,
    responseTimeoutMs: 10000,
  };

  it('processes input in mock mode, evaluates pronunciation against expectedText, and passes supabase to getNextLesson', async () => {
    const mockSupabase = {} as SupabaseClient;
    const getNextSpy = jest
      .spyOn(curriculumService, 'getNextLesson')
      .mockResolvedValue({
        lessonId: 'lesson-2',
        title: 'Ordering Coffee',
        objective: 'Order drinks politely',
      });

    const context: ConversationContext = {
      userLevel: 'beginner',
      enrollmentId: 'enroll-123',
      lessonId: 'lesson-1',
      lessonTopic: 'Greetings',
      focusArea: 'Say hello',
      previousExchanges: [],
    };

    const agent = new ArabicAIAgent(baseConfig, context, mockSupabase);
    const fakeAudio = new Blob(['audio-bytes'], { type: 'audio/webm' });

    const result = await agent.processUserInput('مرحبا', fakeAudio, 'مرحبا');

    expect(result.error).toBeUndefined();
    expect(result.response).toBeTruthy();
    expect(result.pronunciationFeedback).toBeDefined();
    expect(result.pronunciationFeedback?.score).toBeGreaterThanOrEqual(0.3);
    expect(getNextSpy).toHaveBeenCalledWith(mockSupabase, 'enroll-123');
    expect(result.nextSteps).toEqual([
      { topic: 'Ordering Coffee', difficulty: 1, type: 'lesson' },
    ]);
  });

  it('includes preferred dialect and user goals in the system prompt', async () => {
    const generateSpy = jest.spyOn(openaiModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'إزيك النهاردة؟',
        translation: 'How are you today?',
        teaching: [{ type: 'encourage', content: 'Great job!' }],
        nextPrompts: ['الحمد لله'],
      })
    );

    const context: ConversationContext = {
      userLevel: 'intermediate',
      dialect: 'egyptian',
      userGoals: ['Travel', 'Daily conversation'],
      previousExchanges: [],
    };

    const agent = new ArabicAIAgent(baseConfig, context);
    const result = await agent.processUserInput('أهلا');

    expect(generateSpy).toHaveBeenCalledTimes(1);
    const systemPromptArg = generateSpy.mock.calls[0][0];
    expect(systemPromptArg).toContain('Egyptian (Masri)');
    expect(systemPromptArg).toContain('Travel, Daily conversation');
    expect(result.translation).toBe('How are you today?');
    expect(result.nextPrompts).toEqual(['الحمد لله']);
  });

  it('forwards previousExchanges to generateResponse for multi-turn context', async () => {
    const generateSpy = jest.spyOn(openaiModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'رائع!',
        translation: 'Wonderful!',
        teaching: [{ type: 'encourage', content: 'Keep going!' }],
        nextPrompts: ['شكراً'],
      })
    );

    const context: ConversationContext = {
      userLevel: 'beginner',
      previousExchanges: [
        {
          userInput: { text: 'مرحبا', timestamp: 1 },
          agentResponse: {
            text: 'أهلا بك!',
            rawResponse: '{"arabic":"أهلا بك!"}',
            timestamp: 2,
          },
        },
      ],
    };

    const agent = new ArabicAIAgent(baseConfig, context);
    await agent.processUserInput('كيف حالك؟');

    const messagesArg = generateSpy.mock.calls[0][1];
    expect(messagesArg).toEqual([
      { role: 'user', content: 'مرحبا' },
      { role: 'assistant', content: '{"arabic":"أهلا بك!"}' },
      { role: 'user', content: 'كيف حالك؟' },
    ]);
  });
});
