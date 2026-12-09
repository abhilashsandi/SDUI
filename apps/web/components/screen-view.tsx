'use client';

import { webRegistry } from '../lib/web-registry';
import { Renderer } from '@sdui/renderer-web';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import type { BffClient } from '../lib/api';
import { createWebHandlers } from '../lib/handlers';
import { consoleAnalytics, consoleTelemetry } from '../lib/telemetry';
import { readTokenCookie } from '../lib/token';
import { StaleNotice, Unavailable, UpdatePrompt } from './screen-notices';
import { useToast } from './toaster';
import { useScreen, type ScreenSource } from './use-screen';

export interface ScreenViewProps extends Omit<ScreenSource, 'bff'> {
  bffUrl: string;
  capsHash: string;
  /** Decided on the server: off in a production build unless SDUI_DEV_PANEL is set. */
  devPanel: boolean;
}

// Loaded only when it is shown, so it costs nothing where it is off.
const DevPanel = dynamic(() => import('./dev-panel').then((module) => module.DevPanel));

const never = () => () => {};

export function ScreenView(props: ScreenViewProps) {
  const router = useRouter();
  const toast = useToast();
  // False in server HTML and during hydration: controls do not respond until then.
  const interactive = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

  const bff: BffClient = {
    baseUrl: props.bffUrl,
    capsHash: props.capsHash,
    cache: 'no-cache',
    token: () => readTokenCookie(document.cookie),
    renewToken: async () => void (await fetch('/session?renew=1', { cache: 'no-store' })),
  };
  const { key, screen, updateRequired, stale, failed, refetch } = useScreen({ ...props, bff });
  const retry = () => void refetch();

  const handlers = createWebHandlers({
    router,
    bff,
    toast,
    analytics: consoleAnalytics,
    get history() {
      return window.history;
    },
    open: (...args) => window.open(...args),
    reload: async () => {
      await refetch();
      // Also discards the router's cached copies of other pages.
      router.refresh();
    },
  });

  return (
    <main data-screen={screen?.screenId} data-source={screen?.source} data-interactive={interactive}>
      {updateRequired ? (
        <UpdatePrompt />
      ) : screen ? (
        <>
          {stale && <StaleNotice retry={retry} />}
          {props.generated && (
            <p className="source-badge">
              Source: <strong data-testid="screen-source">{screen.source}</strong>
            </p>
          )}
          <Renderer registry={webRegistry}
            key={key}
            spec={screen.spec}
            handlers={handlers}
            telemetry={consoleTelemetry}
          />
          {props.devPanel && <DevPanel screen={screen} />}
        </>
      ) : failed ? (
        <Unavailable retry={retry} />
      ) : (
        <p role="status">Loading</p>
      )}
    </main>
  );
}
