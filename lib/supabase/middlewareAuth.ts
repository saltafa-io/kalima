export interface CookieEntry {
  name: string;
  value: string;
}

const AUTH_COOKIE_PATTERN = /^(sb-.*-auth-token)(?:\.(\d+))?$/;
const REFRESH_BUFFER_SECONDS = 120;

function decodeBase64UrlToUtf8(input: string): string | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function readJwtPayload(token: string): { sub?: unknown; exp?: unknown } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const jsonText = decodeBase64UrlToUtf8(parts[1]);
  if (!jsonText) return null;
  try {
    const payload = JSON.parse(jsonText) as unknown;
    return payload && typeof payload === 'object'
      ? (payload as { sub?: unknown; exp?: unknown })
      : null;
  } catch {
    return null;
  }
}

function decodeCookieJson(rawValue: string): unknown {
  let decoded = rawValue;
  if (decoded.startsWith('base64-')) {
    const fromBase64 = decodeBase64UrlToUtf8(decoded.slice('base64-'.length));
    if (!fromBase64) return null;
    decoded = fromBase64;
  } else if (decoded.startsWith('%')) {
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      return null;
    }
  }

  try {
    return JSON.parse(decoded) as unknown;
  } catch {
    return null;
  }
}

function extractExpirySeconds(rawValue: string): number | null {
  const parsed = decodeCookieJson(rawValue);
  if (!parsed) return null;

  if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
    const payload = readJwtPayload(parsed[0]);
    return payload && typeof payload.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null;
  }
  if (typeof parsed === 'object') {
    const record = parsed as { expires_at?: unknown; access_token?: unknown };
    if (typeof record.expires_at === 'number' && Number.isFinite(record.expires_at)) {
      return record.expires_at;
    }
    if (typeof record.access_token === 'string') {
      const payload = readJwtPayload(record.access_token);
      return payload && typeof payload.exp === 'number' && Number.isFinite(payload.exp)
        ? payload.exp
        : null;
    }
  }
  return null;
}

function extractSessionIdentity(
  rawValue: string
): { userId: string; expiresAtSec: number } | null {
  const parsed = decodeCookieJson(rawValue);
  if (!parsed) return null;

  let accessToken: string | null = null;
  let expiresAtSec: number | null = null;
  let fallbackUserId: string | null = null;

  if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
    accessToken = parsed[0];
  } else if (typeof parsed === 'object') {
    const record = parsed as {
      access_token?: unknown;
      expires_at?: unknown;
      user?: { id?: unknown };
    };
    if (typeof record.access_token === 'string') accessToken = record.access_token;
    if (typeof record.expires_at === 'number' && Number.isFinite(record.expires_at)) {
      expiresAtSec = record.expires_at;
    }
    if (record.user && typeof record.user.id === 'string' && record.user.id) {
      fallbackUserId = record.user.id;
    }
  }

  const jwt = accessToken ? readJwtPayload(accessToken) : null;
  const userId =
    jwt && typeof jwt.sub === 'string' && jwt.sub ? jwt.sub : fallbackUserId;
  const exp =
    expiresAtSec !== null
      ? expiresAtSec
      : jwt && typeof jwt.exp === 'number' && Number.isFinite(jwt.exp)
        ? jwt.exp
        : null;

  if (!userId || exp === null) return null;
  return { userId, expiresAtSec: exp };
}

function groupAuthCookies(
  cookies: CookieEntry[]
): Map<string, Array<{ index: number; value: string }>> {
  const groups = new Map<string, Array<{ index: number; value: string }>>();

  for (const cookie of cookies) {
    const match = cookie.name.match(AUTH_COOKIE_PATTERN);
    if (!match) continue;
    const baseName = match[1];
    const index = match[2] ? Number.parseInt(match[2], 10) : -1;
    const existing = groups.get(baseName) || [];
    existing.push({ index, value: cookie.value });
    groups.set(baseName, existing);
  }
  return groups;
}

/**
 * Parses `document.cookie` format into CookieEntry tuples for browser-side checks.
 */
export function parseCookieHeader(cookieHeader: string): CookieEntry[] {
  if (!cookieHeader) return [];
  const entries: CookieEntry[] = [];
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (name) entries.push({ name, value });
  }
  return entries;
}

/**
 * Returns the authenticated user ID only if a single valid, non-expired Supabase
 * session cookie is present. Used purely for instant client UI snapshot matching —
 * never as an authorization check.
 */
export function readActiveAuthUserId(
  cookies: CookieEntry[],
  nowSec: number = Math.floor(Date.now() / 1000)
): string | null {
  const groups = groupAuthCookies(cookies);
  if (groups.size === 0) return null;

  for (const chunks of groups.values()) {
    chunks.sort((a, b) => a.index - b.index);
    const combined = chunks.map((chunk) => chunk.value).join('');
    const identity = extractSessionIdentity(combined);
    if (identity && identity.expiresAtSec > nowSec) {
      return identity.userId;
    }
  }
  return null;
}

/**
 * Decides whether middleware needs to call supabase.auth.getUser() to refresh cookies.
 * - Returns false when no Supabase auth cookie exists (avoids wasted remote calls on cold launch).
 * - Returns false when the access token is still comfortably valid (> 120s left).
 * - Fails closed (returns true) on any malformed, missing-exp, expired, or near-expiry cookie.
 *
 * Protected Server Components and API routes still call supabase.auth.getUser() authoritatively.
 */
export function shouldRefreshAuthCookie(
  cookies: CookieEntry[],
  nowSec: number = Math.floor(Date.now() / 1000)
): boolean {
  const groups = groupAuthCookies(cookies);

  if (groups.size === 0) {
    return false;
  }

  for (const chunks of groups.values()) {
    chunks.sort((a, b) => a.index - b.index);
    const combined = chunks.map((chunk) => chunk.value).join('');
    const expiresAtSec = extractExpirySeconds(combined);
    if (expiresAtSec === null || expiresAtSec - nowSec <= REFRESH_BUFFER_SECONDS) {
      return true;
    }
  }

  return false;
}
