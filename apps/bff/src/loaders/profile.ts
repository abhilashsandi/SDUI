import type { Logger } from 'pino';
import { z } from 'zod';
import type { Upstream } from '../upstream.js';

export const DISPLAY_NAME_MAX = 40;

export const ProfileResponse = z.object({
  userId: z.string().min(1),
  displayName: z.string().trim().min(1).max(200),
  tier: z.enum(['standard', 'premium']),
});

export type SafeProfile = z.infer<typeof ProfileResponse>;

/** Throws when the service cannot be used. An unknown user does not count against it. */
export async function fetchProfile(
  upstream: Upstream,
  userId: string,
  logger: Logger,
  signal: AbortSignal,
): Promise<SafeProfile | undefined> {
  const { data, response } = await upstream.profile.GET('/profiles/{userId}', {
    params: { path: { userId } },
    signal,
  });
  if (response.status === 404) {
    logger.warn('no profile for this user');
    return undefined;
  }
  if (!response.ok) throw new Error(`profile-service answered ${response.status}`);
  return ProfileResponse.parse(data);
}
