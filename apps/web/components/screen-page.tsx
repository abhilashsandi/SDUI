import type { Route } from '@sdui/schema';
import { cookies } from 'next/headers';
import caps from '../caps-manifest.json';
import { fetchScreen } from '../lib/api';
import { serverConfig } from '../lib/config';
import { TOKEN_COOKIE } from '../lib/token';
import { ScreenView } from './screen-view';

/** Fetches the screen on the server for every request, so the HTML already holds its text. */
export async function ScreenPage({
  route,
  params = {},
}: {
  route: Route;
  params?: Record<string, string>;
}) {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  const { bffUrl, publicBffUrl } = serverConfig();
  const initial = await fetchScreen(
    { baseUrl: bffUrl, capsHash: caps.hash, token: () => token },
    route,
    params,
  ).catch((error: unknown) => {
    console.error(`SSR of "${route}" failed:`, error instanceof Error ? error.message : error);
    return undefined;
  });

  return (
    <ScreenView
      route={route}
      params={params}
      initial={initial}
      fetchedAt={initial ? Date.now() : 0}
      bffUrl={publicBffUrl}
      capsHash={caps.hash}
    />
  );
}
