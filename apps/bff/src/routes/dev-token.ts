import { Hono } from 'hono';
import { issueToken, TOKEN_TTL_SEC, type JwtConfig } from '../auth/jwt.js';

/** The one user the mock profile service knows. */
const DEV_USER = 'user-1';

export function devTokenRoutes(config: JwtConfig) {
  return new Hono().post('/', async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ token: await issueToken(config, DEV_USER), expiresInSec: TOKEN_TTL_SEC });
  });
}
