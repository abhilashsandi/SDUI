import type { Screen } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import { assembleScreen, button, single, type Section } from './node.js';
import { offersSection } from './offers-section.js';

export const OFFERS_TEMPLATE_REV = 'offers-1';

export function buildOffers(
  { offers }: { offers: readonly SafeOffer[] | undefined },
  { sections, copy }: ScreenContent<'offers'>,
): Screen {
  const build: Record<(typeof sections)[number], () => Section> = {
    offers: () => offersSection(offers, copy),
    home: () =>
      single(button('home-button', copy.homeButton, { type: 'navigate', route: 'home' })),
  };
  return assembleScreen(
    'offers',
    OFFERS_TEMPLATE_REV,
    sections.map((name) => build[name]()),
  );
}
