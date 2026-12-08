# ADR 018: Last-good screen in the browser

Status: accepted (Phase 2)

## Decision

- TanStack Query's per-query persister (`experimental_createQueryPersister`) saves screens to
  IndexedDB. The key holds the user, caps hash, route and parameters. Entries expire after 24 h.
- The server-rendered screen is saved too. If server rendering fails, the browser restores the
  saved copy, tries for a fresh one, and shows a notice while that fails.
- The user is the unverified `sub` of the token cookie. The cookie now lives 24 h, longer than
  its one-hour token, so the user is still known while the BFF is down.
- `update_required` is never saved, and removes the saved copy of that screen.

## Consequences

- The persister API is marked experimental; the dependency is pinned.
- The web server itself must be up: there is no service worker.
- Another user's saved screens are never shown, but they stay on the device until they expire.
  A real sign-out should clear the `sdui` database.
- A screen whose only failure is a degraded section is a valid screen, and replaces the last-good
  copy.
