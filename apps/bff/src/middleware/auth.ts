import { createMiddleware } from 'hono/factory';
import { verifyToken, type JwtConfig } from '../auth/jwt.js';
import type { AppEnv } from '../variables.js';
import { bearerToken } from './rate-limit.js';

export const DEV_TOKEN_PATH = '/v1/dev/token';

export const auth = (config: JwtConfig) =>
  createMiddleware<AppEnv>(async (c, next) => {
    // The issuer is where tokens come from; it answers 404 when disabled.
    if (c.req.path === DEV_TOKEN_PATH) return next();
    const token = bearerToken(c);
    const identity = token ? await verifyToken(config, token) : undefined;
    if (!identity) {
      c.header('WWW-Authenticate', 'Bearer');
      return c.json({ error: 'unauthorized' }, 401);
    }
    c.set('userId', identity.userId);
    c.set('segment', identity.segment);
    return next();
  });
