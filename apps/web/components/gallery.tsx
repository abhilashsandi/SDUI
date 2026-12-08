'use client';

import type { ActionHandlers } from '@sdui/renderer-core';
import { webRegistry } from '../lib/web-registry';
import { Renderer } from '@sdui/renderer-web';
import { useSyncExternalStore } from 'react';
import { galleryScreens } from '../lib/gallery';
import { consoleTelemetry } from '../lib/telemetry';
import { useToast } from './toaster';

const never = () => () => {};

/** Every catalog type, rendered by the real renderer. Actions are only announced. */
export function Gallery() {
  const toast = useToast();
  // False in server HTML and during hydration: controls do not respond until then.
  const interactive = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const handlers: ActionHandlers = {
    navigate: (route) => toast(`Action: navigate to ${route}`),
    openUrl: (url) => toast(`Action: open ${url}`),
    track: (event) => toast(`Action: track ${event}`),
    reload: () => toast('Action: reload'),
    toast,
    dismiss: () => toast('Action: dismiss'),
    callApi: async (endpoint) => {
      toast(`Action: call ${endpoint}`);
      return { ok: true };
    },
  };

  return (
    <main data-interactive={interactive} className="gallery">
      <h1>Component gallery</h1>
      {galleryScreens.map(({ type, screen }) => (
        <section key={type} aria-labelledby={`gallery-${type}`}>
          <h2 id={`gallery-${type}`} className="gallery-type">
            {type}
          </h2>
          <Renderer registry={webRegistry} screen={screen} handlers={handlers} telemetry={consoleTelemetry} />
        </section>
      ))}
    </main>
  );
}
