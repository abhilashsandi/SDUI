/**
 * These lists only grow (INV-19): never remove or rename a value.
 * allowlists.test.ts pins the published values.
 */
export const ROUTES = ['home', 'offers', 'offerDetail', 'profile'] as const;
export const ENDPOINTS = ['offers.claim', 'profile.update'] as const;
export const CDN_HOSTS: readonly string[] = ['cdn.example.com'];
export const OPEN_URL_HOSTS: readonly string[] = ['www.example.com'];
