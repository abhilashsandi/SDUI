import { context, metrics, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources';
import { MeterProvider } from '@opentelemetry/sdk-metrics';
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import type { Logger } from 'pino';

export interface TelemetryOptions {
  host: string;
  /** Prometheus scrapes this port; 0 turns metrics off. Not for the public network. */
  metricsPort: number;
  /** Traces are exported only when set. */
  otlpEndpoint: string | undefined;
  logger: Logger;
}

/** Call before the app is created: instruments are taken from the providers set here. */
export function startTelemetry({ host, metricsPort, otlpEndpoint, logger }: TelemetryOptions) {
  const closers: (() => Promise<void>)[] = [];
  const resource = defaultResource().merge(resourceFromAttributes({ 'service.name': 'bff' }));
  if (metricsPort > 0) {
    const exporter = new PrometheusExporter({ host, port: metricsPort }, (err) => {
      if (err) logger.error({ err, metricsPort }, 'metrics endpoint failed to start');
      else logger.info({ metricsPort }, 'metrics listening');
    });
    const provider = new MeterProvider({ resource, readers: [exporter] });
    closers.push(() => provider.shutdown());
    metrics.setGlobalMeterProvider(provider);
  }
  if (otlpEndpoint) {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    // The exporter reads OTEL_EXPORTER_OTLP_ENDPOINT itself and adds the traces path.
    const exporter = new OTLPTraceExporter();
    const spanProcessors = [new BatchSpanProcessor({ exporter })];
    const provider = new TracerProvider({ resource, spanProcessors });
    closers.push(() => provider.shutdown());
    trace.setGlobalTracerProvider(provider);
  }
  /** Flushes buffered spans and closes the metrics port. */
  return async () => {
    await Promise.allSettled(closers.map((close) => close()));
  };
}
