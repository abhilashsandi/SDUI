import { Hono } from 'hono';
import { chaos } from './chaos.js';
import { offersRoutes, profileRoutes } from './routes.js';

/** Both mocked services in one app; their paths do not overlap. */
export function createApp() {
  const app = new Hono();
  app.get('/healthz', (c) => c.json({ status: 'ok' }));
  app.use('*', chaos);
  app.route('/', offersRoutes);
  app.route('/', profileRoutes);
  return app;
}
