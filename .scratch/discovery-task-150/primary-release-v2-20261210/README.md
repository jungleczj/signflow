# SignFlow

SignFlow is a multi-tenant workflow product for US sign companies. The active delivery slice is Phase 1: Opportunity Discovery Alpha.

## Environment contract

- Node.js 24 LTS (`.node-version`)
- Corepack-enabled pnpm
- One Supabase cloud project: `cqgahycxekkmjgowwldo`
- The single ordinary production project also supplies validation data; do not create test tenants
- No local Supabase stack, Docker dependency, database reset, staging project, or Supabase Branching

Database changes are authored in `supabase/schemas/`, generated as reviewed forward-only migrations, and dry-run against the fixed project before an authorized deployment. A Git push does not apply migrations; the production workflow is manually triggered. Secrets belong in the GitHub `production` Environment or an approved local secret store; they must never be committed or placed in `NEXT_PUBLIC_*` variables.

## First run

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000`. The current workspace shell does not require a local database process.

For database-backed Discovery, configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the ignored `apps/web/.env.local` using the existing authorized production project. These are browser-safe public configuration; never substitute a service-role secret. No source records or contacts are seeded during startup. `/opportunities` shows the public archive; Contacts requires a real signed-in company membership and passes the organization's suppression checks.

The [reviewed Discovery snapshot](docs/exec-plans/active/2026-12-07-discovery-reviewed-release.md) documents the verified read, detail and export flows and the remaining member/Project verification gates. National source expansion, subscriptions and automated follow-ups remain separate work.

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
