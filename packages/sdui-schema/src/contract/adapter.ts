/*
 * What a renderer supplies to run the contract suite. Nothing here names a platform: the
 * adapter renders a screen, reports what the user can perceive and triggers what the user can do.
 */
import type { Endpoint } from '../actions.js';
import type { ComponentType } from '../catalog.js';
import type { ScreenEnvelope } from '../screen.js';

export type CallOutcome = { ok: true } | { ok: false; fieldErrors?: Record<string, string> };
export type CallBody = Record<string, string | number | boolean>;

/** A renderer-health event, such as `node_unsupported`, `node_invalid` or `node_error`. */
export interface ContractEvent {
  type: string;
  /** The element's name in `spec.elements`. */
  nodeId?: string;
}

/** A basic action as the renderer performed it: its name and params, without `onSuccess`. */
export interface PerformedAction {
  action: string;
  params?: Record<string, unknown>;
}

/** The suite's side: the adapter passes everything the renderer does on to it. */
export interface ContractHost {
  /** A basic action the renderer performed, in the contract's own shape. */
  perform(action: PerformedAction): void;
  /** A backend call. Resolve the renderer's call with the returned outcome. */
  callApi(endpoint: Endpoint, body: CallBody): Promise<CallOutcome>;
  report(event: ContractEvent): void;
}

export interface ContractRenderOptions {
  host: ContractHost;
  /** If set, the adapter must make its component for this type throw while rendering. */
  failingType?: ComponentType;
}

export interface RenderedScreen {
  /**
   * Everything the user can read or hear, in screen order, as one string: texts, labels, button
   * names, field values, field errors and picture descriptions.
   */
  visibleText(): string;
  /** Presses the control named `label`. Resolves when the resulting actions have run. */
  press(label: string): Promise<void>;
  /** Replaces the value of the field labelled `label`. */
  change(label: string, value: string): Promise<void>;
  /** Submits from the field labelled `label`, as the keyboard's submit key does. */
  submit(label: string): Promise<void>;
  unmount(): void | Promise<void>;
}

export interface RendererAdapter {
  render(screen: ScreenEnvelope, options: ContractRenderOptions): Promise<RenderedScreen>;
}

export interface ContractCase {
  name: string;
  /** Rejects with a `ContractFailure` (or the renderer's own error) when the case fails. */
  run(adapter: RendererAdapter): Promise<void>;
}
