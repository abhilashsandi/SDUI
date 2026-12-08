import type { Redis } from './client.js';

/** How long commands are refused after one timed out. */
export const HUNG_COOLDOWN_MS = 1000;

type Guard = <T>(command: () => Promise<T>) => Promise<T>;

const guards = new WeakMap<Redis, Guard>();

const isTimeout = (err: unknown) => err instanceof Error && err.message === 'Command timed out';

/**
 * Runs Redis commands through one breaker per client. A refused connection already fails at once,
 * but a Redis that accepts and never answers would cost `REDIS_TIMEOUT_MS` for every command of
 * every request. After a timeout, commands fail at once for `HUNG_COOLDOWN_MS`; then one command
 * at a time tries again until one succeeds.
 */
export function guarded(redis: Redis): Guard {
  let guard = guards.get(redis);
  if (guard) return guard;
  let refuseUntil = 0;
  let tripped = false;
  let probing = false;
  guard = async (command) => {
    if (Date.now() < refuseUntil || probing) throw new Error('redis is not answering; skipped');
    const probe = tripped;
    probing = probe;
    try {
      const result = await command();
      tripped = false;
      return result;
    } catch (err) {
      if (isTimeout(err)) {
        tripped = true;
        refuseUntil = Date.now() + HUNG_COOLDOWN_MS;
      }
      throw err;
    } finally {
      if (probe) probing = false;
    }
  };
  guards.set(redis, guard);
  return guard;
}
