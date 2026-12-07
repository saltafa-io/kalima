import type { AgentResponse, TeachingAction } from '@/types/agent';

export interface DemoScenario {
  id: string;
  label: string;
  arabic: string;
  english: string;
  transliteration: string;
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'greeting',
    label: 'Greeting',
    arabic: 'مرحباً، كيف حالك؟',
    english: 'Hello, how are you?',
    transliteration: 'Marhaban, kayfa haluk?',
  },
  {
    id: 'coffee',
    label: 'Ordering Coffee',
    arabic: 'أريد قهوة، من فضلك.',
    english: 'I would like coffee, please.',
    transliteration: 'Uridu qahwa, min fadlik.',
  },
  {
    id: 'directions',
    label: 'Asking Directions',
    arabic: 'أين أقرب مطعم؟',
    english: 'Where is the nearest restaurant?',
    transliteration: 'Ayna aqrab mat‘am?',
  },
  {
    id: 'thanks',
    label: 'Gratitude',
    arabic: 'شكراً جزيلاً لك.',
    english: 'Thank you very much.',
    transliteration: 'Shukran jazilan lak.',
  },
];

export type DemoAgentReply = Pick<
  AgentResponse,
  'response' | 'translation' | 'teaching' | 'nextPrompts' | 'suggestedTopics'
>;

export function buildDemoResponse(rawInput: string, historyLength: number = 0): DemoAgentReply {
  const trimmed = rawInput.trim();
  const normalized = trimmed.toLowerCase();

  if (!normalized) {
    return {
      response: 'مرحبًا! قل شيئًا بالعربية أو اختر جملة لتجربة المحادثة.',
      translation: 'Hello! Say something in Arabic or pick a phrase to try a conversation.',
      teaching: [
        {
          type: 'suggest',
          content: 'Start with "مرحباً، كيف حالك؟" (Marhaban, kayfa haluk?).',
        },
      ],
      nextPrompts: ['مرحباً، كيف حالك؟', 'أريد قهوة، من فضلك.'],
      suggestedTopics: ['Greetings', 'Ordering Coffee', 'Directions'],
    };
  }

  if (normalized.includes('مرحبا') || normalized.includes('اهلا') || normalized.includes('أهلا') || normalized.includes('كيف حالك')) {
    return {
      response: 'أهلًا بك! أنا بخير، والحمد لله. ماذا تحب أن تطلب أو تتعلم اليوم؟',
      translation: 'Welcome! I am well, praise God. What would you like to order or learn today?',
      teaching: [
        {
          type: 'encourage',
          content: '"أهلًا بك" (Ahlan bika/biki) and "الحمد لله" are warm, natural replies to a greeting.',
        },
      ],
      nextPrompts: ['أريد قهوة، من فضلك.', 'أين أقرب مطعم؟'],
      suggestedTopics: ['Ordering Coffee', 'Directions'],
    };
  }

  if (normalized.includes('قهوة') || normalized.includes('أريد') || normalized.includes('اريد') || normalized.includes('من فضلك')) {
    return {
      response: 'بكل سرور! قهوة عربية أم قهوة بالحليب؟',
      translation: 'With pleasure! Arabic coffee or coffee with milk?',
      teaching: [
        {
          type: 'explain',
          content: 'Adding "من فضلك" (min fadlik — please) makes any café or restaurant request polite.',
        },
      ],
      nextPrompts: ['قهوة بالحليب، من فضلك.', 'شكراً جزيلاً لك.'],
      suggestedTopics: ['Cafes', 'Polite Phrases'],
    };
  }

  if (normalized.includes('اين') || normalized.includes('أين') || normalized.includes('مكان') || normalized.includes('مطعم')) {
    return {
      response: 'المطعم القريب على بُعد دقيقتين على اليمين.',
      translation: 'The nearby restaurant is two minutes away on the right.',
      teaching: [
        {
          type: 'explain',
          content: 'Use "أين..." (Ayna...) for "where" and "على اليمين" for "on the right".',
        },
      ],
      nextPrompts: ['شكراً جزيلاً لك.', 'أريد قهوة، من فضلك.'],
      suggestedTopics: ['Directions', 'Gratitude'],
    };
  }

  if (normalized.includes('شكرا') || normalized.includes('شكراً')) {
    return {
      response: 'على الرحب والسعة! هل تود ممارسة موقف جديد؟',
      translation: 'You are most welcome! Would you like to practice a new situation?',
      teaching: [
        {
          type: 'encourage',
          content: '"على الرحب والسعة" (Ala ar-rahb was-sa‘ah) is a gracious way to say "you\'re welcome".',
        },
      ],
      nextPrompts: ['مرحباً، كيف حالك؟', 'أين أقرب مطعم؟'],
      suggestedTopics: ['Greetings', 'Ordering Coffee', 'Directions'],
    };
  }

  if (normalized.includes('اسمي') || normalized.includes('أنا')) {
    return {
      response: 'تشرفنا! أهلاً بك في كليمة. كيف يمكنني مساعدتك اليوم؟',
      translation: 'Nice to meet you! Welcome to Kalima. How can I help you today?',
      teaching: [
        {
          type: 'encourage',
          content: '"تشرفنا" (Tasharrafna) means "pleased to meet you".',
        },
      ],
      nextPrompts: ['أريد قهوة، من فضلك.', 'أين أقرب مطعم؟'],
      suggestedTopics: ['Introductions', 'Ordering Coffee'],
    };
  }

  const teaching: TeachingAction[] =
    historyLength >= 2
      ? [
          {
            type: 'challenge',
            content: `Great multi-turn flow (turn ${historyLength + 1})! Try adding "من فضلك" (please) or "شكراً" (thank you).`,
          },
        ]
      : [
          {
            type: 'suggest',
            content: 'Nice try! Practice asking "أين أقرب مطعم؟" or ordering with "أريد قهوة، من فضلك."',
          },
        ];

  return {
    response:
      historyLength >= 1
        ? `ممتاز! سمعت: "${trimmed}". لنجرّب الآن طلب القهوة — قل: أريد قهوة، من فضلك.`
        : `سمعت: "${trimmed}". جيد جداً! كيف تقول "I would like coffee, please" بالعربية؟`,
    translation:
      historyLength >= 1
        ? `Excellent! I heard: "${trimmed}". Now let's try ordering coffee — say: I would like coffee, please.`
        : `I heard: "${trimmed}". Very good! How do you say "I would like coffee, please" in Arabic?`,
    teaching,
    nextPrompts: ['أريد قهوة، من فضلك.', 'شكراً جزيلاً لك.'],
    suggestedTopics: ['Greetings', 'Ordering Coffee', 'Directions'],
  };
}
