import { Redis } from 'ioredis';
import type { Logger } from 'pino';
import { throttled } from './throttled.js';

export type { Redis };

export interface RedisClientOptions {
  url: string;
  /** The longest any command may take, so a hung Redis cannot hang a request. */
  timeoutMs: number;
  logger: Logger;
}

/**
 * One connection per process, shared by every adapter. It fails fast: while Redis is away a command
 * is refused at once instead of queued, and callers fall back. It reconnects by itself.
 */
export function createRedisClient({ url, timeoutMs, logger }: RedisClientOptions): Redis {
  const redis = new Redis(url, {
    commandTimeout: timeoutMs,
    connectTimeout: 2000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    autoResendUnfulfilledCommands: false,
    // Commands from concurrent requests share one round trip.
    enableAutoPipelining: true,
    retryStrategy: (times) => Math.min(times * 100, 1000),
    lazyConnect: true,
  });
  const report = throttled((err: Error) => logger.error({ err }, 'redis connection error'));
  redis.on('error', report);
  return redis;
}

/**
 * Waits briefly for the first connection, so the first requests do not meet a client that is still
 * connecting. An unreachable server is not fatal: the replica starts and serves defaults.
 */
export async function connectRedis(redis: Redis, logger: Logger, waitMs = 2000): Promise<void> {
  const ready = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), waitMs);
    redis.once('ready', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
  // Failures are reported by the error listener, and the client keeps trying.
  redis.connect().catch(() => {});
  if (!(await ready)) {
    logger.error('REDIS_URL is not reachable yet; starting with defaults and retrying');
  }
}

export async function closeRedis(redis: Redis): Promise<void> {
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
}
