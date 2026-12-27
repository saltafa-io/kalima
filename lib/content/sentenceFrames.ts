import type { ArabicChunk } from '@/types/agent';

export type BuilderDialect = 'gulf' | 'omani';

export interface FramePrefixVariant {
  arabic: string;
  vocalized: string;
  transliteration: string;
  english: string;
  chunk: ArabicChunk;
}

export interface FrameSlot {
  id: string;
  arabic: string;
  vocalized: string;
  transliteration: string;
  english: string;
  arabicOmani?: string;
  vocalizedOmani?: string;
  transliterationOmani?: string;
  chunkMeaning?: string;
}

export interface SentenceFrame {
  id: string;
  title: string;
  subtitle: string;
  linkedMissionId: string;
  voice: string;
  position: 'prefix' | 'suffix';
  endsWithQuestion?: boolean;
  hasDialectSwap: boolean;
  gulfLead: FramePrefixVariant;
  omaniLead: FramePrefixVariant;
  slots: FrameSlot[];
}

export interface BuiltFrameSentence {
  arabic: string;
  arabicVocalized: string;
  transliteration: string;
  english: string;
  chunks: ArabicChunk[];
  dialect: BuilderDialect;
  speechLang: string;
  voice: string;
  linkedMissionId: string;
}

export const SENTENCE_FRAMES: SentenceFrame[] = [
  {
    id: 'i-want',
    title: 'I want / I’d like',
    subtitle: 'Swap Gulf أبغي with Omani بغيت in one tap',
    linkedMissionId: 'muscat-cafe',
    voice: 'noura',
    position: 'prefix',
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'أبغي',
      vocalized: 'أَبْغِي',
      transliteration: 'Abghi',
      english: 'I want',
      chunk: { arabic: 'أبغي', meaning: 'I want (Gulf)' },
    },
    omaniLead: {
      arabic: 'بغيت',
      vocalized: 'بَغَيْتْ',
      transliteration: 'Baghayt',
      english: 'I would like',
      chunk: { arabic: 'بغيت', meaning: 'I’d like (Omani)' },
    },
    slots: [
      { id: 'karak', arabic: 'شاي كرك', vocalized: 'شَاي كَرَك', transliteration: 'shay karak', english: 'karak tea' },
      { id: 'coffee-no-sugar', arabic: 'قهوة بدون سكر', vocalized: 'قَهْوَة بِدُون سُكَّر', transliteration: 'qahwa bidun sukkar', english: 'coffee without sugar' },
      { id: 'water', arabic: 'ماي', vocalized: 'مَاي', transliteration: 'may', english: 'water' },
      { id: 'bill', arabic: 'الحساب لو سمحت', vocalized: 'الْحِسَاب لَوْ سَمَحْت', transliteration: 'al-hisab law samaht', english: 'the bill, please', chunkMeaning: 'the bill please' },
      { id: 'headache', arabic: 'دواء للصداع', vocalized: 'دَوَاء لِلصُّدَاع', transliteration: 'dawa lis-suda‘', english: 'medicine for a headache', chunkMeaning: 'headache medicine' },
    ],
  },
  {
    id: 'where-is',
    title: 'Where is…?',
    subtitle: 'Swap Gulf وين with Omani هين',
    linkedMissionId: 'muttrah-souq',
    voice: 'sultan',
    position: 'prefix',
    endsWithQuestion: true,
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'وين',
      vocalized: 'وَيْن',
      transliteration: 'Wayn',
      english: 'Where is',
      chunk: { arabic: 'وين', meaning: 'where (Gulf)' },
    },
    omaniLead: {
      arabic: 'هين',
      vocalized: 'هَيْن',
      transliteration: 'Hayn',
      english: 'Where is',
      chunk: { arabic: 'هين', meaning: 'where (Omani)' },
    },
    slots: [
      { id: 'restaurant', arabic: 'المطعم', vocalized: 'الْمَطْعَم', transliteration: 'al-mat‘am', english: 'the restaurant' },
      { id: 'exit', arabic: 'المخرج', vocalized: 'الْمَخْرَج', transliteration: 'al-makhraj', english: 'the exit' },
      { id: 'parking', arabic: 'المواقف', vocalized: 'الْمَوَاقِف', transliteration: 'al-mawaqif', english: 'the parking' },
      { id: 'reception', arabic: 'الاستقبال', vocalized: 'الِاسْتِقْبَال', transliteration: 'al-istiqbal', english: 'reception' },
      { id: 'gate', arabic: 'الباب', vocalized: 'الْبَاب', transliteration: 'al-bab', english: 'the door / gate' },
    ],
  },
  {
    id: 'can-we',
    title: 'Could you / Can we…?',
    subtitle: 'Polite requests at home, cafés, and work',
    linkedMissionId: 'building-ac',
    voice: 'abdullah',
    position: 'prefix',
    endsWithQuestion: true,
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'ممكن',
      vocalized: 'مُمْكِن',
      transliteration: 'Mumkin',
      english: 'Could we / Can you',
      chunk: { arabic: 'ممكن', meaning: 'is it possible / can' },
    },
    omaniLead: {
      arabic: 'ممكن',
      vocalized: 'مُمْكِن',
      transliteration: 'Mumkin',
      english: 'Could we / Can you',
      chunk: { arabic: 'ممكن', meaning: 'is it possible / can' },
    },
    slots: [
      { id: 'open-door', arabic: 'تفتح الباب', vocalized: 'تِفْتَح الْبَاب', transliteration: 'tiftah al-bab', english: 'open the gate' },
      { id: 'check-later', arabic: 'نشوفه بعدين', vocalized: 'نْشُوفُه بَعْدَيْن', transliteration: 'nshufuh ba‘dayn', english: 'review it later' },
      { id: 'send-pin', arabic: 'ترسل اللوكيشن', vocalized: 'تِرْسِل اللُّوكِيشِن', transliteration: 'tirsil al-lokayshan', english: 'send the location pin' },
      {
        id: 'start-now',
        arabic: 'نبدأ الحين',
        vocalized: 'نِبْدَأ الْحِين',
        transliteration: 'nibda al-hin',
        arabicOmani: 'نبدأ تو',
        vocalizedOmani: 'نِبْدَأ تَوّ',
        transliterationOmani: 'nibda taw',
        english: 'start right now',
      },
      { id: 'coffee', arabic: 'قهوة لو سمحت', vocalized: 'قَهْوَة لَوْ سَمَحْت', transliteration: 'qahwa law samaht', english: 'get a coffee, please' },
    ],
  },
  {
    id: 'directions',
    title: 'Taxi & Directions',
    subtitle: 'Guide Careem, Otaxi, or taxi drivers clearly',
    linkedMissionId: 'dubai-taxi',
    voice: 'fahad',
    position: 'prefix',
    hasDialectSwap: false,
    gulfLead: {
      arabic: 'لو سمحت،',
      vocalized: 'لَوْ سَمَحْت،',
      transliteration: 'Law samaht,',
      english: 'Please,',
      chunk: { arabic: 'لو سمحت', meaning: 'please' },
    },
    omaniLead: {
      arabic: 'لو سمحت،',
      vocalized: 'لَوْ سَمَحْت،',
      transliteration: 'Law samaht,',
      english: 'Please,',
      chunk: { arabic: 'لو سمحت', meaning: 'please' },
    },
    slots: [
      { id: 'straight', arabic: 'روح سيدة', vocalized: 'رُوح سِيدَة', transliteration: 'ruh sidah', english: 'go straight ahead' },
      { id: 'right', arabic: 'لف يمين', vocalized: 'لُفّ يَمِين', transliteration: 'luff yamin', english: 'turn right' },
      { id: 'left', arabic: 'لف يسار', vocalized: 'لُفّ يَسَار', transliteration: 'luff yasar', english: 'turn left' },
      { id: 'stop-here', arabic: 'وقف هنا', vocalized: 'وَقِّف هِنَا', transliteration: 'waqqif hina', english: 'stop right here' },
      { id: 'after-light', arabic: 'بعد الإشارة يمين', vocalized: 'بَعْد الإِشَارَة يَمِين', transliteration: 'ba‘d al-isharah yamin', english: 'turn right after the signal' },
    ],
  },
  {
    id: 'we-have',
    title: 'I have / We have',
    subtitle: 'Appointments, office meetings, and home issues',
    linkedMissionId: 'gcc-office',
    voice: 'aisha',
    position: 'prefix',
    hasDialectSwap: false,
    gulfLead: {
      arabic: 'عندنا',
      vocalized: 'عِنْدَنَا',
      transliteration: '‘Indana',
      english: 'We have',
      chunk: { arabic: 'عندنا', meaning: 'we have' },
    },
    omaniLead: {
      arabic: 'عندنا',
      vocalized: 'عِنْدَنَا',
      transliteration: '‘Indana',
      english: 'We have',
      chunk: { arabic: 'عندنا', meaning: 'we have' },
    },
    slots: [
      { id: 'meeting-ten', arabic: 'اجتماع الساعة عشرة', vocalized: 'اِجْتِمَاع السَّاعَة عَشَرَة', transliteration: 'ijtima‘ as-sa‘ah ‘asharah', english: 'a meeting at ten' },
      { id: 'appointment', arabic: 'موعد اليوم', vocalized: 'مَوْعِد الْيَوْم', transliteration: 'maw‘id al-yawm', english: 'an appointment today' },
      { id: 'report-ready', arabic: 'التقرير جاهز باكر', vocalized: 'التَّقْرِير جَاهِز بَاكِر', transliteration: 'at-taqrir jahiz bakir', english: 'the report ready tomorrow' },
      { id: 'ac-broken', arabic: 'المكيف خربان', vocalized: 'الْمُكَيِّف خَرْبَان', transliteration: 'al-mukayyif kharban', english: 'a broken AC' },
      { id: 'water-off', arabic: 'الماي مقطوع', vocalized: 'الْمَاي مَقْطُوع', transliteration: 'al-may maqtu‘', english: 'no water right now' },
    ],
  },
  {
    id: 'very-status',
    title: 'Very … (Reactions)',
    subtitle: 'Swap Gulf وايد with Omani واجد',
    linkedMissionId: 'muttrah-souq',
    voice: 'sultan',
    position: 'suffix',
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'وايد',
      vocalized: 'وَايِد',
      transliteration: 'wayid',
      english: 'very',
      chunk: { arabic: 'وايد', meaning: 'very (Gulf)' },
    },
    omaniLead: {
      arabic: 'واجد',
      vocalized: 'وَاجِد',
      transliteration: 'wajid',
      english: 'very',
      chunk: { arabic: 'واجد', meaning: 'very (Omani)' },
    },
    slots: [
      { id: 'good', arabic: 'زين', vocalized: 'زَيْن', transliteration: 'zayn', english: 'good' },
      { id: 'expensive', arabic: 'غالي', vocalized: 'غَالِي', transliteration: 'ghali', english: 'expensive' },
      { id: 'nice', arabic: 'حلو', vocalized: 'حِلْو', transliteration: 'hilw', english: 'nice / lovely' },
      { id: 'near', arabic: 'قريب', vocalized: 'قَرِيب', transliteration: 'qarib', english: 'close / nearby' },
      { id: 'busy', arabic: 'زحمة', vocalized: 'زَحْمَة', transliteration: 'zahmah', english: 'crowded / traffic' },
    ],
  },
  {
    id: 'time-plans',
    title: 'Time & Plans',
    subtitle: 'Ask when something starts or arrives',
    linkedMissionId: 'airport-customs',
    voice: 'abdullah',
    position: 'prefix',
    endsWithQuestion: true,
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'متى',
      vocalized: 'مَتَى',
      transliteration: 'Mata',
      english: 'When is',
      chunk: { arabic: 'متى', meaning: 'when' },
    },
    omaniLead: {
      arabic: 'متى',
      vocalized: 'مَتَى',
      transliteration: 'Mata',
      english: 'When is',
      chunk: { arabic: 'متى', meaning: 'when' },
    },
    slots: [
      { id: 'flight', arabic: 'الرحلة', vocalized: 'الرِّحْلَة', transliteration: 'ar-rihlah', english: 'the flight' },
      { id: 'meeting', arabic: 'الاجتماع', vocalized: 'الِاجْتِمَاع', transliteration: 'al-ijtima‘', english: 'the meeting' },
      { id: 'delivery', arabic: 'التوصيل', vocalized: 'التَّوْصِيل', transliteration: 'at-tawsil', english: 'the delivery' },
      {
        id: 'go-now',
        arabic: 'نطلع الحين',
        vocalized: 'نِطْلَع الْحِين',
        transliteration: 'nitla‘ al-hin',
        arabicOmani: 'نطلع تو',
        vocalizedOmani: 'نِطْلَع تَوّ',
        transliterationOmani: 'nitla‘ taw',
        english: 'are we heading out',
      },
      { id: 'close', arabic: 'يسكر المحل', vocalized: 'يْسَكِّر الْمَحَل', transliteration: 'ysakkir al-mahal', english: 'does the shop close' },
    ],
  },
  {
    id: 'feelings-health',
    title: 'Health & Pharmacy',
    subtitle: 'Tell a pharmacist or clinic what hurts',
    linkedMissionId: 'pharmacy-clinic',
    voice: 'lulwa',
    position: 'prefix',
    hasDialectSwap: false,
    gulfLead: {
      arabic: 'عندي',
      vocalized: 'عِنْدِي',
      transliteration: '‘Indi',
      english: 'I have',
      chunk: { arabic: 'عندي', meaning: 'I have' },
    },
    omaniLead: {
      arabic: 'عندي',
      vocalized: 'عِنْدِي',
      transliteration: '‘Indi',
      english: 'I have',
      chunk: { arabic: 'عندي', meaning: 'I have' },
    },
    slots: [
      { id: 'headache', arabic: 'صداع', vocalized: 'صُدَاع', transliteration: 'suda‘', english: 'a headache' },
      { id: 'fever', arabic: 'حرارة', vocalized: 'حَرَارَة', transliteration: 'hararah', english: 'a fever' },
      { id: 'cough', arabic: 'كحة', vocalized: 'كُحَّة', transliteration: 'kuhhah', english: 'a cough' },
      { id: 'cold', arabic: 'زكام', vocalized: 'زُكَام', transliteration: 'zukam', english: 'a cold' },
      { id: 'allergy', arabic: 'حساسية', vocalized: 'حَسَاسِيَة', transliteration: 'hasasiyyah', english: 'an allergy' },
    ],
  },
  {
    id: 'prices-bargain',
    title: 'Prices & Paying',
    subtitle: 'Quick shopping and delivery checks',
    linkedMissionId: 'muttrah-souq',
    voice: 'sultan',
    position: 'prefix',
    endsWithQuestion: true,
    hasDialectSwap: true,
    gulfLead: {
      arabic: 'بكم',
      vocalized: 'بْكَم',
      transliteration: 'Bikam',
      english: 'How much is',
      chunk: { arabic: 'بكم', meaning: 'how much' },
    },
    omaniLead: {
      arabic: 'بكم',
      vocalized: 'بْكَم',
      transliteration: 'Bikam',
      english: 'How much is',
      chunk: { arabic: 'بكم', meaning: 'how much' },
    },
    slots: [
      { id: 'this', arabic: 'هذا', vocalized: 'هٰذَا', transliteration: 'hadha', english: 'this one' },
      { id: 'delivery-fee', arabic: 'التوصيل', vocalized: 'التَّوْصِيل', transliteration: 'at-tawsil', english: 'the delivery' },
      { id: 'bill-total', arabic: 'الحساب كله', vocalized: 'الْحِسَاب كُلُّه', transliteration: 'al-hisab kulluh', english: 'the total bill' },
      { id: 'ticket', arabic: 'التذكرة', vocalized: 'التَّذْكِرَة', transliteration: 'at-tadhkirah', english: 'the ticket' },
      {
        id: 'last-price',
        arabic: 'آخر سعر وايد',
        vocalized: 'آخِر سِعْر وَايِد',
        transliteration: 'akhir si‘r wayid',
        arabicOmani: 'آخر سعر واجد',
        vocalizedOmani: 'آخِر سِعْر وَاجِد',
        transliterationOmani: 'akhir si‘r wajid',
        english: 'your best price',
      },
    ],
  },
  {
    id: 'office-followups',
    title: 'Office Follow-ups',
    subtitle: 'Share fast work updates with teammates',
    linkedMissionId: 'gcc-office',
    voice: 'aisha',
    position: 'prefix',
    hasDialectSwap: false,
    gulfLead: {
      arabic: 'خلصت',
      vocalized: 'خَلَّصْت',
      transliteration: 'Khallast',
      english: 'I finished',
      chunk: { arabic: 'خلصت', meaning: 'I finished' },
    },
    omaniLead: {
      arabic: 'خلصت',
      vocalized: 'خَلَّصْت',
      transliteration: 'Khallast',
      english: 'I finished',
      chunk: { arabic: 'خلصت', meaning: 'I finished' },
    },
    slots: [
      { id: 'report', arabic: 'التقرير', vocalized: 'التَّقْرِير', transliteration: 'at-taqrir', english: 'the report' },
      { id: 'email', arabic: 'الإيميل', vocalized: 'الإِيمِيل', transliteration: 'al-imil', english: 'the email' },
      { id: 'presentation', arabic: 'العرض', vocalized: 'الْعَرْض', transliteration: 'al-‘ard', english: 'the presentation' },
      { id: 'invoice', arabic: 'الفاتورة', vocalized: 'الْفَاتُورَة', transliteration: 'al-faturah', english: 'the invoice' },
      { id: 'call', arabic: 'المكالمة', vocalized: 'الْمُكَالَمَة', transliteration: 'al-mukalamah', english: 'the call' },
    ],
  },
];

