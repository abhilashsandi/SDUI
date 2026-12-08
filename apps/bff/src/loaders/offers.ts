import { CdnUrl } from '@sdui/schema';
import type { Logger } from 'pino';
import { z } from 'zod';
import { SafeId } from '../ids.js';
import type { Upstream } from '../upstream.js';

export interface SafeOffer {
  id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  badge?: string;
  expiresOn?: string;
}

const MAX_OFFERS = 50;

const Text = z.string().trim().min(1).max(500);
/** The id and title are required; a bad optional field is left out. */
const RawOffer = z.object({
  id: SafeId,
  title: Text,
  description: z.unknown().optional(),
  imageUrl: z.unknown().optional(),
  badge: z.unknown().optional(),
  expiresOn: z.unknown().optional(),
});
const OfferList = z.object({ items: z.array(z.unknown()) });

const optionalFields = {
  description: Text,
  imageUrl: CdnUrl,
  badge: Text,
  expiresOn: z.iso.date(),
};

/** One upstream item as an offer that is safe to put on a screen, or undefined to drop it. */
export function sanitizeOffer(item: unknown, logger: Logger): SafeOffer | undefined {
  const parsed = RawOffer.safeParse(item);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.'));
    logger.warn({ fields }, 'dropped an invalid offer');
    return undefined;
  }
  const offer: SafeOffer = { id: parsed.data.id, title: parsed.data.title };
  for (const [name, schema] of Object.entries(optionalFields)) {
    const key = name as keyof typeof optionalFields;
    const value = parsed.data[key];
    if (value === undefined || value === null) continue;
    const result = schema.safeParse(value);
    if (result.success) offer[key] = result.data;
    else logger.warn({ offerId: offer.id, field: key }, 'omitted an invalid offer field');
  }
  return offer;
}

export function sanitizeOffers(items: readonly unknown[], logger: Logger): SafeOffer[] {
  const offers = new Map<string, SafeOffer>();
  for (const item of items) {
    const offer = sanitizeOffer(item, logger);
    if (!offer) continue;
    if (offers.has(offer.id)) logger.warn({ offerId: offer.id }, 'dropped a duplicate offer');
    else offers.set(offer.id, offer);
  }
  return [...offers.values()].slice(0, MAX_OFFERS);
}

/** Throws when the service cannot be used; the section policy handles that. */
export async function fetchOffers(
  upstream: Upstream,
  logger: Logger,
  signal: AbortSignal,
): Promise<SafeOffer[]> {
  const { data, response } = await upstream.offers.GET('/offers', { signal });
  if (!response.ok) throw new Error(`offers-service answered ${response.status}`);
  return sanitizeOffers(OfferList.parse(data).items, logger);
}

/** `offerId` must already be a safe id. A missing offer is an answer, not a failure. */
export async function fetchOffer(
  upstream: Upstream,
  offerId: string,
  logger: Logger,
  signal: AbortSignal,
): Promise<SafeOffer | 'not_found' | undefined> {
  const { data, response } = await upstream.offers.GET('/offers/{offerId}', {
    params: { path: { offerId } },
    signal,
  });
  if (response.status === 404) return 'not_found';
  if (!response.ok) throw new Error(`offers-service answered ${response.status}`);
  return sanitizeOffer(data, logger);
}
