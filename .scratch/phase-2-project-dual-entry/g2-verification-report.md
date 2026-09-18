# Phase 2 G2 Verification Report

Date: 2026-09-18 (Asia/Manila)
Reviewed implementation commits: `44d62b6`, `2bef94c`, `a4f26f8`, plus the current G2 evidence diff
Decision: `IN_REVIEW / NO_GO`

The local Project vertical slice is implemented and replayable. G2 remains closed because the Product Owner has not yet run the reviewed production migration, catalog probe, real 20-request conversion, two-tenant isolation test, or 100-sample performance gate. No cloud mutation was performed by the development agent.

## Local evidence

| Requirement                                                | Evidence                                                               | Result                      |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------- |
| Three origins share the Project boundary                   | Workflow Core/HTTP/RPC tests; `tests/e2e/g2-project-workflows.spec.ts` | local contract present      |
| Manual create → reopen workspace                           | `G2-01`                                                                | pass                        |
| Confirmed Opportunity → create → open same workspace       | `G2-02`                                                                | pass                        |
| CRM import uses `/api/projects`                            | `G2-03`                                                                | pass                        |
| Unauthenticated write fails closed with trace              | `G2-04`                                                                | pass                        |
| Five viewports, zero overflow/errors, fixed navigation     | `G2-05`; screenshots under `visuals/production-ui/`                    | pass, `0/5` offset failures |
| Sign editor, validation focus, semantics, Reduced Motion   | `G2-06`                                                                | pass                        |
| Loading/empty/filter-empty/error/grid/list/sort            | `G2-07`                                                                | pass                        |
| 4 stages before agreement, 5 after, no right Activity rail | `G2-08`                                                                | pass                        |
| Schema, RLS, grants, RPC and exact migration composition   | 20 focused Node tests                                                  | pass                        |

## Commands executed on the current diff

| Command                                                                                                                                                               |        Exit | Evidence                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: | ---------------------------------------------- |
| `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit`                                                                                                          |           0 | Web type safety                                |
| `./node_modules/.bin/vitest run apps/web/app/projects/project-list-model.test.ts apps/web/app/projects/project-ui-model.test.ts`                                      |           0 | `8/8`                                          |
| `./node_modules/.bin/next build` from `apps/web`                                                                                                                      |           0 | production build, 12 static pages generated    |
| Playwright G2 specs with `--grep-invert G2-CLOUD`                                                                                                                     |           0 | `8/8`, existing local Chrome, `127.0.0.1:3018` |
| `node --test .scratch/phase-2-project-dual-entry/g2-readiness.test.cjs scripts/db/project-migration-composition.test.mjs scripts/db/project-schema-contract.test.mjs` |           0 | `20/20`                                        |
| `node scripts/db/validate-migrations.mjs`                                                                                                                             |           0 | migration validation passed                    |
| `node scripts/verify-workspace.mjs`                                                                                                                                   |           0 | workspace verification passed                  |
| `node .scratch/phase-2-project-dual-entry/g2-readiness.cjs`                                                                                                           | 1, expected | fail-closed candidate reports `NO_GO`          |

The first Playwright attempt did not enter the application because the bundled browser cache was absent and sandboxed loopback was denied. It was rerun with the already installed local Chrome and approved loopback access; the final complete non-cloud run passed `8/8`.

## WBS audit

| WBS | Current evidence                                                      | Status                                                          |
| --- | --------------------------------------------------------------------- | --------------------------------------------------------------- |
| 2.1 | schema facts, exact composed migration, static tenant/RLS/grant tests | `IN_REVIEW`; remote application missing                         |
| 2.2 | unified `createProject(command)` and three-origin local contracts     | `IN_REVIEW`; real atomic RPC proof missing                      |
| 2.3 | list/search/filter/sort/grid/list/empty states and manual entry       | `IN_REVIEW`; local UI complete                                  |
| 2.4 | full-page form, address/map/contacts, Sign overlay, validation/a11y   | `IN_REVIEW`; private Storage upload intentionally not enabled   |
| 2.5 | conversion UI and stable idempotency contract                         | `IN_REVIEW`; real `20→1` proof missing                          |
| 2.6 | link/unlink service, audit envelope and invariant tests               | `IN_REVIEW`; real RPC proof missing                             |
| 2.7 | shared workspace, blockers, stage events, 4+1 navigation              | `IN_REVIEW`; downstream stages intentionally remain future work |
| 2.8 | local G2 `8/8`, unauthenticated denial                                | `IN_REVIEW`; real cross-tenant/performance tests missing        |

## Remaining human gate

Follow `.scratch/phase-2-project-dual-entry/cloud-migration-runbook.md` and return `.scratch/phase-2-project-dual-entry/g2-cloud-evidence-return-template.md`. Required returned, redacted evidence:

1. remote dry-run lists only `20260918123807_project_dual_entry.sql`;
2. forward push exit `0` and post-migration catalog checks all clean;
3. real confirmed Opportunity conversion `20` requests → `1` Project ID and `1` active origin link, provenance `100%`;
4. manual link/unlink keeps the Project ID and returns full audit coverage;
5. second real tenant and unauthenticated successes both `0`;
6. `100` warm create samples, success `100%`, p95 `<500ms`, trace coverage `100%`;
7. Product Owner runtime acceptance.

Until all seven are supplied, `.scratch/phase-2-project-dual-entry/g2-readiness.cjs` must remain `NO_GO`, Phase 2 cannot be marked `DONE`, and Phase 3 must not start in this task.
