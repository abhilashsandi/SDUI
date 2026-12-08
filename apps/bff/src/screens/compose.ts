import { Screen, type Route } from '@sdui/schema';
import type { Logger } from 'pino';
import type { KvStore } from '../adapters/kv-store.js';
import { loadContent } from '../content/load.js';
import type { ScreenId } from '../content/schema.js';
import type { SectionLoaders } from '../loaders/sections.js';
import { buildHome, HOME_VARIANTS, type HomeVariant } from '../templates/home.js';
import { buildOfferDetail } from '../templates/offer-detail.js';
import { buildOffers } from '../templates/offers.js';
import { buildProfile } from '../templates/profile.js';
import type { Upstream } from '../upstream.js';

export interface ScreenRequest {
  userId: string;
  offerId: string;
  variant: HomeVariant;
  upstream: Upstream;
  logger: Logger;
}

/** The variants of each screen, default first. A screen with one variant needs no flag. */
export const SCREEN_VARIANTS: Record<Route, readonly [HomeVariant, ...HomeVariant[]]> = {
  home: HOME_VARIANTS,
  offers: ['a'],
  offerDetail: ['a'],
  profile: ['a'],
};

const settled = <T>(result: PromiseSettledResult<T>) =>
  result.status === 'fulfilled' ? result.value : undefined;

/** Content and data load together; a section that fails is passed on as undefined. */
export function createComposer(kv: KvStore, sections: SectionLoaders) {
  const build = {
    async home({ userId, variant, upstream, logger }) {
      const content = loadContent(kv, 'home', logger);
      const [profile, offers] = await Promise.allSettled([
        sections.profile(upstream, userId, logger),
        sections.offers(upstream, logger),
      ]);
      const data = { profile: settled(profile), offers: settled(offers) };
      return buildHome(data, await content, variant);
    },
    async offers({ upstream, logger }) {
      const content = loadContent(kv, 'offers', logger);
      const [offers] = await Promise.allSettled([sections.offers(upstream, logger)]);
      return buildOffers({ offers: settled(offers) }, await content);
    },
    async offerDetail({ offerId, upstream, logger }) {
      const content = loadContent(kv, 'offerDetail', logger);
      const [offer] = await Promise.allSettled([sections.offer(upstream, offerId, logger)]);
      return buildOfferDetail({ offer: settled(offer) }, await content);
    },
    async profile({ userId, upstream, logger }) {
      const content = loadContent(kv, 'profile', logger);
      const [profile] = await Promise.allSettled([sections.profile(upstream, userId, logger)]);
      return buildProfile({ profile: settled(profile) }, await content);
    },
  } satisfies Record<ScreenId, (request: ScreenRequest) => Promise<Screen>>;

  /** A validated screen, before any downgrade. */
  return async (id: Route, request: ScreenRequest): Promise<Screen> =>
    Screen.parse(await build[id](request));
}

export type Composer = ReturnType<typeof createComposer>;
