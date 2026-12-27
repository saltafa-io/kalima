-- Migration: Create user_listening_reviews table for cross-device spaced-review scheduling
-- of /listen quiz attempts (missed phrases, Arabic-hinted hits, and first-listen hits).
-- Enforces least-privilege grants (zero anon/PUBLIC exposure) and initplan-friendly RLS policies.

CREATE TABLE IF NOT EXISTS public.user_listening_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.lesson_items(id) ON DELETE CASCADE,
  misses integer NOT NULL DEFAULT 0 CHECK (misses >= 0),
  correct_streak integer NOT NULL DEFAULT 0 CHECK (correct_streak >= 0),
  last_result text NOT NULL CHECK (last_result IN ('missed', 'hint', 'first_listen')),
  next_review_at timestamptz NOT NULL DEFAULT now(),
  last_practiced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_user_listening_reviews_user_due
  ON public.user_listening_reviews (user_id, next_review_at);

CREATE INDEX IF NOT EXISTS idx_user_listening_reviews_item_id
  ON public.user_listening_reviews (item_id);

ALTER TABLE public.user_listening_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_listening_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_listening_reviews TO authenticated;

DROP POLICY IF EXISTS "Users can view own listening reviews" ON public.user_listening_reviews;
CREATE POLICY "Users can view own listening reviews"
  ON public.user_listening_reviews
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own listening reviews" ON public.user_listening_reviews;
CREATE POLICY "Users can insert own listening reviews"
  ON public.user_listening_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own listening reviews" ON public.user_listening_reviews;
CREATE POLICY "Users can update own listening reviews"
  ON public.user_listening_reviews
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own listening reviews" ON public.user_listening_reviews;
CREATE POLICY "Users can delete own listening reviews"
  ON public.user_listening_reviews
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);
