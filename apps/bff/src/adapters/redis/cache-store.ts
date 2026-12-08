import type { CacheStore } from '../cache-store.js';
import type { Redis } from './client.js';
import { guarded } from './guard.js';
import type { RedisKeys } from './keys.js';

/** Shared by all replicas. Redis expires the entries. */
export function createRedisCacheStore(redis: Redis, keys: RedisKeys): CacheStore {
  const run = guarded(redis);
  return {
    async get(key) {
      const json = await run(() => redis.get(keys.cache(key)));
      return json === null ? undefined : (JSON.parse(json) as unknown);
    },
    async set(key, value, ttlSec) {
      await run(() => redis.set(keys.cache(key), JSON.stringify(value), 'EX', ttlSec));
    },
  };
}
