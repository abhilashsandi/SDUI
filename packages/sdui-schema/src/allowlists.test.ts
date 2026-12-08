import { describe, expect, it } from 'vitest';
import { ENDPOINTS, ROUTES } from './allowlists.js';

// Append here when you add a value. A failure means a value was removed or renamed.
describe('growing enums (INV-19)', () => {
  it('keeps every published route', () => {
    expect(ROUTES).toEqual(expect.arrayContaining(['home', 'offers', 'offerDetail', 'profile']));
  });

  it('keeps every published endpoint', () => {
    expect(ENDPOINTS).toEqual(expect.arrayContaining(['offers.claim', 'profile.update']));
  });
});
