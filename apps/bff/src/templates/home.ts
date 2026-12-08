import type { Screen } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import type { SafeProfile } from '../loaders/profile.js';
import { assembleScreen, button, node, single, type Section } from './node.js';
import { offersSection } from './offers-section.js';

export interface HomeInput {
  profile: SafeProfile | undefined;
  offers: readonly SafeOffer[] | undefined;
}

/** Bump when the template's output changes for the same input. */
export const HOME_TEMPLATE_REV = 'home-2';

/** Pure: the same input and content always give the same screen. */
export function buildHome(
  { profile, offers }: HomeInput,
  { sections, copy }: ScreenContent<'home'>,
): Screen {
  const build: Record<(typeof sections)[number], () => Section> = {
    greeting: () => {
      const text = profile
        ? copy.greeting.replaceAll('{name}', () => profile.displayName)
        : copy.greetingAnonymous;
      return single(node('greeting', 'Text', { text, typography: 'display' }));
    },
    offers: () => {
      const list = offersSection(offers, copy);
      const all = button('offers-all', copy.allOffersButton, {
        type: 'navigate',
        route: 'offers',
      });
      return { children: [...list.children, all.id], nodes: [...list.nodes, all] };
    },
    profile: () =>
      single(
        button('profile-button', copy.profileButton, { type: 'navigate', route: 'profile' }),
      ),
  };
  return assembleScreen(
    'home',
    HOME_TEMPLATE_REV,
    sections.map((name) => build[name]()),
  );
}
