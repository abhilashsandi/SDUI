# ADR 006: Node events are intents

Status: accepted (Phase 0)

## Decision

`Node.on` accepts `press` and `submit`. These name what the user meant, never a DOM event, so
each client maps them to its own gestures.
