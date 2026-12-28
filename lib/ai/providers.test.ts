import {
  buildAudioUploadFile,
  buildAudioUploadFileFromBytes,
  detectAudioFormatFromBytes,
  MAX_AUDIO_BYTES,
  normalizeAudioMime,
  validateAudioBlob,
} from './audio';
import {
  AIProviderRateLimitError,
  buildWavFromPcm16,
  generateResponse,
  hasLiveAIProvider,
  normalizeArabicVoice,
  normalizeWavBuffer,
  resolveLLMProvider,
  resolveSTTProvider,
  sanitizeTextForTts,
  synthesizeArabicSpeech,
  transcribeAudio,
} from './providers';

describe('audio validation and upload helpers', () => {
  it('strips codec parameters and rejects unsupported formats and oversized blobs', () => {
    expect(normalizeAudioMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(validateAudioBlob(new Blob([], { type: 'audio/webm' })).status).toBe(400);
    expect(validateAudioBlob(new Blob(['ok'], { type: 'image/png' })).status).toBe(415);

    const huge = new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)], { type: 'audio/mp4' });
    expect(validateAudioBlob(huge).status).toBe(413);
  });

  it('maps Safari audio/mp4 and Chrome audio/webm blobs to matching filenames', () => {
    const safariFile = buildAudioUploadFile(new Blob(['abc'], { type: 'audio/mp4;codecs=mp4a.40.2' }));
    expect(safariFile.name).toBe('recording.mp4');
    expect(safariFile.type).toBe('audio/mp4');

    const chromeFile = buildAudioUploadFile(new Blob(['abc'], { type: 'audio/webm;codecs=opus' }));
    expect(chromeFile.name).toBe('recording.webm');
    expect(chromeFile.type).toBe('audio/webm');
  });

  it('sniffs container magic bytes so mislabeled blobs upload with the real extension', async () => {
    const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
    const oggBytes = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]);
    const wavBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);

    expect(detectAudioFormatFromBytes(mp4Bytes)).toEqual({ mime: 'audio/mp4', ext: 'mp4' });
    expect(detectAudioFormatFromBytes(webmBytes)).toEqual({ mime: 'audio/webm', ext: 'webm' });
    expect(detectAudioFormatFromBytes(oggBytes)).toEqual({ mime: 'audio/ogg', ext: 'ogg' });
    expect(detectAudioFormatFromBytes(wavBytes)).toEqual({ mime: 'audio/wav', ext: 'wav' });

    const mislabeledMp4 = new Blob([mp4Bytes], { type: 'audio/webm' });
    const uploaded = await buildAudioUploadFileFromBytes(mislabeledMp4);
    expect(uploaded.name).toBe('recording.mp4');
    expect(uploaded.type).toBe('audio/mp4');

    const unlabeledWebm = new Blob([webmBytes], { type: '' });
    const uploadedWebm = await buildAudioUploadFileFromBytes(unlabeledWebm);
    expect(uploadedWebm.name).toBe('recording.webm');
    expect(uploadedWebm.type).toBe('audio/webm');
  });
});

