import { randomUUID } from 'node:crypto';
import { OpenFeature, type Provider } from '@openfeature/server-sdk';
import type { Logger } from 'pino';

export interface FlagContext {
  userId: string;
  segment: string;
  locale: string;
}

/** Shared flag state (INV-9). Swap the OpenFeature provider to change where flags live. */
export interface FlagProvider {
  /** The user's variant. The first of `allowed` is the default, used when anything is wrong. */
  variant<T extends string>(
    flagKey: string,
    allowed: readonly [T, ...T[]],
    context: FlagContext,
  ): Promise<T>;
}

const silent = { error() {}, warn() {}, info() {}, debug() {} };

export function createFlagProvider(provider: Provider, logger: Logger): FlagProvider {
  // OpenFeature is a process-wide registry; a domain of our own keeps apps apart.
  const domain = `bff-${randomUUID()}`;
  OpenFeature.setProvider(domain, provider);
  const client = OpenFeature.getClient(domain);
  // Failures are logged below, as structured lines.
  client.setLogger(silent);

  return {
    async variant(flagKey, allowed, { userId, segment, locale }) {
      const [fallback] = allowed;
      const details = await client.getStringDetails(flagKey, fallback, {
        targetingKey: userId,
        segment,
        locale,
      });
      if (details.errorCode) {
        const { errorCode, errorMessage } = details;
        logger.error({ flagKey, errorCode, errorMessage }, 'flag error, using the default');
        return fallback;
      }
      const value = allowed.find((item) => item === details.value);
      if (value === undefined) {
        logger.error({ flagKey, value: details.value }, 'unknown variant, using the default');
        return fallback;
      }
      return value;
    },
  };
}
