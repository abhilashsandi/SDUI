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

export async function loadProfile(
  upstream: Upstream,
  userId: string,
  logger: Logger,
): Promise<SafeProfile | undefined> {
  try {
    const { data, response } = await upstream.profile.GET('/profiles/{userId}', {
      params: { path: { userId } },
    });
    if (!response.ok) throw new Error(`profile-service answered ${response.status}`);
    return ProfileResponse.parse(data);
  } catch (err) {
    logger.error({ err }, 'could not load the profile');
    return undefined;
  }
}
