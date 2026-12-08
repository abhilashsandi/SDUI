# ADR 001: Tool and library versions

Status: accepted (Phase 0)

## Decision

- Every external version is exact and lives once, in the pnpm catalog (`pnpm-workspace.yaml`).
- typescript 5.9.3: `openapi-typescript` needs `^5`, and `typescript-eslint` rejects 7.
- hono 4.13.x, not 5.0.0, which had only just been released and is untested here.
- Otherwise the latest stable release. Releases less than a day old were passed over, in line
  with pnpm's default `minimumReleaseAge`.
- Node 26, the current LTS, locally, in CI and as the Docker base image.

## Consequences

Upgrading TypeScript or Hono to a new major is a deliberate change with its own ADR.
Internal packages compile to `dist/` with `tsc`, so `dev`, `lint`, `typecheck` and `test`
build dependencies first (Turborepo `^build`).
