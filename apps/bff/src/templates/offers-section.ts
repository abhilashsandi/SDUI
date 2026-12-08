import type { Node } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import { node, type Section } from './node.js';

export type OfferListCopy = Omit<ScreenContent<'offers'>['copy'], 'homeButton'>;

/** Each offer is an OfferCardV2 with an OfferCard (v1) fallback for older clients. */
export function offerNodes(offer: SafeOffer, copy: OfferListCopy): [Node, Node] {
  // The prefixes differ before the offer id, so no two ids can collide.
  const id = `card:${offer.id}`;
  const fallbackId = `card-v1:${offer.id}`;
  const props = {
    offerId: offer.id,
    title: offer.title,
    ...(offer.description && { description: offer.description }),
    ctaLabel: copy.offerCta,
  };
  const on: Node['on'] = {
    press: { type: 'navigate', route: 'offerDetail', params: { offerId: offer.id } },
  };

  return [
    node(
      id,
      'OfferCardV2',
      {
        ...props,
        ...(offer.imageUrl && { imageUrl: offer.imageUrl }),
        ...(offer.badge && { badge: offer.badge }),
        ...(offer.expiresOn && {
          expiresLabel: copy.offerExpires.replaceAll('{date}', () => offer.expiresOn ?? ''),
        }),
      },
      { on, fallback: fallbackId },
    ),
    node(fallbackId, 'OfferCard', props, { on }),
  ];
}

/** `offers` is undefined when the offers service could not be used. */
export function offersSection(
  offers: readonly SafeOffer[] | undefined,
  copy: OfferListCopy,
): Section {
  const header = node('offers-header', 'SectionHeader', { title: copy.offersTitle });

  if (!offers || offers.length === 0) {
    const empty = node('offers-empty', 'EmptyState', {
      title: offers ? copy.offersEmptyTitle : copy.offersUnavailableTitle,
      message: offers ? copy.offersEmptyMessage : copy.offersUnavailableMessage,
    });
    return { children: [header.id, empty.id], nodes: [header, empty] };
  }

  const cards = offers.map((offer) => offerNodes(offer, copy));
  return {
    children: [header.id, ...cards.map(([card]) => card.id)],
    nodes: [header, ...cards.flat()],
  };
}
