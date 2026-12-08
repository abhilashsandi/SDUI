# Contract and API

Build contract for [the initiative](initiative-server-driven-ui-poc.md). Open items are in its Notes.

## Screen and node

```text
Screen = { schemaVersion, screenId, rev, source, presentation, root, elements: Record<id, Node>, maxAgeSec }
Node   = { id, type, props, children?, on?, fallback?, critical? }
```

- The spec is flat: `root` and `children` refer to ids in `elements`.
- Space, color and typography props are design-token enums.
- `packages/sdui-schema` exports the catalog, actions, `Node`, `Screen`, `SCHEMA_VERSION`, `validateProps` and the caps-manifest generator.

## Actions

Actions name intent. Each client maps them to its own router.

| Action | Limits |
| --- | --- |
| `navigate` | Route enum |
| `openUrl` | Host allowlist |
| `track`, `reload`, `toast`, `dismiss` | — |
| `callApi` | Endpoint enum; optional `onSuccess` and `onError`, basic actions only |
| `sequence` | At most 4 basic actions |

## Component catalog (first 8)

| Component | Stated detail |
| --- | --- |
| Stack, Text, Button, SectionHeader, EmptyState | Token-enum props |
| Image | CDN host allowlist |
| TextField | `formId`, `name`, `required`, `maxLength`, `pattern` |
| OfferCard | v2, with a v1 fallback |

## Capability negotiation

1. The build generates a caps manifest from the client's component registry.
2. The client sends `X-SDUI-Schema` and `X-SDUI-Caps` (the manifest hash) on every request, web included.
3. For each unsupported node, the BFF uses the `fallback` node if there is one. Otherwise it drops the node.
4. If an unsupported node without a usable fallback is `critical`, the BFF returns `update_required`.

## Endpoints

| Endpoint | Behavior |
| --- | --- |
| `GET /v1/screens/:id` | Deterministic template: variant from flags, content from KV, data from Java through section loaders. Then validate, downgrade, ETag/304. |
| `GET /v1/screens/:id/generated` | LLM-composed screen, behind the flag `llm.screens`. See below. |
| `POST /v1/actions/:endpointId` | Allowlisted endpoints only. Validates the payload and returns field errors keyed by field name. |
| `GET /healthz`, `GET /readyz` | Liveness and readiness. |
| `GET /v1/admin/preview/:id?variant=&caps=` | Dev only. Renders any template and variant for a given caps set. |

**Middleware order:** request ID → OTel → secure headers → CORS → rate limit (adapter-backed) → auth (JWT verify; mock issuer locally) → caps → routes.

## Section loaders

Loaders run under `Promise.allSettled`. Each has its own cockatiel timeout, circuit breaker and fallback, so one failing service degrades only its own section. Breaker state is per instance.

## Generated screens

1. Start the template build in parallel with the model call.
2. The model returns sections, not primitives: a discriminated union of about 8 typed section types.
3. `compose()` expands sections into nodes deterministically.
4. An `AbortSignal` stops the model call at 2.5 s.
5. Validate the output and enforce the allowlists before anything reaches a client.
6. Cache per screenId + segment + locale + catalog rev + prompt rev.
7. On any failure, return the template with `source: "fallback"` and log the reason.

## HTTP caching

| Output | Policy |
| --- | --- |
| Per-user screens | `Cache-Control: private, no-cache`; ETag computed from the downgraded payload; `Vary: Authorization, X-SDUI-Caps, X-SDUI-Schema` |
| Segment-level output | May use a shared cache, keyed by screenId + template rev + segment + locale + variant hash |
