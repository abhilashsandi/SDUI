'use client';

import { Renderer } from '@sdui/renderer-web';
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
}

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
    <main data-interactive={interactive}>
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
          <Renderer
            key={key}
            screen={screen}
            handlers={handlers}
            telemetry={consoleTelemetry}
          />
        </>
      ) : failed ? (
        <Unavailable retry={retry} />
      ) : (
        <p role="status">Loading</p>
      )}
    </main>
  );
}
