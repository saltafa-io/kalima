import { shouldRefreshAuthCookie } from './middlewareAuth';

function makeJwt(exp: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'user-1', exp })).toString('base64url');
  return `${header}.${payload}.sig`;
}

describe('shouldRefreshAuthCookie', () => {
  const now = 1_800_000_000;

  it('skips refresh when no Supabase auth cookies exist', () => {
    expect(shouldRefreshAuthCookie([], now)).toBe(false);
    expect(shouldRefreshAuthCookie([{ name: 'other', value: '1' }], now)).toBe(false);
  });

  it('skips refresh when raw JSON or base64 chunked cookie expires > 120s from now', () => {
    const raw = JSON.stringify({ access_token: makeJwt(now + 3600), expires_at: now + 3600 });
    expect(shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: raw }], now)).toBe(false);

    const encoded = 'base64-' + Buffer.from(raw, 'utf8').toString('base64url');
    const mid = Math.floor(encoded.length / 2);
    expect(
      shouldRefreshAuthCookie(
        [
          { name: 'sb-proj-auth-token.1', value: encoded.slice(mid) },
          { name: 'sb-proj-auth-token.0', value: encoded.slice(0, mid) },
        ],
        now
      )
    ).toBe(false);
  });

  it('reads JWT exp when expires_at is omitted', () => {
    const raw = JSON.stringify({ access_token: makeJwt(now + 600) });
    expect(shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: raw }], now)).toBe(false);

    const nearExpiry = JSON.stringify({ access_token: makeJwt(now + 60) });
    expect(shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: nearExpiry }], now)).toBe(
      true
    );
  });

  it('refreshes when cookie is expired, near expiry, or malformed', () => {
    const expired = JSON.stringify({ expires_at: now - 10 });
    expect(shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: expired }], now)).toBe(
      true
    );

    const soon = JSON.stringify({ expires_at: now + 120 });
    expect(shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: soon }], now)).toBe(true);

    expect(
      shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: 'base64-not-valid!!!' }], now)
    ).toBe(true);
    expect(
      shouldRefreshAuthCookie([{ name: 'sb-proj-auth-token', value: '{broken' }], now)
    ).toBe(true);
  });
});
