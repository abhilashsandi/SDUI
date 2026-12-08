import { sign, verify } from 'hono/jwt';
import { SafeId } from '../ids.js';

export const TOKEN_TTL_SEC = 3600;

export interface JwtConfig {
  secret: string;
  issuer: string;
  audience: string;
}

/** The local mock issuer. A real identity provider replaces it. */
export function issueToken(config: JwtConfig, userId: string, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  return sign(
    {
      sub: userId,
      iss: config.issuer,
      aud: config.audience,
      iat,
      exp: iat + TOKEN_TTL_SEC,
    },
    config.secret,
    'HS256',
  );
}

/** The user id, or undefined if the token is not acceptable. */
export async function verifyToken(config: JwtConfig, token: string): Promise<string | undefined> {
  try {
    const payload = await verify(token, config.secret, {
      alg: 'HS256',
      iss: config.issuer,
      aud: config.audience,
    });
    // `verify` checks `exp` only when present; a token must expire.
    if (typeof payload.exp !== 'number') return undefined;
    return SafeId.safeParse(payload.sub).data;
  } catch {
    return undefined;
  }
}
