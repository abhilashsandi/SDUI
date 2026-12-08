# ADR 013: Screens, KV content and upstream data

Status: accepted (Phase 1)

## Decision

- Screens are `home`, `offers`, `offerDetail` (`?offerId=`) and `profile`.
- `KvStore` has a file adapter over one JSON object, read on every request, keyed by screen id.
  Each entry sets `sections` (order and presence) and `copy`. Every value is optional.
- An invalid entry or unreadable file is logged and the built-in default is served, for the whole
  screen entry rather than key by key.
- Upstream items are sanitized: no valid id or title drops the offer; a bad optional field is
  omitted; later duplicates are dropped. Offer ids are limited to `A-Z a-z 0-9 _ -`, 64 characters.
- A failed service gives that section an "unavailable" state. Timeouts are a single
  `UPSTREAM_TIMEOUT_MS`; cockatiel timeouts and circuit breakers are Phase 2.
- The mock profile service now keeps updates in memory.
