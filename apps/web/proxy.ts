import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { serverConfig } from './lib/config';
import { isTokenFresh, LAST_GOOD_MAX_AGE_SEC, TOKEN_COOKIE } from './lib/token';

const Issued = z.object({ token: z.string().min(1), expiresInSec: z.number().positive() });

/**
 * Gets a token from the BFF's mock issuer and keeps it in a cookie. The cookie is readable by
 * scripts, because the browser sends the token to the BFF itself.
 */
export async function proxy(request: NextRequest) {
  const renew = request.nextUrl.searchParams.has('renew');
  if (!renew && isTokenFresh(request.cookies.get(TOKEN_COOKIE)?.value)) return NextResponse.next();

  const issued = await issueToken();
  if (!issued) return NextResponse.next();

  // Set on the request too, so this very render can use it.
  request.cookies.set(TOKEN_COOKIE, issued.token);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(TOKEN_COOKIE, issued.token, {
    path: '/',
    sameSite: 'strict',
    secure: request.nextUrl.protocol === 'https:',
    // Outlives the token on purpose: with the BFF down, it still says whose saved screens to
    // show. A stale token is replaced here, and the BFF refuses it anyway.
    maxAge: Math.max(issued.expiresInSec, LAST_GOOD_MAX_AGE_SEC),
  });
  return response;
}

async function issueToken() {
  try {
    const response = await fetch(new URL('/v1/dev/token', serverConfig().bffUrl), {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(2000),
    });
    return response.ok ? Issued.parse(await response.json()) : undefined;
  } catch {
    return undefined; // The page still renders and says the screen is unavailable.
  }
}

export const config = { matcher: ['/', '/offers/:path*', '/profile', '/generated', '/session'] };
