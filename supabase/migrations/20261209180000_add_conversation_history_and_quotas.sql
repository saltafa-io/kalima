-- Migration: Add conversation_sessions, conversation_turns, daily_usage_quotas,
-- and monotonic consume_ai_quota RPC with strict RLS and least-privilege grants.

-- 1. Conversation sessions (one active resumable thread per user and lesson)
CREATE TABLE IF NOT EXISTS public.conversation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  enrollment_id uuid REFERENCES public.user_enrollments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversation_sessions_user_lesson_unique UNIQUE (user_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_conversation_sessions_enrollment_id
  ON public.conversation_sessions (enrollment_id);
CREATE INDEX IF NOT EXISTS idx_conversation_sessions_lesson_id
  ON public.conversation_sessions (lesson_id);

-- 2. Individual turns inside a session (optionally scoped per lesson item)
CREATE TABLE IF NOT EXISTS public.conversation_turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.conversation_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.lesson_items(id) ON DELETE SET NULL,
  user_text text NOT NULL,
  has_audio boolean NOT NULL DEFAULT false,
  agent_response jsonb NOT NULL,
  pronunciation_score double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversation_turns_score_range CHECK (
    pronunciation_score IS NULL OR (pronunciation_score >= 0 AND pronunciation_score <= 1)
  )
);

CREATE INDEX IF NOT EXISTS idx_conversation_turns_session_created
  ON public.conversation_turns (session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conversation_turns_user_id
  ON public.conversation_turns (user_id);
CREATE INDEX IF NOT EXISTS idx_conversation_turns_item_id
  ON public.conversation_turns (item_id);

-- 3. Daily AI usage quota tracking (read-only to clients; mutated only via consume_ai_quota)
CREATE TABLE IF NOT EXISTS public.daily_usage_quotas (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quota_date date NOT NULL DEFAULT (timezone('UTC', now()))::date,
  ai_turns integer NOT NULL DEFAULT 0 CHECK (ai_turns >= 0),
  stt_turns integer NOT NULL DEFAULT 0 CHECK (stt_turns >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, quota_date)
);

-- 4. Enable RLS on all new tables
ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_usage_quotas ENABLE ROW LEVEL SECURITY;

-- Policies for conversation_sessions
DROP POLICY IF EXISTS "Users can view their own conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Users can view their own conversation sessions"
  ON public.conversation_sessions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Users can create their own conversation sessions"
  ON public.conversation_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Users can update their own conversation sessions"
  ON public.conversation_sessions
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own conversation sessions" ON public.conversation_sessions;
CREATE POLICY "Users can delete their own conversation sessions"
  ON public.conversation_sessions
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Policies for conversation_turns (also verify parent session ownership)
DROP POLICY IF EXISTS "Users can view their own conversation turns" ON public.conversation_turns;
CREATE POLICY "Users can view their own conversation turns"
  ON public.conversation_turns
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can create their own conversation turns" ON public.conversation_turns;
CREATE POLICY "Users can create their own conversation turns"
  ON public.conversation_turns
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.conversation_sessions s
      WHERE s.id = session_id
        AND s.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can delete their own conversation turns" ON public.conversation_turns;
CREATE POLICY "Users can delete their own conversation turns"
  ON public.conversation_turns
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Policy for daily_usage_quotas (SELECT only; clients cannot insert/update/delete)
DROP POLICY IF EXISTS "Users can view their own daily usage quotas" ON public.daily_usage_quotas;
CREATE POLICY "Users can view their own daily usage quotas"
  ON public.daily_usage_quotas
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 5. Atomic monotonic quota increment RPC
CREATE OR REPLACE FUNCTION public.consume_ai_quota(
  p_has_audio boolean DEFAULT false,
  p_max_ai_turns integer DEFAULT 15,
  p_max_stt_turns integer DEFAULT 15
)
RETURNS TABLE(
  allowed boolean,
  remaining_ai integer,
  remaining_stt integer,
  daily_limit integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_today date := (timezone('UTC', now()))::date;
  v_ai_limit integer := LEAST(GREATEST(COALESCE(p_max_ai_turns, 15), 1), 100);
  v_stt_limit integer := LEAST(GREATEST(COALESCE(p_max_stt_turns, 15), 1), 100);
  v_ai_turns integer;
  v_stt_turns integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.daily_usage_quotas (user_id, quota_date, ai_turns, stt_turns, updated_at)
  VALUES (v_user_id, v_today, 1, CASE WHEN p_has_audio THEN 1 ELSE 0 END, now())
  ON CONFLICT (user_id, quota_date)
  DO UPDATE SET
    ai_turns = public.daily_usage_quotas.ai_turns + 1,
    stt_turns = public.daily_usage_quotas.stt_turns + CASE WHEN p_has_audio THEN 1 ELSE 0 END,
    updated_at = now()
  WHERE public.daily_usage_quotas.ai_turns < v_ai_limit
    AND (NOT p_has_audio OR public.daily_usage_quotas.stt_turns < v_stt_limit)
  RETURNING public.daily_usage_quotas.ai_turns, public.daily_usage_quotas.stt_turns
  INTO v_ai_turns, v_stt_turns;

  IF FOUND THEN
    RETURN QUERY SELECT
      true,
      GREATEST(0, v_ai_limit - v_ai_turns),
      GREATEST(0, v_stt_limit - v_stt_turns),
      v_ai_limit;
    RETURN;
  END IF;

  SELECT q.ai_turns, q.stt_turns
  INTO v_ai_turns, v_stt_turns
  FROM public.daily_usage_quotas q
  WHERE q.user_id = v_user_id
    AND q.quota_date = v_today;

  v_ai_turns := COALESCE(v_ai_turns, v_ai_limit);
  v_stt_turns := COALESCE(v_stt_turns, v_stt_limit);

  RETURN QUERY SELECT
    false,
    GREATEST(0, v_ai_limit - v_ai_turns),
    GREATEST(0, v_stt_limit - v_stt_turns),
    v_ai_limit;
END;
$function$;

-- 6. Explicit least-privilege grants
REVOKE ALL ON TABLE
  public.conversation_sessions,
  public.conversation_turns,
  public.daily_usage_quotas
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.conversation_sessions TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.conversation_turns TO authenticated;
GRANT SELECT ON TABLE public.daily_usage_quotas TO authenticated;

REVOKE ALL ON FUNCTION public.consume_ai_quota(boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(boolean, integer, integer) TO authenticated, service_role;
