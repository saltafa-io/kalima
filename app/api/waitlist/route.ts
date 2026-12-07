import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const EMAIL_PATTERN = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 80;

export async function POST(request: NextRequest) {
  let body: {
    email?: unknown;
    name?: unknown;
    source?: unknown;
    website?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  // Honeypot trap for automated bots: return silent success without inserting
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return NextResponse.json({
      success: true,
      alreadyRegistered: false,
      message: "Thanks for joining! We'll email you with updates.",
    });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length < 5 || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 }
    );
  }

  const rawName = typeof body.name === 'string' ? body.name.trim() : '';
  const name = rawName ? rawName.slice(0, MAX_NAME_LENGTH) : null;
  const source =
    typeof body.source === 'string' && body.source.trim()
      ? body.source.trim().slice(0, 64)
      : 'landing-beta';

  try {
    const supabase = await createClient();
    const { error } = await supabase.from('beta_waitlist').insert({
      email,
      name,
      source,
    });

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({
          success: true,
          alreadyRegistered: true,
          message: "You're already on the Kalima beta waitlist!",
        });
      }
      console.error('Waitlist insert error:', error.message);
      return NextResponse.json(
        { error: 'Could not save your signup right now. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        alreadyRegistered: false,
        message: "You're on the Kalima beta waitlist! We'll be in touch soon.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Waitlist route error:', err);
    return NextResponse.json(
      { error: 'Could not save your signup right now. Please try again.' },
      { status: 500 }
    );
  }
}
