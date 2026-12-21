# Task 32 — Keep upstream project signals synchronized with saved 3D mockups

## Status

`IN_REVIEW` — full upstream audit, global local propagation implementation, focused checks, owner-reported migration rollout, live readback, and the focused Project Details fixture E2E are complete. Product Owner visual acceptance remains open.

## Owner

Primary agent: audit the full Project → Survey → Mockup upstream/read-model chain, synthesize parallel UI and backend audits, then implement and verify any missing propagation in the smallest safe scope.

## Request

When a sign has a created/saved mockup (3D sign), synchronize the related upstream-page indicators and data. First identify every upstream page, summary, count, completion state, and technical status that is bound to mockup creation, then repair missing synchronization.

## Scope

- This is a product-wide rule, not a Project 11 fix: every authorized Project in the active organization derives its own Sign/photo/current-mockup state through the shared read contracts. Project 11 is only the available live-data verification sample. The existing active-organization boundary remains unchanged; no cross-tenant or cross-workspace access is added.
- Trace the saved mockup artifact from generation completion and active-version update through public application contracts/read models.
- Inventory affected Project Details, Survey, project workflow/stage summaries, sign-level indicators and any dependent readiness/availability state that actually consumes mockup status.
- Record each source of truth, derivation, refresh trigger, persistence/rehydration behavior, and current gap with `OBSERVED`, `INFERRED`, or `OUR DESIGN` labels.
- Implement only proven propagation/refresh gaps; preserve tenant/security boundaries and immutable versions.
- No cloud SQL execution, no paid model call, no unrelated UI changes.

## Acceptance

1. The audit names every upstream consumer and its exact data contract or proves that it does not consume mockup status.
2. A persisted 3D mockup updates all affected summaries through the existing public contract; refreshing/reopening the project yields the same derived state.
3. Refining/creating a newer version, switching the current version, and failed/pending jobs do not produce stale or falsely complete upstream indicators.
4. Focused tests cover the verified state transitions and cross-view refresh/read behavior; existing relevant checks pass.
5. The task ledger and master plan record evidence and remaining gates; task-only local commit created after verification, with no push.

## Parallel work packages

- **UI/read-model audit (parallel):** inventory visible upstream consumers, current props/read paths, refresh behavior. No edits.
- **Backend/status audit (parallel):** trace job completion/current pointer, public contracts/events and affected aggregates. No edits or cloud calls.
- **Primary integration:** reconcile evidence, implement only confirmed gaps, run focused tests, update ledger.

## Current evidence

- `OBSERVED — Vuely/repository UI evidence`: the accepted Phase 2 evidence map keeps Details, Survey, Mockups, Proposal and Handoff in a shared Project workspace; artifact changes drive summaries and available actions. It does not establish the new Gemini 3D job's internal state contract.
- `OBSERVED — repository implementation`: the Project Overview reads `/api/projects/:projectId/mockup`; Project Details, Survey and the Project list render separate derived values from that workspace/list contract.
- `OBSERVED — generation persistence`: `signage.mockup_generation_jobs` stores attempts and `signage.mockup_generation_current` points to the saved successful job per organization/project/sign/photo. `complete_mockup_generation` writes these generation tables and does not advance Project workflow or Survey evidence.
- `INFERRED — defect before this change`: the legacy `api.project_mockup_workspace` projection only read legacy Concepts/render jobs/assets, so a new generated DAY/NIGHT pair was persisted but invisible to all Overview consumers. `api.projects_page` used only the stored Project `updated_at`, so a generated mockup did not update the existing Projects-list activity ordering.

## Technical lifecycle and status mapping