export function buildFrameSentence(
  frame: SentenceFrame,
  slotIndex: number,
  dialect: BuilderDialect
): BuiltFrameSentence {
  const safeIdx = Math.max(0, Math.min(slotIndex, frame.slots.length - 1));
  const slot = frame.slots[safeIdx];
  const lead = dialect === 'omani' ? frame.omaniLead : frame.gulfLead;

  const slotArabic = dialect === 'omani' && slot.arabicOmani ? slot.arabicOmani : slot.arabic;
  const slotVocalized =
    dialect === 'omani' && slot.vocalizedOmani ? slot.vocalizedOmani : slot.vocalized;
  const slotTranslit =
    dialect === 'omani' && slot.transliterationOmani
      ? slot.transliterationOmani
      : slot.transliteration;

  const qMark = frame.endsWithQuestion ? '؟' : '';
  const enMark = frame.endsWithQuestion ? '?' : '';

  const arabic =
    frame.position === 'prefix'
      ? `${lead.arabic} ${slotArabic}${qMark}`
      : `${slotArabic} ${lead.arabic}`;
  const arabicVocalized =
    frame.position === 'prefix'
      ? `${lead.vocalized} ${slotVocalized}${qMark}`
      : `${slotVocalized} ${lead.vocalized}`;
  const transliteration =
    frame.position === 'prefix'
      ? `${lead.transliteration} ${slotTranslit}${enMark}`
      : `${slotTranslit.charAt(0).toUpperCase()}${slotTranslit.slice(1)} ${lead.transliteration}`;
  const english =
    frame.position === 'prefix'
      ? `${lead.english} ${slot.english}${enMark}`
      : `Very ${slot.english}`;

  const chunks: ArabicChunk[] =
    frame.position === 'prefix'
      ? [lead.chunk, { arabic: slotArabic, meaning: slot.chunkMeaning || slot.english }]
      : [{ arabic: slotArabic, meaning: slot.chunkMeaning || slot.english }, lead.chunk];

  return {
    arabic,
    arabicVocalized,
    transliteration,
    english,
    chunks,
    dialect,
    speechLang: dialect === 'omani' ? 'ar-OM' : 'ar-AE',
    voice: frame.voice,
    linkedMissionId: frame.linkedMissionId,
  };
}
