'use client';

import { webRegistry } from '../lib/web-registry';
import { Renderer } from '@sdui/renderer-web';
import { galleryScreens } from '../lib/gallery';
import { consoleTelemetry } from '../lib/telemetry';
import { useAnnouncedActions, useInteractive } from './announced-actions';

/** Every catalog type, rendered by the real renderer. Actions are only announced. */
export function Gallery() {
  const interactive = useInteractive();
  const handlers = useAnnouncedActions();

  return (
    <main data-interactive={interactive} className="gallery">
      <h1>Component gallery</h1>
      {galleryScreens.map(({ type, screen }) => (
        <section key={type} aria-labelledby={`gallery-${type}`}>
          <h2 id={`gallery-${type}`} className="gallery-type">
            {type}
          </h2>
          <Renderer registry={webRegistry} spec={screen.spec} handlers={handlers} telemetry={consoleTelemetry} />
        </section>
      ))}
    </main>
  );
}
