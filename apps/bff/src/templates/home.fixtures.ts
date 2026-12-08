import type { HomeInput } from './home.js';

const profile: HomeInput['profile'] = { userId: 'user-1', displayName: 'Asha', tier: 'premium' };

export const homeFixtures: Record<string, HomeInput> = {
  'offers with every field': {
    profile,
    offers: [
      {
        id: 'offer-coffee',
        title: 'Free coffee on Fridays',
        description: 'Collect one at any partner cafe.',
        imageUrl: 'https://cdn.example.com/offers/coffee.png',
        badge: 'New',
        expiresOn: '2027-03-31',
      },
    ],
  },
  'offers with only required fields': {
    profile: { ...profile, tier: 'standard' },
    offers: [
      { id: 'offer-books', title: '10% off books', description: 'At the partner bookshop.' },
      { id: 'offer-films', title: 'Two films for one', description: 'Every Tuesday.' },
    ],
  },
  'no offers': { profile, offers: [] },
};
