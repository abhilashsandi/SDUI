import type { KvStore } from '../kv-store.js';
import type { Redis } from './client.js';
import { guarded } from './guard.js';
import type { RedisKeys } from './keys.js';

/** Read on every call, so a change applies to the next request on every replica. */
export function createRedisKvStore(redis: Redis, keys: RedisKeys): KvStore {
  const run = guarded(redis);
  return {
    async get(key) {
      const json = await run(() => redis.get(keys.kv(key)));
      return json === null ? undefined : (JSON.parse(json) as unknown);
    },
  };
}
