import type { ActionHandlers } from '@sdui/renderer-core';
import type { ScreenEnvelope } from '@sdui/schema';
import { vi } from 'vitest';

export const envelope = (elements: ScreenEnvelope['elements']): ScreenEnvelope => ({
  schemaVersion: 1,
  screenId: 'test',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  root: 'root',
  maxAgeSec: 0,
  elements,
});

export const stack = (children: string[]) => ({ id: 'root', type: 'Stack', props: {}, children });

export const text = (id: string, extra: object = {}) => ({
  id,
  type: 'Text',
  props: { text: `${id} text` },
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

export const formScreen = envelope({
  root: stack(['name', 'save']),
  name: {
    id: 'name',
    type: 'TextField',
    props: { formId: 'profile', name: 'displayName', label: 'Display name', value: 'Asha' },
    on: { submit: { type: 'callApi', endpoint: 'profile.update', formId: 'profile' } },
  },
  save: {
    id: 'save',
    type: 'Button',
    props: { label: 'Save' },
    on: {
      press: {
        type: 'callApi',
        endpoint: 'profile.update',
        formId: 'profile',
        onError: [{ type: 'toast', message: 'Not saved' }],
      },
    },
  },
});
