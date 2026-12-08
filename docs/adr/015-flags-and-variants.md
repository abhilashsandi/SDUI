# ADR 015: Flags and variants

Status: accepted (Phase 2)

## Decision

- Routes use a `FlagProvider` interface that wraps the OpenFeature server SDK. The OpenFeature
  provider reads `FLAGS_FILE` (default `apps/bff/content/flags.json`) on every evaluation.
- A flag is `{ "default": "a", "rollout": { "b": 50 } }`. A user's position is a hash of the flag
  key and user id, so a user keeps their variant and raising a share only adds users.
- Any error (unreadable or invalid file, missing flag, unknown variant) serves the first variant
  and is logged.
- Only `home` has a second variant. It changes presentation only; section order and copy still
  come from KV content. Its `rev` is `home-2-b`.
- Segments are `new` and `returning`, from the optional `segment` JWT claim (default
  `returning`). Locale is `en`. Both are in the flag context and the ETag, but nothing targets
  them yet.

## Consequences

Replicas agree only if they read the same file; Phase 4 adds a Redis-backed provider.
