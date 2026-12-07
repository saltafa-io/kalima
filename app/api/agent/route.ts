import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ArabicAIAgent } from '@/lib/ai/agent';
import { buildDefaultProfile, getProfile } from '@/lib/services/profileService';
import {
  AgentConfig,
  AgentTurnSummary,
  ConversationContext,
  ConversationExchange,
} from '@/types/agent';

function parseConversationHistory(rawHistory: FormDataEntryValue | null): ConversationExchange[] {
  if (typeof rawHistory !== 'string' || !rawHistory.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawHistory) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .slice(-6)
      .filter(
        (item): item is AgentTurnSummary =>
          Boolean(item) &&
          typeof (item as AgentTurnSummary).userText === 'string' &&
          typeof (item as AgentTurnSummary).assistantText === 'string'
      )
      .map((item, idx) => ({
        userInput: {
          text: item.userText,
          timestamp: idx,
        },
        agentResponse: {
          text: item.assistantText,
          rawResponse: JSON.stringify({ arabic: item.assistantText }),
          timestamp: idx,
        },
      }));
  } catch {
    return [];
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // 1. Authenticate the user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    // 2. Get data from the client
    const formData = await request.formData();
    const userInput = formData.get('input');
    const audioBlob = formData.get('audio');
    const enrollmentId = formData.get('enrollmentId');
    const lessonId = formData.get('lessonId');
    const expectedText = formData.get('expectedText');
    const rawHistory = formData.get('history');

    if (typeof userInput !== 'string') {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    const hasAudio = audioBlob instanceof Blob && audioBlob.size > 0;
    if (!userInput.trim() && !hasAudio) {
      return NextResponse.json(
        { error: 'Please provide text input or an audio recording.' },
        { status: 400 }
      );
    }

    const enrollmentIdStr = typeof enrollmentId === 'string' && enrollmentId ? enrollmentId : undefined;
    const lessonIdStr = typeof lessonId === 'string' && lessonId ? lessonId : undefined;
    const expectedTextStr = typeof expectedText === 'string' && expectedText ? expectedText : undefined;

    // 3. Fetch lesson details and user profile preferences in parallel
    let lessonTopic: string | undefined;
    let focusArea: string | undefined;
    let userProfile = buildDefaultProfile(user);

    const [lessonResult, profileResult] = await Promise.all([
      lessonIdStr
        ? supabase.from('lessons').select('title, objective').eq('id', lessonIdStr).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      getProfile(supabase, user).catch((err) => {
        console.warn('Could not load user profile preferences:', err);
        return null;
      }),
    ]);

    if (lessonResult.error) {
      console.warn(`Could not fetch lesson ${lessonIdStr}:`, lessonResult.error.message);
    } else if (lessonResult.data) {
      lessonTopic = lessonResult.data.title;
      focusArea = lessonResult.data.objective;
    }

    if (profileResult?.profile) {
      userProfile = profileResult.profile;
    }

    // 4. Create the initial context for the agent
    const initialContext: ConversationContext = {
      userLevel: userProfile.level,
      dialect: userProfile.dialect,
      userGoals: userProfile.goals,
      enrollmentId: enrollmentIdStr,
      lessonId: lessonIdStr,
      lessonTopic,
      focusArea,
      previousExchanges: parseConversationHistory(rawHistory),
    };

    // 5. Instantiate and run the agent
    const agentConfig: AgentConfig = {
      personality: {
        role: 'conversationPartner',
        teachingStyle: 'encouraging',
        traits: ['patient', 'clear'],
      },
      contextWindow: 5,
      temperature: 0.7,
      maxResponseTokens: 250,
      responseTimeoutMs: 10000,
    };

    const agent = new ArabicAIAgent(agentConfig, initialContext, supabase);
    const agentResponse = await agent.processUserInput(
      userInput,
      hasAudio ? audioBlob : undefined,
      expectedTextStr
    );

    if (agentResponse.error) {
      throw new Error(agentResponse.error);
    }

    return NextResponse.json(agentResponse);
  } catch (error) {
    console.error('Error in agent API:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return NextResponse.json(
      { error: 'Failed to get response from agent', details: errorMessage },
      { status: 500 }
    );
  }
}
