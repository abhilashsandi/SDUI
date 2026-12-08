import { Screen, type Route } from '@sdui/schema';
import type { Logger } from 'pino';
import type { KvStore } from '../adapters/kv-store.js';
import { loadContent } from '../content/load.js';
import type { ScreenId } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import type { SafeProfile } from '../loaders/profile.js';
import type { SectionLoaders } from '../loaders/sections.js';
import { buildHome, HOME_VARIANTS, type HomeVariant } from '../templates/home.js';
import { buildOfferDetail } from '../templates/offer-detail.js';
import type { OfferListCopy } from '../templates/offers-section.js';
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

/** The screens a model may arrange. The others hold forms and actions it cannot express. */
export const GENERATED_SCREENS = ['home', 'offers'] as const;
export type GeneratedScreen = (typeof GENERATED_SCREENS)[number];

/** One load, shared by the template and the generated screen, so nothing is fetched twice. */
export interface ScreenParts {
  /** Undefined when the offers service could not be used. */
  offers: readonly SafeOffer[] | undefined;
  profile: SafeProfile | undefined;
  copy: OfferListCopy;
  /** Not yet validated. */
  template(): Screen;
}

/** Content and data load together; a section that fails is passed on as undefined. */
export function createComposer(kv: KvStore, sections: SectionLoaders) {
  const parts = {
    async home({ userId, variant, upstream, logger }) {
      const loading = loadContent(kv, 'home', logger);
      const [profile, offers] = await Promise.allSettled([
        sections.profile(upstream, userId, logger),
        sections.offers(upstream, logger),
      ]);
      const data = { profile: settled(profile), offers: settled(offers) };
      const content = await loading;
      const template = () => buildHome(data, content, variant);
      return { ...data, copy: content.copy, template };
    },
    async offers({ upstream, logger }) {
      const loading = loadContent(kv, 'offers', logger);
      const [result] = await Promise.allSettled([sections.offers(upstream, logger)]);
      const offers = settled(result);
      const content = await loading;
      const template = () => buildOffers({ offers }, content);
      return { offers, profile: undefined, copy: content.copy, template };
    },
  } satisfies Record<GeneratedScreen, (request: ScreenRequest) => Promise<ScreenParts>>;

  const build = {
    home: async (request) => (await parts.home(request)).template(),
    offers: async (request) => (await parts.offers(request)).template(),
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
  const compose = async (id: Route, request: ScreenRequest): Promise<Screen> =>
    Screen.parse(await build[id](request));
  return Object.assign(compose, {
    parts: (id: GeneratedScreen, request: ScreenRequest): Promise<ScreenParts> =>
      parts[id](request),
  });
}

export type Composer = ReturnType<typeof createComposer>;
