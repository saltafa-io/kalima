import OpenAI from 'openai';
import { buildAudioUploadFile } from './audio';

let openai: OpenAI | null = null;
const DEFAULT_CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || 'gpt-4.1-mini';
const DEFAULT_STT_MODEL = process.env.OPENAI_STT_MODEL || 'gpt-transcribe';
const DEFAULT_TTS_MODEL = process.env.OPENAI_TTS_MODEL || 'tts-1';

export function isMockAIMode(): boolean {
  return process.env.NEXT_PUBLIC_AI_MODE === 'mock';
}

function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  if (!openai) {
    openai = new OpenAI({
      apiKey,
      maxRetries: 2,
      timeout: 25_000,
    });
  }
  return openai;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildMockAgentResponse(conversationHistory: ChatMessage[]): string {
  const lastUserMessage = [...conversationHistory].reverse().find((m) => m.role === 'user')?.content?.trim() || '';
  const assistantTurnCount = conversationHistory.filter((m) => m.role === 'assistant').length;
  const lower = lastUserMessage.toLowerCase();

  let arabic = 'ممتاز! استمر في المحاولة. كيف حالك اليوم؟';
  let responseVocalized = 'مُمْتَاز! اِسْتَمِرّ فِي الْمُحَاوَلَة. كَيْفَ حَالَك الْيَوْم؟';
  let transliteration = 'Mumtaz! Istamirr fil-muhawalah. Kayf halak al-yawm?';
  let translation = 'Excellent! Keep trying. How are you today?';
  let chunks = [
    { arabic: 'ممتاز', meaning: 'excellent' },
    { arabic: 'كيف حالك', meaning: 'how are you' },
    { arabic: 'اليوم', meaning: 'today' },
  ];
  let hint = {
    arabic: 'أنا بخير، شكراً',
    english: "I'm fine, thanks",
    transliteration: 'Ana bi-khayr, shukran',
  };
  let teachingType: 'encourage' | 'explain' | 'challenge' = 'encourage';
  let teachingPoint = 'Great effort communicating! Focus on responding naturally — perfection comes with exposure.';
  let nextPrompts = ['أنا بخير، شكراً', 'كيف حالك؟', 'مرحباً'];

  if (!lastUserMessage) {
    arabic = 'هلا والله! قل شيئاً بالعربية لنبدأ المحادثة.';
    responseVocalized = 'هَلَا وَاللَّه! قُلْ شَيْئًا بِالْعَرَبِيَّة لِنَبْدَأ الْمُحَادَثَة.';
    transliteration = 'Hala wallah! Qul shay’an bil-‘arabiyyah li-nabda’ al-muhadathah.';
    translation = 'Hello! Say something in Arabic to start the conversation.';
    chunks = [
      { arabic: 'هلا والله', meaning: 'hey there' },
      { arabic: 'شيئاً', meaning: 'something' },
      { arabic: 'المحادثة', meaning: 'the chat' },
    ];
    hint = { arabic: 'مرحباً', english: 'hello', transliteration: 'Marhaban' };
    teachingPoint = 'Start with a warm greeting like "مرحباً" (Marhaban) or Gulf "حياك الله" (Hayyak Allah).';
    nextPrompts = ['مرحباً', 'مو أخبارك؟', 'حياك الله'];
  } else if (lower.includes('مرحبا') || lower.includes('اهلا') || lower.includes('أهلا')) {
    arabic = 'أهلاً بك! يسعدني التحدث معك اليوم. ماذا تحب أن تتعلم؟';
    responseVocalized = 'أَهْلًا بِك! يُسْعِدُنِي التَّحَدُّثُ مَعَكَ الْيَوْم. مَاذَا تُحِبُّ أَنْ تَتَعَلَّم؟';
    transliteration = 'Ahlan bik! Yus‘iduni at-tahadduth ma‘ak al-yawm. Madha tuhibb an tata‘allam?';
    translation = 'Welcome! Happy to speak with you today. What would you like to learn?';
    chunks = [
      { arabic: 'أهلاً بك', meaning: 'welcome' },
      { arabic: 'معك', meaning: 'with you' },
      { arabic: 'اليوم', meaning: 'today' },
      { arabic: 'تتعلم', meaning: 'you learn' },
    ];
    hint = { arabic: 'أبغي كرك', english: 'I want karak tea', transliteration: 'Abghi karak' };
    teachingPoint = '"أهلاً بك" (Ahlan bika/biki) is a warm reply to a greeting.';
    nextPrompts = ['أريد تعلم عبارات السفر', 'أبغي كرك'];
  } else if (
    lower.includes('مو أخبار') ||
    lower.includes('مو اخبار') ||
    lower.includes('واجد') ||
    lower.includes('بغيت') ||
    lower.includes('هين')
  ) {
    arabic = 'الحمد لله تمام، وأنت مو أخبارك اليوم؟ في مسقط الجو واجد زين.';
    responseVocalized = 'الْحَمْدُ لِلَّه تَمَام، وَأَنْت مُو أَخْبَارَك الْيَوْم؟ فِي مَسْقَط الْجَوّ وَاجِد زَيْن.';
    transliteration = 'Al-hamdulillah tamam, wa inta mo akhbarak al-yawm? Fi Muscat al-jaww wajid zayn.';
    translation = 'All good, praise God — and how are things with you today? The weather in Muscat is very nice.';
    chunks = [
      { arabic: 'تمام', meaning: 'all good' },
      { arabic: 'مو أخبارك', meaning: 'your news' },
      { arabic: 'الجو', meaning: 'weather' },
      { arabic: 'واجد زين', meaning: 'very nice' },
    ];
    hint = {
      arabic: 'الحمد لله واجد زين',
      english: 'Praise God, very good',
      transliteration: 'Al-hamdulillah wajid zayn',
    };
    teachingType = 'explain';
    teachingPoint = 'In Omani Arabic, "مو أخبارك؟" asks "How are things?" and "واجد" means "very / a lot".';
    nextPrompts = ['الحمد لله واجد زين', 'وين السوق؟'];
  } else if (
    lower.includes('اجتماع') ||
    lower.includes('مكتب') ||
    lower.includes('تقرير') ||
    lower.includes('ايميل') ||
    lower.includes('إيميل')
  ) {
    arabic = 'تفضل قهوة ولا شاي؟ عندنا اجتماع الساعة عشرة ونشوف التقرير مع الفريق.';
    responseVocalized = 'تْفَضَّل قَهْوَة وَلَّا شَاي؟ عِنْدَنَا اجْتِمَاع السَّاعَة عَشَرَة وَنْشُوف التَّقْرِير مَعَ الْفَرِيق.';
    transliteration = 'Tfaddal qahwa walla shay? ‘Indana ijtima‘ as-sa‘ah ‘asharah wa nshuf at-taqrir ma‘ al-fariq.';
    translation = 'Would you like coffee or tea? We have a meeting at ten and will review the report with the team.';
    chunks = [
      { arabic: 'تفضل', meaning: 'please have' },
      { arabic: 'ولا', meaning: 'or' },
      { arabic: 'عندنا', meaning: 'we have' },
      { arabic: 'نشوف', meaning: 'we check' },
    ];
    hint = {
      arabic: 'إن شاء الله باكر جاهز',
      english: 'Ready tomorrow hopefully',
      transliteration: 'In sha Allah bakir jahiz',
    };
    teachingType = 'explain';
    teachingPoint = 'In GCC offices, starting with hospitality ("تفضل قهوة") before discussing deadlines builds warm rapport.';
    nextPrompts = ['إن شاء الله باكر جاهز', 'يعطيكم العافية'];
  } else if (
    lower.includes('كرك') ||
    lower.includes('سيدة') ||
    lower.includes('سيده') ||
    lower.includes('حياك') ||
    lower.includes('أبغي') ||
    lower.includes('ابغي') ||
    lower.includes('يعطيك')
  ) {
    arabic = 'حياك الله! يعطيك العافية — أبشر، قهوتك أو شاي الكرك جاهز الحين.';
    responseVocalized = 'حَيَّاكَ اللَّه! يَعْطِيكَ الْعَافِيَة — أَبْشِر، قَهْوَتَك أَوْ شَاي الْكَرَك جَاهِز الْحِين.';
    transliteration = 'Hayyak Allah! Ya‘tik al-afiyah — abshir, qahwatak aw shay al-karak jahiz al-hin.';
    translation = 'Welcome! Well done — right away, your coffee or karak tea is ready now.';
    chunks = [
      { arabic: 'أبشر', meaning: 'right away' },
      { arabic: 'جاهز', meaning: 'ready' },
      { arabic: 'الحين', meaning: 'right now' },
    ];
    hint = {
      arabic: 'بدون سكر لو سمحت',
      english: 'No sugar, please',
      transliteration: 'Bidun sukkar law samaht',
    };
    teachingType = 'encourage';
    teachingPoint = '"أبغي" (abghi) and "أبشر" (abshir — consider it done) are everyday Khaleeji essentials.';
    nextPrompts = ['بدون سكر، شكراً', 'كم الحساب؟'];
  } else if (lower.includes('شكرا') || lower.includes('شكراً')) {
    arabic = 'عفواً! على الرحب والسعة. هل ننتقل إلى الجملة التالية؟';
    responseVocalized = 'عَفْوًا! عَلَى الرَّحْبِ وَالسَّعَة. هَلْ نَنْتَقِلُ إِلَى الْجُمْلَةِ التَّالِيَة؟';
    transliteration = 'Afwan! ‘Ala ar-rahb was-sa‘ah. Hal nantaqil ila al-jumlah at-taliyah?';
    translation = "You're welcome! Shall we move to the next phrase?";
    chunks = [
      { arabic: 'عفواً', meaning: "you're welcome" },
      { arabic: 'الجملة', meaning: 'the phrase' },
      { arabic: 'التالية', meaning: 'next' },
    ];
    hint = { arabic: 'يلا تمام', english: "Let's go, okay", transliteration: 'Yalla tamam' };
    teachingPoint = '"عفواً" (Afwan) and "على الرحب والسعة" are polite ways to say "you\'re welcome".';
    nextPrompts = ['نعم، هيا بنا', 'أريد التكرار مرة أخرى'];
  } else if (assistantTurnCount >= 2) {
    arabic = `أحسنت في متابعة الحوار! قلت: "${lastUserMessage}". هل يمكنك استخدام هذه العبارة في جملة أطول؟`;
    responseVocalized = `أَحْسَنْت فِي مُتَابَعَة الْحِوَار! قُلْت: "${lastUserMessage}". هَلْ يُمْكِنُك اِسْتِخْدَام هَذِه الْعِبَارَة فِي جُمْلَة أَطْوَل؟`;
    transliteration = `Ahsant fi mutaba‘at al-hiwar! Qult: "${lastUserMessage}". Hal yumkinuk istikhdam hadhihi al-‘ibarah fi jumlah atwal?`;
    translation = `Well done continuing the dialogue! You said: "${lastUserMessage}". Can you use this phrase in a longer sentence?`;
    chunks = [
      { arabic: 'أحسنت', meaning: 'well done' },
      { arabic: 'الحوار', meaning: 'dialogue' },
      { arabic: 'جملة أطول', meaning: 'longer sentence' },
    ];
    hint = { arabic: 'في الصباح', english: 'in the morning', transliteration: 'Fi as-sabah' };
    teachingType = 'challenge';
    teachingPoint = `Follow-up challenge (turn ${assistantTurnCount + 1}): try adding a time or place to expand your sentence.`;
    nextPrompts = ['في الصباح', 'مع عائلتي', 'من فضلك'];
  } else if (assistantTurnCount === 1) {
    arabic = `جيد جداً! فهمت قولك: "${lastUserMessage}". كيف ترد لو سألك أحد: كيف حالك؟`;
    responseVocalized = `جَيِّد جِدًّا! فَهِمْت قَوْلَك: "${lastUserMessage}". كَيْفَ تَرُدّ لَوْ سَأَلَك أَحَد: كَيْفَ حَالَك؟`;
    transliteration = `Jayyid jiddan! Fahimt qawlak: "${lastUserMessage}". Kayf tarudd law sa’alak ahad: kayf halak?`;
    translation = `Very good! I understood: "${lastUserMessage}". How would you reply if someone asked: How are you?`;
    chunks = [
      { arabic: 'فهمت', meaning: 'I understood' },
      { arabic: 'كيف ترد', meaning: 'how you reply' },
      { arabic: 'أحد', meaning: 'someone' },
    ];
    hint = {
      arabic: 'الحمد لله تمام',
      english: 'All good, praise God',
      transliteration: 'Al-hamdulillah tamam',
    };
    teachingType = 'explain';
    teachingPoint = 'Notice how Arabic replies mirror the greeting warmly before asking back.';
    nextPrompts = ['أنا بخير، والحمد لله', 'بخير، وأنت؟'];
  }

  return JSON.stringify({
    arabic,
    responseVocalized,
    transliteration,
    translation,
    chunks,
    hint,
    teaching: [{ type: teachingType, content: teachingPoint }],
    nextPrompts,
  });
}

