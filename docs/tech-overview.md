# Technical overview: tech stack and structure

There is also a [slide deck](slides/index.html): download it or open it from a checkout in any browser.

A proof of concept for **server-driven UI**, web first. A backend-for-frontend (BFF) sends each
screen as JSON, and the client draws it with a fixed set of components. Copy, section order and
variants change on the server without a client release.

## How it fits together

![System context](architecture/system-context.png)

| Part | Role | Local port |
| --- | --- | --- |
| Web app (Next.js) | Fetches screens on the server and renders them | 3000 |
| BFF (Hono on Node) | Composes, validates and serves screens and actions | 4000 |
| Mock services | Stand in for the Java offers and profile services | 4010 |
| Metrics | Prometheus scrape endpoint on the BFF, no authentication | 9464 |
| HAProxy | Load balancer, only in the load-balanced Compose stack | 4080 |
| Redis | Shared state when `STATE_STORE=redis` | not published |

A screen request goes through: request ID, logging and tracing, security headers, CORS, rate limit,
authentication, client capability lookup, then the route. The route reads flags, loads content and
backend data, builds the screen from a template, checks it against the schema, downgrades it for
older clients and answers with an ETag. See the [request flow](architecture/request-flow.png).

## Tech stack

Exact versions are pinned once, in the `catalog` of `pnpm-workspace.yaml`.

| Area | Technology | Version |
| --- | --- | --- |
| Runtime | Node.js | 26 |
| Language | TypeScript, strict | 5.9.3 |
| Monorepo | pnpm workspaces, Turborepo | 12.26.0, 2.11.14 |
| Schema and validation | Zod | 4.6.7 |
| BFF | Hono, `@hono/node-server` | 4.13.23, 2.1.11 |
| BFF to backends | undici, `openapi-fetch`, types from `openapi-typescript` | 8.14.1, 0.17.0, 7.13.0 |
| Resilience | cockatiel (timeouts, circuit breakers) | 4.0.0 |
| Feature flags | OpenFeature server SDK | 1.23.0 |
| AI screens | Vercel AI SDK with Google Gemini, or a built-in mock | `ai` 7.1.1, `@ai-sdk/google` 4.0.133 |
| Shared state | Redis through ioredis | Redis 8, ioredis 6.1.1 |
| Web | Next.js (App Router), React | 16.5.0, 19.3.1 |
| Client data and offline | TanStack Query, IndexedDB through `idb-keyval` | 5.108.5, 6.3.0 |
| Screen rendering | json-render (`@json-render/react`) inside our own wrapper ([ADR 028](adr/028-json-render.md)) | 0.23.2 |
| Styling | Tailwind CSS in the web app, shared renderer design tokens | 4.3.5 |
| JSON playground editor | CodeMirror | 6.0.2 |
| Logging and telemetry | pino, OpenTelemetry (OTLP traces, Prometheus metrics) | pino 10.4.0 |
| Tests | Vitest, Testing Library, Playwright | 5.1.2, 16.3.3, 1.65.2 |
| Lint | ESLint, typescript-eslint | 10.16.0, 8.74.0 |
| Load testing | k6 | 2.4.0 |
| Containers | Docker Compose, HAProxy | HAProxy 3.2.28 |
| Diagrams | Mermaid CLI, with a generated draw.io file | 12.2.0 |
| CI | GitHub Actions | |

Tailwind compiles the web stylesheet during the Next.js build. Next.js serves that CSS with the
initial HTML, so the theme is visible before hydration. The BFF selects semantic tokens such as
`primary` in screen JSON. The web renderer maps those tokens to CSS variables. New utility classes
need to be included in the web build before a screen can rely on their styles.

## Repository structure

