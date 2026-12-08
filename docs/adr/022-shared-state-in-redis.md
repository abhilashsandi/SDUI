# ADR 022: Shared state in Redis

Status: accepted (Phase 4)

## Decision

- `STATE_STORE=memory|redis` selects `KvStore`, `CacheStore`, `RateLimiter` and the flag provider
  together. `memory` (default) reads the content files, so editing them still works locally.
  Client is `ioredis`.
- Keys, under `REDIS_PREFIX` (`sdui:`): `kv:<screenId>` (JSON), `flags` (one hash, a field per
  flag, so one `HSET` flips one flag), `cache:<key>` and `rl:<key>` (both expire).
- `node dist/seed.js` validates the content files and replaces KV and flags with them.
- KV is read on every request. Flags are reused for `FLAGS_CACHE_TTL_MS` (1 s), which is the
  longest a flip takes to reach a replica.
- The rate limit is a fixed window incremented by one Lua script, shared by all replicas.
- Redis is optional at run time. Commands are refused at once while disconnected and time out after
  `REDIS_TIMEOUT_MS` (250). Content and flags then take their built-in defaults, the rate limiter
  fails open, and the model cache misses.
- `/readyz` stays 200 without Redis: all replicas would otherwise turn unready together.
- A malformed or missing `REDIS_URL` stops startup, naming the variable. A well-formed but
  unreachable one does not: the replica logs it, serves defaults and keeps reconnecting, so a
  restart during a Redis outage still comes up.

## Consequences

- A mistyped host name shows up only in the logs, as defaults being served.
- While Redis is down, edited content and flag rollouts are not applied and nobody is limited.
- A Redis that accepts connections but does not answer (a paused container, a dropped network) used
  to cost `REDIS_TIMEOUT_MS` for each sequential call (rate limit, flags, content): about 750 ms
  per screen. A breaker per Redis client (`adapters/redis/guard.ts`) now refuses commands for 1 s
  after a timeout, then lets one command at a time try again. Requests already waiting when the
  first timeout fires still pay up to `REDIS_TIMEOUT_MS` once; the rest are served defaults at once.
- Each failed content or flag read logs one line, so an outage under load is noisy.
- Redis needs persistence (or a re-seed) to keep content and flags across its own restarts.
