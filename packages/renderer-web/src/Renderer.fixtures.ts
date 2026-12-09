import type { ActionHandlers } from '@sdui/renderer-core';
import type { EnvelopeSpec } from '@sdui/schema';
import { vi } from 'vitest';

type Elements = EnvelopeSpec['elements'];

export const spec = (elements: Elements, state?: Record<string, unknown>): EnvelopeSpec => ({
  root: 'root',
  elements,
  ...(state && { state }),
});

export const stack = (children: string[]) => ({ type: 'Stack', props: {}, children });

export const text = (name: string, extra: object = {}) => ({
  type: 'Text',
  props: { text: `${name} text` },
  ...extra,
});

export function handlers(overrides: Partial<ActionHandlers> = {}): ActionHandlers {
  return {
    navigate: vi.fn(),
    openUrl: vi.fn(),
    track: vi.fn(),
    reload: vi.fn(),
    toast: vi.fn(),
    dismiss: vi.fn(),
    callApi: vi.fn(async () => ({ ok: true as const })),
    ...overrides,
  };
}

const save = {
  action: 'callApi',
  params: {
    endpoint: 'profile.update',
    formId: 'profile',
    body: { displayName: { $state: '/profile/displayName' } },
  },
  onError: { action: 'toast', params: { message: 'Not saved' } },
};

export const formSpec = spec(
  {
    root: stack(['name', 'save']),
    name: {
      type: 'TextField',
      props: {
        formId: 'profile',
        name: 'displayName',
        label: 'Display name',
        value: { $bindState: '/profile/displayName' },
      },
      on: { submit: save },
    },
    save: { type: 'Button', props: { label: 'Save' }, on: { press: save } },
  },
  { profile: { displayName: 'Asha' } },
);
