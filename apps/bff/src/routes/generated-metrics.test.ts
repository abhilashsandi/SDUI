import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { MeterProvider } from '@opentelemetry/sdk-metrics';
import { describe, expect, it } from 'vitest';
import { setup } from '../test-app.fixtures.js';

const PATH = '/v1/screens/home/generated';

describe('generated screen metrics (CAP-8)', () => {
  it('can be scraped for totals, fallbacks by reason and latency', async () => {
    const exporter = new PrometheusExporter({ preventServerStart: true });
    const meter = new MeterProvider({ readers: [exporter] }).getMeter('test');
    const { authorized, writeFlags } = setup({ meter });
    await authorized(PATH);
    await authorized(PATH);
    writeFlags({ 'llm.screens': { default: 'off' } });
    await authorized(PATH);

    const server = createServer((request, response) =>
      exporter.getMetricsRequestHandler(request, response),
    );
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    const text = await (await fetch(`http://localhost:${port}/metrics`)).text();
    server.close();

    const value = (name: string, ...labels: string[]) =>
      text
        .split('\n')
        .filter((line) => line.startsWith(`${name}{`))
        .filter((line) => labels.every((label) => line.includes(label)))
        .reduce((sum, line) => sum + Number(line.split('} ')[1]), 0);
    expect(value('sdui_generated_requests_total')).toBe(3);
    expect(value('sdui_generated_requests_total', 'cache="hit"')).toBe(1);
    expect(value('sdui_generated_fallbacks_total', 'reason="flag_off"')).toBe(1);
    expect(value('sdui_generated_duration_seconds_count')).toBe(3);
    expect(value('sdui_generated_duration_seconds_bucket', 'le="2.6"')).toBe(3);
    expect(value('sdui_llm_call_duration_seconds_count', 'outcome="ok"')).toBe(1);
  });
});
