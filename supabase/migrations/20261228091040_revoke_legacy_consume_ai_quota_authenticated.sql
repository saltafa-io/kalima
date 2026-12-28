-- Revoke authenticated execute on legacy consume_ai_quota now that production
-- runs consume_ai_quota_for_user via SUPABASE_SERVICE_ROLE_KEY.
-- Clears Supabase security advisor lint 0029.
REVOKE ALL ON FUNCTION public.consume_ai_quota(boolean, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(boolean, integer, integer) TO service_role;
