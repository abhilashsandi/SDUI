import type { Node, Screen } from '@sdui/schema';
import type { SafeOffer } from '../loaders/offers.js';
import type { SafeProfile } from '../loaders/profile.js';
import { assembleScreen, button, node, single, type Section as Part } from '../templates/node.js';
import { offerNodes, type OfferListCopy } from '../templates/offers-section.js';
import { pruneSections, type Section } from './sections.js';

export interface ComposeInput {
  screenId: string;
  rev: string;
  /** Loaded for this request, so per-user data is never part of what is cached. */
  offers: readonly SafeOffer[];
  profile: SafeProfile | undefined;
  copy: OfferListCopy;
}

type Builders = {
  [T in Section['type']]: (
    id: string,
    section: Extract<Section, { type: T }>,
    input: ComposeInput,
  ) => Part;
};

const parts = (nodes: Node[]): Part => ({ children: nodes.map((item) => item.id), nodes });

const stack = (id: string, direction: 'vertical' | 'horizontal', children: Node[]): Part => {
  const box = node(id, 'Stack', { direction, gap: 'sm' }, { children: children.map((c) => c.id) });
  return { children: [id], nodes: [box, ...children] };
};

function cards(ids: readonly string[], { offers, copy }: ComposeInput): Part {
  const pairs = ids.flatMap((id) => {
    const offer = offers.find((item) => item.id === id);
    return offer ? [offerNodes(offer, copy)] : [];
  });
  return { children: pairs.map(([card]) => card.id), nodes: pairs.flat() };
}

const headed = (header: Node, rest: Part): Part => ({
  children: [header.id, ...rest.children],
  nodes: [header, ...rest.nodes],
});

const builders: Builders = {
  greeting: (id, { salutation, subtitle }, { profile }) =>
    single(
      node(id, 'SectionHeader', {
        title: profile ? `${salutation}, ${profile.displayName}` : salutation,
        ...(subtitle && { subtitle }),
      }),
    ),
  hero: (id, { title, subtitle }) =>
    parts([
      node(id, 'Text', { text: title, typography: 'display' }),
      ...(subtitle ? [node(`${id}-sub`, 'Text', { text: subtitle, color: 'muted' })] : []),
    ]),
  offerList: (id, { title, offerIds }, input) =>
    headed(node(id, 'SectionHeader', { title }), cards(offerIds, input)),
  featuredOffer: (id, { headline, offerId }, input) =>
    headed(node(id, 'Text', { text: headline, typography: 'title' }), cards([offerId], input)),
  infoBanner: (id, { message, tone }) =>
    single(node(id, 'Text', { text: message, typography: 'label', color: tone })),
  ctaRow: (id, { buttons }) =>
    stack(
      id,
      'horizontal',
      buttons.map(({ label, route }, index) =>
        button(`${id}-${index}`, label, { type: 'navigate', route }),
      ),
    ),
  profilePrompt: (id, { message, buttonLabel }) =>
    stack(id, 'vertical', [
      node(`${id}-text`, 'Text', { text: message }),
      button(`${id}-button`, buttonLabel, { type: 'navigate', route: 'profile' }),
    ]),
  emptyState: (id, { title, message }) =>
    single(node(id, 'EmptyState', { title, ...(message && { message }) })),
};

/** Expands validated sections into nodes. Pure: the same input always gives the same screen. */
export function compose(sections: readonly Section[], input: ComposeInput): Screen {
  const known = pruneSections(
    sections,
    input.offers.map((offer) => offer.id),
  ).sections;
  const built = known.map((section, index) => {
    const build = builders[section.type] as (id: string, s: Section, i: ComposeInput) => Part;
    return build(`s${index}`, section, input);
  });
  return { ...assembleScreen(input.screenId, input.rev, built), source: 'llm' };
}
