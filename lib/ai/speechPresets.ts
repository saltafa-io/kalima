export interface ShowcaseSpeechPreset {
  id: string;
  tag: string;
  situation: string;
  dialectLabel: string;
  speechLang: string;
  arabic: string;
  arabicVocalized: string;
  transliteration: string;
  english: string;
  culturalNote: string;
}

export const LANDING_SHOWCASE_PRESETS: ShowcaseSpeechPreset[] = [
  {
    id: 'taxi',
    tag: 'Visitor · Taxi',
    situation: 'Guiding your Careem or taxi driver',
    dialectLabel: 'Gulf Shared',
    speechLang: 'ar-AE',
    arabic: 'سيدة، بعدين يمين ووقف هنا.',
    arabicVocalized: 'سِيدَة، بَعْدِين يَمِين وَوَقِّفْ هِنَا.',
    transliteration: 'Sayda, ba‘dayn yameen wa waqqif hina.',
    english: 'Straight ahead, then right and stop here.',
    culturalNote:
      '"Sayda" (straight) and "waqqif hina" (stop here) are the fastest words you will use daily across UAE, Qatar, Kuwait, Bahrain, and Oman.',
  },
  {
    id: 'omani',
    tag: 'Oman · Souq',
    situation: 'Warm Muscat greeting & friendly chat',
    dialectLabel: 'Omani',
    speechLang: 'ar-OM',
    arabic: 'هلا والله، مو أخبارك؟ واجد زين.',
    arabicVocalized: 'هَلَا وَاللَّه، مُو أَخْبَارَك؟ وَاجِدْ زَيْن.',
    transliteration: 'Hala wallah, mo akhbarak? Wajid zayn.',
    english: 'Hey there, how are things? Very good.',
    culturalNote:
      'Omani Arabic pairs distinctive calm warmth with words like "mo akhbarak" (how are things?) and "wajid" (very / a lot).',
  },
  {
    id: 'building',
    tag: 'Expat · Home',
    situation: 'Talking to reception or a delivery rider',
    dialectLabel: 'Gulf',
    speechLang: 'ar-AE',
    arabic: 'خليه عند الاستقبال، يعطيك العافية.',
    arabicVocalized: 'خَلِّيهْ عِنْد الاِسْتِقْبَال، يَعْطِيكْ الْعَافِيَة.',
    transliteration: 'Khallih ‘ind al-istiqbal, ya‘tik al-afiyah.',
    english: 'Leave it at reception, thank you for your help.',
    culturalNote:
      '"Ya‘tik al-afiyah" shows warm appreciation for concierge staff, drivers, and technicians.',
  },
  {
    id: 'office',
    tag: 'Office · Team',
    situation: 'Morning check-in with GCC colleagues',
    dialectLabel: 'Workplace',
    speechLang: 'ar-AE',
    arabic: 'صباح النور، تفضل قهوة قبل الاجتماع؟',
    arabicVocalized: 'صَبَاح النُّور، تَفَضَّلْ قَهْوَة قَبْل الاِجْتِمَاع؟',
    transliteration: 'Sabah an-nur, tfaḍḍal qahwa qabl al-ijtima‘?',
    english: 'Good morning, would you like coffee before the meeting?',
    culturalNote:
      'Gulf office culture values hospitality first — a quick Arabic greeting sets the tone before English slides start.',
  },
];

