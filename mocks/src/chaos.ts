import type { MiddlewareHandler } from 'hono';

export const MAX_LATENCY_MS = 10_000;

/** Returns the delay in ms, capped, or null when the value is not a non-negative integer. */
export function parseLatency(raw: string | undefined): number | null {
  if (raw === undefined) return 0;
  return /^\d+$/.test(raw) ? Math.min(Number(raw), MAX_LATENCY_MS) : null;
}

/** Timers can fire slightly early, so wait until the full time has passed. */
async function sleep(ms: number): Promise<void> {
  const end = performance.now() + ms;
  for (let left = ms; left > 0; left = end - performance.now()) {
    await new Promise((resolve) => setTimeout(resolve, Math.ceil(left)));
  }
}

/** `?lat=<ms>` delays the response and `?fail=1` fails it. Without `lat`, `defaultMs` applies. */
export const chaos =
  (defaultMs = 0): MiddlewareHandler =>
  async (c, next) => {
    const raw = c.req.query('lat');
    const latency = raw === undefined ? defaultMs : parseLatency(raw);
    if (latency === null) return c.json({ error: 'invalid_lat' }, 400);
    await sleep(latency);
    if (c.req.query('fail') === '1') return c.json({ error: 'injected_failure' }, 503);
    await next();
  };
