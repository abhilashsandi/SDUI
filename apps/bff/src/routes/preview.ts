import { Route } from '@sdui/schema';
import { Hono } from 'hono';
import type { Logger } from 'pino';
import { downgrade } from '../caps/downgrade.js';
import type { ManifestRegistry } from '../caps/registry.js';
import { resolveCaps } from '../caps/resolve.js';
import { SCREEN_VARIANTS, type Composer } from '../screens/compose.js';
import type { Upstream } from '../upstream.js';
import type { AppEnv } from '../variables.js';
import { updateRequired } from './screens.js';

export interface PreviewDeps {
  compose: Composer;
  caps: ManifestRegistry;
  upstream: Upstream;
  logger: Logger;
}

/** Development only: any variant of a screen, as a client with the given caps would get it. */
export function previewRoutes(deps: PreviewDeps) {
  return new Hono<AppEnv>().get('/:id', async (c) => {
    const id = Route.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: 'not_found' }, 404);
    const variants = SCREEN_VARIANTS[id.data];
    const requested = c.req.query('variant') ?? variants[0];
    const variant = variants.find((item) => item === requested);
    if (!variant) return c.json({ error: 'invalid_variant' }, 400);

    const logger = deps.logger.child({ requestId: c.get('requestId') });
    const caps = await resolveCaps(deps.caps, c.req.query('caps'), undefined, logger);
    const screen = await deps.compose(id.data, {
      userId: c.get('userId'),
      offerId: c.req.query('offerId') ?? '',
      variant,
      upstream: deps.upstream,
      logger,
    });
    const result = downgrade(screen, caps);
    if (result.status === 'update_required') return updateRequired(c, id.data);
    c.header('Cache-Control', 'no-store');
    return c.json(result.screen);
  });
}
