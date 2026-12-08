import type { Logger } from 'pino';
import { SafeId } from '../ids.js';
import { createSectionPolicy, type ResilienceOptions } from '../resilience/section.js';
import type { Upstream } from '../upstream.js';
import { fetchOffer, fetchOffers } from './offers.js';
import { fetchProfile } from './profile.js';

/** Each loader has its own timeout and breaker, so one failure degrades only its section. */
export function createSectionLoaders(options: ResilienceOptions, logger: Logger) {
  const profile = createSectionPolicy('profile', options, logger);
  const offers = createSectionPolicy('offers', options, logger);
  const offer = createSectionPolicy('offer', options, logger);

  return {
    profile: (upstream: Upstream, userId: string, log: Logger) =>
      profile((signal) => fetchProfile(upstream, userId, log, signal), log),
    offers: (upstream: Upstream, log: Logger) =>
      offers((signal) => fetchOffers(upstream, log, signal), log),
    async offer(upstream: Upstream, offerId: string, log: Logger) {
      if (!SafeId.safeParse(offerId).success) return 'not_found' as const;
      return offer((signal) => fetchOffer(upstream, offerId, log, signal), log);
    },
  };
}

export type SectionLoaders = ReturnType<typeof createSectionLoaders>;
