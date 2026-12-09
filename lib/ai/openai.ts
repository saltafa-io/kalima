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
  let translation = 'Excellent! Keep trying. How are you today?';
  let teachingType: 'encourage' | 'explain' | 'challenge' = 'encourage';
  let teachingPoint = 'Great effort practicing Arabic! Try responding with a full greeting.';
  let nextPrompts = ['أنا بخير، شكراً', 'كيف حالك؟', 'مرحباً'];

  if (!lastUserMessage) {
    arabic = 'هلا والله! قل شيئاً بالعربية لنبدأ المحادثة.';
    translation = 'Hello! Say something in Arabic to start the conversation.';
    teachingPoint = 'Start with a warm greeting like "مرحباً" (Marhaban) or Gulf "حياك الله" (Hayyak Allah).';
    nextPrompts = ['مرحباً', 'مو أخبارك؟', 'حياك الله'];
  } else if (lower.includes('مرحبا') || lower.includes('اهلا') || lower.includes('أهلا')) {
    arabic = 'أهلاً بك! يسعدني التحدث معك اليوم. ماذا تحب أن تتعلم؟';
    translation = 'Welcome! Happy to speak with you today. What would you like to learn?';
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
    translation = 'All good, praise God — and how are things with you today? The weather in Muscat is very nice.';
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
    translation = 'Would you like coffee or tea? We have a meeting at ten and will review the report with the team.';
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
    translation = 'Welcome! Well done — right away, your coffee or karak tea is ready now.';
    teachingType = 'encourage';
    teachingPoint = '"أبغي" (abghi) and "أبشر" (abshir — consider it done) are everyday Khaleeji essentials.';
    nextPrompts = ['بدون سكر، شكراً', 'كم الحساب؟'];
  } else if (lower.includes('شكرا') || lower.includes('شكراً')) {
    arabic = 'عفواً! على الرحب والسعة. هل ننتقل إلى الجملة التالية؟';
    translation = "You're welcome! Shall we move to the next phrase?";
    teachingPoint = '"عفواً" (Afwan) and "على الرحب والسعة" are polite ways to say "you\'re welcome".';
    nextPrompts = ['نعم، هيا بنا', 'أريد التكرار مرة أخرى'];
  } else if (assistantTurnCount >= 2) {
    arabic = `أحسنت في متابعة الحوار! قلت: "${lastUserMessage}". هل يمكنك استخدام هذه العبارة في جملة أطول؟`;
    translation = `Well done continuing the dialogue! You said: "${lastUserMessage}". Can you use this phrase in a longer sentence?`;
    teachingType = 'challenge';
    teachingPoint = `Follow-up challenge (turn ${assistantTurnCount + 1}): try adding a time or place to expand your sentence.`;
    nextPrompts = ['في الصباح', 'مع عائلتي', 'من فضلك'];
  } else if (assistantTurnCount === 1) {
    arabic = `جيد جداً! فهمت قولك: "${lastUserMessage}". كيف ترد لو سألك أحد: كيف حالك؟`;
    translation = `Very good! I understood: "${lastUserMessage}". How would you reply if someone asked: How are you?`;
    teachingType = 'explain';
    teachingPoint = 'Notice how Arabic replies mirror the greeting warmly before asking back.';
    nextPrompts = ['أنا بخير، والحمد لله', 'بخير، وأنت؟'];
  }

  return JSON.stringify({
    arabic,
    translation,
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
