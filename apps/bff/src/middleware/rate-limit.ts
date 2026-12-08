import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { RateLimiter } from '../adapters/rate-limiter.js';
import type { JwtConfig } from '../auth/jwt.js';
import { identify } from './identity.js';

const PROBES = new Set(['/healthz', '/readyz']);

/**
 * The user of a genuine token, so users behind one SSR server are limited separately. Anything
 * else counts against the client address: a made-up token must not get a fresh bucket.
 */
export async function rateLimitKey(c: Context, jwt: JwtConfig): Promise<string> {
  const userId = (await identify(c, jwt))?.userId;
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
