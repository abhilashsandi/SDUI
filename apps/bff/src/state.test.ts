import { randomUUID } from 'node:crypto';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Screen } from '@sdui/schema';
import { afterEach, describe, expect, it } from 'vitest';
import { closeRedis, connectRedis, createRedisClient } from './adapters/redis/client.js';
import { redisKeys } from './adapters/redis/keys.js';
import { loadEnv } from './env.js';
import { createFlagProvider } from './flags/flag-provider.js';
import { createMockProvider } from './llm/mock-provider.js';
import type { LlmProvider } from './llm/provider.js';
import { createLogger } from './logger.js';
import { seed } from './seed.js';
import { createSharedState, type SharedState } from './state.js';
import { setup } from './test-app.fixtures.js';

const REDIS_URL = process.env.REDIS_TEST_URL;
const logger = createLogger('silent');
const content = (name: string) => fileURLToPath(new URL(`../content/${name}`, import.meta.url));
const opened: SharedState[] = [];

/** One counter for all replicas, to see which of them really asked the model. */
const mock = createMockProvider();
let modelCalls = 0;
const provider: LlmProvider = {
  id: mock.id,
  generate(input, signal) {
    modelCalls += 1;
    return mock.generate(input, signal);
  },
};

afterEach(async () => {
  await Promise.all(opened.splice(0).map((state) => state.close()));
});

/** An app wired to Redis as `server.ts` wires it: one per replica. */
async function replica(url: string, prefix: string, overrides: Record<string, string> = {}) {
  const env = loadEnv({
    NODE_ENV: 'test',
    STATE_STORE: 'redis',
    REDIS_URL: url,
    REDIS_PREFIX: prefix,
    RATE_LIMIT_MAX: '1000',
    FLAGS_CACHE_TTL_MS: '0',
    ...overrides,
  });
  const state = await createSharedState(env, logger);
  opened.push(state);
  return setup({
    kv: state.kv,
    rateLimiter: state.rateLimiter,
    flags: createFlagProvider(state.flagProvider, logger),
    llm: { provider, cache: state.cache, cacheTtlSec: 60, timeoutMs: 2500 },
  });
}

type Replica = Awaited<ReturnType<typeof replica>>;

async function home(app: Replica) {
  const response = await app.authorized('/v1/screens/home');
  expect(response.status).toBe(200);
  const screen = Screen.parse(await response.json());
  return { rev: screen.rev, greeting: screen.spec.elements.greeting?.props.text };
}

describe('Redis down (CAP-9)', () => {
  // Nothing listens on port 1.
  const down = () => replica('redis://127.0.0.1:1', 'sdui-test:down:', { RATE_LIMIT_MAX: '1' });

  it('serves screens with default flags and content, unlimited, without hanging', async () => {
    const app = await down();
    const started = performance.now();
    for (let i = 0; i < 3; i += 1) {
      expect(await home(app)).toEqual({ rev: 'home-2', greeting: 'Welcome back, Asha' });
    }
    // A refused command fails at once; the bound is loose so a busy machine cannot trip it.
    expect(performance.now() - started).toBeLessThan(3000);
    expect((await app.app.request('/readyz')).status).toBe(200);
  }, 15_000);

  it('still answers the generated screen, without a shared cache', async () => {
    const app = await down();
    const response = await app.authorized('/v1/screens/home/generated');
    expect(response.status).toBe(200);
    expect(Screen.parse(await response.json()).source).toBe('fallback');
  }, 15_000);
});

