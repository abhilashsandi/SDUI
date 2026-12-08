import type { Context } from 'hono';
import { verifyToken, type Identity, type JwtConfig } from '../auth/jwt.js';

export function bearerToken(c: Context): string | undefined {
  return /^Bearer ([^\s]+)$/i.exec(c.req.header('authorization') ?? '')?.[1];
}

const verified = new WeakMap<Context, Promise<Identity | undefined>>();

/**
 * Who the request's token is for. The rate limiter and auth both ask, and the signature is checked
 * once per request: the answer lives as long as its context and is never shared with another.
 */
export function identify(c: Context, jwt: JwtConfig): Promise<Identity | undefined> {
  let identity = verified.get(c);
  if (!identity) {
    const token = bearerToken(c);
    identity = token ? verifyToken(jwt, token) : Promise.resolve(undefined);
    verified.set(c, identity);
  }
  return identity;
}
