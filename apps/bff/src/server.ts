import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { loadEnv, type Env } from './env.js';
import { createLogger } from './logger.js';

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
const app = createApp({ logger });

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  logger.info({ port: info.port }, 'bff listening');
});
