import { Hono } from 'hono';
import { issueToken, Segment, TOKEN_TTL_SEC, type JwtConfig } from '../auth/jwt.js';
import { SafeId } from '../ids.js';

/** The one user the mock profile service knows. */
const DEV_USER = 'user-1';

/** With `anyUser`, `?user=` and `?segment=` pick who the token is for, to try out rollouts. */
export function devTokenRoutes(config: JwtConfig, { anyUser }: { anyUser: boolean }) {
  return new Hono().post('/', async (c) => {
    const user = (anyUser ? SafeId.safeParse(c.req.query('user')).data : undefined) ?? DEV_USER;
    const segment = anyUser ? Segment.safeParse(c.req.query('segment')).data : undefined;
    c.header('Cache-Control', 'no-store');
    const token = await issueToken(config, user, Date.now(), segment);
    return c.json({ token, expiresInSec: TOKEN_TTL_SEC });
  });
}
