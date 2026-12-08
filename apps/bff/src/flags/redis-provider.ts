import { FlagNotFoundError, type Provider, type ResolutionDetails } from '@openfeature/server-sdk';
import type { Redis } from '../adapters/redis/client.js';
import { guarded } from '../adapters/redis/guard.js';
import type { RedisKeys } from '../adapters/redis/keys.js';
import { Flag, pickVariant, stringsOnly } from './json-file-provider.js';

export interface RedisFlagOptions {
  /** How long a replica reuses what it read; a flip reaches every replica within this time. */
  cacheTtlMs: number;
  now?: () => number;
}

/** The same flags and sticky rollout as the file provider, from one Redis hash. */
export function createRedisFlagProvider(
  redis: Redis,
  keys: RedisKeys,
  { cacheTtlMs, now = Date.now }: RedisFlagOptions,
): Provider {
  const run = guarded(redis);
  let cached: { flags: Promise<Record<string, string>>; expiresAt: number } | undefined;

  function read(): Promise<Record<string, string>> {
    if (cached && cached.expiresAt > now()) return cached.flags;
    const entry = { flags: run(() => redis.hgetall(keys.flags)), expiresAt: now() + cacheTtlMs };
    cached = entry;
    // A failed read is not kept: the next request asks again.
    entry.flags.catch(() => {
      if (cached === entry) cached = undefined;
    });
    return entry.flags;
  }

  return {
    runsOn: 'server',
    metadata: { name: 'redis' },
    async resolveStringEvaluation(flagKey, _default, context): Promise<ResolutionDetails<string>> {
      const flags = await read();
      const json = Object.hasOwn(flags, flagKey) ? flags[flagKey] : undefined;
      if (json === undefined) throw new FlagNotFoundError(`no flag "${flagKey}"`);
      const flag = Flag.parse(JSON.parse(json));
      return { value: pickVariant(flag, flagKey, context.targetingKey), reason: 'SPLIT' };
    },
    resolveBooleanEvaluation: stringsOnly,
    resolveNumberEvaluation: stringsOnly,
    resolveObjectEvaluation: stringsOnly,
  };
}
