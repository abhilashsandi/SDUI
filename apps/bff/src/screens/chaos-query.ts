import { z } from 'zod';
import type { Chaos } from '../upstream.js';

const Service = z.enum(['offers', 'profile']);
const Latency = z.string().regex(/^(offers|profile):\d{1,5}$/);

/** `?fail=offers` and `?lat=profile:2000`, each repeatable. Anything else is ignored. */
export function parseChaos(fail: readonly string[], lat: readonly string[]): Chaos {
  const chaos: Chaos = {};
  for (const value of fail) {
    const service = Service.safeParse(value).data;
    if (service) chaos[service] = { ...chaos[service], fail: true };
  }
  for (const value of lat) {
    if (!Latency.safeParse(value).success) continue;
    const [name, ms] = value.split(':');
    const service = Service.parse(name);
    chaos[service] = { ...chaos[service], latencyMs: Number(ms) };
  }
  return chaos;
}
