import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createJsonFileProvider } from '../flags/json-file-provider.js';
import { createRedisFlagProvider } from '../flags/redis-provider.js';
import { createLogger } from '../logger.js';
import { createMemoryCacheStore, type CacheStore } from './cache-store.js';
import { createFileKvStore, type KvStore } from './kv-store.js';
import { createMemoryRateLimiter, type RateLimiter } from './rate-limiter.js';
import { createRedisCacheStore } from './redis/cache-store.js';
import { closeRedis, connectRedis, createRedisClient, type Redis } from './redis/client.js';
import { redisKeys } from './redis/keys.js';
import { createRedisKvStore } from './redis/kv-store.js';
import { createRedisRateLimiter } from './redis/rate-limiter.js';

/* One contract for both kinds of adapter. The Redis half runs when REDIS_TEST_URL is set. */
const REDIS_URL = process.env.REDIS_TEST_URL;
const logger = createLogger('silent');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Adapters {
  kv(): { store: KvStore; put(key: string, value: unknown): Promise<void> };
  cache(): CacheStore;
  limiter(max: number, windowSec: number): RateLimiter;
  flags(): {
    provider: ReturnType<typeof createJsonFileProvider>;
    put(flags: Record<string, unknown>): Promise<void>;
  };
}

function contract(adapters: () => Adapters) {
  it('KvStore returns what was stored, the latest first, and undefined for a missing key', async () => {
    const { store, put } = adapters().kv();
    await put('home', { copy: { greeting: 'Hi' } });
    expect(await store.get('home')).toEqual({ copy: { greeting: 'Hi' } });
    await put('home', { copy: { greeting: 'Hello' } });
    expect(await store.get('home')).toEqual({ copy: { greeting: 'Hello' } });
    expect(await store.get('missing')).toBeUndefined();
    expect(await store.get('toString')).toBeUndefined();
  });

  it('CacheStore returns copies and expires them', async () => {
    const cache = adapters().cache();
    const value = { sections: [1, 2] };
    await cache.set('kept', value, 60);
    await cache.set('brief', value, 1);
    expect(await cache.get('kept')).toEqual(value);
    expect(await cache.get('kept')).not.toBe(value);
    expect(await cache.get('missing')).toBeUndefined();
    await wait(1100);
    expect(await cache.get('brief')).toBeUndefined();
    expect(await cache.get('kept')).toEqual(value);
  });

  it('RateLimiter counts each key apart, exactly, and resets after the window', async () => {
    const limiter = adapters().limiter(5, 1);
    const results = await Promise.all(Array.from({ length: 12 }, () => limiter.consume('a')));
    expect(results.filter((result) => result.allowed)).toHaveLength(5);
    expect(results.at(-1)).toEqual({ allowed: false, retryAfterSec: 1 });
    expect((await limiter.consume('b')).allowed).toBe(true);
    await wait(1100);
    expect((await limiter.consume('a')).allowed).toBe(true);
  });

  it('flag provider resolves a rollout and sees a change', async () => {
    const { provider, put } = adapters().flags();
    const resolve = () => provider.resolveStringEvaluation('f', 'a', { targetingKey: 'u1' }, logger);
    await put({ f: { default: 'a' } });
    expect((await resolve()).value).toBe('a');
    await put({ f: { default: 'a', rollout: { b: 100 } } });
    expect((await resolve()).value).toBe('b');
    await put({ f: { default: 'a', rollout: { b: 101 } } });
    await expect(resolve()).rejects.toThrow();
    await put({});
    await expect(resolve()).rejects.toThrow('no flag');
  });
}

describe('adapter contract: memory and files', () => {
  const file = (name: string) => join(mkdtempSync(join(tmpdir(), 'sdui-contract-')), name);

  contract(() => ({
    kv() {
      const path = file('kv.json');
      const content: Record<string, unknown> = {};
      return {
        store: createFileKvStore(path),
        async put(key, value) {
          content[key] = value;
          writeFileSync(path, JSON.stringify(content));
        },
      };
    },
    cache: () => createMemoryCacheStore(),
    limiter: (max, windowSec) => createMemoryRateLimiter({ max, windowSec }),
    flags() {
      const path = file('flags.json');
      return {
        provider: createJsonFileProvider(path),
        put: async (flags) => writeFileSync(path, JSON.stringify(flags)),
      };
    },
  }));
});

describe.skipIf(!REDIS_URL)('adapter contract: Redis', () => {
  let redis: Redis;
  const prefixes: string[] = [];
  const fresh = () => {
    const prefix = `sdui-test:${randomUUID()}:`;
    prefixes.push(prefix);
    return redisKeys(prefix);
  };

  beforeAll(async () => {
    redis = createRedisClient({ url: REDIS_URL ?? '', timeoutMs: 2000, logger });
    await connectRedis(redis, logger);
  });
  afterAll(async () => {
    for (const prefix of prefixes) {
      const left = await redis.keys(`${prefix}*`);
      if (left.length > 0) await redis.del(...left);
    }
    await closeRedis(redis);
  });

  contract(() => ({
    kv() {
      const keys = fresh();
      return {
        store: createRedisKvStore(redis, keys),
        async put(key, value) {
          await redis.set(keys.kv(key), JSON.stringify(value));
        },
      };
    },
    cache: () => createRedisCacheStore(redis, fresh()),
    limiter: (max, windowSec) =>
      createRedisRateLimiter(redis, fresh(), { max, windowSec, logger }),
    flags() {
      const keys = fresh();
      return {
        provider: createRedisFlagProvider(redis, keys, { cacheTtlMs: 0 }),
        async put(flags) {
          await redis.del(keys.flags);
          for (const [key, flag] of Object.entries(flags)) {
            await redis.hset(keys.flags, key, JSON.stringify(flag));
          }
        },
      };
    },
  }));
});
