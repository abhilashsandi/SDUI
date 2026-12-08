import { Hono } from 'hono';
import { chaos } from './chaos.js';
import { createProfileRoutes, offersRoutes } from './routes.js';

/** Both mocked services in one app; their paths do not overlap. */
export function createApp({ latencyMs = 0 }: { latencyMs?: number } = {}) {
  const app = new Hono();
  app.get('/healthz', (c) => c.json({ status: 'ok' }));
  app.use('*', chaos(latencyMs));
  app.route('/', offersRoutes);
  app.route('/', createProfileRoutes());
  return app;
}
