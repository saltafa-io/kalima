import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { completeLessonProgress } from '@/lib/services/progressService';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = (await request.json()) as {
      lessonId?: unknown;
      enrollmentId?: unknown;
      bestScore?: unknown;
      attempts?: unknown;
    };

    const lessonId = typeof body.lessonId === 'string' ? body.lessonId : '';
    const enrollmentId = typeof body.enrollmentId === 'string' ? body.enrollmentId : '';
    if (!lessonId || !enrollmentId) {
      return NextResponse.json({ error: 'Missing lessonId or enrollmentId' }, { status: 400 });
    }

    const bestScore = typeof body.bestScore === 'number' ? body.bestScore : null;
    const attempts = typeof body.attempts === 'number' ? body.attempts : 1;

    const result = await completeLessonProgress(supabase, user.id, {
      lessonId,
      enrollmentId,
      bestScore,
      attempts,
    });

    return NextResponse.json({
      success: true,
      message: 'Lesson marked as complete.',
      ...result,
    });
  } catch (error) {
    console.error('Error completing lesson:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    const status = errorMessage.includes('Enrollment not found') ? 404 : 500;
    return NextResponse.json(
      { error: 'Failed to complete lesson', details: errorMessage },
      { status }
    );
  }
}
