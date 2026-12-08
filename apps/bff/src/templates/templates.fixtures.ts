import type { SafeOffer } from '../loaders/offers.js';
import type { SafeProfile } from '../loaders/profile.js';

export const profile: SafeProfile = { userId: 'user-1', displayName: 'Asha', tier: 'premium' };

export const fullOffer: SafeOffer = {
  id: 'offer-coffee',
  title: 'Free coffee on Fridays',
  description: 'Collect one at any partner cafe.',
  imageUrl: 'https://cdn.example.com/offers/coffee.png',
  badge: 'New',
  expiresOn: '2027-03-31',
};

export const bareOffers: SafeOffer[] = [
  { id: 'offer-books', title: '10% off books' },
  { id: 'offer-films', title: 'Two films for one', description: 'Every Tuesday.' },
];
