import type { Action } from '@sdui/schema';
import { describe, expect, it, vi } from 'vitest';
import { createDispatcher, type ActionHandlers, type CallResult } from './actions.js';
import { createFormStore } from './forms.js';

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
  const forms = createFormStore([{ formId: 'f', name: 'displayName', value: 'Asha' }]);
  const telemetry = vi.fn();
  const dispatch = createDispatcher({ handlers, forms, telemetry });
  return { calls, forms, handlers, telemetry, dispatch };
}

describe('dispatcher', () => {
  const eight: [Action, string][] = [
    [{ type: 'navigate', route: 'offers' }, 'navigate'],
    [{ type: 'openUrl', url: 'https://www.example.com/' }, 'openUrl'],
    [{ type: 'track', event: 'seen' }, 'track'],
    [{ type: 'reload' }, 'reload'],
    [{ type: 'toast', message: 'Hi' }, 'toast'],
    [{ type: 'dismiss' }, 'dismiss'],
    [{ type: 'callApi', endpoint: 'offers.claim' }, 'callApi'],
    [{ type: 'sequence', actions: [{ type: 'reload' }] }, 'reload'],
  ];

  it.each(eight)('maps %j to a handler', async (action, handler) => {
    const { calls, dispatch } = setup();
    await dispatch(action);
    expect(calls.map(([name]) => name)).toEqual([handler]);
  });

  it('runs a sequence in order, past a failing handler', async () => {
    const { handlers, telemetry, dispatch } = setup();
    const order: string[] = [];
    handlers.track = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('track');
    };
    handlers.reload = () => {
      throw new Error('boom');
    };
    handlers.dismiss = () => void order.push('dismiss');
    await dispatch({
      type: 'sequence',
      actions: [{ type: 'track', event: 'a' }, { type: 'reload' }, { type: 'dismiss' }],
    });
    expect(order).toEqual(['track', 'dismiss']);
    expect(telemetry).toHaveBeenCalledWith({ type: 'action_failed', message: 'reload: boom' });
  });

  const submit: Action = {
    type: 'callApi',
    endpoint: 'profile.update',
    payload: { source: 'form', displayName: 'ignored' },
    formId: 'f',
    onSuccess: [{ type: 'toast', message: 'Saved' }],
    onError: [{ type: 'toast', message: 'Not saved' }],
  };

  it('sends the payload merged with the form values, then runs onSuccess', async () => {
    const { calls, forms, dispatch } = setup();
    forms.setValue('f', 'displayName', 'Ravi');
    await dispatch(submit);
    expect(calls).toEqual([
      ['callApi', 'profile.update', { source: 'form', displayName: 'Ravi' }],
      ['toast', 'Saved', undefined],
    ]);
  });

  it('puts field errors on the form and runs onError', async () => {
    const { calls, forms, dispatch } = setup({
      ok: false,
      fieldErrors: { displayName: 'Required' },
    });
    await dispatch(submit);
    expect(forms.getError('f', 'displayName')).toBe('Required');
    expect(calls.at(-1)).toEqual(['toast', 'Not saved', undefined]);
    forms.setValue('f', 'displayName', 'x');
    expect(forms.getError('f', 'displayName')).toBeUndefined();
  });

  it('runs onError when the call itself throws', async () => {
    const { calls, handlers, dispatch } = setup();
    handlers.callApi = () => Promise.reject(new Error('offline'));
    await expect(dispatch(submit)).resolves.toBeUndefined();
    expect(calls).toEqual([['toast', 'Not saved', undefined]]);
  });

  it('submits once while a call is pending', async () => {
    const { handlers, dispatch } = setup();
    const callApi = vi.fn(async (): Promise<CallResult> => ({ ok: true }));
    handlers.callApi = callApi;
    await Promise.all([dispatch(submit), dispatch(submit)]);
    await dispatch(submit);
    expect(callApi).toHaveBeenCalledTimes(2);
  });
});
