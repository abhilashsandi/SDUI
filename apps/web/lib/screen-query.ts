import type { Route, ScreenEnvelope } from '@sdui/schema';
import type { QueryKey, QueryPersister } from '@tanstack/react-query';
import { fetchScreen, UpdateRequiredError, type BffClient } from './api';
import type { LastGood } from './last-good';
import { tokenSubject } from './token';

export interface ScreenQuery {
  bff: BffClient;
  /** Who the screen is for. Without a user, nothing is saved or restored. */
  userId: string | undefined;
  route: Route;
  params: Record<string, string>;
  generated?: boolean;
  lastGood: LastGood | undefined;
}

/** Saves what is fetched; hands out the saved copy first when the query has nothing. */
function persistTo(lastGood: LastGood): QueryPersister<ScreenEnvelope, QueryKey> {
  return async (queryFn, context, query) => {
    let fetched = false;
    const fetch = () => {
      fetched = true;
      return queryFn(context);
    };
    const screen = await lastGood.persisterFn(fetch, context, query);
    // A saved copy is only a stand-in, so try for a fresh one. A failure shows as the query's
    // error state. (The library's own refetch would leave its rejection unhandled.)
    if (!fetched) setTimeout(() => void query.fetch().catch(() => {}), 0);
    return screen;
  };
}

/** The query for one screen. The key holds the user and caps, so neither can cross over. */
export function screenQuery(source: ScreenQuery) {
  const { bff, userId, route, params, generated = false, lastGood } = source;
  const key: unknown[] = ['screen', userId ?? null, bff.capsHash, route, params];
  return {
    // The generated form is saved apart from the template screen.
    queryKey: (generated ? [...key, 'generated'] : key) as QueryKey,
    queryFn: async () => {
      const screen = await fetchScreen(bff, route, params, generated);
      // The token may have been replaced meanwhile; never file a screen under another user.
      if (tokenSubject(bff.token()) !== userId) throw new Error('the signed-in user changed');
      return screen;
    },
    persister: userId === undefined || !lastGood ? undefined : persistTo(lastGood),
    // The saved copy must be reachable when the browser says it is offline.
    networkMode: 'always' as const,
    retry: (failures: number, error: Error) =>
      !(error instanceof UpdateRequiredError) && failures < 1,
  };
}
