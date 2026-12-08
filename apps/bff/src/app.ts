import { Hono } from 'hono';
import { requestId, type RequestIdVariables } from 'hono/request-id';
import type { Logger } from 'pino';
import { requestLog } from './middleware/request-log.js';

export function createApp({ logger }: { logger: Logger }) {
  const app = new Hono<{ Variables: RequestIdVariables }>();

  // Request ID comes first, so every later step can log it.
  app.use('*', requestId());
  app.use('*', requestLog(logger));

  app.get('/healthz', (c) => c.json({ status: 'ok' }));
  // Phase 0 has no dependency to check: the BFF is ready once it is listening.
  app.get('/readyz', (c) => c.json({ status: 'ready' }));

  return app;
}
