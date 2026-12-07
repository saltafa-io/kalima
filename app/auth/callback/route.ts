import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const { searchParams } = requestUrl;
  const hostHeader = request.headers.get('host');
  const origin = hostHeader ? `${requestUrl.protocol}//${hostHeader}` : requestUrl.origin;
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  // Guard against open redirects by allowing only relative app paths
  const rawNext = searchParams.get('next') ?? '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  if (oauthError || errorDescription) {
    const message = errorDescription || oauthError || 'Authentication was cancelled or denied.';
    return NextResponse.redirect(`${origin}/auth?error=${encodeURIComponent(message)}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }

    const message = error.message || 'Could not authenticate user';
    return NextResponse.redirect(`${origin}/auth?error=${encodeURIComponent(message)}`);
  }

  return NextResponse.redirect(
    `${origin}/auth?error=${encodeURIComponent('Could not authenticate user')}`
  );
}
