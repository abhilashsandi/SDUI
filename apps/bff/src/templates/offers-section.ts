import type { ScreenContent } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import { navigate, node, type Node, type Section } from './node.js';

export type OfferListCopy = Omit<ScreenContent<'offers'>['copy'], 'homeButton'>;

/** One offer card. */
export function offerNode(offer: SafeOffer, copy: OfferListCopy): Node {
  return node(
    `card:${offer.id}`,
    'OfferCardV2',
    {
      offerId: offer.id,
      title: offer.title,
      ...(offer.description && { description: offer.description }),
      ctaLabel: copy.offerCta,
      ...(offer.imageUrl && { imageUrl: offer.imageUrl }),
      ...(offer.badge && { badge: offer.badge }),
      ...(offer.expiresOn && {
        expiresLabel: copy.offerExpires.replaceAll('{date}', () => offer.expiresOn ?? ''),
      }),
    },
    { on: { press: navigate('offerDetail', { offerId: offer.id }) } },
  );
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

  const cards = offers.map((offer) => offerNode(offer, copy));
  return {
    children: [header.id, ...cards.map((card) => card.id)],
    nodes: [header, ...cards],
  };
}
