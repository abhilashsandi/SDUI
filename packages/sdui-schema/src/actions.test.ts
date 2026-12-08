import { describe, expect, it } from 'vitest';
import { Action } from './actions.js';

const reload = { type: 'reload' };

describe('closed actions (INV-5)', () => {
  it.each([
    { type: 'navigate', route: 'offerDetail', params: { offerId: 'o-1' } },
    { type: 'openUrl', url: 'https://www.example.com/terms?x=1' },
    { type: 'track', event: 'viewed', properties: { position: 1 } },
    reload,
    { type: 'toast', message: 'Saved', color: 'success' },
    { type: 'dismiss' },
    { type: 'callApi', endpoint: 'offers.claim', onSuccess: [reload], onError: [reload] },
    { type: 'sequence', actions: [reload, reload, reload, reload] },
  ])('accepts $type', (action) => {
    expect(Action.safeParse(action).success).toBe(true);
  });

  const sequence = { type: 'sequence', actions: [reload] };
  const callApi = { type: 'callApi', endpoint: 'offers.claim' };

  it.each<[string, unknown]>([
    ['an unknown type', { type: 'custom' }],
    ['an extra key', { type: 'reload', script: 'x' }],
    ['a sequence of 5', { type: 'sequence', actions: Array(5).fill(reload) }],
    ['a nested sequence', { type: 'sequence', actions: [sequence] }],
    ['callApi in a sequence', { type: 'sequence', actions: [callApi] }],
    ['callApi in onSuccess', { ...callApi, onSuccess: [callApi] }],
    ['sequence in onError', { ...callApi, onError: [sequence] }],
    ['an unknown route', { type: 'navigate', route: 'admin' }],
    ['an unknown endpoint', { type: 'callApi', endpoint: 'users.delete' }],
  ])('rejects %s', (_name, action) => {
    expect(Action.safeParse(action).success).toBe(false);
  });
});

describe('openUrl allowlist (INV-5)', () => {
  it.each([
    'https://evil.example.net/',
    'http://www.example.com/',
    'javascript:alert(1)',
    'https://www.example.com.evil.net/',
    'https://www.example.com@evil.net/',
    'https://user:pass@www.example.com/',
    'https://www.example.com:8443/',
    'https://evil.net\\@www.example.com/',
    'https://www.example.com\\@evil.net/',
    'https://www.example.com/a b',
    'https://www.example.com/\n',
    ' https://www.example.com/',
    '/relative',
  ])('rejects %s', (url) => {
    expect(Action.safeParse({ type: 'openUrl', url }).success).toBe(false);
  });
});
