'use client';

import type { Route, ScreenEnvelope } from '@sdui/schema';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { UpdateRequiredError, type BffClient } from '../lib/api';
import { createLastGood, indexedDbStorage } from '../lib/last-good';
import { screenQuery } from '../lib/screen-query';
import { readTokenCookie, tokenSubject } from '../lib/token';

export interface ScreenSource {
  route: Route;
  params: Record<string, string>;
  generated?: boolean;
  /** Whom the server rendered for. */
  userId: string | undefined;
  /** The server-rendered screen, if the server could fetch it. */
  initial: ScreenEnvelope | undefined;
  /** The server was told that this build is too old for the screen. */
  updateRequired: boolean;
  fetchedAt: number;
  bff: BffClient;
}

const never = () => () => {};

/** The server screen, refreshed in the browser, with a last-good copy in IndexedDB. */
export function useScreen(source: ScreenSource) {
  const { route, params, generated, bff } = source;
  // The cookie decides: a page restored from history may have been rendered for someone else.
  const userId = useSyncExternalStore(
    never,
    () => tokenSubject(readTokenCookie(document.cookie)),
    () => source.userId,
  );
  const sameUser = userId === source.userId;
  const initial = sameUser ? source.initial : undefined;
  const serverRefused = sameUser && source.updateRequired;

  const [lastGood] = useState(() => createLastGood(indexedDbStorage()));
  const queryClient = useQueryClient();
  const options = screenQuery({ bff, userId, route, params, generated, lastGood });
  const query = useQuery({
    ...options,
    enabled: !serverRefused,
    initialData: initial,
    initialDataUpdatedAt: source.fetchedAt,
    staleTime: ({ state }) => (state.data?.maxAgeSec ?? 0) * 1000,
    // Dropped on leaving, so each visit starts from the screen the server just rendered.
    gcTime: 0,
  });
  const updateRequired = serverRefused || query.error instanceof UpdateRequiredError;
  const key = JSON.stringify(options.queryKey);

  // Fetches in the browser save themselves; the server-rendered screen is saved here.
  useEffect(() => {
    if (initial && userId !== undefined) {
      void lastGood.persistQueryByKey(JSON.parse(key), queryClient);
    }
  }, [initial, userId, key, lastGood, queryClient]);

  // A copy from before the app became too old must not come back while offline.
  useEffect(() => {
    if (updateRequired) {
      void lastGood.removeQueries({ queryKey: JSON.parse(key), exact: true });
    }
  }, [updateRequired, key, lastGood]);

  useEffect(() => void lastGood.persisterGc(), [lastGood]);

  return {
    key,
    screen: query.data,
    updateRequired,
    /** The latest try failed, so what is on screen is an older copy. */
    stale: query.data !== undefined && (query.isError || query.failureCount > 0),
    failed: query.isError,
    refetch: () => query.refetch(),
  };
}
