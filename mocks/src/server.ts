import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const raw = process.env.MOCKS_PORT ?? '4010';
const port = Number(raw);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid environment: MOCKS_PORT must be a port number, got "${raw}"`);
  process.exit(1);
}

serve({ fetch: createApp().fetch, port }, (info) => {
  console.log(`mocks listening on ${info.port}`);
});
