export const TOKEN_COOKIE = 'sdui_token';

export function readTokenCookie(cookies: string): string | undefined {
  const entry = cookies.split('; ').find((item) => item.startsWith(`${TOKEN_COOKIE}=`));
  return entry?.slice(TOKEN_COOKIE.length + 1) || undefined;
}

/** Reads `exp` without verifying: only the BFF can decide whether a token is genuine. */
export function isTokenFresh(token: string | undefined, now = Date.now()): boolean {
  const payload = token?.split('.')[1];
  if (!payload) return false;
  try {
    const claims: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    const exp = (claims as { exp?: unknown }).exp;
    return typeof exp === 'number' && exp * 1000 > now + 60_000;
  } catch {
    return false;
  }
}
