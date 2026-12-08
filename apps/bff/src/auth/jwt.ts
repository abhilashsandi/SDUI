import { sign, verify } from 'hono/jwt';
import { z } from 'zod';
import { SafeId } from '../ids.js';

export const TOKEN_TTL_SEC = 3600;

export const Segment = z.enum(['new', 'returning']);
export type Segment = z.infer<typeof Segment>;

export interface Identity {
  userId: string;
  segment: Segment;
}

export interface JwtConfig {
  secret: string;
  issuer: string;
  audience: string;
}

/** The local mock issuer. A real identity provider replaces it. */
export function issueToken(
  config: JwtConfig,
  userId: string,
  now = Date.now(),
  segment?: Segment,
): Promise<string> {
  const iat = Math.floor(now / 1000);
  return sign(
    {
      sub: userId,
      ...(segment && { segment }),
      iss: config.issuer,
      aud: config.audience,
      iat,
      exp: iat + TOKEN_TTL_SEC,
    },
    config.secret,
    'HS256',
  );
}

/** Who the token is for, or undefined if it is not acceptable. */
export async function verifyToken(config: JwtConfig, token: string): Promise<Identity | undefined> {
  try {
    const payload = await verify(token, config.secret, {
      alg: 'HS256',
      iss: config.issuer,
      aud: config.audience,
    });
    // `verify` checks `exp` only when present; a token must expire.
    if (typeof payload.exp !== 'number') return undefined;
    const userId = SafeId.safeParse(payload.sub).data;
    // A missing or unknown segment is not a reason to refuse the user.
    const segment = Segment.catch('returning').parse(payload.segment);
    return userId === undefined ? undefined : { userId, segment };
  } catch {
    return undefined;
  }
}
