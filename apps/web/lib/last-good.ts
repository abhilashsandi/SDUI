import { ScreenEnvelope } from '@sdui/schema';
import {
  experimental_createQueryPersister,
  type AsyncStorage,
  type PersistedQuery,
} from '@tanstack/query-persist-client-core';
import { createStore, del, entries, get, set } from 'idb-keyval';
import { LAST_GOOD_MAX_AGE_SEC } from './token';

/** A stored entry is untrusted input: anything that is not a screen is thrown away. */
function deserialize(value: string): PersistedQuery {
  const stored = JSON.parse(value) as PersistedQuery;
  ScreenEnvelope.parse(stored.state.data);
  return stored;
}

/** Persists each screen query on its own, so one can be saved, restored or removed. */
export function createLastGood(storage: AsyncStorage<string> | undefined) {
  return experimental_createQueryPersister({
    storage,
    deserialize,
    prefix: 'sdui-screen',
    maxAge: LAST_GOOD_MAX_AGE_SEC * 1000,
    // `screenQuery` refetches after a restore itself.
    refetchOnRestore: false,
  });
}

export type LastGood = ReturnType<typeof createLastGood>;

/**
 * IndexedDB, or nothing on the server. A browser that refuses storage (private mode, quota)
 * only loses the offline copy, so failures are swallowed.
 */
export function indexedDbStorage(): AsyncStorage<string> | undefined {
  if (typeof indexedDB === 'undefined') return undefined;
  let store: ReturnType<typeof createStore> | undefined;
  const open = () => (store ??= createStore('sdui', 'screens'));
  const quietly = async <T>(work: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (error) {
      console.warn('[sdui] the offline cache is unavailable', error);
      return undefined;
    }
  };
  return {
    getItem: (key) => quietly(() => get<string>(key, open())),
    setItem: (key, value) => quietly(() => set(key, value, open())),
    removeItem: (key) => quietly(() => del(key, open())),
    entries: async () => (await quietly(() => entries<string, string>(open()))) ?? [],
  };
}
