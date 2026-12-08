import { createMiddleware } from 'hono/factory';
import type { Logger } from 'pino';
import type { ManifestRegistry } from '../caps/registry.js';
import { resolveCaps } from '../caps/resolve.js';
import type { AppEnv } from '../variables.js';

/** Puts what the client can render on the context, for the screen routes. */
export const caps = (registry: ManifestRegistry, logger: Logger) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const manifest = await resolveCaps(
      registry,
      c.req.header('x-sdui-caps'),
      c.req.header('x-sdui-schema'),
      logger.child({ requestId: c.get('requestId') }),
    );
    c.set('caps', manifest);
    await next();
  });
