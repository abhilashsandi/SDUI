import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { defaultContent } from '../content/load.js';
import { buildHome, HOME_VARIANTS, type HomeInput } from './home.js';
import { buildOfferDetail } from './offer-detail.js';
import { buildOffers } from './offers.js';
import { buildProfile } from './profile.js';
import { bareOffers, fullOffer, profile } from './templates.fixtures.js';

const home = defaultContent('home');
const offers = defaultContent('offers');
const detail = defaultContent('offerDetail');
const account = defaultContent('profile');

const homeFixtures: Record<string, HomeInput> = {
  'offers with every field': { profile, offers: [fullOffer] },
  'offers with only required fields': { profile, offers: bareOffers },
  'no offers': { profile, offers: [] },
  'services down': { profile: undefined, offers: undefined },
};

/** Every home fixture in every variant. The other templates have one variant. */
const homeCases = Object.fromEntries(
  Object.entries(homeFixtures).flatMap(([name, input]) =>
    HOME_VARIANTS.map((variant) => [
      variant === 'a' ? `home: ${name}` : `home: ${name}, variant ${variant}`,
      () => buildHome(input, home, variant),
    ]),
  ),
);

const cases: Record<string, () => Screen> = {
  ...homeCases,
  'offers: some offers': () => buildOffers({ offers: [fullOffer, ...bareOffers] }, offers),
  'offers: no offers': () => buildOffers({ offers: [] }, offers),
  'offers: service down': () => buildOffers({ offers: undefined }, offers),
  'offerDetail: every field': () => buildOfferDetail({ offer: fullOffer }, detail),
  'offerDetail: required fields': () => buildOfferDetail({ offer: bareOffers[0] }, detail),
  'offerDetail: not found': () => buildOfferDetail({ offer: 'not_found' }, detail),
  'offerDetail: service down': () => buildOfferDetail({ offer: undefined }, detail),
  'profile: loaded': () => buildProfile({ profile }, account),
  'profile: service down': () => buildProfile({ profile: undefined }, account),
};

describe('templates', () => {
  it.each(Object.entries(cases))('%s is a valid screen', (_name, build) => {
    expect(Screen.parse(build())).toMatchSnapshot();
  });

  it.each(Object.entries(cases))('%s is pure', (_name, build) => {
    expect(build()).toEqual(build());
  });

  it('follows the section order in the content', () => {
    const screen = buildHome(
      { profile, offers: [] },
      { ...home, sections: ['profile', 'greeting'] },
    );
    expect(screen.spec.elements.root?.children).toEqual(['profile-button', 'greeting']);
    expect(Screen.safeParse(screen).success).toBe(true);
  });

  it('does not expand "$" patterns from a name', () => {
    const screen = buildHome({ profile: { ...profile, displayName: "$&$'" }, offers: [] }, home);
    expect(screen.spec.elements.greeting?.props.text).toBe("Welcome back, $&$'");
  });
});
