import type { Logger } from 'pino';
import type { KvStore } from '../adapters/kv-store.js';
import { contentSchemas, type ScreenContent, type ScreenId } from './schema.js';

export function defaultContent<T extends ScreenId>(screenId: T): ScreenContent<T> {
  return contentSchemas[screenId].parse({}) as ScreenContent<T>;
}

/** KV content for one screen (INV-14). Anything unreadable or invalid gives the default. */
export async function loadContent<T extends ScreenId>(
  kv: KvStore,
  screenId: T,
  logger: Logger,
): Promise<ScreenContent<T>> {
  try {
    const stored = await kv.get(screenId);
    const result = contentSchemas[screenId].safeParse(stored ?? {});
    if (result.success) return result.data as ScreenContent<T>;
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    );
    logger.error({ screenId, problems }, 'invalid KV content, using the default');
  } catch (err) {
    logger.error({ screenId, err }, 'KV unreadable, using the default');
  }
  return defaultContent(screenId);
}