describe.skipIf(!REDIS_URL)('two replicas on one Redis (CAP-9)', () => {
  async function pair(overrides: Record<string, string> = {}) {
    const prefix = `sdui-test:${randomUUID()}:`;
    const keys = redisKeys(prefix);
    const redis = createRedisClient({ url: REDIS_URL ?? '', timeoutMs: 2000, logger });
    await connectRedis(redis, logger);
    await seed(redis, keys, content('screens.json'), content('flags.json'));
    const one = await replica(REDIS_URL ?? '', prefix, overrides);
    const two = await replica(REDIS_URL ?? '', prefix, overrides);
    const cleanUp = async () => {
      const left = await redis.keys(`${prefix}*`);
      if (left.length > 0) await redis.del(...left);
      await closeRedis(redis);
    };
    return { one, two, redis, keys, cleanUp };
  }

  it('shows a content change and a flag flip on both', async () => {
    const { one, two, redis, keys, cleanUp } = await pair();
    expect(await home(one)).toEqual(await home(two));

    await redis.set(keys.kv('home'), JSON.stringify({ copy: { greeting: 'Hello, {name}' } }));
    for (const app of [one, two]) expect((await home(app)).greeting).toBe('Hello, Asha');

    await redis.hset(keys.flags, 'home.variant', '{"default":"b"}');
    for (const app of [one, two]) expect((await home(app)).rev).toBe('home-2-b');
    await cleanUp();
  });

  it('applies one combined rate limit', async () => {
    const { one, two, cleanUp } = await pair({ RATE_LIMIT_MAX: '3' });
    const statuses = [];
    for (const app of [one, two, one, two, one]) {
      statuses.push((await app.authorized('/v1/screens/home')).status);
    }
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    await cleanUp();
  });

  it('shares the generated-screen cache', async () => {
    const { one, two, cleanUp, redis, keys } = await pair();
    const generated = (app: Replica) => app.authorized('/v1/screens/home/generated');
    modelCalls = 0;
    expect(Screen.parse(await (await generated(one)).json()).source).toBe('llm');
    // The write is not awaited by the request.
    await expect.poll(async () => (await redis.keys(keys.cache('*'))).length).toBe(1);
    expect(Screen.parse(await (await generated(two)).json()).source).toBe('llm');
    expect(modelCalls).toBe(1);
    await cleanUp();
  });
});

/** A TCP proxy to Redis that can stop passing data on, keeping its connections open: a paused container. */
async function pausableProxy(target: URL) {
  const sockets = new Set<Socket>();
  const server = createServer((client) => {
    const upstream = connect(Number(target.port || 6379), target.hostname);
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on('error', () => {});
    }
    client.pipe(upstream);
    upstream.pipe(client);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `redis://127.0.0.1:${port}`,
    pause: () => sockets.forEach((socket) => socket.pause()),
    resume: () => sockets.forEach((socket) => socket.resume()),
    close: () => {
      for (const socket of sockets) socket.destroy();
      server.close();
    },
  };
}

describe.skipIf(!REDIS_URL)('Redis hung (CAP-9)', () => {
  it('costs one command timeout, not one per command and request, and recovers', async () => {
    const proxy = await pausableProxy(new URL(REDIS_URL ?? ''));
    const prefix = `sdui-test:${randomUUID()}:`;
    const redis = createRedisClient({ url: REDIS_URL ?? '', timeoutMs: 2000, logger });
    try {
      await connectRedis(redis, logger);
      const app = await replica(proxy.url, prefix, { REDIS_TIMEOUT_MS: '250' });
      expect((await home(app)).rev).toBe('home-2');
      proxy.pause();
      const started = performance.now();
      for (let i = 0; i < 5; i += 1) {
        expect(await home(app)).toEqual({ rev: 'home-2', greeting: 'Welcome back, Asha' });
      }
      // Rate limit, flags and content each waiting 250 ms would take 3.75 s for five screens.
      expect(performance.now() - started).toBeLessThan(1500);

      proxy.resume();
      await redis.set(redisKeys(prefix).kv('home'), JSON.stringify({ copy: { greeting: 'Hi' } }));
      await expect.poll(async () => (await home(app)).greeting, { timeout: 5000 }).toBe('Hi');
    } finally {
      proxy.close();
      await redis.del(redisKeys(prefix).kv('home'));
      await closeRedis(redis);
    }
  }, 15_000);
});
