import type { Route } from '@sdui/schema';
import { cookies } from 'next/headers';
import caps from '../caps-manifest.json';
import { fetchScreen, UpdateRequiredError } from '../lib/api';
import { serverConfig } from '../lib/config';
import { TOKEN_COOKIE, tokenSubject } from '../lib/token';
import { ScreenView } from './screen-view';

/**
 * Fetches the screen on the server for every request, so the HTML already holds its text.
 * If that fails, the browser takes over: it retries and can show its last-good copy.
 */
export async function ScreenPage({
  route,
  params = {},
  generated = false,
}: {
  route: Route;
  params?: Record<string, string>;
  generated?: boolean;
}) {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  const { bffUrl, publicBffUrl, devPanel } = serverConfig();
  let updateRequired = false;
  const initial = await fetchScreen(
    { baseUrl: bffUrl, capsHash: caps.hash, token: () => token },
    route,
    params,
    generated,
  ).catch((error: unknown) => {
    updateRequired = error instanceof UpdateRequiredError;
    console.error(`SSR of "${route}" failed:`, error instanceof Error ? error.message : error);
    return undefined;
  });

  return (
    <ScreenView
      route={route}
      params={params}
      generated={generated}
      userId={tokenSubject(token)}
      initial={initial}
      updateRequired={updateRequired}
      fetchedAt={initial ? Date.now() : 0}
      bffUrl={publicBffUrl}
      capsHash={caps.hash}
      devPanel={devPanel}
    />
  );
}
