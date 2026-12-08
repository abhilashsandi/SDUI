import type { ActionHandlers } from '@sdui/renderer-core';
import { callEndpoint, type BffClient } from './api';
import { toPath } from './routes';
import type { Analytics } from './telemetry';

export interface WebPlatform {
  router: { push(path: string): void; back(): void };
  history: { length: number };
  open(url: string, target: string, features: string): unknown;
  reload(): Promise<void>;
  toast: ActionHandlers['toast'];
  analytics: Analytics;
  bff: BffClient;
}

/** Maps the contract's intents onto the browser and the Next router. */
export function createWebHandlers(web: WebPlatform): ActionHandlers {
  return {
    navigate: (route, params) => web.router.push(toPath(route, params)),
    openUrl: (url) => void web.open(url, '_blank', 'noopener,noreferrer'),
    track: (event, properties) => web.analytics.track(event, properties),
    reload: () => web.reload(),
    toast: (message, color) => web.toast(message, color),
    dismiss: () => (web.history.length > 1 ? web.router.back() : web.router.push('/')),
    callApi: (endpoint, body) => callEndpoint(web.bff, endpoint, body),
  };
}
