# ADR 009: Deviations from the source prompt in Phase 0

Status: accepted (Phase 0)

## Decision

- Renderer packages are not created until Phase 1.
- CI does not publish a web caps manifest yet: it is generated from the web component
  registry, which arrives in Phase 1. The generator itself exists.
- Redis runs in Docker Compose only. Nothing uses it until Phase 4.
