'use client';

import { createStateStore, JSONUIProvider, Renderer as JsonRenderer, type ComponentRegistry, type Spec } from '@json-render/react';
import {
  createActionHandlers,
  safeTelemetry,
  sanitizeSpec,
  stateChanges,
  type ActionHandlers,
  type Telemetry,
} from '@sdui/renderer-core';
import type { EnvelopeSpec } from '@sdui/schema';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RendererContext } from './context.js';
import { NAME_KEY, Node } from './Node.js';
import { registry as defaultRegistry } from './registry.js';
import type { Registry } from './types.js';

export interface RendererProps {
  /** The screen's json-render spec: `screen.spec` from the BFF. */
  spec: EnvelopeSpec;
  handlers: ActionHandlers;
  telemetry?: Telemetry;
  registry?: Registry;
}

/**
 * Draws a screen with json-render. Around it: `sanitizeSpec` removes what this client cannot
 * draw, our action handlers run what the user does, and json-render's state store holds forms.
 */
export function Renderer(props: RendererProps) {
  const { spec, registry = defaultRegistry } = props;
  const safe = useMemo(() => sanitizeSpec(spec, (type) => Object.hasOwn(registry, type)), [spec, registry]);
  const jsonSpec = useMemo<Spec | null>(() => {
    if (safe.root === undefined) return null;
    // Each element carries its name, for telemetry.
    const elements = Object.fromEntries(
      Object.entries(safe.elements).map(([name, element]) => [name, { ...element, [NAME_KEY]: name }]),
    );
    return { root: safe.root, elements } as Spec;
  }, [safe]);
  const components = useMemo<ComponentRegistry>(
    () => Object.fromEntries(Object.keys(registry).map((type) => [type, Node])),
    [registry],
  );

  // The latest callbacks, so the handlers and their pending calls survive re-renders.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  // json-render keeps the handlers of its first render, so these never change.
  const [{ store, telemetry, handlers }] = useState(() => {
    const report: Telemetry = (event) => safeTelemetry(latest.current.telemetry)(event);
    const state = createStateStore(structuredClone(safe.state));
    return {
      store: state,
      telemetry: report,
      handlers: createActionHandlers({ state, telemetry: report, handlers: lazyHandlers(() => latest.current.handlers) }),
    };
  });

  // A new screen updates what the server changed in state, and keeps what the user typed.
  const serverState = useRef(safe.state);
  useEffect(() => {
    const changes = stateChanges(serverState.current, safe.state);
    serverState.current = safe.state;
    if (Object.keys(changes).length > 0) store.update(changes);
  }, [safe.state, store]);

  useEffect(() => {
    safe.issues.forEach(telemetry);
  }, [safe, telemetry]);

  const value = useMemo(() => ({ registry, telemetry }), [registry, telemetry]);

  return (
    <RendererContext value={value}>
      {jsonSpec === null ? (
        <p role="status">There is nothing to show on this screen.</p>
      ) : (
        <JSONUIProvider registry={components} store={store} handlers={handlers}>
          <JsonRenderer spec={jsonSpec} registry={components} />
        </JSONUIProvider>
      )}
    </RendererContext>
  );
}

function lazyHandlers(get: () => ActionHandlers): ActionHandlers {
  return {
    navigate: (...args) => get().navigate(...args),
    openUrl: (...args) => get().openUrl(...args),
    track: (...args) => get().track(...args),
    reload: () => get().reload(),
    toast: (...args) => get().toast(...args),
    dismiss: () => get().dismiss(),
    callApi: (...args) => get().callApi(...args),
  };
}
