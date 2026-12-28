import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AgentConfig,
  ArabicChunk,
  ConversationContext,
  ReplyHint,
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
import { evaluateMissionStepsMock } from '../content/missions';

interface ParsedLLMResponse {
  arabic: string;
  responseVocalized?: string;
  transliteration?: string;
  translation?: string;
  chunks?: ArabicChunk[];
  hint?: ReplyHint;
  completedStepIndices?: number[];
  teaching: TeachingAction[];
  nextPrompts: string[];
}

function sanitizeCompletedSteps(raw: unknown, maxSteps: number): number[] {
  if (!Array.isArray(raw) || maxSteps <= 0) return [];
  const valid = new Set<number>();
  for (const entry of raw) {
    if (typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry < maxSteps) {
      valid.add(entry);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

function sanitizeChunks(raw: unknown): ArabicChunk[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter(
      (item): item is { arabic: string; meaning: string } =>
        Boolean(item) &&
        typeof (item as { arabic?: unknown }).arabic === 'string' &&
        typeof (item as { meaning?: unknown }).meaning === 'string' &&
        (item as { arabic: string }).arabic.trim().length > 0 &&
        (item as { meaning: string }).meaning.trim().length > 0
    )
    .slice(0, 6)
    .map((item) => ({
      arabic: item.arabic.trim(),
      meaning: item.meaning.trim(),
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeHint(raw: unknown): ReplyHint | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { arabic?: unknown; english?: unknown; transliteration?: unknown };
  if (typeof obj.arabic !== 'string' || typeof obj.english !== 'string') return undefined;
  const arabic = obj.arabic.trim();
  const english = obj.english.trim();
  if (!arabic || !english) return undefined;
  return {
    arabic,
    english,
    transliteration:
      typeof obj.transliteration === 'string' && obj.transliteration.trim()
        ? obj.transliteration.trim()
        : undefined,
  };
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
    const {
      userLevel,
      dialect,
      track,
      gccCountry,
      userGoals,
      lessonTopic,
      focusArea,
      missionPersona,
      missionSteps,
      missionCompletedSteps,
    } = this.context;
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
    const missionBlock =
      missionSteps && missionSteps.length > 0
        ? `\nROLEPLAY MISSION PERSONA:\n${missionPersona || ''}\nTrack the learner's 3-step mission checklist (0-based indices):\n${missionSteps
            .map((label, idx) => `${idx}: ${label}${missionCompletedSteps?.includes(idx) ? ' [already done]' : ''}`)
            .join('\n')}\nReturn "completedStepIndices" listing ALL indices (including previously completed ones) satisfied so far. Mark a step complete as soon as the learner's intent communicates it, even if imperfect.\n`
        : '';

    return `You are a friendly Arabic local acting as a ${role} with a ${teachingStyle} style.
Your traits: ${traits.join(', ')}.
The learner's level is: ${userLevel}.
Target Arabic variety: ${dialectMeta.label}.
${learnerContext}
${goalsLine}
The current lesson is "${lessonTopic || 'General Conversation'}".
The learning objective for this lesson is: "${focusArea || 'Communicate naturally'}".${missionBlock}

Priority: Help the learner UNDERSTAND spoken Arabic and SPEAK back quickly — communication matters more than perfect spelling or accent.

Your responses should:
1. Stay short and conversational (1-2 natural sentences a real local in the GCC would say)
2. ${dialectMeta.promptInstruction}
3. Never obsess over tiny pronunciation or diacritic mistakes if the learner's meaning came through
4. Break the reply into 2-5 reusable literal chunks so the learner recognizes words across conversations
5. Give one easy 2-5 word reply starter ("hint") in case the learner gets stuck
6. Keep the dialogue moving naturally

Respond in this JSON structure:
{
  "arabic": "Short Arabic reply without excessive diacritics",
  "responseVocalized": "Same Arabic reply with clear Harakat vowel marks",
  "transliteration": "Simple Latin phonetic pronunciation guide",
  "translation": "Clear English translation",
  "chunks": [{"arabic": "كلمة", "meaning": "literal meaning"}],
  "hint": {"arabic": "2-5 word starter", "english": "short meaning", "transliteration": "guide"},
  "teaching": [{
    "type": "explain|correct|encourage|challenge|suggest",
    "content": "One brief practical comprehension or cultural tip"
  }],
  "nextPrompts": ["Natural replies the learner can try next"]${
    missionSteps && missionSteps.length > 0 ? ',\n  "completedStepIndices": [0]' : ''
  }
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
        responseVocalized:
          typeof parsed.responseVocalized === 'string' && parsed.responseVocalized.trim()
            ? parsed.responseVocalized.trim()
            : undefined,
        transliteration:
          typeof parsed.transliteration === 'string' && parsed.transliteration.trim()
            ? parsed.transliteration.trim()
            : undefined,
        translation: parsed.translation,
        chunks: sanitizeChunks(parsed.chunks),
        hint: sanitizeHint(parsed.hint),
        completedStepIndices: this.context.missionSteps?.length
          ? sanitizeCompletedSteps(parsed.completedStepIndices, this.context.missionSteps.length)
          : undefined,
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
            failed?: boolean;
          }
        | undefined;

      // Analyze user audio against what the user was prompted to say (or typed)
      const targetText = (expectedText || input || '').trim();
      if (audioBlob) {
        pronunciationResult = await this.analyzePronunciation(audioBlob, targetText);
      }

      const effectiveInput = input.trim() || pronunciationResult?.transcribedText || '';
      if (audioBlob && pronunciationResult?.failed && !effectiveInput) {
        return {
          response: 'ما وصلني الصوت واضح — جرّب تتكلم مرة ثانية أو اكتب رسالتك.',
          responseVocalized:
            'مَا وَصَلْنِي الصَّوْت وَاضِح — جَرِّب تَتْكَلَّم مَرَّة ثَانِيَة أَوْ اكْتُب رِسَالَتَك.',
          translation:
            "I couldn't process that recording clearly — please speak for a second and try again, or type your message.",
          teaching: [
            {
              type: 'explain',
              content:
                'That audio clip could not be transcribed. Hold/speak for at least 1 second, check mic permissions, or type your reply.',
            },
          ],
          pronunciationFeedback: pronunciationResult.feedback,
          nextSteps: await this.determineNextSteps(),
        };
      }

      const activePronunciation = pronunciationResult?.failed ? undefined : pronunciationResult;
      const understood =
        activePronunciation ? activePronunciation.feedback.score >= 0.6 : undefined;
      const pronunciationNote =
        activePronunciation && targetText
          ? activePronunciation.feedback.score >= 0.6
            ? `Learner was understood (said "${activePronunciation.transcribedText}" for "${targetText}"). Keep the conversation moving warmly without nitpicking small accent differences.`
            : `Learner attempted "${targetText}" and speech recognition heard "${activePronunciation.transcribedText}". Gently help them get their meaning across clearly.`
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

      let completedStepIndices: number[] | undefined;
      if (this.context.missionId && this.context.missionSteps?.length) {
        const merged = new Set<number>([
          ...(this.context.missionCompletedSteps || []),
          ...(llmJson.completedStepIndices || []),
        ]);
        const priorTexts = this.context.previousExchanges.map((ex) => ex.userInput.text);
        for (const idx of evaluateMissionStepsMock(this.context.missionId, [
          ...priorTexts,
          effectiveInput,
        ])) {
          merged.add(idx);
        }
        completedStepIndices = Array.from(merged)
          .filter((i) => i >= 0 && i < this.context.missionSteps!.length)
          .sort((a, b) => a - b);
      }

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
          corrections: activePronunciation?.feedback.corrections,
          nextPrompts: llmJson.nextPrompts,
          timestamp: Date.now(),
        },
      });

      return {
        response: llmJson.arabic,
        responseVocalized: llmJson.responseVocalized,
        transliteration: llmJson.transliteration,
        translation: llmJson.translation,
        chunks: llmJson.chunks,
        hint: llmJson.hint,
        understood,
        completedStepIndices,
        teaching: llmJson.teaching,
        nextPrompts: llmJson.nextPrompts,
        suggestedTopics: this.generateTopicSuggestions(),
        transcribedText: activePronunciation?.transcribedText || undefined,
        pronunciationFeedback: activePronunciation?.feedback,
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
    failed?: boolean;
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
          failed: true,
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
