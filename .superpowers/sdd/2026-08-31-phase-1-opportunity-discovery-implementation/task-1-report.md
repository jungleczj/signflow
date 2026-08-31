# Task 1 report — Reproducible workspace and CI

**Status: BLOCKED — implementation and six non-database command gates are green; the required local Supabase database-reset gate is blocked by a stopped Docker daemon.**

## Result

Task 1 now provides a pnpm/Turborepo workspace, a minimal Next.js App Router page, a project-local Supabase CLI/configuration, a lockfile, CI, and the seven required root commands:

`lint`, `format:check`, `typecheck`, `test`, `build`, `db:reset`, and `test:e2e`.

The workspace contract is test-first. It initially failed when the required manifest was absent, then passed after the minimal implementation.

## RED/GREEN record

### RED

```text
$ node --version && node scripts/verify-workspace.mjs
v25.9.0
Error: Workspace verification failed: missing package.json
```

### GREEN

```text
$ pnpm install --frozen-lockfile
Scope: all 7 workspace projects
Already up to date
Done in 309ms using pnpm v11.19.0

$ node scripts/verify-workspace.mjs
Workspace verification passed.
```

## Command results

| Command                          | Exit | Evidence                                                   |
| -------------------------------- | ---: | ---------------------------------------------------------- |
| `pnpm install --frozen-lockfile` |    0 | Frozen lock install succeeds.                              |
| `pnpm lint`                      |    0 | Turbo lint completed one configured web task successfully. |
| `pnpm format:check`              |    0 | All Task 1 workspace files have Prettier formatting.       |
| `pnpm typecheck`                 |    0 | TypeScript `--noEmit` completed successfully.              |
| `pnpm test`                      |    0 | Reproducible-workspace contract passed.                    |
| `pnpm build`                     |    0 | Next.js 15.5.2 compiled and generated 4 static pages.      |
| `pnpm test:e2e`                  |    0 | Playwright workspace-contract smoke: 1 passed.             |
| `pnpm db:reset`                  |    1 | Blocked solely by absent Docker daemon.                    |

The real local database commands produced:

```text
$ pnpm exec supabase start
Cannot connect to the Docker daemon at unix:///Users/chenzhijiang/.docker/run/docker.sock.

$ pnpm db:reset
LegacyLocalDbRunningError: Cannot connect to the Docker daemon at unix:///Users/chenzhijiang/.docker/run/docker.sock.
Docker Desktop is a prerequisite for local development.
```

No no-op wrapper or false-success behavior was used. To complete the outstanding gate, start Docker Desktop and run:

```sh
pnpm exec supabase start
pnpm db:reset
```

## Versions

- Node baseline: 24 LTS (`.node-version`); development-host Node: `25.9.0` (accepted by the required `>=24` contract)
- pnpm: `11.19.0`; exact declaration: `pnpm@11.19.0`
- Turborepo: `2.5.6`; TypeScript: `5.9.2`
- Next.js: `15.5.2`; React/React DOM: `19.1.1`
- Supabase CLI: `2.116.0`
- ESLint: `9.33.0`; Prettier: `3.6.2`; Playwright: `1.55.0`

## File changes

Created root workspace/configuration files, the web and ingest-worker manifests, all four specified package manifests, a generated `supabase/config.toml`, CI, README, workspace verifier, and a Playwright smoke test. `pnpm-lock.yaml` records the exact dependency graph. No Task 2 schema/RLS/grant or later-phase component was added.

Full command transcripts, exact file list, and self-review are in [`.scratch/phase-1-opportunity-discovery/1.1-workspace.md`](../../../.scratch/phase-1-opportunity-discovery/1.1-workspace.md).

## Self-review

- Seven required scripts are present and enforced by `scripts/verify-workspace.mjs`.
- Every dependency declaration is exact; the lockfile is present and frozen install passes.
- Every workspace package is private.
- CI uses Node 24, frozen installation, and starts the local Supabase stack before the real reset.
- No secrets, PII, Task 2 database objects, or later-phase scope were introduced.
- Existing untracked `.DS_Store` is preserved and excluded from the task.

## Delivery status

WBS 1.1 remains `IN_PROGRESS` at 25% rather than being marked `IN_REVIEW` or `DONE`: the database reset must be green before evidence review. The only unblocker is a running Docker daemon on the verification host.
