import { httpInstrumentationMiddleware } from '@hono/otel';
import { metrics, type Meter } from '@opentelemetry/api';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import type { Logger } from 'pino';
import type { KvStore } from './adapters/kv-store.js';
import type { RateLimiter } from './adapters/rate-limiter.js';
import type { JwtConfig } from './auth/jwt.js';
import type { ManifestRegistry } from './caps/registry.js';
import type { FlagProvider } from './flags/flag-provider.js';
import { createSectionSource, type SectionSourceOptions } from './llm/section-source.js';
import { createSectionLoaders } from './loaders/sections.js';
import { createGeneratedMetrics } from './metrics.js';
import { auth, DEV_TOKEN_PATH } from './middleware/auth.js';
import { caps } from './middleware/caps.js';
import { rateLimit } from './middleware/rate-limit.js';
import { requestLog } from './middleware/request-log.js';
import { actionRoutes } from './routes/actions.js';
import { devTokenRoutes } from './routes/dev-token.js';
import { generatedRoutes } from './routes/generated.js';
import { previewRoutes } from './routes/preview.js';
import { screenRoutes } from './routes/screens.js';
import type { ResilienceOptions } from './resilience/section.js';
import { createComposer } from './screens/compose.js';
import type { ChaosUpstream } from './upstream.js';
import type { AppEnv } from './variables.js';

export interface AppDeps {
  logger: Logger;
  kv: KvStore;
  rateLimiter: RateLimiter;
  flags: FlagProvider;
  caps: ManifestRegistry;
  upstream: ChaosUpstream;
  resilience: ResilienceOptions;
  /** Development only: admin preview, fault injection and tokens for any user. */
  devTools: boolean;
  jwt: JwtConfig;
  corsOrigins: string[];
  devToken: boolean;
  /** `timeoutMs` bounds a whole generated-screen request, model call included. */
  llm: SectionSourceOptions & { timeoutMs: number };
  /** True once shutdown has begun, so the load balancer stops sending requests here. */
  isDraining?: () => boolean;
  /** Defaults to the global meter. */
  meter?: Meter;
}

export function createApp(deps: AppDeps) {
  const { logger, upstream } = deps;
  const app = new Hono<AppEnv>();

  // The order is part of the contract: ID, telemetry, headers, CORS, limit, auth, caps, routes.
  app.use('*', requestId());
  app.use('*', requestLog(logger));
  app.use('*', httpInstrumentationMiddleware({ serviceName: 'bff' }));
  app.use('*', secureHeaders());
  app.use(
    '*',
    cors({
      origin: deps.corsOrigins,
      allowMethods: ['GET', 'POST'],
      allowHeaders: [
        'Authorization',
        'Content-Type',
        'X-Request-Id',
        'X-SDUI-Schema',
        'X-SDUI-Caps',
        'If-None-Match',
      ],
      exposeHeaders: ['X-Request-Id', 'Retry-After', 'ETag'],
      maxAge: 600,
    }),
  );
  app.use('*', rateLimit(deps.rateLimiter, deps.jwt));
  // Outside development the admin routes do not exist, whoever asks.
  if (!deps.devTools) app.use('/v1/admin/*', async (c) => c.json({ error: 'not_found' }, 404));
  app.use('/v1/*', auth(deps.jwt));
  app.use('/v1/screens/*', caps(deps.caps, logger));

  app.get('/healthz', (c) => c.json({ status: 'ok' }));
  // Only draining makes an instance unready. A Redis or backend outage must not: every replica
  // would fail at once, while content, flags and sections all have defaults.
  app.get('/readyz', (c) =>
    deps.isDraining?.() ? c.json({ status: 'draining' }, 503) : c.json({ status: 'ready' }),
  );

  // Built once: the circuit breakers live as long as the instance.
  const compose = createComposer(deps.kv, createSectionLoaders(deps.resilience, logger));
  const { flags, devTools } = deps;
  const screens = { compose, flags, upstream, logger, devTools };
  app.route('/v1/screens', screenRoutes(screens));
  app.route(
    '/v1/screens',
    generatedRoutes({
      ...screens,
      sectionsFor: createSectionSource(deps.llm),
      timeoutMs: deps.llm.timeoutMs,
      metrics: createGeneratedMetrics(deps.meter ?? metrics.getMeter('bff')),
    }),
  );
  app.route('/v1/actions', actionRoutes({ upstream, logger }));
  if (devTools) {
    app.route('/v1/admin/preview', previewRoutes({ compose, caps: deps.caps, upstream, logger }));
  }
  if (deps.devToken) app.route(DEV_TOKEN_PATH, devTokenRoutes(deps.jwt, { anyUser: devTools }));

  app.onError((err, c) => {
    logger.error({ err, requestId: c.get('requestId') }, 'unhandled error');
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}