describe('AI providers router ($0 Gemini + Groq + mock)', () => {
  const envBackup = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...envBackup };
    delete process.env.NEXT_PUBLIC_AI_MODE;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_LLM_PROVIDER;
    delete process.env.AI_STT_PROVIDER;
  });

  afterEach(() => {
    process.env = envBackup;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('falls back cleanly to mock when no keys or mock mode is active', () => {
    expect(resolveLLMProvider()).toBe('mock');
    expect(resolveSTTProvider()).toBe('mock');
    expect(hasLiveAIProvider()).toBe(false);

    process.env.GEMINI_API_KEY = 'gem-key';
    process.env.GROQ_API_KEY = 'groq-key';
    expect(resolveLLMProvider()).toBe('gemini');
    expect(resolveSTTProvider()).toBe('groq');
    expect(hasLiveAIProvider()).toBe(true);

    process.env.NEXT_PUBLIC_AI_MODE = 'mock';
    expect(resolveLLMProvider()).toBe('mock');
    expect(resolveSTTProvider()).toBe('mock');
    expect(hasLiveAIProvider()).toBe(false);
  });

  it('calls Gemini REST generateContent with structured schema defaulting to fast gemini-flash-lite-latest', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    delete process.env.GEMINI_MODEL;

    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    arabic: 'أهلاً وسهلاً!',
                    translation: 'Welcome!',
                    teaching: [{ type: 'encourage', content: 'Great!' }],
                    nextPrompts: ['مرحبا'],
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const reply = await generateResponse(
      'You are an Arabic tutor.',
      [
        { role: 'user', content: 'مرحبا' },
        { role: 'assistant', content: 'أهلاً' },
        { role: 'user', content: 'كيف الحال؟' },
      ],
      0.6,
      250
    );

    expect(JSON.parse(reply).arabic).toBe('أهلاً وسهلاً!');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('gemini-flash-lite-latest:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-gemini-key');

    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.systemInstruction.parts[0].text).toContain('Arabic tutor');
    expect(sentBody.contents[1].role).toBe('model');
    expect(sentBody.generationConfig.maxOutputTokens).toBe(1200);
    expect(sentBody.generationConfig.responseSchema.type).toBe('OBJECT');
    expect(sentBody.generationConfig.responseSchema.properties.responseVocalized).toBeDefined();
    expect(sentBody.generationConfig.responseSchema.properties.transliteration).toBeDefined();
    expect(sentBody.generationConfig.responseSchema.properties.chunks).toBeDefined();
    expect(sentBody.generationConfig.responseSchema.properties.hint).toBeDefined();
  });

  it('fails over from Gemini TimeoutError to Groq fast LLM when Gemini stalls', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    delete process.env.GEMINI_MODEL;

    const timeoutErr = Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    });

    const mockFetch = jest
      .fn()
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(timeoutErr)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  arabic: 'هلا والله!',
                  translation: 'Hey there!',
                  teaching: [{ type: 'encourage', content: 'Nice Omani greeting!' }],
                  nextPrompts: ['الحمد لله تمام'],
                }),
              },
            },
          ],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const reply = await generateResponse('Tutor', [{ role: 'user', content: 'هلا والله' }]);
    expect(JSON.parse(reply).arabic).toBe('هلا والله!');
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect((mockFetch.mock.calls[2] as [string])[0]).toBe(
      'https://api.groq.com/openai/v1/chat/completions'
    );
  });

  it('automatically fails over when configured model is retired or returns 503', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.GEMINI_MODEL = 'gemini-4-hydrogen';

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          error: { message: 'High demand' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      arabic: 'حياك الله!',
                      translation: 'Welcome!',
                      teaching: [{ type: 'encourage', content: 'Great!' }],
                      nextPrompts: ['هلا'],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const reply = await generateResponse('Tutor', [{ role: 'user', content: 'مرحبا' }]);
    expect(JSON.parse(reply).arabic).toBe('حياك الله!');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(String((mockFetch.mock.calls[0] as [string, RequestInit])[1].body));
    expect(firstBody.generationConfig.maxOutputTokens).toBe(2048);
    expect(firstBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect((mockFetch.mock.calls[1] as [string])[0]).toContain('gemini-flash-lite-latest:generateContent');
    const fallbackBody = JSON.parse(String((mockFetch.mock.calls[1] as [string, RequestInit])[1].body));
    expect(fallbackBody.generationConfig.thinkingConfig).toBeUndefined();
  });

  it('throws AIProviderRateLimitError when all Gemini models return HTTP 429 and no Groq key exists', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'Quota exceeded' } }),
    }) as unknown as typeof fetch;

    await expect(
      generateResponse('Tutor', [{ role: 'user', content: 'مرحبا' }])
    ).rejects.toBeInstanceOf(AIProviderRateLimitError);
  });

  it('calls Groq Whisper transcription endpoint with whisper-large-v3-turbo and Arabic language', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: 'شلونك اليوم' }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const transcript = await transcribeAudio(new Blob(['audio-data'], { type: 'audio/mp4' }));
    expect(transcript).toBe('شلونك اليوم');

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-groq-key');
    const body = init.body as FormData;
    expect(body.get('model')).toBe('whisper-large-v3-turbo');
    expect(body.get('language')).toBe('ar');
    expect((body.get('file') as File).name).toBe('recording.mp4');
  });

  it('strips tatweel and dagger alif artifacts before TTS synthesis', () => {
    expect(sanitizeTextForTts('هَيْن الْـمَطْعَم؟  بَغَيْتْ هٰذَا')).toBe('هَيْن الْمَطْعَم؟ بَغَيْتْ هَذَا');
  });

  it('repairs streaming 0xFFFFFFFF RIFF and data chunk sizes on WAV headers (with LIST metadata)', () => {
    const header = Buffer.alloc(12);
    header.write('RIFF', 0);
    header.writeUInt32LE(0xffffffff, 4);
    header.write('WAVE', 8);

    const fmt = Buffer.alloc(24);
    fmt.write('fmt ', 0);
    fmt.writeUInt32LE(16, 4);
    fmt.writeUInt16LE(1, 8);
    fmt.writeUInt16LE(1, 10);
    fmt.writeUInt32LE(24000, 12);
    fmt.writeUInt32LE(48000, 16);
    fmt.writeUInt16LE(2, 20);
    fmt.writeUInt16LE(16, 22);

    const listPayload = Buffer.from('INFOISFT\x04\x00\x00\x00test', 'latin1');
    const list = Buffer.alloc(8 + listPayload.length);
    list.write('LIST', 0);
    list.writeUInt32LE(listPayload.length, 4);
    listPayload.copy(list, 8);

    const pcm = Buffer.alloc(400, 1);
    const dataHeader = Buffer.alloc(8);
    dataHeader.write('data', 0);
    dataHeader.writeUInt32LE(0xffffffff, 4);

    const broken = Buffer.concat([header, fmt, list, dataHeader, pcm]);
    const repaired = normalizeWavBuffer(broken);

    expect(repaired.readUInt32LE(4)).toBe(broken.length - 8);
    const dataOffset = 12 + 24 + list.length;
    expect(repaired.toString('ascii', dataOffset, dataOffset + 4)).toBe('data');
    expect(repaired.readUInt32LE(dataOffset + 4)).toBe(pcm.length);
  });

  it('validates multi-voice allow-list and forwards selected voice to Groq Orpheus and Gemini fallback', async () => {
    expect(normalizeArabicVoice('NOURA')).toBe('noura');
    expect(normalizeArabicVoice('arbitrary-voice')).toBe('fahad');

    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    const pcm = Buffer.from([1, 2, 3, 4]);

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => 'fallback',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/l16; rate=24000; channels=1',
                      data: pcm.toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    await synthesizeArabicSpeech('مَرْحَبًا', 'noura');
    const groqBody = JSON.parse(String((mockFetch.mock.calls[0] as [string, RequestInit])[1].body));
    expect(groqBody.voice).toBe('noura');
    const gemBody = JSON.parse(String((mockFetch.mock.calls[1] as [string, RequestInit])[1].body));
    expect(gemBody.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Aoede');
  });

  it('builds a valid RIFF WAV header from PCM16 audio and falls over from Groq Orpheus to Gemini TTS', async () => {
    const pcm = Buffer.from([1, 2, 3, 4]);
    const wav = buildWavFromPcm16(pcm);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(40)).toBe(4);

    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.GEMINI_API_KEY = 'test-gemini-key';

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => '{"error":{"message":"requires terms acceptance"}}',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/l16; rate=24000; channels=1',
                      data: pcm.toString('base64'),
                    },
                  },
                ],
              },
            },
          ],
        }),
      });
    global.fetch = mockFetch as unknown as typeof fetch;

    const synthesized = await synthesizeArabicSpeech('مَرْحَبًا');
    expect(synthesized.contentType).toBe('audio/wav');
    expect(synthesized.buffer.toString('ascii', 0, 4)).toBe('RIFF');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect((mockFetch.mock.calls[0] as [string])[0]).toBe('https://api.groq.com/openai/v1/audio/speech');
    expect((mockFetch.mock.calls[1] as [string])[0]).toContain('gemini-3.8-flash-lite-tts:generateContent');
  });
});
