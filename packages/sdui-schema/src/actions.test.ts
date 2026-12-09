import { describe, expect, it } from 'vitest';
import { Action, ActionList, ACTION_NAMES } from './actions.js';

const reload = { action: 'reload' };
const toast = { action: 'toast', params: { message: 'Saved' } };
const claim = (extra: object = {}) => ({
  action: 'callApi',
  params: { endpoint: 'offers.claim', body: { offerId: 'o-1' } },
  onError: toast,
  ...extra,
});

describe('closed actions (INV-5)', () => {
  it.each([
    { action: 'navigate', params: { route: 'offerDetail', params: { offerId: 'o-1' } } },
    { action: 'openUrl', params: { url: 'https://www.example.com/terms?x=1' } },
    { action: 'track', params: { event: 'viewed', properties: { position: 1 } } },
    reload,
    { action: 'reload', params: {} },
    { ...toast, params: { message: 'Saved', color: 'success' } },
    { action: 'dismiss' },
    { ...toast, onSuccess: reload },
    claim({ onSuccess: { ...toast, onSuccess: reload } }),
    claim({ params: { endpoint: 'profile.update', formId: 'profile', body: { name: { $state: '/profile/name' } } } }),
  ])('accepts $action', (action) => {
    expect(Action.safeParse(action).success).toBe(true);
  });

  it.each<[string, unknown]>([
    ['the old shape', { type: 'reload' }],
    ['an unknown action', { action: 'custom' }],
    ['a json-render built-in', { action: 'setState', params: { statePath: '/a', value: 1 } }],
    ['an extra key', { ...reload, script: 'x' }],
    ['a confirm dialog', { ...reload, confirm: { title: 'Sure?', message: 'Really?' } }],
    ['callApi without onError', { action: 'callApi', params: { endpoint: 'offers.claim' } }],
    ['callApi in onSuccess', claim({ onSuccess: claim() })],
    ['callApi in onError', claim({ onError: claim() })],
    ['three actions chained', { ...toast, onSuccess: { ...toast, onSuccess: reload } }],
    ['an unknown route', { action: 'navigate', params: { route: 'admin' } }],
    ['an unknown endpoint', { action: 'callApi', params: { endpoint: 'users.delete' }, onError: toast }],
    ['state outside callApi', { action: 'toast', params: { message: { $state: '/a' } } }],
    ['a prototype state path', claim({ params: { endpoint: 'offers.claim', body: { a: { $state: '/__proto__/x' } } } })],
    ['another expression', claim({ params: { endpoint: 'offers.claim', body: { a: { $computed: 'f' } } } })],
  ])('rejects %s', (_name, action) => {
    expect(Action.safeParse(action).success).toBe(false);
  });

  it('runs up to four actions from one event', () => {
    expect(ActionList.safeParse(Array(4).fill(reload)).success).toBe(true);
    expect(ActionList.safeParse(Array(5).fill(reload)).success).toBe(false);
    expect(ActionList.safeParse([]).success).toBe(false);
  });

  it('names seven actions', () => {
    expect(ACTION_NAMES).toEqual(['navigate', 'openUrl', 'track', 'reload', 'toast', 'dismiss', 'callApi']);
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
    expect(Action.safeParse({ action: 'openUrl', params: { url } }).success).toBe(false);
  });
});
