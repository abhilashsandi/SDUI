'use client';

import { Renderer } from '@sdui/renderer-web';
import type { Route, ScreenEnvelope } from '@sdui/schema';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { fetchScreen, type BffClient } from '../lib/api';
import { createWebHandlers } from '../lib/handlers';
import { consoleAnalytics, consoleTelemetry } from '../lib/telemetry';
import { readTokenCookie } from '../lib/token';
import { useToast } from './toaster';

export interface ScreenViewProps {
  route: Route;
  params: Record<string, string>;
  /** The server-rendered screen, if the server could fetch it. */
  initial: ScreenEnvelope | undefined;
  fetchedAt: number;
  bffUrl: string;
  capsHash: string;
}

const never = () => () => {};

export function ScreenView(props: ScreenViewProps) {
  const { route, params, initial, fetchedAt } = props;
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
    token: () => readTokenCookie(document.cookie),
    renewToken: async () => void (await fetch('/session?renew=1', { cache: 'no-store' })),
  };

  const query = useQuery({
    queryKey: ['screen', route, params],
    queryFn: () => fetchScreen(bff, route, params),
    initialData: initial,
    initialDataUpdatedAt: fetchedAt,
    staleTime: ({ state }) => (state.data?.maxAgeSec ?? 0) * 1000,
    // Dropped on leaving, so each visit starts from the screen the server just rendered.
    gcTime: 0,
    retry: 1,
  });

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
      await query.refetch();
      // Also discards the router's cached copies of other pages.
      router.refresh();
    },
  });

  return (
    <main data-interactive={interactive}>
      {query.data ? (
        <Renderer
          key={JSON.stringify([route, params])}
          screen={query.data}
          handlers={handlers}
          telemetry={consoleTelemetry}
        />
      ) : query.isError ? (
        <div role="alert">
          <p>This screen is unavailable right now.</p>
          <button type="button" onClick={() => void query.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Loading</p>
      )}
    </main>
  );
}
