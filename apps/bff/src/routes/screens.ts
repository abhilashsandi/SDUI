import { Route, SCHEMA_VERSION, type UpdateRequired } from '@sdui/schema';
import { Hono, type Context } from 'hono';
import type { Logger } from 'pino';
import { downgrade, type Downgraded } from '../caps/downgrade.js';
import type { FlagProvider } from '../flags/flag-provider.js';
import { matchesEtag, strongEtag } from '../http/etag.js';
import { parseChaos } from '../screens/chaos-query.js';
import { SCREEN_VARIANTS, type Composer } from '../screens/compose.js';
import type { ChaosUpstream } from '../upstream.js';
import type { AppEnv } from '../variables.js';

/** The only locale so far; it is part of the cache key so that more can be added. */
const LOCALE = 'en';

export interface ScreenDeps {
  compose: Composer;
  flags: FlagProvider;
  upstream: ChaosUpstream;
  logger: Logger;
  devTools: boolean;
}

export function updateRequired(c: Context<AppEnv>, screenId: Route) {
  c.header('Cache-Control', 'no-store');
  const body: UpdateRequired = {
    schemaVersion: SCHEMA_VERSION,
    status: 'update_required',
    screenId,
  };
  return c.json(body);
}

/** Answers 304 when the client already holds exactly this representation. */
function send(c: Context<AppEnv>, result: Downgraded, id: Route, key: unknown[]) {
  // Per-user output: never in a shared cache (INV-12).
  c.header('Vary', 'Authorization, X-SDUI-Caps, X-SDUI-Schema', { append: true });
  if (result.status === 'update_required') return updateRequired(c, id);

  const etag = strongEtag([...key, result.screen]);
  c.header('Cache-Control', 'private, no-cache');
  c.header('ETag', etag);
  if (matchesEtag(c.req.header('if-none-match'), etag)) return c.body(null, 304);
  return c.json(result.screen);
}

export function screenRoutes(deps: ScreenDeps) {
  return new Hono<AppEnv>().get('/:id', async (c) => {
    const id = Route.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: 'not_found' }, 404);

    const logger = deps.logger.child({ requestId: c.get('requestId') });
    const userId = c.get('userId');
    const segment = c.get('segment');
    const caps = c.get('caps');
    const variants = SCREEN_VARIANTS[id.data];
    const context = { userId, segment, locale: LOCALE };
    const variant =
      variants.length > 1
        ? await deps.flags.variant(`${id.data}.variant`, variants, context)
        : variants[0];

    const upstream = deps.devTools
      ? deps.upstream.withChaos(
          parseChaos(c.req.queries('fail') ?? [], c.req.queries('lat') ?? []),
        )
      : deps.upstream;
    const screen = await deps.compose(id.data, {
      userId,
      offerId: c.req.query('offerId') ?? '',
      variant,
      upstream,
      logger,
    });
    const key = [userId, segment, LOCALE, variant, caps.hash, caps.schemaVersion];
    return send(c, downgrade(screen, caps), id.data, key);
  });
}