```text
SDUI/
├─ apps/
│  ├─ bff/                 Backend-for-frontend
│  │  ├─ src/
│  │  │  ├─ middleware/    Auth, caps, rate limit, request log
│  │  │  ├─ routes/        Screens, generated, actions, preview, dev token
│  │  │  ├─ templates/     One builder per screen
│  │  │  ├─ screens/       Composes template, content and data
│  │  │  ├─ loaders/       Backend data per section
│  │  │  ├─ adapters/      KV, cache, rate limit (memory and Redis)
│  │  │  ├─ flags/         Flag providers (JSON file and Redis)
│  │  │  ├─ llm/           Model providers, prompt, output checks
│  │  │  ├─ caps/          Client capability manifests and downgrade
│  │  │  ├─ resilience/    Section timeouts and breakers
│  │  │  └─ app.ts         Middleware order and route wiring
│  │  ├─ content/          screens.json (copy, order), flags.json (rollout)
│  │  └─ caps/             One published manifest per client build
│  └─ web/                 Next.js client
│     ├─ app/              One page per route, plus the gallery and the JSON playground
│     ├─ components/       Screen page, notices, toasts, data hook
│     └─ lib/              API calls, action handlers, last-good cache
├─ packages/
│  ├─ sdui-schema/         The contract: screens, components, actions, tokens
│  ├─ renderer-core/       Platform-neutral rendering rules, no DOM
│  ├─ renderer-web/        React DOM components and <Renderer>, around json-render
│  └─ java-clients/        Clients generated from the OpenAPI specs
├─ mocks/                  OpenAPI specs and a fake Java backend
├─ e2e/                    Playwright tests
├─ infra/                  Compose files and HAProxy config
├─ load/                   k6 script and runner
├─ scripts/diagrams/       Diagram rendering and checks
└─ docs/                   This file, guides, diagrams, decision records
```

Package dependencies are drawn in [dependencies.png](architecture/dependencies.png). The rule that
matters: the BFF and the clients take the screen contract only from `sdui-schema`.

## The screen contract

- **Components (9):** `Stack`, `Text`, `Image`, `Button`, `TextField`, `OfferCard`, `OfferCardV2`,
  `SectionHeader`, `EmptyState`.
- **Format:** Vercel json-render's spec (`root`, `elements`, `state`) inside `spec`, with the
  screen's metadata around it ([ADR 029](adr/029-json-render-format.md)).
- **Actions (7, a closed set):** `navigate`, `openUrl`, `track`, `reload`, `toast`, `dismiss`,
  `callApi`, in json-render's `{ "action", "params" }` shape. A list runs several in order.
- **No logic or styling in JSON:** no HTML, CSS or pixel values; visual choices are token names.
- **Older clients:** the client identifies its build with `X-SDUI-Caps`, and the BFF replaces
  components that build cannot draw.

## BFF endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /v1/screens/:id` | A templated screen |
| `GET /v1/screens/:id/generated` | A model-arranged screen (home and offers), falling back to the template |
| `POST /v1/actions/:endpointId` | A server action, such as `profile.update` |
| `GET /v1/admin/preview/:id` | Preview a screen, development only |
| `POST /v1/dev/token` | Test sign-in token, off by default in production |
| `GET /healthz`, `GET /readyz` | Liveness, and readiness (fails while shutting down) |

## Run and check

```sh
npx -y pnpm@12.26.0 install
npx -y pnpm@12.26.0 dev
```

CI runs `clients:check`, `lint`, `typecheck`, `test`, `build`, the diagrams, the Playwright tests
and the container builds. All commands and environment variables are in the
[README](../README.md) and [.env.example](../.env.example).

## Known limits

- The target of p95 under 150 ms at 1,000 requests per second is not met on the test laptop
  ([load-test.md](load-test.md)).
- Live Gemini was slower than the 2.5-second deadline in testing, so the template is served unless
  background cache filling is on ([ADR 021](adr/021-background-cache-fill.md)).
- No mobile app exists; [adding-a-renderer.md](adding-a-renderer.md) describes how one would plug in.
- Not production-ready: the web token cookie is readable by scripts, and the metrics port has no
  authentication.

## Further reading

- [As-built diagrams and differences from the plan](architecture/README.md)
- [Scaling guide](scaling.md)
- [Decision records](adr/)
