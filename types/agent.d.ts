// Types for AI Agent system

export type AgentRole = 'conversationPartner' | 'grammarTutor' | 'culturalGuide' | 'pronunciationCoach' | 'progressMentor';

export type TeachingStyle = 'casual' | 'formal' | 'encouraging' | 'challenging';

export type UserLevel = 'beginner' | 'intermediate' | 'advanced';

export type ArabicDialect = 'gulf' | 'omani' | 'msa' | 'egyptian' | 'levantine';

export type UserTrack = 'visitor' | 'expat';

export type GCCCountry = 'AE' | 'SA' | 'OM' | 'QA' | 'KW' | 'BH' | 'OTHER';

export type GCCTimezone =
  | 'Asia/Dubai'
  | 'Asia/Muscat'
  | 'Asia/Riyadh'
  | 'Asia/Qatar'
  | 'Asia/Kuwait'
  | 'Asia/Bahrain'
  | 'UTC';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  level: UserLevel;
  dialect: ArabicDialect;
  track?: UserTrack;
  gccCountry?: GCCCountry;
  timezone?: GCCTimezone;
  goals: string[];
}

export interface AgentPersonality {
  role: AgentRole;
  teachingStyle: TeachingStyle;
  traits: string[];
}

export interface ConversationContext {
  userLevel: UserLevel;
  dialect?: ArabicDialect;
  track?: UserTrack;
  gccCountry?: GCCCountry;
  curriculumId?: string; // From user_enrollments
  enrollmentId?: string; // From user_enrollments
  lessonId?: string;     // From user_lesson_progress
  lessonTopic?: string;
  focusArea?: string; // The lesson's objective
  previousExchanges: ConversationExchange[];
  userGoals?: string[];
  culturalContext?: string;
  missionId?: string;
  missionPersona?: string;
  missionSteps?: string[];
  missionCompletedSteps?: number[];
}

export interface ConversationExchange {
  userInput: {
    text: string;
    audio?: Blob;
    timestamp: number;
  };
  agentResponse: {
    text: string;
    rawResponse?: string;
    feedback?: string;
    corrections?: string[];
    nextPrompts?: string[];
    timestamp: number;
  };
}

export interface TeachingAction {
  type: 'explain' | 'correct' | 'encourage' | 'challenge' | 'suggest';
  content: string;
  context?: string;
}

export interface AgentConfig {
  personality: AgentPersonality;
  contextWindow: number; // Number of previous exchanges to consider
  temperature: number; // LLM creativity setting
  maxResponseTokens: number;
  responseTimeoutMs: number;
}

export interface LearningProgress {
  strengths: string[];
  areasForImprovement: string[];
  recentTopics: string[];
  skillLevels: Record<string, number>; // e.g., {pronunciation: 0.8, grammar: 0.6}
}

export interface AgentTurnSummary {
  userText: string;
  assistantText: string;
}

export interface AIQuotaStatus {
  remaining: number;
  limit: number;
}

export interface ArabicChunk {
  arabic: string;
  meaning: string;
}

export interface ReplyHint {
  arabic: string;
  english: string;
  transliteration?: string;
}

// Response from the AI agent API
export interface AgentResponse {
  response: string;
  responseVocalized?: string;
  transliteration?: string;
  translation?: string;
  chunks?: ArabicChunk[];
  hint?: ReplyHint;
  understood?: boolean;
  completedStepIndices?: number[];
  teaching: TeachingAction[];
  nextPrompts?: string[];
  suggestedTopics?: string[];
  transcribedText?: string;
  quota?: AIQuotaStatus;
  pronunciationFeedback?: {
    score: number;
    corrections: string[];
    tips: string[];
  };
  nextSteps?: {
    topic: string;
    difficulty: number;
    type: string;
  }[];
  error?: string;
  details?: string;
}