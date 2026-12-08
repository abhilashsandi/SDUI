import {
  circuitBreaker,
  ConsecutiveBreaker,
  fallback,
  handleAll,
  timeout,
  TimeoutStrategy,
  wrap,
} from 'cockatiel';
import type { Logger } from 'pino';

export interface ResilienceOptions {
  timeoutMs: number;
  /** Consecutive failures that open the circuit. */
  failureThreshold: number;
  /** How long an open circuit waits before it tries the service again. */
  resetMs: number;
}

export type SectionPolicy = <T>(
  load: (signal: AbortSignal) => Promise<T>,
  logger: Logger,
) => Promise<T | undefined>;

/**
 * Timeout, circuit breaker and fallback for one section loader. Undefined means "degrade this
 * section". The breaker is per instance by design: each learns from its own calls (INV-8).
 */
export function createSectionPolicy(
  section: string,
  options: ResilienceOptions,
  logger: Logger,
): SectionPolicy {
  const breaker = circuitBreaker(handleAll, {
    halfOpenAfter: options.resetMs,
    breaker: new ConsecutiveBreaker(options.failureThreshold),
  });
  breaker.onBreak(() => logger.warn({ section }, 'circuit opened'));
  breaker.onReset(() => logger.info({ section }, 'circuit closed'));
  const guarded = wrap(breaker, timeout(options.timeoutMs, TimeoutStrategy.Aggressive));

  return (load, requestLogger) => {
    const degrade = fallback(handleAll, () => undefined);
    degrade.onFailure(({ reason }) => {
      const err = 'error' in reason ? reason.error : reason.value;
      requestLogger.error({ err, section }, 'section degraded');
    });
    return wrap(degrade, guarded).execute(({ signal }) => load(signal));
  };
}
