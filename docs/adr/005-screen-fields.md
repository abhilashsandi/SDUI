# ADR 005: Screen field values

Status: accepted (Phase 0). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

- `schemaVersion`: integer, currently 1.
- `rev`: string.
- `source`: `template`, `llm` or `fallback`.
- `presentation`: `screen`, `modal` or `sheet`.