1. The mockup editor submits one selected Sign/photo/Cleanup version. Worker completion stores DAY and optional NIGHT asset metadata on a successful job, then updates that photo's current pointer. Previous successful jobs remain immutable; failure does not replace the current pointer.
2. `GET /api/projects/:projectId/mockup` calls `api.project_mockup_workspace`. The new wrapper preserves the existing membership-checked Survey/Concept projection and adds, per active current photo, the latest job status and only the current successful job whose Cleanup version still matches the active Cleanup version.
3. The Project Overview model counts one current Day/Night pair per photo, previews DAY, and falls back to the current legacy rendered Concept only when there is no generated pair for that photo. A stale photo or superseded Cleanup version does not count. Pending/failure status can coexist with a prior saved preview.
4. Generated images use `/api/projects/:projectId/assets/:hash`; the route first authorizes the requested hash against the authenticated Project Mockup projection before signing Storage access. Storage path and generated hash do not travel through browser events.
5. On terminal success, the editor publishes the existing `signflow:project-artifacts-changed` invalidation. Project Details, its Mockup workspace and the Projects list subscribe to that event and focus; they refetch their authorized server projections. Reload/reopen follows the same read path, so display state is not browser-only.

Generation status semantics: `QUEUED` and `RUNNING` are transient attempts; `SUCCEEDED` is usable only through the current pointer; `FAILED` and `MANUAL_REVIEW` describe the latest attempt, while any prior current successful output remains the visible saved result. No generation row, missing active photo, or inactive Cleanup produces no current mockup. A DAY/NIGHT pair is one mockup, not two.

## Full upstream inventory (read-only audit, 2026-11-01)

| Surface / state                                      | Current source and meaning                                                                                                                                                | Gap / action                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project Details stage navigation and Mockups summary | `project-workspace.tsx` derives a display count; stage completion uses `hasAcceptedRenderedConcept` / `decision === ACCEPTED`.                                            | **Implemented:** current saved generated pairs are included in the display summary. The Mockups stage is complete only after the existing accepted-concept workflow; generation does not append `concept_selected`.                                                                                                           |
| Project Details → Site Survey card mockup metric     | Shows a mockup count alongside photo/measurement progress.                                                                                                                | **Implemented:** one current generated DAY/NIGHT pair counts once. Survey photo, measurement, checklist, and readiness metrics are unchanged.                                                                                                                                                                                 |
| Project Details → Sign Mockups cards                 | Shows count, preview, and saved-generation state per Sign.                                                                                                                | **Implemented:** current generated DAY preview takes precedence for the same photo; DAY/NIGHT counts once. Current legacy Concepts remain the fallback only when that photo has no generated pair. Latest QUEUED/RUNNING/FAILED/MANUAL_REVIEW remains visible with an older saved preview; failure retains that output.       |
| Proposal overview and Proposal stage readiness       | Uses selected/accepted Concept plus field-calibrated measurement and measurement version.                                                                                 | **Implemented:** “proposal-ready mockups” uses the existing pricing-ready predicate. A generated image alone does not mean accepted, calibrated, or priceable.                                                                                                                                                                |
| Projects list status and recency                     | `api.projects_page` exposes lifecycle milestone and `updated_at` with keyset pagination; no mockup badge/count exists.                                                    | **Implemented in a forward schema:** returned activity timestamp and cursor derive from the later Project update or current saved mockup. Current mockup activity is aggregated once per authorized organization. Project milestone, row version, and stored Project timestamp remain unchanged; no new badge/count is added. |
| Survey photo/measurement statuses                    | Derived from active photos, measurement events and checklist state.                                                                                                       | Not a 3D-generation signal; intentionally unchanged.                                                                                                                                                                                                                                                                          |
| Refresh / rehydration                                | Project Details, Mockup stage and Projects list refetch authorized projections on project artifact invalidation/focus; initial open loads the same persisted projections. | **Implemented locally:** successful generation publishes the existing project-scoped invalidation. Reopen/reload reads the generated current pointer from the authorized Mockup projection.                                                                                                                                   |

