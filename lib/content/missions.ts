import type { ArabicChunk, ArabicDialect, ReplyHint } from '@/types/agent';
import type { ArabicVoiceId } from '@/lib/ai/providers';

export interface MissionStep {
  id: string;
  label: string;
  sampleArabic: string;
  keywords: string[];
}

export interface RoleplayMission {
  id: string;
  title: string;
  setting: string;
  personaName: string;
  personaRole: string;
  dialect: ArabicDialect;
  dialectLabel: string;
  speechLang: string;
  voice: ArabicVoiceId;
  voiceLabel: string;
  personaPrompt: string;
  opener: {
    arabic: string;
    arabicVocalized: string;
    transliteration: string;
    english: string;
    chunks: ArabicChunk[];
    hint: ReplyHint;
  };
  steps: [MissionStep, MissionStep, MissionStep];
  starterReplies: string[];
}

export const ROLEPLAY_MISSIONS: RoleplayMission[] = [
  {
    id: 'muscat-cafe',
    title: 'Muscat Café & Karak',
    setting: 'Order at a local Omani coffee shop',
    personaName: 'Noura',
    personaRole: 'Barista in Muscat',
    dialect: 'omani',
    dialectLabel: 'Omani',
    speechLang: 'ar-OM',
    voice: 'noura',
    voiceLabel: 'Noura (Female)',
    personaPrompt:
      'You are Noura, a warm barista in a Muscat café. Respond in friendly spoken Omani Arabic (هلا والله، بغيت، واجد، تفضل). Keep replies to 1-2 short natural sentences.',
    opener: {
      arabic: 'هلا والله! حياكم الله في المقهى — مو بغيت تشرب اليوم؟',
      arabicVocalized: 'هَلَا وَاللَّه! حَيَّاكُم اللَّه فِي الْمَقْهَى — مُو بَغَيْت تِشْرَب الْيَوْم؟',
      transliteration: 'Hala wallah! Hayyakum Allah fil-maqha — mo baghayt tishrab al-yawm?',
      english: 'Hey there! Welcome to the café — what would you like to drink today?',
      chunks: [
        { arabic: 'هلا والله', meaning: 'hey there' },
        { arabic: 'مُو', meaning: 'what (Omani)' },
        { arabic: 'بغيت', meaning: 'you’d like' },
        { arabic: 'اليوم', meaning: 'today' },
      ],
      hint: {
        arabic: 'هلا، بغيت شاي كرك',
        english: 'Hey, I’d like karak tea',
        transliteration: 'Hala, baghayt shay karak',
      },
    },
    steps: [
      {
        id: 'greet',
        label: 'Greet warmly',
        sampleArabic: 'هلا والله',
        keywords: ['هلا', 'مرحبا', 'السلام', 'حياك', 'صباح', 'مساء', 'أهلا', 'اهلا'],
      },
      {
        id: 'order',
        label: 'Order karak or coffee',
        sampleArabic: 'بغيت شاي كرك بدون سكر',
        keywords: ['كرك', 'قهوة', 'شاي', 'بغيت', 'أبغي', 'ابغي', 'أريد', 'اريد', 'سكر', 'ماي'],
      },
      {
        id: 'bill',
        label: 'Ask the bill or thank',
        sampleArabic: 'كم الحساب؟ مشكور',
        keywords: ['حساب', 'كم', 'شكر', 'مشكور', 'يعطيك', 'بكم'],
      },
    ],
    starterReplies: ['هلا والله!', 'بغيت شاي كرك بدون سكر', 'كم الحساب؟ مشكور'],
  },
  {
    id: 'dubai-taxi',
    title: 'Careem / Taxi Ride',
    setting: 'Direct your driver to your drop-off spot',
    personaName: 'Fahad',
    personaRole: 'Taxi / Careem Driver',
    dialect: 'gulf',
    dialectLabel: 'Gulf',
    speechLang: 'ar-AE',
    voice: 'fahad',
    voiceLabel: 'Fahad (Male)',
    personaPrompt:
      'You are Fahad, a friendly taxi driver in Dubai. Use clear, fast everyday Gulf Arabic (سيدة، لف يمين/يسار، وقف، أبشر). Keep replies short like a real ride.',
    opener: {
      arabic: 'السلام عليكم، حياك الله! وين نروح الحين؟',
      arabicVocalized: 'اَلسَّلَامُ عَلَيْكُمْ، حَيَّاكَ اللَّه! وَيْن نْرُوح الْحِين؟',
      transliteration: 'As-salamu ‘alaykum, hayyak Allah! Wayn nruh al-hin?',
      english: 'Peace be upon you, welcome! Where are we heading now?',
      chunks: [
        { arabic: 'حياك الله', meaning: 'welcome' },
        { arabic: 'وين', meaning: 'where' },
        { arabic: 'نروح', meaning: 'we go' },
        { arabic: 'الحين', meaning: 'now' },
      ],
      hint: {
        arabic: 'روح سيدة لو سمحت',
        english: 'Go straight ahead, please',
        transliteration: 'Ruh sidah law samaht',
      },
    },
    steps: [
      {
        id: 'straight',
        label: 'Tell driver to go straight',
        sampleArabic: 'روح سيدة',
        keywords: ['سيدة', 'سيده', 'مستقيم', 'روح', 'سلام', 'عليكم'],
      },
      {
        id: 'turn',
        label: 'Give a left or right turn',
        sampleArabic: 'لف يمين بعد الإشارة',
        keywords: ['يمين', 'يسار', 'لف', 'إشارة', 'اشارة'],
      },
      {
        id: 'stop',
        label: 'Ask to stop politely',
        sampleArabic: 'وقف هنا لو سمحت',
        keywords: ['وقف', 'هنا', 'لو سمحت', 'شكر', 'يعطيك'],
      },
    ],
    starterReplies: ['روح سيدة لو سمحت', 'لف يمين', 'وقف هنا، يعطيك العافية'],
  },
  {
    id: 'muttrah-souq',
    title: 'Muttrah Souq Shopping',
    setting: 'Ask prices & bargain warmly in Oman',
    personaName: 'Sultan',
    personaRole: 'Shopkeeper at Muttrah Souq',
    dialect: 'omani',
    dialectLabel: 'Omani',
    speechLang: 'ar-OM',
    voice: 'sultan',
    voiceLabel: 'Sultan (Male)',
    personaPrompt:
      'You are Sultan, a warm traditional shopkeeper in Muttrah Souq, Muscat. Speak relaxed Omani Arabic (بكم، غالي واجد، آخر سعر، مشكور ما قصرت).',
    opener: {
      arabic: 'تفضل يا أخوي، شوف البضاعة — واجد زين!',
      arabicVocalized: 'تْفَضَّل يَا أَخُوي، شُوف الْبِضَاعَة — وَاجِد زَيْن!',
      transliteration: 'Tfaddal ya akhuy, shuf al-bida‘ah — wajid zayn!',
      english: 'Come in, take a look at the goods — very nice!',
      chunks: [
        { arabic: 'تفضل', meaning: 'please / welcome in' },
        { arabic: 'شوف', meaning: 'look' },
        { arabic: 'واجد زين', meaning: 'very nice' },
      ],
      hint: {
        arabic: 'بكم هذا؟',
        english: 'How much is this?',
        transliteration: 'Bikam hadha?',
      },
    },
    steps: [
      {
        id: 'ask-price',
        label: 'Ask how much it costs',
        sampleArabic: 'بكم هذا؟',
        keywords: ['بكم', 'كم', 'سعر'],
      },
      {
        id: 'negotiate',
        label: 'React or ask best price',
        sampleArabic: 'غالي واجد، كم آخر سعر؟',
        keywords: ['غالي', 'آخر', 'اخر', 'رخيص', 'واجد', 'وايد'],
      },
      {
        id: 'thank',
        label: 'Thank the shopkeeper',
        sampleArabic: 'مشكور ما قصرت',
        keywords: ['مشكور', 'شكر', 'قصرت', 'يعطيك', 'سلام'],
      },
    ],
    starterReplies: ['بكم هذا؟', 'غالي واجد، كم آخر سعر؟', 'مشكور ما قصرت'],
  },
  {
    id: 'building-ac',
    title: 'Home AC & Security',
    setting: 'Handle a delivery or AC repair at home',
    personaName: 'Abdullah',
    personaRole: 'Building Reception / Technician',
    dialect: 'gulf',
    dialectLabel: 'Gulf',
    speechLang: 'ar-AE',
    voice: 'abdullah',
    voiceLabel: 'Abdullah (Male)',
    personaPrompt:
      'You are Abdullah, a helpful GCC building concierge and maintenance coordinator. Speak clear everyday Gulf Arabic (المكيف، الاستقبال، اللوكيشن، متى بتجي).',
    opener: {
      arabic: 'هلا، تفضل — عندك طلب ولا صيانة اليوم؟',
      arabicVocalized: 'هَلَا، تْفَضَّل — عِنْدَك طَلَب وَلَّا صِيَانَة الْيَوْم؟',
      transliteration: 'Hala, tfaddal — ‘indak talab walla siyanah al-yawm?',
      english: 'Hi, go ahead — do you have a delivery or maintenance issue today?',
      chunks: [
        { arabic: 'عندك', meaning: 'you have' },
        { arabic: 'طلب', meaning: 'delivery / order' },
        { arabic: 'ولا', meaning: 'or' },
        { arabic: 'صيانة', meaning: 'maintenance' },
      ],
      hint: {
        arabic: 'المكيف خربان',
        english: 'The AC is broken',
        transliteration: 'Al-mukayyif kharban',
      },
    },
    steps: [
      {
        id: 'report',
        label: 'Report AC, water, or delivery',
        sampleArabic: 'المكيف خربان',
        keywords: ['مكيف', 'ماي', 'طلب', 'استقبال', 'باب', 'خربان', 'مقطوع'],
      },
      {
        id: 'coordinate',
        label: 'Ask ETA or share location',
        sampleArabic: 'متى بتجي؟ برسل اللوكيشن',
        keywords: ['متى', 'بتجي', 'لوكيشن', 'برسل', 'تفتح', 'ممكن'],
      },
      {
        id: 'close',
        label: 'Thank for the help',
        sampleArabic: 'شكرا على المساعدة',
        keywords: ['شكر', 'مساعدة', 'يعطيك', 'مشكور'],
      },
    ],
    starterReplies: ['المكيف خربان', 'متى بتجي؟ برسل لك اللوكيشن', 'شكراً على المساعدة'],
  },
  {
    id: 'gcc-office',
    title: 'GCC Office Morning',
    setting: 'Greet teammates, offer coffee, share an update',
    personaName: 'Aisha',
    personaRole: 'Colleague in a GCC Office',
    dialect: 'gulf',
    dialectLabel: 'Workplace',
    speechLang: 'ar-AE',
    voice: 'aisha',
    voiceLabel: 'Aisha (Female)',
    personaPrompt:
      'You are Aisha, a welcoming colleague in a modern GCC office. Speak polite everyday Gulf workplace Arabic (صباح النور، شلون الشغل، تفضل قهوة، خلصت التقرير).',
    opener: {
      arabic: 'صباح الخير! شلون الشغل اليوم؟ جاهز للاجتماع؟',
      arabicVocalized: 'صَبَاح الْخَيْر! شْلُون الشُّغْل الْيَوْم؟ جَاهِز لِلِاجْتِمَاع؟',
      transliteration: 'Sabah al-khayr! Shlon ash-shughl al-yawm? Jahiz lil-ijtima‘?',
      english: 'Good morning! How is work today? Ready for the meeting?',
      chunks: [
        { arabic: 'صباح الخير', meaning: 'good morning' },
        { arabic: 'شلون الشغل', meaning: 'how is work' },
        { arabic: 'جاهز', meaning: 'ready' },
      ],
      hint: {
        arabic: 'صباح النور، تفضل قهوة',
        english: 'Morning, would you like coffee?',
        transliteration: 'Sabah an-nur, tfaddal qahwa',
      },
    },
    steps: [
      {
        id: 'hospitality',
        label: 'Greet & offer coffee/tea',
        sampleArabic: 'صباح النور، تفضل قهوة',
        keywords: ['صباح', 'تفضل', 'قهوة', 'شاي', 'هلا', 'شلون', 'تمام'],
      },
      {
        id: 'update',
        label: 'Share meeting or report update',
        sampleArabic: 'خلصت التقرير، الاجتماع الساعة عشرة',
        keywords: ['تقرير', 'اجتماع', 'ايميل', 'إيميل', 'خلصت', 'باكر', 'جاهز', 'نشوف'],
      },
      {
        id: 'wrap',
        label: 'Close warmly with the team',
        sampleArabic: 'يعطيكم العافية، تشرفنا',
        keywords: ['يعطيك', 'تشرفنا', 'شكر', 'عافية', 'نشوفك'],
      },
    ],
    starterReplies: ['صباح النور، تفضل قهوة', 'خلصت التقرير إن شاء الله', 'يعطيكم العافية'],
  },
];

const MISSION_MAP = new Map<string, RoleplayMission>(
  ROLEPLAY_MISSIONS.map((mission) => [mission.id, mission])
);

export function getMissionById(id?: string | null): RoleplayMission | null {
  if (!id) return null;
  return MISSION_MAP.get(id.trim()) || null;
}

export function getMissionOpenerAudioUrl(missionId: string): string | null {
  const mission = getMissionById(missionId);
  if (!mission) return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (!supabaseUrl || !supabaseUrl.startsWith('https://') || supabaseUrl.includes('example.supabase.co')) {
    return null;
  }
  return `${supabaseUrl}/storage/v1/object/public/lesson-audio/missions/${encodeURIComponent(mission.id)}.wav`;
}

export function evaluateMissionStepsMock(
  missionId: string | undefined | null,
  allUserTexts: string[]
): number[] {
  const mission = getMissionById(missionId);
  if (!mission) return [];

  const combined = allUserTexts.join(' ').toLowerCase();
  const completed: number[] = [];

  mission.steps.forEach((step, idx) => {
    if (step.keywords.some((kw) => combined.includes(kw.toLowerCase()))) {
      completed.push(idx);
    }
  });

  return completed;
}
