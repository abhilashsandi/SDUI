# ADR 012: Forms, actions and analytics

Status: accepted (Phase 1). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

- `renderer-core` holds values and errors per `formId`. `callApi` sends `payload` merged with the
  values of the fields on screen; form values win. A 422 `{ fieldErrors }` maps back by field name.
- The BFF is the authority on validation. The web renderer passes `required`, `maxLength` and
  `pattern` to the input but does not validate before sending.
- A failing handler is reported and the rest of a `sequence` still runs. A second press while the
  same call is pending is ignored.
- `track` goes to an `Analytics` interface with a console adapter. Renderer telemetry
  (fallbacks, dropped nodes, errors) also goes to the console.
