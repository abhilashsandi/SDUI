/*
 * Copies the KV and flag files into Redis: `node dist/seed.js`. It validates both first and
 * replaces what is there, so it also resets earlier flag flips.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { closeRedis, createRedisClient, type Redis } from './adapters/redis/client.js';
import { redisKeys, type RedisKeys } from './adapters/redis/keys.js';
import { contentSchemas, type ScreenId } from './content/schema.js';
import { loadEnv } from './env.js';
import { FlagFile } from './flags/json-file-provider.js';
import { createLogger } from './logger.js';

const KvFile = z.record(z.string(), z.unknown());

export async function seed(redis: Redis, keys: RedisKeys, kvFile: string, flagsFile: string) {
  const content = KvFile.parse(JSON.parse(await readFile(kvFile, 'utf8')));
  for (const [screenId, value] of Object.entries(content)) {
    if (!Object.hasOwn(contentSchemas, screenId)) throw new Error(`unknown screen "${screenId}"`);
    contentSchemas[screenId as ScreenId].parse(value);
  }
  const flags = FlagFile.parse(JSON.parse(await readFile(flagsFile, 'utf8')));

  const write = redis.multi();
  for (const screenId of Object.keys(contentSchemas)) write.del(keys.kv(screenId));
  for (const [screenId, value] of Object.entries(content)) {
    write.set(keys.kv(screenId), JSON.stringify(value));
  }
  write.del(keys.flags);
  for (const [key, flag] of Object.entries(flags)) {
    write.hset(keys.flags, key, JSON.stringify(flag));
  }
  await write.exec();
  return { screens: Object.keys(content), flags: Object.keys(flags) };
}

async function main() {
  // Seeding issues no tokens, so the production requirement for a JWT secret does not apply.
  const env = loadEnv({ ...process.env, NODE_ENV: 'development', STATE_STORE: 'redis' });
  const logger = createLogger(env.LOG_LEVEL);
  const redis = createRedisClient({ url: env.REDIS_URL, timeoutMs: 5000, logger });
  try {
    await new Promise<void>((resolve, reject) => {
      redis.once('ready', resolve);
      redis.connect().catch(reject);
    });
    const written = await seed(redis, redisKeys(env.REDIS_PREFIX), env.KV_FILE, env.FLAGS_FILE);
    logger.info(written, 'seeded redis');
  } finally {
    await closeRedis(redis);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