export const DEMO_SHOWCASE_PRESETS: ShowcaseSpeechPreset[] = [
  {
    id: 'greeting',
    tag: 'Greeting',
    situation: 'Warm everyday Gulf greeting',
    dialectLabel: 'Gulf Shared',
    speechLang: 'ar-AE',
    arabic: 'مرحباً، كيف حالك؟',
    arabicVocalized: 'مَرْحَبًا، كَيْفَ حَالُكَ؟',
    transliteration: 'Marhaban, kayfa haluk?',
    english: 'Hello, how are you?',
    culturalNote:
      'Widely understood everywhere across the GCC; locals appreciate a relaxed smile before asking about family or work.',
  },
  {
    id: 'omani-greeting',
    tag: 'Omani Greeting',
    situation: 'Friendly Muscat check-in',
    dialectLabel: 'Omani',
    speechLang: 'ar-OM',
    arabic: 'هلا والله، مو أخبارك؟',
    arabicVocalized: 'هَلَا وَاللَّه، مُو أَخْبَارَك؟',
    transliteration: 'Hala wallah, mo akhbarak?',
    english: 'Hey there, how are things with you?',
    culturalNote:
      'Signature Muscat & Omani warm opener — replying "Al-hamdulillah tamam" fits almost any situation.',
  },
  {
    id: 'coffee',
    tag: 'Ordering Coffee',
    situation: 'Café counter request',
    dialectLabel: 'Gulf',
    speechLang: 'ar-AE',
    arabic: 'أريد قهوة، من فضلك.',
    arabicVocalized: 'أُرِيدُ قَهْوَةً، مِنْ فَضْلِكَ.',
    transliteration: 'Uridu qahwa, min fadlik.',
    english: 'I would like coffee, please.',
    culturalNote:
      'In local cafés, swapping "Uridu" for "Abghi" (Khaleeji) or "Baghayt" (Omani) sounds immediately local.',
  },
  {
    id: 'gcc-office',
    tag: 'GCC Office',
    situation: 'Coordinating team meetings',
    dialectLabel: 'Workplace',
    speechLang: 'ar-AE',
    arabic: 'عندنا اجتماع الساعة عشرة.',
    arabicVocalized: 'عِنْدَنَا اجْتِمَاعٌ السَّاعَةَ عَشْرَة.',
    transliteration: 'Indana ijtima‘ as-sa‘ah ashara.',
    english: 'We have a meeting at ten.',
    culturalNote:
      'In Gulf workplaces, colleagues often offer tea or Arabic coffee ("tfaḍḍal qahwa") before jumping into the agenda.',
  },
  {
    id: 'directions',
    tag: 'Asking Directions',
    situation: 'Finding places on foot or by taxi',
    dialectLabel: 'Visitor',
    speechLang: 'ar-AE',
    arabic: 'أين أقرب مطعم؟',
    arabicVocalized: 'أَيْنَ أَقْرَبُ مَطْعَمٍ؟',
    transliteration: 'Ayna aqrab mat‘am?',
    english: 'Where is the nearest restaurant?',
    culturalNote:
      'With drivers and waiters across the Gulf, "Wayn..." (where) + landmarks works fast and naturally.',
  },
  {
    id: 'thanks',
    tag: 'Gratitude',
    situation: 'Warm thank you across the Gulf',
    dialectLabel: 'All GCC',
    speechLang: 'ar-AE',
    arabic: 'شكراً جزيلاً لك.',
    arabicVocalized: 'شُكْرًا جَزِيلًا لَكَ.',
    transliteration: 'Shukran jazilan lak.',
    english: 'Thank you very much.',
    culturalNote:
      'Pair with "Ya‘tik al-afiyah" (May God give you health) when thanking security guards, drivers, or coworkers.',
  },
];

const ALL_PRESETS_MAP = new Map<string, ShowcaseSpeechPreset>(
  [...LANDING_SHOWCASE_PRESETS, ...DEMO_SHOWCASE_PRESETS].map((preset) => [preset.id, preset])
);

export function getShowcaseSpeechPreset(id: string): ShowcaseSpeechPreset | null {
  return ALL_PRESETS_MAP.get(id) || null;
}

export function getPresetAudioUrl(id: string): string | null {
  const preset = ALL_PRESETS_MAP.get(id);
  if (!preset) return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (!supabaseUrl || !supabaseUrl.startsWith('https://') || supabaseUrl.includes('example.supabase.co')) {
    return null;
  }
  return `${supabaseUrl}/storage/v1/object/public/lesson-audio/presets/${encodeURIComponent(preset.id)}.wav`;
}
