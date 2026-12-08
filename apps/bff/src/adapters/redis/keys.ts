/** Every key the BFF writes, under one prefix (default `sdui:`). */
export const redisKeys = (prefix: string) => ({
  /** One string of JSON per screen. */
  kv: (screenId: string) => `${prefix}kv:${screenId}`,
  /** One hash: field = flag key, value = JSON. */
  flags: `${prefix}flags`,
  cache: (key: string) => `${prefix}cache:${key}`,
  rateLimit: (key: string) => `${prefix}rl:${key}`,
});

export type RedisKeys = ReturnType<typeof redisKeys>;
