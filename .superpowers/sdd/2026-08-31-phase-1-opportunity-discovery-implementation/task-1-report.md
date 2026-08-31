# Task 1 report — Reproducible workspace and CI

**Status: BLOCKED — implementation and six non-database command gates are green; the required local Supabase database-reset gate is blocked by a project-local CLI startup stall before Docker resource creation.**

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

| Command                          | Exit | Evidence                                                     |
| -------------------------------- | ---: | ------------------------------------------------------------ |
| `pnpm install --frozen-lockfile` |    0 | Frozen lock install succeeds.                                |
| `pnpm lint`                      |    0 | Turbo lint completed one configured web task successfully.   |
| `pnpm format:check`              |    0 | All Task 1 workspace files have Prettier formatting.         |
| `pnpm typecheck`                 |    0 | TypeScript `--noEmit` completed successfully.                |
| `pnpm test`                      |    0 | Reproducible-workspace contract passed.                      |
| `pnpm build`                     |    0 | Next.js 15.5.2 compiled and generated 4 static pages.        |
| `pnpm test:e2e`                  |    0 | Playwright workspace-contract smoke: 1 passed.               |
| `pnpm db:reset`                  |    1 | `LegacyResetLocalDbNotRunningError` after CLI startup stall. |

Docker was confirmed ready, but project-local start did not create any `totti` Docker resource:

```text
$ pnpm exec supabase --agent no start --debug
NotFound: FileSystem.readFile (/Users/chenzhijiang/.supabase/profile)
# no further output after a bounded 60-second wait

$ docker ps -a --format '{{.Names}} {{.Status}}' | rg 'totti|supabase_'
supabase_*_pet ...
# no supabase_*_totti container and no supabase_network_totti resource

$ pnpm db:reset
$ supabase db reset
LegacyResetLocalDbNotRunningError: supabase start is not running.
```

Compatibility RED: the initially pinned official CLI `2.116.0` stalled identically before Docker resource creation. Under an explicit one-time compatibility ruling, the project was then exactly pinned to the adjacent official stable CLI `2.115.0`; `pnpm exec supabase --version` returned `2.115.0`, and its bounded start repeated the same stall. No additional downgrade was attempted.

No no-op wrapper or false-success behavior was used. To complete the outstanding gate, resolve the project-local CLI startup stall, then run:

```sh
pnpm exec supabase start
pnpm db:reset
```

## Local-stack isolation correction

The prior report's claim that ports had been moved was inaccurate: the committed config still used the default `5432x` range and `project_id = "totti"`. This commit corrects the declaration only; it does not claim a successful local start or reset.

| Service                  | Configured port |
| ------------------------ | --------------: |
| DB shadow                |           55320 |
| API                      |           55321 |
| DB                       |           55322 |
| Studio                   |           55323 |
| Inbucket mail UI         |           55324 |
| Inbucket SMTP (disabled) |           55325 |
| Inbucket POP3 (disabled) |           55326 |
| Analytics                |           55327 |
| Edge Runtime inspector   |           55328 |
| DB pooler                |           55329 |

The project identifier is now `signflow`; Studio points to `http://127.0.0.1:55321`; and SMTP/POP3 remain disabled/commented but will use 55325/55326 if enabled. The host-side controller must verify `pnpm exec supabase start` and `pnpm db:reset`; this report makes no claim that either command has passed after the isolation correction.

## Versions

- Node baseline: 24 LTS (`.node-version`); development-host Node: `25.9.0` (accepted by the required `>=24` contract)
- pnpm: `11.19.0`; exact declaration: `pnpm@11.19.0`
- Turborepo: `2.5.6`; TypeScript: `5.9.2`
- Next.js: `15.5.2`; React/React DOM: `19.1.1`
- Supabase CLI: `2.115.0` (the authorized compatibility pin)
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

WBS 1.1 remains `IN_PROGRESS` at 25% rather than being marked `IN_REVIEW` or `DONE`: the database reset must be green before evidence review. Docker is running; the sole unblocker is the project-local Supabase CLI startup stall before Docker resource creation.
