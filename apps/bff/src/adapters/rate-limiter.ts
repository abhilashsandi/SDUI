export interface RateLimit {
  allowed: boolean;
  retryAfterSec: number;
}

/** Shared state (INV-9). Phase 4 adds a Redis adapter. */
export interface RateLimiter {
  consume(key: string): Promise<RateLimit>;
}

export interface MemoryRateLimiterOptions {
  max: number;
  windowSec: number;
  /** Bounds memory when callers make up keys. */
  maxKeys?: number;
  now?: () => number;
}

/** Fixed window, per instance: with N replicas a caller gets up to N times the limit. */
export function createMemoryRateLimiter({
  max,
  windowSec,
  maxKeys = 10_000,
  now = Date.now,
}: MemoryRateLimiterOptions): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    async consume(key) {
      const time = now();
      let window = windows.get(key);
      if (!window || window.resetAt <= time) {
        windows.delete(key);
        // Maps keep insertion order, so the first key holds the oldest window.
        const oldest = windows.size >= maxKeys ? windows.keys().next().value : undefined;
        if (oldest !== undefined) windows.delete(oldest);
        window = { count: 0, resetAt: time + windowSec * 1000 };
        windows.set(key, window);
      }
      window.count += 1;
      return {
        allowed: window.count <= max,
        retryAfterSec: Math.ceil((window.resetAt - time) / 1000),
      };
    },
  };
}
