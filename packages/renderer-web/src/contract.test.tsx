/* Runs the shared renderer contract (`@sdui/schema/contract`) against this renderer. */
import type { ActionHandlers } from '@sdui/renderer-core';
import {
  rendererContractCases,
  type ContractHost,
  type RendererAdapter,
} from '@sdui/schema/contract';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, it } from 'vitest';
import { registry } from './registry.js';
import { Renderer } from './Renderer.js';
import type { Registry } from './types.js';

afterEach(cleanup);

const handlersFor = (host: ContractHost): ActionHandlers => ({
  navigate: (route, params) => host.perform({ action: 'navigate', params: { route, params } }),
  openUrl: (url) => host.perform({ action: 'openUrl', params: { url } }),
  track: (event, properties) => host.perform({ action: 'track', params: { event, properties } }),
  reload: () => host.perform({ action: 'reload' }),
  toast: (message, color) => host.perform({ action: 'toast', params: { message, color } }),
  dismiss: () => host.perform({ action: 'dismiss' }),
  callApi: (endpoint, body) => host.callApi(endpoint, body),
});

/** Text, picture descriptions and field values, in document order. */
function perceivable(node: Node): string[] {
  if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? ''];
  if (node instanceof HTMLImageElement) return [node.alt];
  if (node instanceof HTMLInputElement) return [node.value];
  return Array.from(node.childNodes).flatMap(perceivable);
}

/** Lets the whole chain of an action finish, then React apply what it changed. */
const settle = (interaction: () => unknown) =>
  act(async () => {
    interaction();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const webAdapter: RendererAdapter = {
  async render(screen, { host, failingType }) {
    const failing = () => {
      throw new Error('contract failure');
    };
    const components: Registry = failingType ? { ...registry, [failingType]: failing } : registry;
    const view = render(
      <Renderer
        spec={screen.spec}
        registry={components}
        handlers={handlersFor(host)}
        telemetry={host.report}
      />,
    );
    const page = within(view.container);
    const field = (label: string) => page.getByRole('textbox', { name: label });
    return {
      visibleText: () => perceivable(view.container).join(' '),
      press: (label) => settle(() => fireEvent.click(page.getByRole('button', { name: label }))),
      change: (label, value) =>
        settle(() => fireEvent.change(field(label), { target: { value } })),
      submit: (label) => settle(() => fireEvent.keyDown(field(label), { key: 'Enter' })),
      unmount: view.unmount,
    };
  },
};

describe('renderer-web meets the renderer contract', () => {
  it.each(rendererContractCases())('$name', ({ run }) => run(webAdapter));
});
