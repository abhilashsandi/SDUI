import { readFile } from 'node:fs/promises';

/** Shared content (INV-9). Phase 4 adds a Redis adapter. */
export interface KvStore {
  /** The stored value, or undefined if the key is absent. Rejects if the store is unreadable. */
  get(key: string): Promise<unknown>;
}

/** One JSON object in a file. Read on every call, so edits apply to the next request. */
export function createFileKvStore(path: string): KvStore {
  return {
    async get(key) {
      const data: unknown = JSON.parse(await readFile(path, 'utf8'));
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        throw new Error('KV file is not a JSON object');
      }
      return Object.hasOwn(data, key) ? (data as Record<string, unknown>)[key] : undefined;
    },
  };
}
