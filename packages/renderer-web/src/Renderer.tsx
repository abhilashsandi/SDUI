'use client';

import {
  createDispatcher,
  createFormStore,
  planScreen,
  safeTelemetry,
  type ActionHandlers,
  type Telemetry,
} from '@sdui/renderer-core';
import type { ScreenEnvelope } from '@sdui/schema';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RendererContext } from './context.js';
import { Node } from './Node.js';
import { registry as defaultRegistry } from './registry.js';
import type { Registry } from './types.js';

export interface RendererProps {
  screen: ScreenEnvelope;
  handlers: ActionHandlers;
  telemetry?: Telemetry;
  registry?: Registry;
}

export function Renderer(props: RendererProps) {
  const { screen, registry = defaultRegistry } = props;
  const plan = useMemo(
    () => planScreen(screen, (type) => Object.hasOwn(registry, type)),
    [screen, registry],
  );

  // The latest callbacks, so the dispatcher and its pending calls survive re-renders.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const [{ forms, dispatch, telemetry }] = useState(() => {
    const report: Telemetry = (event) => safeTelemetry(latest.current.telemetry)(event);
    const store = createFormStore(plan.fields);
    return {
      forms: store,
      telemetry: report,
      dispatch: createDispatcher({
        forms: store,
        telemetry: report,
        handlers: lazyHandlers(() => latest.current.handlers),
      }),
    };
  });

  useEffect(() => {
    forms.setFields(plan.fields);
    plan.issues.forEach(telemetry);
  }, [plan, forms, telemetry]);

  const value = useMemo(
    () => ({ plan, registry, forms, dispatch, telemetry }),
    [plan, registry, forms, dispatch, telemetry],
  );

  return (
    <RendererContext value={value}>
      {plan.root === undefined ? (
        <p role="status">There is nothing to show on this screen.</p>
      ) : (
        <Node id={plan.root} />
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
