-- Migration: Create user_mission_progress table for persisting completed GCC roleplay missions.
-- Enforces least-privilege grants (zero anon/PUBLIC exposure) and initplan-friendly RLS policies.

CREATE TABLE IF NOT EXISTS public.user_mission_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id text NOT NULL CHECK (char_length(mission_id) BETWEEN 1 AND 64),
  completions integer NOT NULL DEFAULT 1 CHECK (completions >= 1),
  turns_used integer NOT NULL DEFAULT 1 CHECK (turns_used >= 1),
  first_completed_at timestamptz NOT NULL DEFAULT now(),
  last_completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, mission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_mission_progress_user_id
  ON public.user_mission_progress (user_id);

ALTER TABLE public.user_mission_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_mission_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_mission_progress TO authenticated;

DROP POLICY IF EXISTS "Users can view own mission progress" ON public.user_mission_progress;
CREATE POLICY "Users can view own mission progress"
  ON public.user_mission_progress
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own mission progress" ON public.user_mission_progress;
CREATE POLICY "Users can insert own mission progress"
  ON public.user_mission_progress
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own mission progress" ON public.user_mission_progress;
CREATE POLICY "Users can update own mission progress"
  ON public.user_mission_progress
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
