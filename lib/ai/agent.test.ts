import type { SupabaseClient } from '@supabase/supabase-js';
import { ArabicAIAgent } from './agent';
import * as providersModule from './providers';
import * as curriculumService from '../services/curriculumService';
import type { AgentConfig, ConversationContext } from '../../types/agent';

describe('ArabicAIAgent', () => {
  const originalAiMode = process.env.NEXT_PUBLIC_AI_MODE;
  const originalGemini = process.env.GEMINI_API_KEY;
  const originalGroq = process.env.GROQ_API_KEY;
  const originalOpenAi = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_AI_MODE = 'mock';
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_AI_MODE = originalAiMode;
    process.env.GEMINI_API_KEY = originalGemini;
    process.env.GROQ_API_KEY = originalGroq;
    process.env.OPENAI_API_KEY = originalOpenAi;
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

  it('includes preferred dialect, user goals, and returns transcribedText when voice is processed', async () => {
    const generateSpy = jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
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
    const result = await agent.processUserInput(
      '',
      new Blob(['audio'], { type: 'audio/webm' }),
      'أهلا'
    );

    expect(generateSpy).toHaveBeenCalledTimes(1);
    const systemPromptArg = generateSpy.mock.calls[0][0];
    expect(systemPromptArg).toContain('Egyptian (Masri)');
    expect(systemPromptArg).toContain('Travel, Daily conversation');
    expect(result.transcribedText).toBeTruthy();
    expect(result.translation).toBe('How are you today?');
    expect(result.nextPrompts).toEqual(['الحمد لله']);
  });

  it('forwards previousExchanges to generateResponse for multi-turn context', async () => {
    const generateSpy = jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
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

  it('includes Omani dialect and visitor country context in the system prompt', async () => {
    const generateSpy = jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'الحمد لله تمام، وأنت مو أخبارك؟',
        translation: 'Doing great, how are things with you?',
        teaching: [{ type: 'encourage', content: 'Great Omani greeting!' }],
        nextPrompts: ['واجد زين'],
      })
    );

    const context: ConversationContext = {
      userLevel: 'beginner',
      dialect: 'omani',
      track: 'visitor',
      gccCountry: 'OM',
      previousExchanges: [],
    };

    const agent = new ArabicAIAgent(baseConfig, context);
    const res = await agent.processUserInput('مو أخبارك؟');

    const systemPromptArg = generateSpy.mock.calls[0][0];
    expect(systemPromptArg).toContain('Omani Arabic');
    expect(systemPromptArg).toContain('Short-term GCC visitor / traveler');
    expect(systemPromptArg).toContain('OM');
    expect(res.nextPrompts).toEqual(['واجد زين']);
  });

  it('parses comprehension fields (vocalized, transliteration, chunks, hint) and marks understood on audio turns >= 0.6', async () => {
    jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'الحمد لله تمام!',
        responseVocalized: 'الْحَمْدُ لِلَّه تَمَام!',
        transliteration: 'Al-hamdulillah tamam!',
        translation: 'All good, praise God!',
        chunks: [
          { arabic: 'تمام', meaning: 'all good' },
          { arabic: 'أخبارك', meaning: 'your news' },
        ],
        hint: {
          arabic: 'واجد زين',
          english: 'Very good',
          transliteration: 'Wajid zayn',
        },
        teaching: [{ type: 'encourage', content: 'Natural Omani reply!' }],
        nextPrompts: ['واجد زين'],
      })
    );

    const agent = new ArabicAIAgent(baseConfig, {
      userLevel: 'beginner',
      dialect: 'omani',
      previousExchanges: [],
    });
    const res = await agent.processUserInput(
      'مو أخبارك؟',
      new Blob(['audio'], { type: 'audio/webm' }),
      'مو أخبارك؟'
    );

    expect(res.understood).toBe(true);
    expect(res.responseVocalized).toBe('الْحَمْدُ لِلَّه تَمَام!');
    expect(res.transliteration).toBe('Al-hamdulillah tamam!');
    expect(res.chunks).toEqual([
      { arabic: 'تمام', meaning: 'all good' },
      { arabic: 'أخبارك', meaning: 'your news' },
    ]);
    expect(res.hint).toEqual({
      arabic: 'واجد زين',
      english: 'Very good',
      transliteration: 'Wajid zayn',
    });
  });

  it('tracks and sanitizes roleplay mission step indices cleanly', async () => {
    jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'أبشر! شاي كرك جاهز.',
        translation: 'Right away! Karak tea is ready.',
        teaching: [{ type: 'encourage', content: 'Nice order!' }],
        nextPrompts: ['كم الحساب؟'],
        completedStepIndices: [0, 1, 99, -1],
      })
    );

    const agent = new ArabicAIAgent(baseConfig, {
      userLevel: 'beginner',
      dialect: 'omani',
      missionId: 'muscat-cafe',
      missionPersona: 'You are Noura, a barista in Muscat.',
      missionSteps: ['Greet warmly', 'Order karak', 'Ask bill'],
      missionCompletedSteps: [0],
      previousExchanges: [],
    });

    const res = await agent.processUserInput('بغيت شاي كرك');
    expect(res.completedStepIndices).toEqual([0, 1]);
  });

  it('short-circuits without calling LLM when live STT fails and user text is empty', async () => {
    process.env.NEXT_PUBLIC_AI_MODE = 'real';
    process.env.GROQ_API_KEY = 'test-groq-key';
    jest.spyOn(providersModule, 'hasLiveSTT').mockReturnValue(true);
    jest
      .spyOn(providersModule, 'transcribeAudio')
      .mockRejectedValue(new Error('could not process file - is it a valid media file?'));
    const generateSpy = jest.spyOn(providersModule, 'generateResponse');
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const agent = new ArabicAIAgent(baseConfig, {
      userLevel: 'beginner',
      dialect: 'gulf',
      previousExchanges: [],
    });

    const res = await agent.processUserInput('', new Blob([new Uint8Array(512)], { type: 'audio/mp4' }));

    expect(generateSpy).not.toHaveBeenCalled();
    expect(res.error).toBeUndefined();
    expect(res.translation).toContain("couldn't process that recording");
    expect(res.pronunciationFeedback?.score).toBe(0);
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it('continues with typed or live transcript when live STT fails instead of scoring empty audio', async () => {
    process.env.NEXT_PUBLIC_AI_MODE = 'real';
    process.env.GROQ_API_KEY = 'test-groq-key';
    jest.spyOn(providersModule, 'hasLiveSTT').mockReturnValue(true);
    jest
      .spyOn(providersModule, 'transcribeAudio')
      .mockRejectedValue(new Error('could not process file - is it a valid media file?'));
    const generateSpy = jest.spyOn(providersModule, 'generateResponse').mockResolvedValue(
      JSON.stringify({
        arabic: 'هلا والله!',
        translation: 'Hey there!',
        teaching: [{ type: 'encourage', content: 'Nice!' }],
        nextPrompts: ['الحمد لله'],
      })
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const agent = new ArabicAIAgent(baseConfig, {
      userLevel: 'beginner',
      dialect: 'gulf',
      previousExchanges: [],
    });

    const res = await agent.processUserInput(
      'شلونك',
      new Blob([new Uint8Array(512)], { type: 'audio/mp4' }),
      'شلونك'
    );

    expect(generateSpy).toHaveBeenCalledTimes(1);
    const messagesArg = generateSpy.mock.calls[0][1];
    expect(messagesArg[messagesArg.length - 1].content).toBe('شلونك');
    expect(res.understood).toBeUndefined();
    expect(res.pronunciationFeedback).toBeUndefined();
    expect(res.response).toBe('هلا والله!');
  });
});
