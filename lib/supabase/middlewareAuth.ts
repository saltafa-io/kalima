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

function readJwtExp(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const jsonText = decodeBase64UrlToUtf8(parts[1]);
  if (!jsonText) return null;
  try {
    const payload = JSON.parse(jsonText) as { exp?: unknown };
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

function extractExpirySeconds(rawValue: string): number | null {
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
    const parsed = JSON.parse(decoded) as unknown;
    if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
      return readJwtExp(parsed[0]);
    }
    if (parsed && typeof parsed === 'object') {
      const record = parsed as { expires_at?: unknown; access_token?: unknown };
      if (typeof record.expires_at === 'number' && Number.isFinite(record.expires_at)) {
        return record.expires_at;
      }
      if (typeof record.access_token === 'string') {
        return readJwtExp(record.access_token);
      }
    }
  } catch {
    return null;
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
