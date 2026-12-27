import type { AgentResponse, TeachingAction } from '@/types/agent';
import { DEMO_SHOWCASE_PRESETS } from './speechPresets';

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

export const DEMO_SCENARIOS: DemoScenario[] = DEMO_SHOWCASE_PRESETS.map((preset) => ({
  id: preset.id,
  label: preset.tag,
  dialectLabel: preset.dialectLabel,
  arabic: preset.arabic,
  arabicVocalized: preset.arabicVocalized,
  english: preset.english,
  transliteration: preset.transliteration,
  culturalNote: preset.culturalNote,
  speechLang: preset.speechLang,
}));

export type DemoAgentReply = Pick<
  AgentResponse,
  | 'response'
  | 'responseVocalized'
  | 'transliteration'
  | 'translation'
  | 'chunks'
  | 'hint'
  | 'teaching'
  | 'nextPrompts'
  | 'suggestedTopics'
>;

export function buildDemoResponse(rawInput: string, historyLength: number = 0): DemoAgentReply {
  const trimmed = rawInput.trim();
  const normalized = trimmed.toLowerCase();

  if (!normalized) {
    return {
      response: 'مرحبًا! قل شيئًا بالعربية أو اختر جملة لتجربة المحادثة.',
      responseVocalized: 'مَرْحَبًا! قُلْ شَيْئًا بِالْعَرَبِيَّة أَوْ اِخْتَر جُمْلَة لِتَجْرِبَة الْمُحَادَثَة.',
      transliteration: 'Marhaban! Qul shay’an bil-‘arabiyyah aw ikhtar jumlah.',
      translation: 'Hello! Say something in Arabic or pick a phrase to try a conversation.',
      chunks: [
        { arabic: 'مرحبًا', meaning: 'hello' },
        { arabic: 'اختر', meaning: 'choose' },
        { arabic: 'جملة', meaning: 'phrase' },
      ],
      hint: {
        arabic: 'مرحباً، كيف حالك؟',
        english: 'Hello, how are you?',
        transliteration: 'Marhaban, kayf haluk?',
      },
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
      responseVocalized: 'الْحَمْدُ لِلَّه تَمَام! حَيَّاكَ اللَّه فِي مَسْقَط — شْنُو تْحِبّ تِطْلُب أَوْ تِتْعَلَّم الْيَوْم؟',
      transliteration: 'Al-hamdulillah tamam! Hayyak Allah fi Muscat — shno thibb titlub aw tit‘allam al-yawm?',
      translation: 'All good, praise God! Welcome to Muscat — what would you like to order or learn today?',
      chunks: [
        { arabic: 'تمام', meaning: 'all good' },
        { arabic: 'حياك الله', meaning: 'welcome' },
        { arabic: 'تحب', meaning: 'you like' },
        { arabic: 'اليوم', meaning: 'today' },
      ],
      hint: {
        arabic: 'الحمد لله واجد زين',
        english: 'All good, very well',
        transliteration: 'Al-hamdulillah wajid zayn',
      },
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
      responseVocalized: 'تَمَام، تْفَضَّل قَهْوَة قَبْل الاِجْتِمَاع؟ إِنْ شَاءَ اللَّه التَّقْرِير جَاهِز.',
      transliteration: 'Tamam, tfaddal qahwa qabl al-ijtima‘? In sha Allah at-taqrir jahiz.',
      translation: 'Sounds good — would you like coffee before the meeting? Hopefully the report is ready.',
      chunks: [
        { arabic: 'تفضل', meaning: 'please have' },
        { arabic: 'قبل', meaning: 'before' },
        { arabic: 'التقرير', meaning: 'the report' },
        { arabic: 'جاهز', meaning: 'ready' },
      ],
      hint: {
        arabic: 'يعطيك العافية',
        english: 'Thanks for your hard work',
        transliteration: 'Ya‘tik al-afiyah',
      },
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
      responseVocalized: 'أَهْلًا بِك! أَنَا بِخَيْر، وَالْحَمْدُ لِلَّه. مَاذَا تُحِبُّ أَنْ تَطْلُب أَوْ تَتَعَلَّم الْيَوْم؟',
      transliteration: 'Ahlan bik! Ana bi-khayr, wal-hamdulillah. Madha tuhibb an tatlub aw tata‘allam al-yawm?',
      translation: 'Welcome! I am well, praise God. What would you like to order or learn today?',
      chunks: [
        { arabic: 'أهلاً بك', meaning: 'welcome' },
        { arabic: 'بخير', meaning: 'well / fine' },
        { arabic: 'تطلب', meaning: 'order' },
      ],
      hint: {
        arabic: 'أريد قهوة، من فضلك.',
        english: 'Coffee, please',
        transliteration: 'Uridu qahwa, min fadlik',
      },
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
      responseVocalized: 'بِكُلّ سُرُور! قَهْوَة عَرَبِيَّة أَمْ قَهْوَة بِالْحَلِيب؟',
      transliteration: 'Bi-kull surur! Qahwa ‘arabiyyah am qahwa bil-halib?',
      translation: 'With pleasure! Arabic coffee or coffee with milk?',
      chunks: [
        { arabic: 'بكل سرور', meaning: 'with pleasure' },
        { arabic: 'عربية', meaning: 'Arabic' },
        { arabic: 'بالحليب', meaning: 'with milk' },
      ],
      hint: {
        arabic: 'قهوة بالحليب، من فضلك.',
        english: 'Coffee with milk, please',
        transliteration: 'Qahwa bil-halib, min fadlik',
      },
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
      responseVocalized: 'الْمَطْعَم الْقَرِيب عَلَى بُعْد دَقِيقَتَيْن عَلَى الْيَمِين.',
      transliteration: 'Al-mat‘am al-qarib ‘ala bu‘d daqiqatayn ‘ala al-yamin.',
      translation: 'The nearby restaurant is two minutes away on the right.',
      chunks: [
        { arabic: 'المطعم', meaning: 'restaurant' },
        { arabic: 'القريب', meaning: 'nearby' },
        { arabic: 'دقيقتين', meaning: 'two minutes' },
        { arabic: 'اليمين', meaning: 'the right' },
      ],
      hint: {
        arabic: 'شكراً جزيلاً لك.',
        english: 'Thank you very much',
        transliteration: 'Shukran jazilan lak',
      },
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
      responseVocalized: 'عَلَى الرَّحْب وَالسَّعَة! هَلْ تَوَدّ مُمَارَسَة مَوْقِف جَدِيد؟',
      transliteration: '‘Ala ar-rahb was-sa‘ah! Hal tawadd mumarasat mawqif jadid?',
      translation: 'You are most welcome! Would you like to practice a new situation?',
      chunks: [
        { arabic: 'على الرحب', meaning: 'most welcome' },
        { arabic: 'موقف', meaning: 'situation' },
        { arabic: 'جديد', meaning: 'new' },
      ],
      hint: {
        arabic: 'هلا والله، مو أخبارك؟',
        english: 'Omani greeting',
        transliteration: 'Hala wallah, mo akhbarak?',
      },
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
      responseVocalized: 'تَشَرَّفْنَا! أَهْلًا بِك فِي كَلِيمَة. كَيْفَ يُمْكِنُنِي مُسَاعَدَتَك الْيَوْم؟',
      transliteration: 'Tasharrafna! Ahlan bik fi Kalima. Kayf yumkinuni musa‘adatak al-yawm?',
      translation: 'Nice to meet you! Welcome to Kalima. How can I help you today?',
      chunks: [
        { arabic: 'تشرفنا', meaning: 'pleased to meet you' },
        { arabic: 'مساعدتك', meaning: 'help you' },
        { arabic: 'اليوم', meaning: 'today' },
      ],
      hint: {
        arabic: 'أريد قهوة، من فضلك.',
        english: 'Coffee, please',
        transliteration: 'Uridu qahwa, min fadlik',
      },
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
    responseVocalized:
      historyLength >= 1
        ? `مُمْتَاز! سَمِعْت: "${trimmed}". لِنُجَرِّب الْآن طَلَب الْقَهْوَة — قُل: أُرِيد قَهْوَة، مِنْ فَضْلِك.`
        : `سَمِعْت: "${trimmed}". جَيِّد جِدًّا! كَيْفَ تَقُول "I would like coffee, please" بِالْعَرَبِيَّة؟`,
    transliteration:
      historyLength >= 1
        ? `Mumtaz! Sami‘t: "${trimmed}". Qul: uridu qahwa, min fadlik.`
        : `Sami‘t: "${trimmed}". Jayyid jiddan! Kayf taqul "I would like coffee, please"?`,
    translation:
      historyLength >= 1
        ? `Excellent! I heard: "${trimmed}". Now let's try ordering coffee — say: I would like coffee, please.`
        : `I heard: "${trimmed}". Very good! How do you say "I would like coffee, please" in Arabic?`,
    chunks: [
      { arabic: 'سمعت', meaning: 'I heard' },
      { arabic: 'قهوة', meaning: 'coffee' },
      { arabic: 'من فضلك', meaning: 'please' },
    ],
    hint: {
      arabic: 'أريد قهوة، من فضلك.',
      english: 'I would like coffee, please',
      transliteration: 'Uridu qahwa, min fadlik',
    },
    teaching,
    nextPrompts: ['أريد قهوة، من فضلك.', 'شكراً جزيلاً لك.'],
    suggestedTopics: ['Greetings', 'Ordering Coffee', 'Directions'],
  };
}
