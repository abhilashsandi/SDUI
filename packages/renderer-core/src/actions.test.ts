import { describe, expect, it, vi } from 'vitest';
import { CallFailed, createActionHandlers, type ActionHandlers, type CallResult } from './actions.js';
import type { StateAccess } from './state.js';

function setup(result: CallResult = { ok: true }) {
  const calls: unknown[][] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };
  const handlers: ActionHandlers = {
    navigate: record('navigate'),
    openUrl: record('openUrl'),
    track: record('track'),
    reload: record('reload'),
    toast: record('toast'),
    dismiss: record('dismiss'),
    callApi: async (...args) => {
      record('callApi')(...args);
      return result;
    },
  };
  const values = new Map<string, unknown>();
  const state: StateAccess = { get: (path) => values.get(path), set: (path, value) => values.set(path, value) };
  const telemetry = vi.fn();
  const run = createActionHandlers({ handlers, state, telemetry });
  return { calls, values, telemetry, run };
}

describe('action handlers', () => {
  it.each<[keyof ActionHandlers, Record<string, unknown> | undefined, unknown[]]>([
    ['navigate', { route: 'offers', params: { a: 'b' } }, ['offers', { a: 'b' }]],
    ['openUrl', { url: 'https://www.example.com/' }, ['https://www.example.com/']],
    ['track', { event: 'seen' }, ['seen', undefined]],
    ['reload', undefined, []],
    ['toast', { message: 'Hi', color: 'success' }, ['Hi', 'success']],
    ['dismiss', {}, []],
  ])('runs %s', async (name, params, args) => {
    const { calls, run } = setup();
    await run[name](params as Record<string, unknown>);
    expect(calls).toEqual([[name, ...args]]);
  });

  it.each<[string, Record<string, unknown>]>([
    ['navigate', { route: 'admin' }],
    ['openUrl', { url: 'https://elsewhere.test/' }],
    ['toast', { message: 'Hi', script: 'x' }],
  ])('refuses %s with invalid params', async (name, params) => {
    const { calls, run, telemetry } = setup();
    await run[name as keyof ActionHandlers](params);
    expect(calls).toEqual([]);
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_invalid' }));
  });

  it('reports a failing handler and does not throw', async () => {
    const { run, telemetry } = setup();
    const failing = createActionHandlers({
      handlers: { ...({} as ActionHandlers), toast: () => Promise.reject(new Error('gone')) },
      state: { get: () => undefined, set: () => {} },
      telemetry,
    });
    await expect(failing.toast({ message: 'Hi' })).resolves.toBeUndefined();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_failed' }));
    void run;
  });
});

describe('callApi', () => {
  const params = { endpoint: 'profile.update', formId: 'profile', body: { displayName: 'Ravi', gone: undefined } };

  it('sends the body, leaving out values missing from state', async () => {
    const { calls, run } = setup();
    await run.callApi(params);
    expect(calls).toEqual([['callApi', 'profile.update', { displayName: 'Ravi' }]]);
  });

  it('puts field errors in state and throws, so json-render runs onError', async () => {
    const { run, values } = setup({ ok: false, fieldErrors: { displayName: 'Taken' } });
    await expect(run.callApi(params)).rejects.toBeInstanceOf(CallFailed);
    expect(values.get('/formErrors/profile')).toEqual({ displayName: 'Taken' });
  });

  it('clears old field errors before a call', async () => {
    const { run, values } = setup();
    values.set('/formErrors/profile', { displayName: 'Taken' });
    await run.callApi(params);
    expect(values.get('/formErrors/profile')).toEqual({});
  });

  it('treats a throwing backend as a failure', async () => {
    const { run, telemetry } = setup();
    const failing = createActionHandlers({
      handlers: { ...({} as ActionHandlers), callApi: () => Promise.reject(new Error('offline')) },
      state: { get: () => undefined, set: () => {} },
      telemetry,
    });
    await expect(failing.callApi(params)).rejects.toBeInstanceOf(CallFailed);
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_failed' }));
    void run;
  });

  it('sends a double press once', async () => {
    const { calls, run } = setup();
    await Promise.all([run.callApi(params), run.callApi(params)]);
    expect(calls).toHaveLength(1);
  });

  it('refuses an endpoint outside the allowlist', async () => {
    const { calls, run } = setup();
    await expect(run.callApi({ endpoint: 'users.delete' })).rejects.toBeInstanceOf(CallFailed);
    expect(calls).toEqual([]);
  });
});
