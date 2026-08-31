# SignFlow

SignFlow is a multi-tenant workflow product for sign companies. This repository currently contains the Phase 1 Opportunity Discovery Alpha foundation only.

## Prerequisites

- Node.js 24 LTS (the major version is pinned in `.node-version`)
- Corepack-enabled pnpm
- Docker Desktop, running locally, for the Supabase stack

## First run

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm supabase start
pnpm db:reset
pnpm dev --filter @signflow/web
```

Open `http://localhost:3000` after the web app starts. Local Supabase uses `supabase/config.toml`; no secrets are committed to this repository.

## Workspace checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm db:reset
pnpm test:e2e
```

`pnpm test` runs the reproducible-workspace contract. `pnpm test:e2e` currently runs the Playwright workspace-contract smoke test; product E2E journeys are introduced with their corresponding Phase 1 capabilities.