export async function generateResponse(
  systemPrompt: string,
  conversationHistory: ChatMessage[],
  temperature: number = 0.7
): Promise<string> {
  if (isMockAIMode()) {
    return buildMockAgentResponse(conversationHistory);
  }

  try {
    const response = await getOpenAIClient().chat.completions.create({
      model: DEFAULT_CHAT_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        ...conversationHistory,
      ],
      temperature,
      response_format: { type: 'json_object' },
      max_tokens: 1000,
    });

    return response.choices[0].message.content || '{}';
  } catch (error) {
    console.error('OpenAI API error:', error);
    throw new Error(`Failed to generate response: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  try {
    const audioFile = buildAudioUploadFile(audioBlob);

    const transcription = await getOpenAIClient().audio.transcriptions.create({
      file: audioFile,
      model: DEFAULT_STT_MODEL,
      language: 'ar',
      response_format: 'json',
    });

    return transcription.text;
  } catch (error) {
    console.error('Transcription API error:', error);
    throw new Error(`Failed to transcribe audio: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function synthesizeSpeech(text: string): Promise<ArrayBuffer> {
  try {
    const response = await getOpenAIClient().audio.speech.create({
      model: DEFAULT_TTS_MODEL,
      voice: 'alloy',
      input: text,
      response_format: 'mp3',
    });

    return await response.arrayBuffer();
  } catch (error) {
    console.error('OpenAI TTS error:', error);
    throw new Error(
      `Failed to synthesize speech: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
