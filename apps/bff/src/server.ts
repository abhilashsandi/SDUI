import { serve } from '@hono/node-server';
import { createFileKvStore } from './adapters/kv-store.js';
import { createMemoryRateLimiter } from './adapters/rate-limiter.js';
import { createApp } from './app.js';
import { createFileManifestRegistry } from './caps/registry.js';
import { loadEnv, type Env } from './env.js';
import { createFlagProvider } from './flags/flag-provider.js';
import { createJsonFileProvider } from './flags/json-file-provider.js';
import { createLogger } from './logger.js';
import { createUpstream } from './upstream.js';

function readEnv(): Env {
  try {
    return loadEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = readEnv();
const logger = createLogger(env.LOG_LEVEL);
const app = createApp({
  logger,
  kv: createFileKvStore(env.KV_FILE),
  flags: createFlagProvider(createJsonFileProvider(env.FLAGS_FILE), logger),
  caps: createFileManifestRegistry(env.CAPS_DIR, logger),
  resilience: {
    timeoutMs: env.SECTION_TIMEOUT_MS,
    failureThreshold: env.BREAKER_FAILURES,
    resetMs: env.BREAKER_RESET_MS,
  },
  devTools: env.DEV_TOOLS,
  rateLimiter: createMemoryRateLimiter({
    max: env.RATE_LIMIT_MAX,
    windowSec: env.RATE_LIMIT_WINDOW_SEC,
  }),
  upstream: createUpstream({
    offersUrl: env.OFFERS_URL,
    profileUrl: env.PROFILE_URL,
    timeoutMs: env.UPSTREAM_TIMEOUT_MS,
  }),
  jwt: { secret: env.JWT_SECRET, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE },
  corsOrigins: env.CORS_ORIGINS,
  devToken: env.ENABLE_DEV_TOKEN,
});

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  logger.info({ port: info.port }, 'bff listening');
});
