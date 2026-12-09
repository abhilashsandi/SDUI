# ADR 008: Basic and composite actions

Status: accepted (Phase 0). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

The basic actions are `navigate`, `openUrl`, `track`, `reload`, `toast` and `dismiss`.
`sequence` takes 1 to 4 of them. `callApi.onSuccess` and `callApi.onError` are also lists of
1 to 4, so one result can, for example, show a toast and then reload.

## Consequences

Composite actions cannot nest. `callApi` carries literal `payload` values and an optional
`formId`; how a client collects form values is still open and is settled in Phase 1.
