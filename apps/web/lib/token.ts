export const TOKEN_COOKIE = 'sdui_token';

/** How long a saved screen may still be shown. The token cookie lives as long. */
export const LAST_GOOD_MAX_AGE_SEC = 24 * 60 * 60;

export function readTokenCookie(cookies: string): string | undefined {
  const entry = cookies.split('; ').find((item) => item.startsWith(`${TOKEN_COOKIE}=`));
  return entry?.slice(TOKEN_COOKIE.length + 1) || undefined;
}

/** The claims, unverified: only the BFF can decide whether a token is genuine. */
function readClaims(token: string | undefined): Record<string, unknown> | undefined {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  try {
    const claims: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    return typeof claims === 'object' && claims !== null
      ? (claims as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

export function isTokenFresh(token: string | undefined, now = Date.now()): boolean {
  const exp = readClaims(token)?.exp;
  return typeof exp === 'number' && exp * 1000 > now + 60_000;
}

/** The `sub` claim, unverified: it only separates one user's saved screens from another's. */
export function tokenSubject(token: string | undefined): string | undefined {
  const sub = readClaims(token)?.sub;
  return typeof sub === 'string' && sub ? sub : undefined;
}
