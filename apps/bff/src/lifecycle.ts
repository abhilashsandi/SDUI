import type { Server } from 'node:http';
import type { Logger } from 'pino';

export interface LifecycleOptions {
  /** Time between failing readiness and closing the listener, so the load balancer notices. */
  drainMs: number;
  /** Hard deadline for the whole shutdown. */
  timeoutMs: number;
  logger: Logger;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Graceful shutdown: readiness turns false, the replica keeps serving for the drain time, then it
 * stops accepting, lets requests in flight finish and releases its connections.
 */
export function createLifecycle({ drainMs, timeoutMs, logger }: LifecycleOptions) {
  let draining = false;
  let done: Promise<number> | undefined;

  async function close(server: Server, release: () => Promise<void>): Promise<number> {
    await sleep(drainMs);
    const closed = new Promise<void>((resolve) => server.close(() => resolve()));
    // A keep-alive connection turns idle only after its last response, so sweep until all are gone.
    const sweep = setInterval(() => server.closeIdleConnections(), 50);
    await closed;
    clearInterval(sweep);
    await release();
    logger.info('shutdown complete');
    return 0;
  }

  return {
    isDraining: () => draining,

    /** Makes responses sent while draining close their connection. Call once per server. */
    watch(server: Server) {
      server.prependListener('request', (_request, response) => {
        if (draining) response.shouldKeepAlive = false;
      });
    },

    /** Resolves with the exit code: 0, or 1 when the deadline cut it short. Safe to call twice. */
    shutdown(server: Server, release: () => Promise<void>): Promise<number> {
      if (done) return done;
      draining = true;
      logger.info({ drainMs, timeoutMs }, 'shutting down');
      let deadline: NodeJS.Timeout | undefined;
      const expired = new Promise<number>((resolve) => {
        deadline = setTimeout(() => {
          logger.error('shutdown deadline passed, dropping open connections');
          server.closeAllConnections();
          resolve(1);
        }, timeoutMs);
      });
      const clean = close(server, release).catch((err: unknown) => {
        logger.error({ err }, 'shutdown failed');
        return 1;
      });
      done = Promise.race([clean, expired]).finally(() => clearTimeout(deadline));
      return done;
    },
  };
}
