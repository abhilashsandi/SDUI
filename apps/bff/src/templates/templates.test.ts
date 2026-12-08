import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { defaultContent } from '../content/load.js';
import { buildHome } from './home.js';
import { buildOfferDetail } from './offer-detail.js';
import { buildOffers } from './offers.js';
import { buildProfile } from './profile.js';
import { bareOffers, fullOffer, profile } from './templates.fixtures.js';

const home = defaultContent('home');
const offers = defaultContent('offers');
const detail = defaultContent('offerDetail');
const account = defaultContent('profile');

const cases: Record<string, () => Screen> = {
  'home: offers with every field': () => buildHome({ profile, offers: [fullOffer] }, home),
  'home: offers with only required fields': () => buildHome({ profile, offers: bareOffers }, home),
  'home: no offers': () => buildHome({ profile, offers: [] }, home),
  'home: services down': () => buildHome({ profile: undefined, offers: undefined }, home),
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
    expect(screen.elements.root?.children).toEqual(['profile-button', 'greeting']);
    expect(Screen.safeParse(screen).success).toBe(true);
  });

  it('does not expand "$" patterns from a name', () => {
    const screen = buildHome({ profile: { ...profile, displayName: "$&$'" }, offers: [] }, home);
    expect(screen.elements.greeting?.props.text).toBe("Welcome back, $&$'");
  });
});
