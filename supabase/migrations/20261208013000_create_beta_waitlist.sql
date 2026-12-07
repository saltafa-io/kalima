-- Migration: Create write-only beta_waitlist table for public landing page signups.

CREATE TABLE IF NOT EXISTS public.beta_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text,
  source text NOT NULL DEFAULT 'landing-beta',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT beta_waitlist_email_format CHECK (
    email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  )
);

ALTER TABLE public.beta_waitlist ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.beta_waitlist FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.beta_waitlist TO anon, authenticated;

DROP POLICY IF EXISTS "Allow public beta waitlist insert" ON public.beta_waitlist;
CREATE POLICY "Allow public beta waitlist insert"
  ON public.beta_waitlist
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    email IS NOT NULL
    AND char_length(email) BETWEEN 5 AND 254
    AND email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  );
