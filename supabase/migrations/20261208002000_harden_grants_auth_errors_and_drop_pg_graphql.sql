-- Migration: Drop unused pg_graphql extension, add explicit deny policy on auth_errors,
-- enforce least-privilege table/sequence/function/default grants, and lock down anon access.

-- 1. Drop unused pg_graphql extension (Supabase's set_graphql_placeholder trigger
-- automatically restores the disabled stub on graphql_public.graphql).
DROP EXTENSION IF EXISTS pg_graphql;

-- 2. Lock down public.auth_errors (internal trigger error log only) and clear 0008_rls_enabled_no_policy
REVOKE ALL ON TABLE public.auth_errors FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.auth_errors_id_seq FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Deny direct API access to auth_errors" ON public.auth_errors;
CREATE POLICY "Deny direct API access to auth_errors"
  ON public.auth_errors
  FOR ALL
  TO public
  USING (false)
  WITH CHECK (false);

-- 3. Tighten table grants on all app tables to match actual RLS & Next.js usage
REVOKE ALL ON TABLE
  public.curricula,
  public.lessons,
  public.lesson_items,
  public.profiles,
  public.user_enrollments,
  public.user_lesson_progress
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.curricula,
  public.lessons,
  public.lesson_items
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_enrollments,
  public.user_lesson_progress
TO authenticated;

-- 4. Revoke unauthenticated EXECUTE from public/anon on client RPCs
REVOKE ALL ON FUNCTION public.get_user_dashboard_data() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_user_activity_stats(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_next_lesson_for_enrollment(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_user_dashboard_data() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_activity_stats(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_next_lesson_for_enrollment(uuid) TO authenticated, service_role;

-- 5. Opt out of silent auto-exposure on future objects created by postgres in public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
