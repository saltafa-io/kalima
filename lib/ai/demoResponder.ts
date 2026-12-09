import type { AgentResponse, TeachingAction } from '@/types/agent';

export interface DemoScenario {
  id: string;
  label: string;
  dialectLabel: string;
  arabic: string;
  arabicVocalized: string;
  english: string;
  transliteration: string;
  culturalNote: string;
  speechLang: string;
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'greeting',
    label: 'Greeting',
    dialectLabel: 'Gulf Shared',
    arabic: 'مرحباً، كيف حالك؟',
    arabicVocalized: 'مَرْحَبًا، كَيْفَ حَالُكَ؟',
    english: 'Hello, how are you?',
    transliteration: 'Marhaban, kayfa haluk?',
    culturalNote: 'Widely understood everywhere across the GCC; locals appreciate a relaxed smile before asking about family or work.',
    speechLang: 'ar-AE',
  },
  {
    id: 'omani-greeting',
    label: 'Omani Greeting',
    dialectLabel: 'Omani',
    arabic: 'هلا والله، مو أخبارك؟',
    arabicVocalized: 'هَلَا وَاللَّه، مُو أَخْبَارَك؟',
    english: 'Hey there, how are things with you?',
    transliteration: 'Hala wallah, mo akhbarak?',
    culturalNote: 'Signature Muscat & Omani warm opener — replying "Al-hamdulillah tamam" fits almost any situation.',
    speechLang: 'ar-OM',
  },
  {
    id: 'coffee',
    label: 'Ordering Coffee',
    dialectLabel: 'Gulf',
    arabic: 'أريد قهوة، من فضلك.',
    arabicVocalized: 'أُرِيدُ قَهْوَةً، مِنْ فَضْلِكَ.',
    english: 'I would like coffee, please.',
    transliteration: 'Uridu qahwa, min fadlik.',
    culturalNote: 'In local cafés, swapping "Uridu" for "Abghi" (Khaleeji) or "Baghayt" (Omani) sounds immediately local.',
    speechLang: 'ar-AE',
  },
  {
    id: 'gcc-office',
    label: 'GCC Office',
    dialectLabel: 'Workplace',
    arabic: 'عندنا اجتماع الساعة عشرة.',
    arabicVocalized: 'عِنْدَنَا اجْتِمَاعٌ السَّاعَةَ عَشْرَة.',
    english: 'We have a meeting at ten.',
    transliteration: 'Indana ijtima‘ as-sa‘ah ashara.',
    culturalNote: 'In Gulf workplaces, colleagues often offer tea or Arabic coffee ("tfaḍḍal qahwa") before jumping into the agenda.',
    speechLang: 'ar-AE',
  },
  {
    id: 'directions',
    label: 'Asking Directions',
    dialectLabel: 'Visitor',
    arabic: 'أين أقرب مطعم؟',
    arabicVocalized: 'أَيْنَ أَقْرَبُ مَطْعَمٍ؟',
    english: 'Where is the nearest restaurant?',
    transliteration: 'Ayna aqrab mat‘am?',
    culturalNote: 'With drivers and waiters across the Gulf, "Wayn..." (where) + landmarks works fast and naturally.',
    speechLang: 'ar-AE',
  },
  {
    id: 'thanks',
    label: 'Gratitude',
    dialectLabel: 'All GCC',
    arabic: 'شكراً جزيلاً لك.',
    arabicVocalized: 'شُكْرًا جَزِيلًا لَكَ.',
    english: 'Thank you very much.',
    transliteration: 'Shukran jazilan lak.',
    culturalNote: 'Pair with "Ya‘tik al-afiyah" (May God give you health) when thanking security guards, drivers, or coworkers.',
    speechLang: 'ar-AE',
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

  if (normalized.includes('مو أخبار') || normalized.includes('مو اخبار') || normalized.includes('هلا والله')) {
    return {
      response: 'الحمد لله تمام! حياك الله في مسقط — شنو تحب تطلب أو تتعلم اليوم؟',
      translation: 'All good, praise God! Welcome to Muscat — what would you like to order or learn today?',
      teaching: [
        {
          type: 'encourage',
          content: '"مو أخبارك؟" (Mo akhbarak?) is the warm Omani way to check in, often paired with "واجد زين" (very good).',
        },
      ],
      nextPrompts: ['الحمد لله واجد زين', 'عندنا اجتماع الساعة عشرة.'],
      suggestedTopics: ['Omani Souq', 'Greetings'],
    };
  }

  if (normalized.includes('اجتماع') || normalized.includes('مكتب') || normalized.includes('الساعة عشرة')) {
    return {
      response: 'تمام، تفضل قهوة قبل الاجتماع؟ إن شاء الله التقرير جاهز.',
      translation: 'Sounds good — would you like coffee before the meeting? Hopefully the report is ready.',
      teaching: [
        {
          type: 'explain',
          content: '"تفضل" (Tfaddal) offers hospitality warmly, and "إن شاء الله جاهز" keeps workplace updates polite and collaborative.',
        },
      ],
      nextPrompts: ['يعطيك العافية، بارك الله فيك', 'شكراً جزيلاً لك.'],
      suggestedTopics: ['GCC Office', 'Hospitality'],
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
