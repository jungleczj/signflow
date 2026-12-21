# Survey status checklist execution

Plan: `docs/superpowers/plans/2026-10-03-survey-status-checklist-implementation.md`.
Spec: `docs/superpowers/specs/2026-10-03-survey-status-checklist-design.md`.
2026-10-03: Product Owner explicitly authorized parallel implementation of the plan.
Status: IN_REVIEW; local implementation is wired, but visual acceptance and cloud execution remain separate gates.

## Preflight and ownership

| Task/interface | Check and resolution |
| --- | --- |
| 1 / 2 / 4 | One frozen CHECK contract; imports via workflow-core. No competing types. |
| 1 / 3 | Default definition key/version/items must match SQL registry. Contract comparison required. |
| 2 / 5 | Dialog isolated; main owns parent integration and preview. |
| 3 / 4 | RPC signatures match plan; role checks performed by target project organization. |
| 4 / 6 | Shared client/state, no formal route before visual acceptance. |
| 5 / 6 | Same parent files; main serializes edits. |
| 7 / 8 | Cloud behavior cannot be claimed using mock/static tests. |
| Task 1 | Pure functions and default semantics independently testable. |
| Task 2 | DOM checks require main preview connection; first RED can precede integration. |
| Task 3 | Only schema and mechanically generated migration; no cloud writes. |
| Task 4 | HTTP/port/state tested without formal route. |
| Task 5 | Test-only API interception, runtime must never contain fixture. |
| Task 6 | Blocked on visual acceptance, not plan approval. |
| Task 7 | Human-only cloud mutation and behavioral checks. |
| Task 8 | Fresh evidence only; preserve unrelated failures. |

Ruling: Preserve this existing feature checkout with its uncommitted dependencies; do not create a clean checkout that omits them. Approved plan explicitly preserves checkout. Risk: shared files require strict ownership.
Ruling: Execute independent implementation lanes concurrently as explicitly requested, overriding the skill's generic serial-worker preference. Risk: interface drift, controlled by frozen types and integration tests.
Ruling: Do not auto-commit or delete execution evidence; user/repository no-commit and evidence-retention rules take precedence over generic skill cleanup. Risk: changes remain uncommitted until separately authorized.

## Progress

- Tasks 1–5: implemented locally. Shared checklist contract, UI, SQL, API adapter, and browser fixture tests are present; these do not prove cloud behavior.
- Task 6: formal GET/PATCH route is wired. The current adapter maps missing PostgREST RPC (`PGRST202`) to `SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE` (503); the reported trace is observed, but its exact cloud cause remains unverified.
- Task 7: migration `supabase/migrations/20261003123743_survey_checklist.sql` generated and locally validated. On 2026-10-04 Product Owner reported executing the migration without errors (`USER REPORTED`); no agent cloud DDL/DML or remote dry-run has run. Deployment target, catalog shape, and behavior are still awaiting read-only/manual verification per `cloud-runbook.md`.
- Task 8: local targeted route/HTTP/port tests 28/28, schema contract 3/3, migration validation, and Next production build passed on 2026-10-04. Local unauthenticated GET returned expected 401. Authenticated cloud persistence, permissions, and UI acceptance remain UNVERIFIED; owner must return the read-only catalog results and real behavior evidence.