`OBSERVED`: the new generation path persists `(organization, project, sign, photo)` jobs/current pointers in `signage.mockup_generation_jobs` and `signage.mockup_generation_current`; terminal success updates only those tables. The legacy project projection reads concepts/render jobs/assets and does not join generation current. `OBSERVED`: `complete_mockup_generation` does not mutate `project_stage_events`, project milestone/version, or Survey evidence. `OUR DESIGN`: report generated/saved outputs separately from accepted concepts and proposal-ready state; DAY/NIGHT is one pair; use the existing project asset authorization/URL path.

## Implemented and locally verified

- `supabase/schemas/85_mockup_generation_project_projection.sql` adds generated DAY/NIGHT and latest job-state metadata to the existing authorized Project Mockup projection, limited to the requested Project's active photo and Cleanup version. It derives IDs from the authorized workspace and contains no Project 11, Sign 5, or fixed-photo condition. No Project milestone, Project version, Survey row, or Survey readiness is written.
- `supabase/schemas/86_projects_page_mockup_activity.sql` derives the Projects list's existing activity timestamp and keyset cursor for every Project in the active authorized organization through a membership-checked, organization-scoped aggregation. There is no Project-specific allowlist. The old deployed schema and migration remain unchanged.
- Generated image URLs use the existing authenticated project-asset route; when the lightweight asset check does not recognize a new generated hash yet, the server authorizes it against the membership-scoped Mockup projection before signing Storage access. The read model never exposes storage paths or secrets.
- Project Details counts a Day/Night pair once, uses current generated Day as preview, falls back to current legacy output if no generated pair exists, and carries transient job state. Proposal-ready count remains acceptance + calibrated measurement based.
- A successful generation poll publishes the existing project-artifact invalidation for other open project tabs.
- Local verification on the current diff: 78 Task 32 focused Vitest tests pass; DB contracts pass (5/5); `pnpm db:validate` and Web typecheck pass; targeted ESLint and task-scoped Prettier checks pass. The focused Playwright case `Project Details reflects a saved generated mockup without changing Proposal readiness` passes 1/1 against the local app with fixture APIs. `git diff --check` passes.
- **OBSERVED — 2026-11-03 local diff:** A direct generation from the original Survey photo (no Cleanup version) is now represented in the upstream read model. A successful output is surfaced as a preview/count; queued/running/failed/manual-review attempts remain visible; a direct-original result is excluded after its photo becomes based on a different active Cleanup version. The Task 32 project overview-model suite passes `48/48`, including five new no-Cleanup transition cases. This is a local read-model contract check, not a cloud or multi-project production check.
- `OBSERVED — live browser, localhost:3000, 2026-11-01 after owner reported migration applied`: Project 11 now reads `3 Sign Mockups / 3 ready`, Survey shows `3 mockups`, and Sign 4/5/6 each show one saved Day/Night pair; the latest generation attempt can be failed while the prior saved output remains visible. Proposal still reads `0 proposal-ready mockups`, preserving the existing acceptance/calibration gate. The Projects list also loads the project collection; Project 11 shows `1 day ago` activity, but that label alone does not attribute the timestamp specifically to a mockup. These observations verify the deployed projection on a real Project and confirm the UI read path; global behavior is established by the organization-scoped set-based SQL and project-parameterized contract tests, not by testing every Project individually.
- `OBSERVED — global-scope code review`: both schema functions operate on caller-authorized Project/organization inputs and aggregate current mockup activity by `project_id`; searches of the new schemas, migration, and read models found no Project 11 / Sign 5 / photo-specific branches.

## Remaining gate

The Product Owner reported that `supabase/migrations/20261101100000_mockup_project_upstream_sync.sql` was applied. Live Project 11 readback confirms the new projection is active, and the focused fixture Playwright now passes. The task remains `IN_REVIEW` for Product Owner visual acceptance; no application or migration failure was observed in the live browser. The task's scope is all Projects in the active authorized organization, and no per-project rollout or manual registration is required.
