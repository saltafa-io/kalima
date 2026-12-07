-- Migration: Add profiles.dialect, fix get_user_activity_stats same-day streak crash,
-- harden function search_path + RLS policies, and add covering FK indexes.

-- 1. Add profiles.dialect and constrain profiles.level (keeping NULL for handle_new_user)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dialect text NOT NULL DEFAULT 'msa';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_dialect_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_dialect_check
      CHECK (dialect IN ('msa', 'egyptian', 'levantine', 'gulf'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_level_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_level_check
      CHECK (level IS NULL OR level IN ('beginner', 'intermediate', 'advanced'));
  END IF;
END $$;

-- 2. Harden handle_new_user() trigger with fixed search_path and explicit dialect default
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  BEGIN
    INSERT INTO public.profiles (id, name, email, level, dialect, goals)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email, 'Anonymous'),
      COALESCE(NEW.email, 'unknown@example.com'),
      NULL,
      'msa',
      ARRAY[]::TEXT[]
    );
    RETURN NEW;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.auth_errors (error_message, error_details)
    VALUES (
      SQLERRM,
      jsonb_build_object(
        'state', SQLSTATE,
        'user_id', NEW.id,
        'email', NEW.email,
        'raw_user_meta_data', NEW.raw_user_meta_data
      )
    );
    RAISE EXCEPTION 'Failed to create profile: %', SQLERRM;
  END;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 3. Fix get_user_activity_stats(): deduplicate completion dates, enforce auth.uid(), and set search_path
CREATE OR REPLACE FUNCTION public.get_user_activity_stats(p_user_id uuid)
RETURNS TABLE(current_streak integer, recent_lessons json)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  WITH completed AS (
    SELECT
      l.title,
      ulp.completed_at,
      DATE(ulp.completed_at AT TIME ZONE 'UTC') AS completion_date
    FROM public.user_lesson_progress ulp
    JOIN public.user_enrollments ue ON ulp.enrollment_id = ue.id
    JOIN public.lessons l ON ulp.lesson_id = l.id
    WHERE ue.user_id = p_user_id
      AND ue.user_id = (select auth.uid())
      AND ulp.status = 'completed'
      AND ulp.completed_at IS NOT NULL
  ),
  distinct_days AS (
    SELECT DISTINCT completion_date
    FROM completed
  ),
  numbered_days AS (
    SELECT
      completion_date,
      ROW_NUMBER() OVER (ORDER BY completion_date DESC) AS rn
    FROM distinct_days
  ),
  streak_calc AS (
    SELECT COUNT(*)::integer AS streak
    FROM numbered_days
    WHERE completion_date = CURRENT_DATE - ((rn - 1)::integer)
       OR (
         NOT EXISTS (SELECT 1 FROM distinct_days WHERE completion_date = CURRENT_DATE)
         AND completion_date = (CURRENT_DATE - 1) - ((rn - 1)::integer)
       )
  ),
  recent_lessons_data AS (
    SELECT title, completed_at
    FROM completed
    ORDER BY completed_at DESC
    LIMIT 3
  )
  SELECT
    COALESCE((SELECT streak FROM streak_calc), 0)::integer AS current_streak,
    COALESCE(
      (SELECT json_agg(json_build_object('title', rld.title, 'completed_at', rld.completed_at)) FROM recent_lessons_data rld),
      '[]'::json
    ) AS recent_lessons;
$function$;

-- 4. Harden get_user_dashboard_data() and get_next_lesson_for_enrollment()
CREATE OR REPLACE FUNCTION public.get_user_dashboard_data()
RETURNS TABLE(
  enrollment_id uuid,
  curriculum_id uuid,
  curriculum_name text,
  curriculum_description text,
  total_lessons bigint,
  completed_lessons bigint
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    ue.id AS enrollment_id,
    c.id AS curriculum_id,
    c.name AS curriculum_name,
    c.description AS curriculum_description,
    (SELECT COUNT(*) FROM public.lessons l WHERE l.curriculum_id = c.id) AS total_lessons,
    (SELECT COUNT(*) FROM public.user_lesson_progress ulp WHERE ulp.enrollment_id = ue.id AND ulp.status = 'completed') AS completed_lessons
  FROM public.user_enrollments ue
  JOIN public.curricula c ON ue.curriculum_id = c.id
  WHERE ue.user_id = (select auth.uid());
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_next_lesson_for_enrollment(enrollment_id_param uuid)
RETURNS TABLE(lesson_id uuid, lesson_order integer, lesson_title text, content text[])
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  RETURN QUERY
  WITH next_lesson AS (
    SELECT
      l.id,
      l."order",
      l.title
    FROM public.lessons l
    JOIN public.user_enrollments ue ON ue.curriculum_id = l.curriculum_id
    LEFT JOIN public.user_lesson_progress ulp
      ON ulp.lesson_id = l.id AND ulp.enrollment_id = ue.id
    WHERE ue.id = enrollment_id_param
      AND ue.user_id = (select auth.uid())
      AND (ulp.status IS NULL OR ulp.status <> 'completed')
    ORDER BY l."order"
    LIMIT 1
  )
  SELECT
    nl.id AS lesson_id,
    nl."order" AS lesson_order,
    nl.title AS lesson_title,
    COALESCE(
      ARRAY_AGG(li.content_arabic ORDER BY li."order") FILTER (WHERE li.id IS NOT NULL),
      ARRAY[]::text[]
    ) AS content
  FROM next_lesson nl
  LEFT JOIN public.lesson_items li ON li.lesson_id = nl.id
  GROUP BY nl.id, nl."order", nl.title;
END;
$function$;

-- 5. Tighten RLS policies and avoid per-row auth.uid() re-evaluation
DROP POLICY IF EXISTS "Allow all to insert auth errors" ON public.auth_errors;
DROP POLICY IF EXISTS "Allow all to view auth errors" ON public.auth_errors;

DROP POLICY IF EXISTS "Allow insert for new profiles" ON public.profiles;
CREATE POLICY "Allow insert for new profiles"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Allow users to manage their own enrollments" ON public.user_enrollments;
CREATE POLICY "Allow users to manage their own enrollments"
  ON public.user_enrollments FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Allow users to manage their own lesson progress" ON public.user_lesson_progress;
CREATE POLICY "Allow users to manage their own lesson progress"
  ON public.user_lesson_progress FOR ALL
  TO authenticated
  USING ((select auth.uid()) = (
    SELECT ue.user_id FROM public.user_enrollments ue WHERE ue.id = enrollment_id
  ))
  WITH CHECK ((select auth.uid()) = (
    SELECT ue.user_id FROM public.user_enrollments ue WHERE ue.id = enrollment_id
  ));

-- 6. Add covering indexes for foreign keys
CREATE INDEX IF NOT EXISTS idx_lesson_items_lesson_id ON public.lesson_items (lesson_id);
CREATE INDEX IF NOT EXISTS idx_lessons_curriculum_id ON public.lessons (curriculum_id);
CREATE INDEX IF NOT EXISTS idx_user_enrollments_curriculum_id ON public.user_enrollments (curriculum_id);
CREATE INDEX IF NOT EXISTS idx_user_lesson_progress_lesson_id ON public.user_lesson_progress (lesson_id);
