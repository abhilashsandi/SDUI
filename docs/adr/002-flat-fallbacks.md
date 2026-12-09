# ADR 002: A fallback is an element id

Status: accepted (Phase 0). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

`Node.fallback` holds the id of another entry in `elements`, not a nested node. The spec
stays flat. A fallback target need not appear in any `children` list.

## Consequences

`Screen` checks that fallback ids exist and that children and fallbacks together form no cycle.
