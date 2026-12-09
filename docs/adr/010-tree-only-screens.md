# ADR 010: A screen is a tree, and clients read it leniently

Status: accepted (Phase 1). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

- `Screen` rejects a node referenced more than once, whether as a child or a fallback, and any
  reference to the root. This is stricter than Phase 0; nothing was released, so no client breaks.
- `TextField.maxLength` is at most 1000 and `pattern` at most 200 characters.
- `renderer-core` uses each element once and stops at depth 64, so an unsound envelope cannot
  loop or fan out.
- A client ignores props it does not know and reports it, instead of dropping the node. An
  additive server change (INV-13) therefore does not blank nodes on older clients. Unknown types
  and invalid values still use the fallback or are skipped.
