# SignFlow

SignFlow is a multi-tenant workflow product for US sign companies. The active delivery slice is Phase 1: Opportunity Discovery Alpha.

## Environment contract

- Node.js 24 LTS (`.node-version`)
- Corepack-enabled pnpm
- One Supabase cloud project: `cqgahycxekkmjgowwldo`
- Production is the MVP test environment; test records are restricted to registered system-test tenants
- No local Supabase stack, Docker dependency, database reset, staging project, or Supabase Branching

Database changes are authored in `supabase/schemas/`, generated as reviewed forward-only migrations, dry-run against the fixed project, and applied only through the protected production workflow. Secrets belong in the GitHub `production` Environment or an approved local secret store; they must never be committed or placed in `NEXT_PUBLIC_*` variables.

## First run

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000`. The current workspace shell does not require a local database process.

## Pull-request checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm db:validate
pnpm test:e2e
```

These seven checks do not receive production credentials and do not write to Supabase.

## Remote database plan

After loading `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, and `SUPABASE_PROJECT_REF=cqgahycxekkmjgowwldo` from an approved secret store:

```sh
pnpm db:plan:remote
```

This command fails closed when the project ref or credentials are absent. Applying a migration is reserved for `.github/workflows/deploy-production-database.yml`, which requires the GitHub `production` Environment and its human approval gate.
