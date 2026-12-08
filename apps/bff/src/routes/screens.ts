import { Route, Screen } from '@sdui/schema';
import { Hono } from 'hono';
import type { Logger } from 'pino';
import type { KvStore } from '../adapters/kv-store.js';
import { loadContent } from '../content/load.js';
import type { ScreenId } from '../content/schema.js';
import { loadOffer, loadOffers } from '../loaders/offers.js';
import { loadProfile } from '../loaders/profile.js';
import { buildHome } from '../templates/home.js';
import { buildOfferDetail } from '../templates/offer-detail.js';
import { buildOffers } from '../templates/offers.js';
import { buildProfile } from '../templates/profile.js';
import type { Upstream } from '../upstream.js';
import type { AppEnv } from '../variables.js';

export interface ScreenDeps {
  kv: KvStore;
  upstream: Upstream;
  logger: Logger;
}

interface ScreenRequest {
  userId: string;
  offerId: string;
  logger: Logger;
}

/** Content and data load together; each loader handles its own failure. */
function builders({ kv, upstream }: ScreenDeps) {
  return {
    async home({ userId, logger }) {
      const [content, profile, offers] = await Promise.all([
        loadContent(kv, 'home', logger),
        loadProfile(upstream, userId, logger),
        loadOffers(upstream, logger),
      ]);
      return buildHome({ profile, offers }, content);
    },
    async offers({ logger }) {
      const [content, offers] = await Promise.all([
        loadContent(kv, 'offers', logger),
        loadOffers(upstream, logger),
      ]);
      return buildOffers({ offers }, content);
    },
    async offerDetail({ offerId, logger }) {
      const [content, offer] = await Promise.all([
        loadContent(kv, 'offerDetail', logger),
        loadOffer(upstream, offerId, logger),
      ]);
      return buildOfferDetail({ offer }, content);
    },
    async profile({ userId, logger }) {
      const [content, profile] = await Promise.all([
        loadContent(kv, 'profile', logger),
        loadProfile(upstream, userId, logger),
      ]);
      return buildProfile({ profile }, content);
    },
  } satisfies Record<ScreenId, (request: ScreenRequest) => Promise<Screen>>;
}

export function screenRoutes(deps: ScreenDeps) {
  const build = builders(deps);

  return new Hono<AppEnv>().get('/:id', async (c) => {
    const id = Route.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: 'not_found' }, 404);

    const logger = deps.logger.child({ requestId: c.get('requestId') });
    const screen = await build[id.data]({
      userId: c.get('userId'),
      offerId: c.req.query('offerId') ?? '',
      logger,
    });
    // Per-user output: never in a shared cache (INV-12).
    c.header('Cache-Control', 'private, no-cache');
    c.header('Vary', 'Authorization, X-SDUI-Caps, X-SDUI-Schema', { append: true });
    return c.json(Screen.parse(screen));
  });
}
