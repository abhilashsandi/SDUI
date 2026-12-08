import { httpInstrumentationMiddleware } from '@hono/otel';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import type { Logger } from 'pino';
import type { KvStore } from './adapters/kv-store.js';
import type { RateLimiter } from './adapters/rate-limiter.js';
import type { JwtConfig } from './auth/jwt.js';
import { auth, DEV_TOKEN_PATH } from './middleware/auth.js';
import { rateLimit } from './middleware/rate-limit.js';
import { requestLog } from './middleware/request-log.js';
import { actionRoutes } from './routes/actions.js';
import { devTokenRoutes } from './routes/dev-token.js';
import { screenRoutes } from './routes/screens.js';
import type { Upstream } from './upstream.js';
import type { AppEnv } from './variables.js';

export interface AppDeps {
  logger: Logger;
  kv: KvStore;
  rateLimiter: RateLimiter;
  upstream: Upstream;
  jwt: JwtConfig;
  corsOrigins: string[];
  devToken: boolean;
}

export function createApp(deps: AppDeps) {
  const { logger, upstream } = deps;
  const app = new Hono<AppEnv>();

  // The order is part of the contract: ID, telemetry, headers, CORS, limit, auth, routes.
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
      ],
      exposeHeaders: ['X-Request-Id', 'Retry-After'],
      maxAge: 600,
    }),
  );
  app.use('*', rateLimit(deps.rateLimiter, deps.jwt));
  app.use('/v1/*', auth(deps.jwt));

  app.get('/healthz', (c) => c.json({ status: 'ok' }));
  // Nothing to wait for: content falls back to defaults and sections to empty states.
  app.get('/readyz', (c) => c.json({ status: 'ready' }));

  app.route('/v1/screens', screenRoutes({ kv: deps.kv, upstream, logger }));
  app.route('/v1/actions', actionRoutes({ upstream, logger }));
  if (deps.devToken) app.route(DEV_TOKEN_PATH, devTokenRoutes(deps.jwt));

  app.onError((err, c) => {
    logger.error({ err, requestId: c.get('requestId') }, 'unhandled error');
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}
