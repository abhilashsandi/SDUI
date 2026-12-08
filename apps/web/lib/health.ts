import { z } from 'zod';

const BffUrl = z.url({ protocol: /^https?$/ }).default('http://localhost:4000');
const Health = z.object({ status: z.literal('ok') });

export type BffHealth = { up: true } | { up: false; reason: string };

/** Server-side only. The browser never needs the BFF's address for this. */
export async function getBffHealth(
  bffUrl: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<BffHealth> {
  const base = BffUrl.safeParse(bffUrl);
  if (!base.success) return { up: false, reason: 'BFF_URL is not a valid http(s) URL' };

  try {
    const response = await fetcher(new URL('/healthz', base.data), {
      cache: 'no-store',
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return { up: false, reason: `BFF answered ${response.status}` };
    const body = Health.safeParse(await response.json());
    return body.success ? { up: true } : { up: false, reason: 'unexpected health response' };
  } catch {
    return { up: false, reason: 'BFF is unreachable' };
  }
}
