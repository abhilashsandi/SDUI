import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENT_TYPES } from '@sdui/schema';
import { createCapsManifest } from '@sdui/schema/caps';
import { Hono } from 'hono';
import { createMemoryCacheStore } from './adapters/cache-store.js';
import { createFileKvStore } from './adapters/kv-store.js';
import { createMemoryRateLimiter } from './adapters/rate-limiter.js';
import { createApp, type AppDeps } from './app.js';
import { issueToken, type JwtConfig } from './auth/jwt.js';
import { createFileManifestRegistry } from './caps/registry.js';
import { createFlagProvider } from './flags/flag-provider.js';
import { createJsonFileProvider } from './flags/json-file-provider.js';
import { createMockProvider } from './llm/mock-provider.js';
import { createLogger } from './logger.js';
import { createUpstream } from './upstream.js';

export const jwt: JwtConfig = {
  secret: 'test-secret-test-secret-test-secret',
  issuer: 'test-issuer',
  audience: 'test-audience',
};

/** What the current web build declares: every component in the catalog. */
export const FULL_CAPS = createCapsManifest(COMPONENT_TYPES).hash;
export const CAPS_DIR = fileURLToPath(new URL('../caps', import.meta.url));

type Service = 'offers' | 'profile';

const defaultOffers: unknown[] = [
  { id: 'offer-coffee', title: 'Free coffee', description: 'Fridays.' },
];

/** The app with a temporary KV file and an in-process stand-in for the Java services. */
export function setup(overrides: Partial<AppDeps> = {}) {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger('info', { write: (line) => lines.push(JSON.parse(line)) });

  const java = {
    calls: [] as { method: string; path: string; body: unknown }[],
    offers: defaultOffers,
    profile: { userId: 'user-1', displayName: 'Asha', tier: 'premium' },
    status: 200,
    /** Services that answer 503. */
    down: new Set<Service>(),
    delayMs: {} as Partial<Record<Service, number>>,
  };
  const services = new Hono();
  services.use('*', async (c, next) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    java.calls.push({ method: c.req.method, path: c.req.path, body });
    const service: Service = c.req.path.startsWith('/offers') ? 'offers' : 'profile';
    // The same fault injection as the mock services, plus switches for the tests.
    const delay = Number(c.req.query('lat') ?? java.delayMs[service] ?? 0);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (java.status !== 200 || java.down.has(service) || c.req.query('fail') === '1') {
      return c.json({ error: 'down' }, 503);
    }
    return next();
  });
  services.get('/offers', (c) => c.json({ items: java.offers }));
  services.get('/offers/:id', (c) => {
    const offer = java.offers.find((item) => (item as { id: string }).id === c.req.param('id'));
    return offer ? c.json(offer as object) : c.json({ error: 'not_found' }, 404);
  });
  services.post('/offers/:id/claim', (c) =>
    c.req.param('id') === 'offer-coffee'
      ? c.json({ offerId: 'offer-coffee', userId: 'user-1', status: 'claimed' })
      : c.json({ error: 'not_found' }, 404),
  );
  services.get('/profiles/:userId', (c) => c.json(java.profile));
  services.patch('/profiles/:userId', async (c) => {
    java.profile = { ...java.profile, ...(await c.req.json()) };
    return c.json(java.profile);
  });

  const kvFile = join(mkdtempSync(join(tmpdir(), 'sdui-kv-')), 'screens.json');
  const writeKv = (content: unknown) =>
    writeFileSync(kvFile, typeof content === 'string' ? content : JSON.stringify(content));
  writeKv({});
  const flagsFile = join(dirname(kvFile), 'flags.json');
  const writeFlags = (content: unknown) =>
    writeFileSync(flagsFile, typeof content === 'string' ? content : JSON.stringify(content));
  writeFlags({ 'home.variant': { default: 'a' }, 'llm.screens': { default: 'on' } });

  const app = createApp({
    logger,
    kv: createFileKvStore(kvFile),
    flags: createFlagProvider(createJsonFileProvider(flagsFile), logger),
    caps: createFileManifestRegistry(CAPS_DIR, logger),
    resilience: { timeoutMs: 500, failureThreshold: 3, resetMs: 100 },
    devTools: true,
    rateLimiter: createMemoryRateLimiter({ max: 1000, windowSec: 60 }),
    upstream: createUpstream({
      offersUrl: 'http://java.test',
      profileUrl: 'http://java.test',
      timeoutMs: 1000,
      fetcher: async (request) => services.fetch(request),
    }),
    jwt,
    corsOrigins: ['http://web.test'],
    devToken: true,
    llm: {
      provider: createMockProvider(),
      cache: createMemoryCacheStore(),
      cacheTtlSec: 60,
      timeoutMs: 2500,
    },
    ...overrides,
  });

  const authorized = async (path: string, init: RequestInit = {}) =>
    app.request(path, {
      ...init,
      headers: {
        authorization: `Bearer ${await issueToken(jwt, 'user-1')}`,
        'content-type': 'application/json',
        'x-sdui-caps': FULL_CAPS,
        ...init.headers,
      },
    });
  const post = (path: string, body: unknown) =>
    authorized(path, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  return { app, lines, java, writeKv, writeFlags, authorized, post };
}
