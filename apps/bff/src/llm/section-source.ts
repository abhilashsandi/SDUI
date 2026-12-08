import { createHash } from 'node:crypto';
import { COMPONENT_TYPES } from '@sdui/schema';
import type { Logger } from 'pino';
import type { CacheStore } from '../adapters/cache-store.js';
import { OUTPUT_JSON_SCHEMA, SYSTEM_PROMPT } from './prompt.js';
import { LlmError, type LlmInput, type LlmProvider } from './provider.js';
import { ModelOutput, pruneSections, type Section } from './sections.js';

export interface SectionSourceOptions {
  provider: LlmProvider;
  cache: CacheStore;
  cacheTtlSec: number;
  /**
   * Off (undefined) by default: a call ends with the deadline of the request that started it.
   * When set, the call runs on its own signal for up to this long, so an answer that comes after
   * the request was served the template still fills the cache. The request never waits longer.
   */
  backgroundTimeoutMs?: number | undefined;
}

export interface Sections {
  sections: Section[];
  /** `shared` waited for a call that another request had already started. */
  cache: 'hit' | 'miss' | 'shared';
  /** Identifies the prompt and catalog the sections came from. */
  rev: string;
}

export interface SectionHooks {
  logger: Logger;
  /** The model named offers that do not exist or repeated one. */
  onDropped(count: number): void;
  /** One real model call ended. */
  onModelCall(seconds: number, outcome: string): void;
}

const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);

/** Rejects as soon as the signal aborts, even if the work ignores it. */
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new LlmError('timeout'));
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    void work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Validated sections from the cache or the model. A failure is thrown, usually as `LlmError`. */
export function createSectionSource({
  provider,
  cache,
  cacheTtlSec,
  backgroundTimeoutMs,
}: SectionSourceOptions) {
  const promptRev = digest([SYSTEM_PROMPT, OUTPUT_JSON_SCHEMA, provider.id]);
  // Per instance by design: it only saves duplicate calls, so replicas need not share it.
  const inFlight = new Map<string, Promise<Section[]>>();

  async function readCache(key: string, ids: string[], logger: Logger, signal: AbortSignal) {
    try {
      const stored = await abortable(cache.get(key), signal);
      if (stored === undefined) return undefined;
      const parsed = ModelOutput.safeParse(stored);
      const usable = parsed.success ? pruneSections(parsed.data.sections, ids) : undefined;
      if (usable && usable.dropped === 0) return usable.sections;
      logger.error({ cacheKey: key }, 'ignored a bad cache entry');
    } catch (err) {
      logger.error({ err, cacheKey: key }, 'cache read failed');
    }
    return undefined;
  }

  /** The model's answer, validated, with only offers that exist. */
  function check(raw: unknown, ids: string[], hooks: SectionHooks): Section[] {
    const parsed = ModelOutput.safeParse(raw);
    if (!parsed.success) {
      // Paths and codes only: the text itself is unchecked model output.
      const issues = parsed.error.issues.slice(0, 10);
      throw new LlmError('invalid_output', {
        issues: issues.map((issue) => `${issue.path.join('.')}: ${issue.code}`),
      });
    }
    const { sections, dropped } = pruneSections(parsed.data.sections, ids);
    if (dropped > 0) {
      hooks.logger.warn({ dropped }, 'dropped offers the model made up or repeated');
      hooks.onDropped(dropped);
    }
    if (sections.length === 0) throw new LlmError('empty_output');
    return sections;
  }

  async function callModel(key: string, input: LlmInput, signal: AbortSignal, hooks: SectionHooks) {
    const started = performance.now();
    let outcome = 'ok';
    try {
      const raw = await abortable(provider.generate(input, signal), signal);
      const sections = check(
        raw,
        input.offers.map((offer) => offer.id),
        hooks,
      );
      // Not awaited: a slow cache must not hold up an answer that is ready.
      void cache
        .set(key, { sections }, cacheTtlSec)
        .catch((err: unknown) => hooks.logger.error({ err }, 'cache write failed'));
      return sections;
    } catch (error) {
      outcome = error instanceof LlmError ? error.reason : 'provider_error';
      throw error;
    } finally {
      hooks.onModelCall((performance.now() - started) / 1000, outcome);
    }
  }

  return async (input: LlmInput, signal: AbortSignal, hooks: SectionHooks): Promise<Sections> => {
    const { screenId, segment, locale, offers } = input;
    const catalogRev = digest([COMPONENT_TYPES, offers]);
    const rev = `${promptRev}-${catalogRev}`;
    const key = `generated:${JSON.stringify([screenId, segment, locale, catalogRev, promptRev])}`;
    const ids = offers.map((offer) => offer.id);

    const cached = await readCache(key, ids, hooks.logger, signal);
    if (cached) return { sections: cached, cache: 'hit', rev };

    const running = inFlight.get(key);
    if (running) return { sections: await abortable(running, signal), cache: 'shared', rev };

    if (signal.aborted) throw new LlmError('timeout');
    // By default the first request's deadline ends the call; those that join never wait longer.
    const callSignal =
      backgroundTimeoutMs === undefined ? signal : AbortSignal.timeout(backgroundTimeoutMs);
    const call = callModel(key, input, callSignal, hooks).finally(() => inFlight.delete(key));
    inFlight.set(key, call);
    return { sections: await abortable(call, signal), cache: 'miss', rev };
  };
}
