import { NextRequest, NextResponse } from 'next/server';
import {
  simulateTranscription,
  calculatePronunciationScore,
  generateFeedback,
  buildWordCorrections,
} from '@/lib/analysis/pronunciation';
import { buildDemoResponse } from '@/lib/ai/demoResponder';
import type { AgentResponse } from '@/types/agent';

function parseHistoryCount(rawHistory: FormDataEntryValue | null): number {
  if (typeof rawHistory !== 'string' || !rawHistory.trim()) return 0;
  try {
    const parsed = JSON.parse(rawHistory) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    const contentType = (request.headers.get('content-type') || '').toLowerCase();
    if (
      !contentType.includes('multipart/form-data') &&
      !contentType.includes('application/x-www-form-urlencoded')
    ) {
      return NextResponse.json(
        { error: 'Expected multipart/form-data or application/x-www-form-urlencoded request.' },
        { status: 400 }
      );
    }
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Invalid form data payload.' },
      { status: 400 }
    );
  }

  try {
    const inputVal = formData.get('input') ?? formData.get('transcript');
    const audioVal = formData.get('audio');
    const expectedTextVal = formData.get('expectedText');
    const historyCount = parseHistoryCount(formData.get('history'));

    const rawInput = typeof inputVal === 'string' ? inputVal.trim() : '';
    const expectedText =
      typeof expectedTextVal === 'string' && expectedTextVal.trim()
        ? expectedTextVal.trim()
        : rawInput || 'مرحباً، كيف حالك؟';
    const hasAudio = audioVal instanceof Blob && audioVal.size > 0;

    let pronunciationFeedback: AgentResponse['pronunciationFeedback'];
    let effectiveInput = rawInput;

    if (hasAudio) {
      const mock = simulateTranscription(expectedText);
      if (!effectiveInput) {
        effectiveInput = mock.transcribed;
      }
      const score = calculatePronunciationScore(mock.transcribed, expectedText);
      pronunciationFeedback = {
        score,
        corrections: buildWordCorrections(mock.transcribed, expectedText),
        tips: [generateFeedback(score)],
      };
    }

    const demoReply = buildDemoResponse(effectiveInput, historyCount);

    const payload: AgentResponse = {
      ...demoReply,
      pronunciationFeedback,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error('Demo API error:', err);
    return NextResponse.json({ error: 'Demo failed' }, { status: 500 });
  }
}
