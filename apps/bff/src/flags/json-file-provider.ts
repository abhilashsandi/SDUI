import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  FlagNotFoundError,
  TypeMismatchError,
  type Provider,
  type ResolutionDetails,
} from '@openfeature/server-sdk';
import { z } from 'zod';

export const Flag = z
  .strictObject({
    default: z.string().min(1),
    /** Percentage of users per variant; everyone else gets `default`. */
    rollout: z.record(z.string(), z.number().min(0).max(100)).default({}),
  })
  .refine(
    (flag) => Object.values(flag.rollout).reduce((sum, share) => sum + share, 0) <= 100,
    'rollout adds up to more than 100',
  );

export const FlagFile = z.record(z.string(), Flag);

export type Flag = z.infer<typeof Flag>;

/** A stable position in [0, 100) for this user and flag. */
export function bucket(flagKey: string, userId: string): number {
  const digest = createHash('sha256').update(`${flagKey}:${userId}`).digest();
  return (digest.readUInt32BE(0) % 10_000) / 100;
}

/** Sticky: raising a share only adds users, so nobody flaps between variants. */
export function pickVariant(flag: Flag, flagKey: string, userId: string | undefined): string {
  if (userId === undefined) return flag.default;
  const position = bucket(flagKey, userId);
  let end = 0;
  for (const [variant, share] of Object.entries(flag.rollout)) {
    end += share;
    if (position < end) return variant;
  }
  return flag.default;
}

export const stringsOnly = async (): Promise<never> => {
  throw new TypeMismatchError('only string variants are supported');
};

/** An OpenFeature provider over one JSON file, read on every evaluation so edits apply at once. */
export function createJsonFileProvider(path: string): Provider {
  return {
    runsOn: 'server',
    metadata: { name: 'json-file' },
    async resolveStringEvaluation(flagKey, _default, context): Promise<ResolutionDetails<string>> {
      const flags = FlagFile.parse(JSON.parse(await readFile(path, 'utf8')));
      const flag = Object.hasOwn(flags, flagKey) ? flags[flagKey] : undefined;
      if (!flag) throw new FlagNotFoundError(`no flag "${flagKey}"`);
      return { value: pickVariant(flag, flagKey, context.targetingKey), reason: 'SPLIT' };
    },
    resolveBooleanEvaluation: stringsOnly,
    resolveNumberEvaluation: stringsOnly,
    resolveObjectEvaluation: stringsOnly,
  };
}
