import type { Meter } from '@opentelemetry/api';

/** The deadline is 2.5 s, so the buckets are dense around it. */
const SECONDS = [0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.4, 2.5, 2.6, 3, 5];

/**
 * Fallback rate is fallbacks over requests; p95 comes from the duration histogram. Label values
 * come from fixed lists, never from a user or the model.
 */
export function createGeneratedMetrics(meter: Meter) {
  const advice = { explicitBucketBoundaries: SECONDS };
  const requests = meter.createCounter('sdui.generated.requests', {
    description: 'Generated screen requests',
  });
  const fallbacks = meter.createCounter('sdui.generated.fallbacks', {
    description: 'Generated screen requests answered with the template',
  });
  const duration = meter.createHistogram('sdui.generated.duration_seconds', {
    description: 'Time to answer a generated screen request',
    advice,
  });
  const modelCalls = meter.createHistogram('sdui.llm.call.duration_seconds', {
    description: 'Time spent in one model call',
    advice,
  });
  const dropped = meter.createCounter('sdui.llm.dropped_offers', {
    description: 'Offers named by the model that were dropped',
  });

  return {
    request(result: { screen: string; reason?: string; cache: string; seconds: number }) {
      const { screen, reason, cache, seconds } = result;
      const source = reason === undefined ? 'llm' : 'fallback';
      requests.add(1, { screen, source, cache });
      if (reason !== undefined) fallbacks.add(1, { screen, reason });
      duration.record(seconds, { screen, source });
    },
    modelCall: (seconds: number, outcome: string) => modelCalls.record(seconds, { outcome }),
    droppedOffers: (count: number) => dropped.add(count),
  };
}

export type GeneratedMetrics = ReturnType<typeof createGeneratedMetrics>;
