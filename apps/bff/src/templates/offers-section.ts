import type { Offer } from '@sdui/java-clients';
import type { Node } from '@sdui/schema';
import { node } from './node.js';

/** Each offer is an OfferCardV2 with an OfferCard (v1) fallback for older clients. */
function offerNodes(offer: Offer): [Node, Node] {
  // The prefixes differ before the offer id, so no two ids can collide.
  const id = `card:${offer.id}`;
  const fallbackId = `card-v1:${offer.id}`;
  const props = {
    offerId: offer.id,
    title: offer.title,
    description: offer.description,
    ctaLabel: 'View offer',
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
        ...(offer.expiresOn && { expiresLabel: `Ends ${offer.expiresOn}` }),
      },
      { on, fallback: fallbackId },
    ),
    node(fallbackId, 'OfferCard', props, { on }),
  ];
}

export function offersSection(offers: readonly Offer[]): { children: string[]; nodes: Node[] } {
  const header = node('offers-header', 'SectionHeader', { title: 'Offers for you' });

  if (offers.length === 0) {
    const empty = node('offers-empty', 'EmptyState', {
      title: 'No offers yet',
      message: 'Check back soon.',
    });
    return { children: [header.id, empty.id], nodes: [header, empty] };
  }

  const cards = offers.map(offerNodes);
  return {
    children: [header.id, ...cards.map(([card]) => card.id)],
    nodes: [header, ...cards.flat()],
  };
}
