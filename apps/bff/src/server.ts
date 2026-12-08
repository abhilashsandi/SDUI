import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { pino } from 'pino';
import { createApp } from './app.js';
import { createFileManifestRegistry } from './caps/registry.js';
import { loadEnv, type Env } from './env.js';
import { createFlagProvider } from './flags/flag-provider.js';
import { createGeminiProvider } from './llm/gemini-provider.js';
import { createMockProvider } from './llm/mock-provider.js';
import { createLifecycle } from './lifecycle.js';
import { createLogger } from './logger.js';
import { createSharedState } from './state.js';
import { startTelemetry } from './telemetry.js';
import { createPooledFetcher, createUpstream } from './upstream.js';

function readEnv(): Env {
  try {
    return loadEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = readEnv();
// Asynchronous, so a slow log collector cannot stall requests. Buffered lines are flushed on exit.
const logger = createLogger(env.LOG_LEVEL, pino.destination({ dest: 1, sync: false }));
const stopTelemetry = startTelemetry({
  host: env.HOST,
  metricsPort: env.METRICS_PORT,
  otlpEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT,
  logger,
});
if (env.LLM_PROVIDER === 'gemini' && !env.GOOGLE_GENERATIVE_AI_API_KEY) {
  logger.warn('GOOGLE_GENERATIVE_AI_API_KEY is not set; generated screens will fall back');
}
const provider =
  env.LLM_PROVIDER === 'gemini'
    ? createGeminiProvider({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY, model: env.LLM_MODEL })
    : createMockProvider(env.LLM_MOCK_MODE);
const state = await createSharedState(env, logger);
const pool = createPooledFetcher({ connections: env.UPSTREAM_CONNECTIONS });
const lifecycle = createLifecycle({
  drainMs: env.SHUTDOWN_DRAIN_MS,
  timeoutMs: env.SHUTDOWN_TIMEOUT_MS,
  logger,
});
const app = createApp({
  logger,
  isDraining: lifecycle.isDraining,
  kv: state.kv,
  flags: createFlagProvider(state.flagProvider, logger),
  caps: createFileManifestRegistry(env.CAPS_DIR, logger),
  resilience: {
    timeoutMs: env.SECTION_TIMEOUT_MS,
    failureThreshold: env.BREAKER_FAILURES,
    resetMs: env.BREAKER_RESET_MS,
  },
  devTools: env.DEV_TOOLS,
  rateLimiter: state.rateLimiter,
  upstream: createUpstream({
    offersUrl: env.OFFERS_URL,
    profileUrl: env.PROFILE_URL,
    timeoutMs: env.UPSTREAM_TIMEOUT_MS,
    fetcher: pool,
  }),
  jwt: {
    secret: env.JWT_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  },
  corsOrigins: env.CORS_ORIGINS,
  devToken: env.ENABLE_DEV_TOKEN,
  llm: {
    provider,
    cache: state.cache,
    cacheTtlSec: env.LLM_CACHE_TTL_SEC,
    timeoutMs: env.LLM_TIMEOUT_MS,
    backgroundTimeoutMs: env.LLM_BACKGROUND_FILL ? env.LLM_BACKGROUND_TIMEOUT_MS : undefined,
  },
});

// `serve` makes a plain HTTP/1.1 server unless told otherwise.
const server = serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  logger.info({ port: info.port, stateStore: env.STATE_STORE }, 'bff listening');
}) as Server;
server.keepAliveTimeout = env.KEEP_ALIVE_TIMEOUT_MS;
// Must exceed the keep-alive time, or a reused connection can be cut while its headers arrive.
server.headersTimeout = env.KEEP_ALIVE_TIMEOUT_MS + 1000;
lifecycle.watch(server);

async function release() {
  await Promise.allSettled([pool.close(), state.close(), stopTelemetry()]);
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void lifecycle.shutdown(server, release).then((code) => process.exit(code));
  });
}
