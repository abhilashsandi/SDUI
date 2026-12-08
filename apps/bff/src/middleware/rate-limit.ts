import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { RateLimiter } from '../adapters/rate-limiter.js';
import { verifyToken, type JwtConfig } from '../auth/jwt.js';

const PROBES = new Set(['/healthz', '/readyz']);

export function bearerToken(c: Context): string | undefined {
  return /^Bearer ([^\s]+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
}

/**
 * The user of a genuine token, so users behind one SSR server are limited separately. Anything
 * else counts against the client address: a made-up token must not get a fresh bucket.
 */
export async function rateLimitKey(c: Context, jwt: JwtConfig): Promise<string> {
  const token = bearerToken(c);
  const userId = token ? (await verifyToken(jwt, token))?.userId : undefined;
  if (userId) return `user:${userId}`;
  try {
    return `address:${getConnInfo(c).remote.address ?? 'unknown'}`;
  } catch {
    return 'address:unknown'; // No socket, as in `app.request()`.
  }
}

export const rateLimit = (limiter: RateLimiter, jwt: JwtConfig) =>
  createMiddleware(async (c, next) => {
    if (PROBES.has(c.req.path)) return next();
    const { allowed, retryAfterSec } = await limiter.consume(await rateLimitKey(c, jwt));
    if (allowed) return next();
    c.header('Retry-After', String(retryAfterSec));
    return c.json({ error: 'rate_limited' }, 429);
  });
