import type { Offer, Profile } from '@sdui/java-clients';
import { SCHEMA_VERSION, type Screen } from '@sdui/schema';
import { node } from './node.js';
import { offersSection } from './offers-section.js';

export interface HomeInput {
  profile: Profile;
  offers: readonly Offer[];
}

/** Bump when the template's output changes for the same input. */
export const HOME_TEMPLATE_REV = 'home-1';

/** Pure: the same input always gives the same screen. */
export function buildTemplate({ profile, offers }: HomeInput): Screen {
  const greeting = node('greeting', 'Text', {
    text: `Welcome back, ${profile.displayName}`,
    typography: 'title',
  });
  const profileButton = node(
    'profile-button',
    'Button',
    { label: 'Your profile', emphasis: 'secondary' },
    { on: { press: { type: 'navigate', route: 'profile' } } },
  );
  const section = offersSection(offers);
  const root = node(
    'root',
    'Stack',
    { direction: 'vertical', gap: 'md', padding: 'lg' },
    { children: [greeting.id, ...section.children, profileButton.id] },
  );

  const elements = Object.fromEntries(
    [root, greeting, ...section.nodes, profileButton].map((item) => [item.id, item]),
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    screenId: 'home',
    rev: HOME_TEMPLATE_REV,
    source: 'template',
    presentation: 'screen',
    root: root.id,
    elements,
    maxAgeSec: 60,
  };
}
