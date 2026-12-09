import {
  ACTION_PARAMS,
  type ActionName,
  type ActionParams,
  type ColorToken,
  type Endpoint,
  type Route,
} from '@sdui/schema';
import { formErrorsPath, type StateAccess } from './state.js';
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

/** json-render's handler map: one function per action name, given that action's params. */
export type JsonRenderHandlers = Record<ActionName, (params: Record<string, unknown>) => Promise<void>>;

export interface ActionHandlerOptions {
  handlers: ActionHandlers;
  state: StateAccess;
  telemetry?: Telemetry;
}

/** Thrown by `callApi` when the call fails, so that json-render runs the action's `onError`. */
export class CallFailed extends Error {
  override name = 'CallFailed';
}

const isScalar = (value: unknown): value is string | number | boolean =>
  ['string', 'number', 'boolean'].includes(typeof value);

/**
 * The handlers to give json-render. They check each action's params again (json-render has
 * filled in `$state` by now), then call the platform's handlers. A failing handler is reported,
 * and only a failed `callApi` is passed on to json-render, to run `onError`.
 */
export function createActionHandlers({
  handlers,
  state,
  telemetry,
}: ActionHandlerOptions): JsonRenderHandlers {
  const report = safeTelemetry(telemetry);
  const pending = new Set<string>();

  const failed = (name: string, error: unknown) =>
    report({
      type: 'action_failed',
      message: `${name}: ${error instanceof Error ? error.message : String(error)}`,
    });

  /** The params if the contract allows them, else undefined. */
  function paramsOf(name: ActionName, params: unknown): unknown {
    const result = ACTION_PARAMS[name].safeParse(params);
    if (result.success) return result.data;
    report({ type: 'action_invalid', message: name });
    return undefined;
  }

  const basic =
    <N extends Exclude<ActionName, 'callApi'>>(
      name: N,
      run: (params: NonNullable<ActionParams<N>>) => Done,
    ) =>
    async (raw: Record<string, unknown>) => {
      const params = paramsOf(name, raw);
      if (params === undefined && raw !== undefined) return;
      try {
        await run((params ?? {}) as NonNullable<ActionParams<N>>);
      } catch (error) {
        failed(name, error);
      }
    };

  async function callApi(raw: Record<string, unknown>): Promise<void> {
    // json-render has filled in `$state`. A value missing from state is left out.
    const body = Object.fromEntries(
      Object.entries((raw?.body as Record<string, unknown> | undefined) ?? {}).filter(([, value]) =>
        isScalar(value),
      ),
    );
    const params = paramsOf('callApi', { ...raw, ...(raw?.body !== undefined && { body }) }) as
      | ActionParams<'callApi'>
      | undefined;
    if (!params) throw new CallFailed('invalid callApi');
    const { endpoint, formId } = params;
    // One call at a time per endpoint and body, so a double press submits once.
    const key = JSON.stringify([endpoint, formId, body]);
    if (pending.has(key)) return;
    pending.add(key);
    try {
      if (formId !== undefined) state.set(formErrorsPath(formId), {});
      let result: CallResult;
      try {
        result = await handlers.callApi(endpoint, body as ActionPayload);
      } catch (error) {
        failed(`callApi ${endpoint}`, error);
        result = { ok: false };
      }
      if (result.ok) return;
      if (formId !== undefined && result.fieldErrors) {
        state.set(formErrorsPath(formId), { ...result.fieldErrors });
      }
      throw new CallFailed(endpoint);
    } finally {
      pending.delete(key);
    }
  }

  return {
    navigate: basic('navigate', ({ route, params }) => handlers.navigate(route, params)),
    openUrl: basic('openUrl', ({ url }) => handlers.openUrl(url)),
    track: basic('track', ({ event, properties }) => handlers.track(event, properties)),
    reload: basic('reload', () => handlers.reload()),
    toast: basic('toast', ({ message, color }) => handlers.toast(message, color)),
    dismiss: basic('dismiss', () => handlers.dismiss()),
    callApi,
  };
}
