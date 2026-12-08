# Stack and standards

Build constraints for [the initiative](initiative-server-driven-ui-poc.md).

## Proposed repo tree (needs user approval before code)

Folders named in the source are fixed. The placement of `infra/`, `load/` and `e2e/` is proposed.

```text
apps/
  bff/                 Hono service: middleware, routes, templates, section loaders, adapters
  web/                 Next.js App Router client
packages/
  sdui-schema/         zod contract, caps-manifest generator, renderer contract suite
  renderer-core/       platform-agnostic renderer logic
  renderer-web/        React DOM components, registry, <Renderer>
  java-clients/        clients generated from the OpenAPI specs
mocks/                 OpenAPI 3.1 specs, Hono mock app, Prism option
infra/                 Docker Compose, load-balancer config, OTel collector config
load/                  k6 scripts
e2e/                   Playwright flow
docs/
  adr/                 NNN-*.md
  architecture/        diagrams
  scaling.md
  adding-a-renderer.md
.github/workflows/
```

## Stack

| Area | Choice |
| --- | --- |
| Workspace | pnpm workspaces + Turborepo; TypeScript strict; one pinned version each of hono, zod and typescript |
| `renderer-core` | Tree walking, per-node validation, fallback and skip rules, `ActionHandlers` interface, telemetry hooks; reusable by React Native |
| `renderer-web` | Registry map; `<Renderer>` with recursive `<Node id>` and a per-node ErrorBoundary; Tailwind or CSS modules; tokens map to CSS variables |
| `java-clients` | openapi-typescript + openapi-fetch |
| `apps/bff` | Hono on Node (`@hono/node-server`), Dockerized; undici keep-alive pool for upstream calls |
| `apps/web` | Server components fetch screens from the BFF with SSR; TanStack Query refetches on the client, with a persisted last-good cache in IndexedDB |
| Mocks | `offers-service` and `profile-service`; `?lat=` and `?fail=` inject latency and failure; `prism mock` as an option |
| Resilience | cockatiel |
| State adapters | In-memory for development, Redis for scale |
| Flags | OpenFeature SDK with a local in-memory/JSON provider, and a Redis-backed provider for scale (Phase 4); swappable for LaunchDarkly, Flagship or Unleash |
| LLM | Latest Vercel AI SDK behind `LlmProvider`: mock (no API key) and Google Gemini. Verify the current structured-output API before coding; the source expects `generateText` + `Output.object` in v6+. |
| Observability | `@hono/otel` + OpenTelemetry traces and metrics; pino structured logs with a request ID; client telemetry for fallback and node-drop events |

## Testing

- Vitest + `app.request()` for the BFF.
- Snapshot tests for every template × fixture × variant, run through `Screen.parse`.
- React Testing Library for the renderer.
- Playwright for one end-to-end flow.
- k6 for load.

## CI (GitHub Actions)

Lint, typecheck, tests, snapshot validation, Docker image builds, diagram rendering (from Phase 6), and publishing the web caps manifest per deploy.

## Engineering standards

- Write tests alongside the code.
- Keep files under about 300 lines. Prefer small pure functions such as `buildTemplate`, `downgrade`, `compose` and `send`.
- Keep secrets in environment variables only, validated with zod at startup.
- Write an ADR for each significant decision and for each deviation from the source prompt.
- Keep a README with a Mermaid architecture diagram, run commands and a "how to add a component" checklist.
