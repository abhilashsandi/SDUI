import type { Provider } from '@openfeature/server-sdk';
import type { Logger } from 'pino';
import { createMemoryCacheStore, type CacheStore } from './adapters/cache-store.js';
import { createFileKvStore, type KvStore } from './adapters/kv-store.js';
import { createMemoryRateLimiter, type RateLimiter } from './adapters/rate-limiter.js';
import { createRedisCacheStore } from './adapters/redis/cache-store.js';
import { closeRedis, connectRedis, createRedisClient } from './adapters/redis/client.js';
import { redisKeys } from './adapters/redis/keys.js';
import { createRedisKvStore } from './adapters/redis/kv-store.js';
import { createRedisRateLimiter } from './adapters/redis/rate-limiter.js';
import type { Env } from './env.js';
import { createJsonFileProvider } from './flags/json-file-provider.js';
import { createRedisFlagProvider } from './flags/redis-provider.js';

/** Everything replicas have to agree on (INV-8, INV-9). */
export interface SharedState {
  kv: KvStore;
  cache: CacheStore;
  rateLimiter: RateLimiter;
  flagProvider: Provider;
  close(): Promise<void>;
}

/** `STATE_STORE=memory` is for one process; `redis` makes replicas agree. */
export async function createSharedState(env: Env, logger: Logger): Promise<SharedState> {
  const limit = { max: env.RATE_LIMIT_MAX, windowSec: env.RATE_LIMIT_WINDOW_SEC };
  if (env.STATE_STORE === 'memory') {
    return {
      kv: createFileKvStore(env.KV_FILE),
      cache: createMemoryCacheStore(),
      rateLimiter: createMemoryRateLimiter(limit),
      flagProvider: createJsonFileProvider(env.FLAGS_FILE),
      close: async () => {},
    };
  }
  const redis = createRedisClient({
    url: env.REDIS_URL,
    timeoutMs: env.REDIS_TIMEOUT_MS,
    logger,
  });
  const keys = redisKeys(env.REDIS_PREFIX);
  await connectRedis(redis, logger);
  return {
    kv: createRedisKvStore(redis, keys),
    cache: createRedisCacheStore(redis, keys),
    rateLimiter: createRedisRateLimiter(redis, keys, { ...limit, logger }),
    flagProvider: createRedisFlagProvider(redis, keys, { cacheTtlMs: env.FLAGS_CACHE_TTL_MS }),
    close: () => closeRedis(redis),
  };
}
