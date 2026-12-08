import type { Offer, Profile } from '@sdui/java-clients';

export const offers: Offer[] = [
  {
    id: 'offer-coffee',
    title: 'Free coffee on Fridays',
    description: 'Collect one at any partner cafe.',
    imageUrl: 'https://cdn.example.com/offers/coffee.png',
    badge: 'New',
    expiresOn: '2027-03-31',
  },
  {
    id: 'offer-books',
    title: '10% off books',
    imageUrl: 'https://cdn.example.com/offers/books.png',
    description: 'On any order from the partner bookshop.',
  },
];

export const profiles: Profile[] = [{ userId: 'user-1', displayName: 'Asha', tier: 'premium' }];
