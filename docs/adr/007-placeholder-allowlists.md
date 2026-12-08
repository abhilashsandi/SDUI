# ADR 007: Placeholder routes, endpoints and hosts

Status: accepted (Phase 0)

## Decision

| List | Values |
| --- | --- |
| Routes | `home`, `offers`, `offerDetail`, `profile` |
| Endpoints | `offers.claim`, `profile.update` |
| CDN hosts | `cdn.example.com` |
| `openUrl` hosts | `www.example.com` |

URLs must be https, on a listed host, with no credentials, port, whitespace or backslash.

## Consequences

All are additive later. Route and endpoint values are never removed or renamed (INV-19), which
`allowlists.test.ts` guards.
