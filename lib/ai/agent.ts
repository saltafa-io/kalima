import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AgentConfig,
  ConversationContext,
  TeachingAction,
  AgentResponse,
} from '../../types/agent';
import {
  generateResponse,
  transcribeAudio,
  hasLiveSTT,
  AIProviderRateLimitError,
  type ChatMessage,
} from './providers';
import {
  simulateTranscription,
  calculatePronunciationScore,
  generateFeedback,
  buildWordCorrections,
} from '../analysis/pronunciation';
import { getNextLesson } from '../services/curriculumService';
import { getDialectMeta } from '../services/profileService';

interface ParsedLLMResponse {
  arabic: string;
  translation?: string;
  teaching: TeachingAction[];
  nextPrompts: string[];
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '');
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export class ArabicAIAgent {
  private config: AgentConfig;
  private context: ConversationContext;
  private supabase?: SupabaseClient;

  constructor(
    config: AgentConfig,
    initialContext: ConversationContext,
    supabase?: SupabaseClient
  ) {
    this.config = config;
    this.context = initialContext;
    this.supabase = supabase;
  }

  private async getSystemPrompt(): Promise<string> {
    const { role, teachingStyle, traits } = this.config.personality;
    const { userLevel, dialect, track, gccCountry, userGoals, lessonTopic, focusArea } = this.context;
    const dialectMeta = getDialectMeta(dialect);
    const goalsLine =
      userGoals && userGoals.length > 0
        ? `The student's learning goals are: ${userGoals.join(', ')}.`
        : '';
    const learnerContext = track
      ? `Learner context: ${
          track === 'visitor' ? 'Short-term GCC visitor / traveler' : 'GCC expat / resident & workplace speaker'
        }${gccCountry && gccCountry !== 'OTHER' ? ` based in ${gccCountry}` : ''}.`
      : '';

    return `You are an Arabic language ${role}, teaching with a ${teachingStyle} style.
Your traits: ${traits.join(', ')}.
The student's level is: ${userLevel}.
Target Arabic variety: ${dialectMeta.label}.
${learnerContext}
${goalsLine}
The current lesson is "${lessonTopic || 'General Conversation'}".
The learning objective for this lesson is: "${focusArea || 'Practice speaking freely'}".

Your responses should:
1. Be culturally appropriate and engaging
2. ${dialectMeta.promptInstruction}
3. Include transliteration when introducing new words
4. Provide gentle corrections for mistakes
5. Maintain conversation flow while teaching
6. Adapt to the student's level and progress

Respond in this JSON structure:
{
  "arabic": "Arabic response",
  "translation": "English translation",
  "teaching": [{
    "type": "explain|correct|encourage|challenge|suggest",
    "content": "Teaching point"
  }],
  "nextPrompts": ["Suggested responses for student"]
}`;
  }

  private async prepareConversationHistory(): Promise<ChatMessage[]> {
    const messages: ChatMessage[] = [];
    this.context.previousExchanges
      .slice(-this.config.contextWindow)
      .forEach((exchange) => {
        messages.push({ role: 'user', content: exchange.userInput.text });
        messages.push({
          role: 'assistant',
          content: exchange.agentResponse.rawResponse || '',
        });
      });
    return messages;
  }

  private async callLLM(
    systemPrompt: string,
    conversationHistory: ChatMessage[],
    userInput: string,
    pronunciationNote?: string
  ): Promise<{ parsed: ParsedLLMResponse; raw: string }> {
    const promptWithAudioHint = pronunciationNote
      ? `${userInput}\n\n[Coach note: ${pronunciationNote}]`
      : userInput;

    const messages: ChatMessage[] = [
      ...conversationHistory,
      { role: 'user', content: promptWithAudioHint },
    ];

    const response = await generateResponse(
      systemPrompt,
      messages,
      this.config.temperature,
      this.config.maxResponseTokens
    );

    const parsed = safeParseJson<ParsedLLMResponse>(response || '{}', {
      arabic: 'أهلاً! لنواصل المحادثة.',
      teaching: [],
      nextPrompts: [],
    });

    return {
      parsed: {
        arabic: parsed.arabic || 'أهلاً! لنواصل المحادثة.',
        translation: parsed.translation,
        teaching: Array.isArray(parsed.teaching) ? parsed.teaching : [],
        nextPrompts: Array.isArray(parsed.nextPrompts) ? parsed.nextPrompts : [],
      },
      raw: response,
    };
  }

  async processUserInput(
    input: string,
    audioBlob?: Blob,
    expectedText?: string
  ): Promise<AgentResponse> {
    try {
      let pronunciationResult:
        | {
            feedback: NonNullable<AgentResponse['pronunciationFeedback']>;
            transcribedText: string;
          }
        | undefined;

      // Analyze user audio against what the user was prompted to say (or typed)
      const targetText = (expectedText || input || '').trim();
      if (audioBlob) {
        pronunciationResult = await this.analyzePronunciation(audioBlob, targetText);
      }

      const effectiveInput = input.trim() || pronunciationResult?.transcribedText || '';
      const pronunciationNote =
        pronunciationResult && targetText && pronunciationResult.feedback.score < 0.95
          ? `Student attempted "${targetText}" and speech recognition heard "${pronunciationResult.transcribedText}". Include one gentle tip if helpful.`
          : undefined;

      const systemPrompt = await this.getSystemPrompt();
      const conversationHistory = await this.prepareConversationHistory();

      const llmResponse = await this.callLLM(
        systemPrompt,
        conversationHistory,
        effectiveInput,
        pronunciationNote
      );
      const llmJson = llmResponse.parsed;

      this.context.previousExchanges.push({
        userInput: {
          text: effectiveInput,
          audio: audioBlob,
          timestamp: Date.now(),
        },
        agentResponse: {
          text: llmJson.arabic,
          rawResponse: llmResponse.raw,
          feedback: llmJson.teaching?.[0]?.content,
          corrections: pronunciationResult?.feedback.corrections,
          nextPrompts: llmJson.nextPrompts,
          timestamp: Date.now(),
        },
      });

      return {
        response: llmJson.arabic,
        translation: llmJson.translation,
        teaching: llmJson.teaching,
        nextPrompts: llmJson.nextPrompts,
        suggestedTopics: this.generateTopicSuggestions(),
        transcribedText: pronunciationResult?.transcribedText || undefined,
        pronunciationFeedback: pronunciationResult?.feedback,
        nextSteps: await this.determineNextSteps(),
      };
    } catch (error) {
      if (error instanceof AIProviderRateLimitError) {
        throw error;
      }
      console.error('Agent processing error:', error);
      return {
        response: 'عفواً، حدث خطأ. (Sorry, an error occurred.)',
        teaching: [
          {
            type: 'explain',
            content: 'There was an error processing your input. Please try again.',
          },
        ],
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async analyzePronunciation(
    audioBlob: Blob,
    expectedText: string
  ): Promise<{
    feedback: NonNullable<AgentResponse['pronunciationFeedback']>;
    transcribedText: string;
  }> {
    const useMockSTT = !hasLiveSTT();

    let transcribedText = '';
    if (useMockSTT) {
      transcribedText = simulateTranscription(expectedText || 'مرحبا').transcribed;
    } else {
      try {
        transcribedText = await transcribeAudio(audioBlob);
      } catch (err) {
        if (err instanceof AIProviderRateLimitError) {
          throw err;
        }
        console.error('Transcription error:', err);
        return {
          transcribedText: '',
          feedback: {
            score: 0,
            corrections: [],
            tips: ['Could not transcribe audio. Please try speaking again.'],
          },
        };
      }
    }

    if (!expectedText) {
      return {
        transcribedText,
        feedback: {
          score: 0.85,
          corrections: [],
          tips: [`Heard: "${transcribedText}"`],
        },
      };
    }

    const pronunciationScore = calculatePronunciationScore(
      transcribedText,
      expectedText
    );

    if (pronunciationScore >= 0.95) {
      return {
        transcribedText,
        feedback: {
          score: pronunciationScore,
          corrections: [],
          tips: ['Excellent pronunciation! Perfect. 🎉'],
        },
      };
    }

    return {
      transcribedText,
      feedback: {
        score: pronunciationScore,
        corrections: buildWordCorrections(transcribedText, expectedText),
        tips: [generateFeedback(pronunciationScore)],
      },
    };
  }

  private generateTopicSuggestions(): string[] {
    if (this.context.lessonTopic) {
      return [
        `More about ${this.context.lessonTopic}`,
        'Review previous lesson',
        'Practice a different topic',
      ];
    }
    return ['Greetings', 'Family', 'Food', 'Travel'];
  }

  private async determineNextSteps() {
    const enrollmentId = this.context.enrollmentId;
    if (enrollmentId && this.supabase) {
      const nextLesson = await getNextLesson(this.supabase, enrollmentId);
      if (nextLesson) {
        return [
          {
            topic: nextLesson.title,
            difficulty: 1,
            type: 'lesson',
          },
        ];
      }
    }
    return [];
  }

  public updateConfig(newConfig: Partial<AgentConfig>) {
    this.config = { ...this.config, ...newConfig };
  }

  public updateContext(newContext: Partial<ConversationContext>) {
    this.context = { ...this.context, ...newContext };
  }
}
