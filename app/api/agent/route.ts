import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ArabicAIAgent } from '@/lib/ai/agent';
import { MIN_REAL_AUDIO_BYTES, validateAudioBlob } from '@/lib/ai/audio';
import { AIProviderRateLimitError, hasLiveAIProvider, hasLiveSTT } from '@/lib/ai/providers';
import {
  buildExchangesFromPersistedTurns,
  clearLessonConversation,
  consumeDailyQuota,
  getRemainingDailyQuota,
  isUuid,
  loadLessonConversation,
  saveConversationTurn,
} from '@/lib/services/conversationService';
import { getMissionById } from '@/lib/content/missions';
import {
  buildDefaultProfile,
  getProfile,
  resolvePracticeDialect,
} from '@/lib/services/profileService';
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

    // 2. Parse and validate form input & uploaded audio before hitting quotas/AI
    const formData = await request.formData();
    const userInput = formData.get('input');
    const audioBlob = formData.get('audio');
    const enrollmentIdRaw = formData.get('enrollmentId');
    const lessonIdRaw = formData.get('lessonId');
    const itemIdRaw = formData.get('itemId');
    const missionIdRaw = formData.get('missionId');
    const missionCompletedRaw = formData.get('missionCompletedSteps');
    const expectedText = formData.get('expectedText');
    const rawHistory = formData.get('history');

    if (typeof userInput !== 'string') {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    let hasAudio = audioBlob instanceof Blob && audioBlob.size > 0;
    let effectiveAudioBlob: Blob | undefined =
      hasAudio && audioBlob instanceof Blob ? audioBlob : undefined;
    if (!userInput.trim() && !hasAudio) {
      return NextResponse.json(
        { error: 'Please provide text input or an audio recording.' },
        { status: 400 }
      );
    }

    if (effectiveAudioBlob) {
      const audioCheck = validateAudioBlob(effectiveAudioBlob);
      if (!audioCheck.ok) {
        return NextResponse.json(
          { error: audioCheck.error || 'Invalid audio recording.' },
          { status: audioCheck.status || 400 }
        );
      }
      if (hasLiveSTT() && effectiveAudioBlob.size < MIN_REAL_AUDIO_BYTES) {
        if (!userInput.trim()) {
          return NextResponse.json(
            {
              error:
                'Recording was too short or empty. Please speak for at least a second and try again.',
            },
            { status: 400 }
          );
        }
        // Drop unusable tiny blob when the learner already provided text/live transcript
        effectiveAudioBlob = undefined;
        hasAudio = false;
      }
    }

    const validLessonId =
      typeof lessonIdRaw === 'string' && isUuid(lessonIdRaw) ? lessonIdRaw.trim() : undefined;
    const validItemId =
      typeof itemIdRaw === 'string' && isUuid(itemIdRaw) ? itemIdRaw.trim() : undefined;
    const verifiedMission =
      typeof missionIdRaw === 'string' ? getMissionById(missionIdRaw) : null;
    let initialMissionCompletedSteps: number[] = [];
    if (verifiedMission && typeof missionCompletedRaw === 'string' && missionCompletedRaw.trim()) {
      try {
        const parsedSteps = JSON.parse(missionCompletedRaw) as unknown;
        if (Array.isArray(parsedSteps)) {
          initialMissionCompletedSteps = parsedSteps.filter(
            (n): n is number =>
              typeof n === 'number' &&
              Number.isInteger(n) &&
              n >= 0 &&
              n < verifiedMission.steps.length
          );
        }
      } catch {
        initialMissionCompletedSteps = [];
      }
    }
    const validEnrollmentId =
      typeof enrollmentIdRaw === 'string' && isUuid(enrollmentIdRaw)
        ? enrollmentIdRaw.trim()
        : undefined;
    const expectedTextStr =
      typeof expectedText === 'string' && expectedText ? expectedText : undefined;

    // 3. Enforce monotonic Postgres quota atomically when live AI providers are active
    const enforceQuota =
      hasLiveAIProvider() || process.env.AI_ENFORCE_QUOTA_IN_MOCK === 'true';
    let quotaStatus = undefined;

    if (enforceQuota) {
      const adminClient = createAdminClient();
      const quotaResult = await consumeDailyQuota(supabase, hasAudio, undefined, {
        adminClient,
        userId: user.id,
      });
      quotaStatus = { remaining: quotaResult.remaining, limit: quotaResult.limit };

      if (!quotaResult.allowed) {
        return NextResponse.json(
          {
            error: `Daily AI limit reached (${quotaResult.limit} turns/day during beta). Review saved lessons offline or come back tomorrow.`,
            quota: quotaStatus,
          },
          { status: 429 }
        );
      }
    }

    // 4. Load lesson metadata, verified item/enrollment ownership, and profile preferences
    let lessonTopic: string | undefined;
    let focusArea: string | undefined;
    let userProfile = buildDefaultProfile(user);

    const [lessonResult, itemResult, enrollmentResult, profileResult, persistedTurns] =
      await Promise.all([
        validLessonId
          ? supabase
              .from('lessons')
              .select('id, curriculum_id, title, objective')
              .eq('id', validLessonId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        validLessonId && validItemId
          ? supabase
              .from('lesson_items')
              .select('id, lesson_id, content_arabic, dialect')
              .eq('id', validItemId)
              .eq('lesson_id', validLessonId)
              .maybeSingle()
              .then(async (res) => {
                if (res.error && (res.error.code === '42703' || res.error.code === 'PGRST204')) {
                  return supabase
                    .from('lesson_items')
                    .select('id, lesson_id, content_arabic')
                    .eq('id', validItemId)
                    .eq('lesson_id', validLessonId)
                    .maybeSingle();
                }
                return res;
              })
          : Promise.resolve({ data: null, error: null }),
        validEnrollmentId
          ? supabase
              .from('user_enrollments')
              .select('id, curriculum_id')
              .eq('id', validEnrollmentId)
              .eq('user_id', user.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        getProfile(supabase, user).catch((err) => {
          console.warn('Could not load user profile preferences:', err);
          return null;
        }),
        validLessonId
          ? loadLessonConversation(supabase, user.id, validLessonId)
          : Promise.resolve([]),
      ]);

    const verifiedLesson = lessonResult.data;
    if (lessonResult.error) {
      console.warn(`Could not fetch lesson ${validLessonId}:`, lessonResult.error.message);
    } else if (verifiedLesson) {
      lessonTopic = verifiedLesson.title;
      focusArea = verifiedLesson.objective;
    }

    let curriculumDialectScope: string | null = null;
    if (verifiedLesson?.curriculum_id) {
      const curriculumScopeRes = await supabase
        .from('curricula')
        .select('dialect_scope')
        .eq('id', verifiedLesson.curriculum_id)
        .maybeSingle();
      if (!curriculumScopeRes.error && curriculumScopeRes.data) {
        curriculumDialectScope = (curriculumScopeRes.data as { dialect_scope?: string | null }).dialect_scope ?? null;
      }
    }

    const verifiedItemId = itemResult.data?.id ?? undefined;
    const verifiedItemDialect = (itemResult.data as { dialect?: string | null } | null)?.dialect ?? null;
    const verifiedExpectedText = itemResult.data?.content_arabic || expectedTextStr;

    const verifiedEnrollmentId =
      enrollmentResult.data &&
      (!verifiedLesson || enrollmentResult.data.curriculum_id === verifiedLesson.curriculum_id)
        ? enrollmentResult.data.id
        : undefined;

    if (profileResult?.profile) {
      userProfile = profileResult.profile;
    }

    const effectiveDialect = verifiedMission
      ? verifiedMission.dialect
      : resolvePracticeDialect({
          itemDialect: verifiedItemDialect,
          curriculumDialectScope,
          profileDialect: userProfile.dialect,
        });

    const previousExchanges = verifiedLesson && !verifiedMission
      ? buildExchangesFromPersistedTurns(persistedTurns, verifiedItemId ?? null, 5)
      : parseConversationHistory(rawHistory);

    // 5. Instantiate and run the agent
    const agentConfig: AgentConfig = {
      personality: {
        role: 'conversationPartner',
        teachingStyle: 'encouraging',
        traits: ['patient', 'clear'],
      },
      contextWindow: 5,
      temperature: 0.7,
      maxResponseTokens: 1000,
      responseTimeoutMs: 20000,
    };

    const initialContext: ConversationContext = {
      userLevel: userProfile.level,
      dialect: effectiveDialect,
      track: userProfile.track,
      gccCountry: userProfile.gccCountry,
      userGoals: userProfile.goals,
      enrollmentId: verifiedEnrollmentId,
      lessonId: verifiedMission ? undefined : verifiedLesson?.id,
      lessonTopic: verifiedMission ? verifiedMission.title : lessonTopic,
      focusArea: verifiedMission ? verifiedMission.setting : focusArea,
      missionId: verifiedMission?.id,
      missionPersona: verifiedMission?.personaPrompt,
      missionSteps: verifiedMission?.steps.map((s) => s.label),
      missionCompletedSteps: verifiedMission ? initialMissionCompletedSteps : undefined,
      previousExchanges,
    };

    const agent = new ArabicAIAgent(agentConfig, initialContext, supabase);
    const agentResponse = await agent.processUserInput(
      userInput,
      effectiveAudioBlob,
      verifiedExpectedText
    );

    if (agentResponse.error) {
      throw new Error(agentResponse.error);
    }

    if (quotaStatus) {
      agentResponse.quota = quotaStatus;
    }

    // 6. Persist verified DB lesson turns (roleplay missions stay stateless until completion)
    if (verifiedLesson?.id && !verifiedMission) {
      const storedUserText =
        userInput.trim() || agentResponse.transcribedText || '(Voice recording)';
      await saveConversationTurn(supabase, {
        userId: user.id,
        lessonId: verifiedLesson.id,
        enrollmentId: verifiedEnrollmentId,
        itemId: verifiedItemId ?? null,
        userText: storedUserText,
        hasAudio,
        agentResponse,
      });
    }

    return NextResponse.json(agentResponse);
  } catch (error) {
    if (error instanceof AIProviderRateLimitError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error('Error in agent API:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return NextResponse.json(
      { error: 'Failed to get response from agent', details: errorMessage },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const lessonId = request.nextUrl.searchParams.get('lessonId');
    if (!isUuid(lessonId)) {
      return NextResponse.json({ error: 'Valid lessonId is required.' }, { status: 400 });
    }

    await clearLessonConversation(supabase, user.id, lessonId);
    const quota = await getRemainingDailyQuota(supabase, user.id);
    return NextResponse.json({ success: true, quota });
  } catch (error) {
    console.error('Error clearing conversation:', error);
    return NextResponse.json({ error: 'Failed to clear conversation history' }, { status: 500 });
  }
}
