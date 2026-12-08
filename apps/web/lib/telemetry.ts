import type { ActionPayload, Telemetry } from '@sdui/renderer-core';

/** Where `track` actions go. Swap the adapter to use a real analytics SDK. */
export interface Analytics {
  track(event: string, properties?: ActionPayload): void;
}

export const consoleAnalytics: Analytics = {
  track: (event, properties) => console.info('[analytics]', event, properties ?? {}),
};

/** Renderer health: fallbacks, dropped nodes and failed actions. */
export const consoleTelemetry: Telemetry = (event) => console.warn('[sdui]', event);
