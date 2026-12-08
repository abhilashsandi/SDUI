import { existsSync } from 'node:fs';
import { ROUTES } from '@sdui/schema';
import { describe, expect, it, vi } from 'vitest';
import { fetchScreen } from './api';
import { serverConfig } from './config';
import { createWebHandlers, type WebPlatform } from './handlers';
import { toPath } from './routes';
import { screenQuery } from './screen-query';
import { isTokenFresh, readTokenCookie, tokenSubject } from './token';

describe('routes', () => {
  const pages = {
    home: 'page.tsx',
    offers: 'offers/page.tsx',
    offerDetail: 'offers/[offerId]/page.tsx',
    profile: 'profile/page.tsx',
  };

  it.each(ROUTES)('has a page for "%s"', (route) => {
    expect(existsSync(new URL(`../app/${pages[route]}`, import.meta.url))).toBe(true);
  });

  it('asks for the generated form on the demo page, saved apart from the template', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 500 }));
    const bff = { baseUrl: 'http://bff.test', capsHash: 'h', token: () => undefined, fetcher };
    await expect(fetchScreen(bff, 'home', {}, true)).rejects.toThrow('500');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('http://bff.test/v1/screens/home/generated');

    const query = { bff, userId: 'u', route: 'home' as const, params: {}, lastGood: undefined };
    expect(screenQuery({ ...query, generated: true }).queryKey).not.toEqual(
      screenQuery(query).queryKey,
    );
    expect(existsSync(new URL('../app/generated/page.tsx', import.meta.url))).toBe(true);
  });

  it('builds safe paths', () => {
    expect(toPath('home')).toBe('/');
    expect(toPath('offerDetail', { offerId: 'a/b?c' })).toBe('/offers/a%2Fb%3Fc');
    expect(toPath('offerDetail', { offerId: '..' })).toBe('/offers');
    expect(toPath('offerDetail')).toBe('/offers');
    expect(toPath('profile', { tab: 'x' })).toBe('/profile?tab=x');
  });
});

describe('action handlers', () => {
  function platform(length = 2) {
    return {
      router: { push: vi.fn(), back: vi.fn() },
      history: { length },
      open: vi.fn(),
      reload: vi.fn(async () => {}),
      toast: vi.fn(),
      analytics: { track: vi.fn() },
      bff: {
        baseUrl: 'http://bff.test',
        capsHash: 'h',
        token: () => undefined,
        fetcher: vi.fn(async () => Response.json({})),
      },
    } satisfies WebPlatform;
  }

  it('maps intents to the router and the browser', async () => {
    const web = platform();
    const handlers = createWebHandlers(web);
    await handlers.navigate('offers');
    await handlers.openUrl('https://www.example.com/');
    await handlers.track('seen', { a: 1 });
    await handlers.reload();
    await handlers.toast('Hi', 'success');
    await handlers.dismiss();
    expect(await handlers.callApi('offers.claim', {})).toEqual({ ok: true });
    expect(web.router.push).toHaveBeenCalledWith('/offers');
    expect(web.open).toHaveBeenCalledWith(
      'https://www.example.com/',
      '_blank',
      'noopener,noreferrer',
    );
    expect(web.analytics.track).toHaveBeenCalledWith('seen', { a: 1 });
    expect(web.reload).toHaveBeenCalled();
    expect(web.toast).toHaveBeenCalledWith('Hi', 'success');
    expect(web.router.back).toHaveBeenCalled();
  });

  it('dismisses to home when there is no history', async () => {
    const web = platform(1);
    await createWebHandlers(web).dismiss();
    expect(web.router.push).toHaveBeenCalledWith('/');
  });
});

describe('token cookie and config', () => {
  const token = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.y`;

  it('reads the cookie and judges freshness', () => {
    expect(readTokenCookie('a=1; sdui_token=abc.def; b=2')).toBe('abc.def');
    expect(readTokenCookie('a=1')).toBeUndefined();
    expect(isTokenFresh(token(1000), 0)).toBe(true);
    expect(isTokenFresh(token(30), 0)).toBe(false);
    expect(isTokenFresh('garbage')).toBe(false);
    expect(isTokenFresh(undefined)).toBe(false);
    expect(tokenSubject(`x.${Buffer.from('{"sub":"user-2"}').toString('base64url')}.y`)).toBe(
      'user-2',
    );
    expect(tokenSubject(token(1))).toBeUndefined();
    expect(tokenSubject('garbage')).toBeUndefined();
  });

  it('validates the BFF addresses', () => {
    expect(serverConfig({}).publicBffUrl).toBe('http://localhost:4000');
    expect(() => serverConfig({ BFF_URL: 'nope' })).toThrow();
  });

  it.each([
    [undefined, false, false],
    [undefined, true, true],
    ['true', false, true],
    ['false', true, false],
  ])('SDUI_DEV_PANEL=%s in a development build=%s shows the panel: %s', (value, dev, shown) => {
    expect(serverConfig({ SDUI_DEV_PANEL: value }, dev).devPanel).toBe(shown);
  });

  it('does not take the build kind from the run-time NODE_ENV', () => {
    expect(serverConfig({ NODE_ENV: 'development' }, false).devPanel).toBe(false);
  });
});
