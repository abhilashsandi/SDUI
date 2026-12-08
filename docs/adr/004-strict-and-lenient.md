# ADR 004: Strict Screen, lenient ScreenEnvelope

Status: accepted (Phase 0)

## Decision

- `Screen` is for server output: known types, valid props per type, strict objects and a sound
  graph.
- `ScreenEnvelope` is for clients: unknown types, props, events, `source` and `presentation`
  values pass, so a client can handle them node by node with `validateProps` and `Action`.

## Consequences

A client must not assume an envelope is sound: it has to check references and guard against
cycles itself. That logic belongs in `renderer-core` (Phase 1).
