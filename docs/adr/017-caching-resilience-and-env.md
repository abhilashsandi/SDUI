# ADR 017: ETags, section resilience and environment defaults

Status: accepted (Phase 2)

## Decision

- The strong ETag hashes the downgraded screen together with the user, segment, locale, variant
  and caps, so representations never share a tag even when their bytes match. The browser fetches
  screens with `cache: 'no-cache'` and so revalidates by itself.
- Each section loader (`profile`, `offers`, `offer`) has its own cockatiel timeout
  (`SECTION_TIMEOUT_MS`, 800), consecutive-failure breaker (`BREAKER_FAILURES` 5,
  `BREAKER_RESET_MS` 10000) and fallback. A 404 is an answer, not a failure. Breaker state is per
  instance, by design. Actions keep `UPSTREAM_TIMEOUT_MS` only.
- `NODE_ENV` now defaults to `production`. The built-in secret, the mock token issuer and the dev
  tools need `NODE_ENV=development` or `test`; `pnpm dev` sets it in `src/dev.ts`. Compose sets
  it too, and stays on loopback.
- Dev tools are the admin preview, `?fail=`/`?lat=` fault injection, and `?user=`/`?segment=` on
  the mock issuer. `ENABLE_DEV_TOKEN=true` outside development gives the issuer for `user-1` only.

## Consequences

Injected faults count towards the real breaker, so they affect other requests until it closes.
