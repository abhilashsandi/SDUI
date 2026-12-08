/** Shared, expiring values (INV-9). Phase 4 adds a Redis adapter. */
export interface CacheStore {
  /** The stored value, or undefined if absent or expired. Untrusted: validate it. */
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlSec: number): Promise<void>;
}

export interface MemoryCacheOptions {
  maxEntries?: number;
  now?: () => number;
}

/** Per instance: each replica fills its own. */
export function createMemoryCacheStore({
  maxEntries = 1000,
  now = Date.now,
}: MemoryCacheOptions = {}): CacheStore {
  const entries = new Map<string, { json: string; expiresAt: number }>();

  return {
    async get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt > now()) return JSON.parse(entry.json) as unknown;
      entries.delete(key);
      return undefined;
    },
    async set(key, value, ttlSec) {
      entries.delete(key);
      // Maps keep insertion order, so the first key is the oldest.
      const oldest = entries.size >= maxEntries ? entries.keys().next().value : undefined;
      if (oldest !== undefined) entries.delete(oldest);
      entries.set(key, { json: JSON.stringify(value), expiresAt: now() + ttlSec * 1000 });
    },
  };
}
