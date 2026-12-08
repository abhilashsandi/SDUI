import type { Logger } from 'pino';
import type { RateLimiter } from '../rate-limiter.js';
import type { Redis } from './client.js';
import { guarded } from './guard.js';
import type { RedisKeys } from './keys.js';
import { throttled } from './throttled.js';

/** Count and expiry in one step, so concurrent replicas cannot lose a count or leave a key behind. */
const CONSUME = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`;

type WithConsume = Redis & {
  sduiConsume(key: string, windowMs: number): Promise<[count: number, ttlMs: number]>;
};

export interface RedisRateLimiterOptions {
  max: number;
  windowSec: number;
  logger: Logger;
}

/** Fixed window, one limit across all replicas. Without Redis it lets requests through. */
export function createRedisRateLimiter(
  redis: Redis,
  keys: RedisKeys,
  { max, windowSec, logger }: RedisRateLimiterOptions,
): RateLimiter {
  redis.defineCommand('sduiConsume', { numberOfKeys: 1, lua: CONSUME });
  const client = redis as WithConsume;
  const run = guarded(redis);
  const report = throttled((err: unknown) =>
    logger.error({ err }, 'rate limiter unavailable, letting requests through'),
  );

  return {
    async consume(key) {
      try {
        const [count, ttlMs] = await run(() =>
          client.sduiConsume(keys.rateLimit(key), windowSec * 1000),
        );
        return { allowed: count <= max, retryAfterSec: Math.ceil(ttlMs / 1000) };
      } catch (err) {
        report(err);
        return { allowed: true, retryAfterSec: 0 };
      }
    },
  };
}
