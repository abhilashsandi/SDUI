import type { Action, BasicAction, ColorToken, Endpoint, Route } from '@sdui/schema';
import type { FormStore } from './forms.js';
import { safeTelemetry, type Telemetry } from './telemetry.js';

export type CallResult = { ok: true } | { ok: false; fieldErrors?: Record<string, string> };
export type ActionPayload = Record<string, string | number | boolean>;
type Done = void | Promise<void>;

/** What each client implements to map intents onto its platform. */
export interface ActionHandlers {
  navigate(route: Route, params?: Record<string, string>): Done;
  openUrl(url: string): Done;
  track(event: string, properties?: ActionPayload): Done;
  reload(): Done;
  toast(message: string, color?: ColorToken): Done;
  dismiss(): Done;
  callApi(endpoint: Endpoint, body: ActionPayload): Promise<CallResult>;
}

export interface DispatcherOptions {
  handlers: ActionHandlers;
  forms: FormStore;
  telemetry?: Telemetry;
}

export type Dispatch = (action: Action) => Promise<void>;

/** Runs actions. It never rejects: a failing handler is reported and the screen carries on. */
export function createDispatcher({ handlers, forms, telemetry }: DispatcherOptions): Dispatch {
  const report = safeTelemetry(telemetry);
  const pending = new Set<string>();

  const failed = (action: string, error: unknown) =>
    report({
      type: 'action_failed',
      message: `${action}: ${error instanceof Error ? error.message : String(error)}`,
    });

  async function basic(action: BasicAction): Promise<void> {
    try {
      switch (action.type) {
        case 'navigate':
          return await handlers.navigate(action.route, action.params);
        case 'openUrl':
          return await handlers.openUrl(action.url);
        case 'track':
          return await handlers.track(action.event, action.properties);
        case 'reload':
          return await handlers.reload();
        case 'toast':
          return await handlers.toast(action.message, action.color);
        case 'dismiss':
          return await handlers.dismiss();
      }
    } catch (error) {
      failed(action.type, error);
    }
  }

  async function inOrder(actions: readonly BasicAction[] = []): Promise<void> {
    for (const action of actions) await basic(action);
  }

  async function callApi(action: Extract<Action, { type: 'callApi' }>): Promise<void> {
    const { endpoint, formId, payload } = action;
    // One call at a time per endpoint, form and payload, so a double press submits once.
    const key = JSON.stringify([endpoint, formId, payload]);
    if (pending.has(key)) return;
    pending.add(key);
    try {
      const body = { ...payload, ...(formId !== undefined && forms.getValues(formId)) };
      if (formId !== undefined) forms.setErrors(formId, {});
      let result: CallResult;
      try {
        result = await handlers.callApi(endpoint, body);
      } catch (error) {
        failed(`callApi ${endpoint}`, error);
        result = { ok: false };
      }
      if (result.ok) return await inOrder(action.onSuccess);
      if (formId !== undefined && result.fieldErrors) forms.setErrors(formId, result.fieldErrors);
      await inOrder(action.onError);
    } finally {
      pending.delete(key);
    }
  }

  return async (action) => {
    if (action.type === 'callApi') return callApi(action);
    if (action.type === 'sequence') return inOrder(action.actions);
    return basic(action);
  };
}
