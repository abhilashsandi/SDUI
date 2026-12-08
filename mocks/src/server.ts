import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { parseLatency } from './chaos.js';

const raw = process.env.MOCKS_PORT ?? '4010';
const port = Number(raw);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid environment: MOCKS_PORT must be a port number, got "${raw}"`);
  process.exit(1);
}

const latencyMs = parseLatency(process.env.MOCKS_LATENCY_MS || undefined);
if (latencyMs === null) {
  console.error('Invalid environment: MOCKS_LATENCY_MS must be a whole number of milliseconds');
  process.exit(1);
}

const server = serve({ fetch: createApp({ latencyMs }).fetch, port }, (info) => {
  console.log(`mocks listening on ${info.port}, latency ${latencyMs} ms`);
}) as Server;
// Longer than the BFF pool keeps an idle connection.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
