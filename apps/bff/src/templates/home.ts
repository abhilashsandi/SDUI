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

/**
 * `a` is the control. `b` heads the greeting with a subtitle and puts a prominent
 * "all offers" button above the cards. Section order still comes from the content.
 */
export const HOME_VARIANTS = ['a', 'b'] as const;
export type HomeVariant = (typeof HOME_VARIANTS)[number];

/** Pure: the same input and content always give the same screen. */
export function buildHome(
  { profile, offers }: HomeInput,
  { sections, copy }: ScreenContent<'home'>,
  variant: HomeVariant = 'a',
): Screen {
  const build: Record<(typeof sections)[number], () => Section> = {
    greeting: () => {
      const text = profile
        ? copy.greeting.replaceAll('{name}', () => profile.displayName)
        : copy.greetingAnonymous;
      return single(
        variant === 'b'
          ? node('greeting', 'SectionHeader', { title: text, subtitle: copy.greetingSubtitle })
          : node('greeting', 'Text', { text, typography: 'display' }),
      );
    },
    offers: () => {
      const list = offersSection(offers, copy);
      const all = button(
        'offers-all',
        copy.allOffersButton,
        { type: 'navigate', route: 'offers' },
        variant === 'b' ? 'primary' : 'secondary',
      );
      const [header = all.id, ...rest] = list.children;
      const children =
        variant === 'b' ? [header, all.id, ...rest] : [...list.children, all.id];
      return { children, nodes: [...list.nodes, all] };
    },
    profile: () =>
      single(
        button('profile-button', copy.profileButton, { type: 'navigate', route: 'profile' }),
      ),
  };
  return assembleScreen(
    'home',
    variant === 'a' ? HOME_TEMPLATE_REV : `${HOME_TEMPLATE_REV}-${variant}`,
    sections.map((name) => build[name]()),
  );
}
