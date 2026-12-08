# ADR 011: Auth and rate limiting

Status: accepted (Phase 1)

## Decision

- HS256 JWT with `iss`, `aud`, `sub` and a required `exp`; secret from `JWT_SECRET`, which
  production must set. `POST /v1/dev/token` is a mock issuer for `user-1`, off when
  `NODE_ENV=production` unless `ENABLE_DEV_TOKEN=true` (local Compose, bound to loopback).
- The web app's `proxy.ts` gets a token server-side and keeps it in a `SameSite=Strict` cookie.
  The browser calls the BFF directly with it as a bearer token.
- The rate-limit key is the user (`sub`) of a bearer token that verifies, else the client
  address. The limiter runs before the auth middleware and verifies the token itself, so a
  made-up token cannot buy a fresh bucket. `/healthz` and `/readyz` are exempt.

## Consequences

- The cookie is readable by scripts, so XSS in the web app would expose the token. A real
  identity provider should replace this with its own session handling, and needs asymmetric
  verification (JWKS) in place of the shared secret.
- Requests without a genuine token share their address's bucket; behind a proxy or load balancer
  that is the proxy's address, so per-client abuse protection still belongs at the gateway.
  The mock issuer gives everyone `user-1`, so local users share one bucket. The in-memory
  limiter is per instance and holds at most 10,000 keys (Redis: Phase 4).
- Cookies ignore ports, so the web app and BFF on `localhost` share the cookie jar. The BFF
  reads only the `Authorization` header.
- `sub` must match `A-Z a-z 0-9 _ -` (64 at most), as it goes into upstream paths. Some identity
  providers use other characters, so widen this deliberately when one is chosen.
