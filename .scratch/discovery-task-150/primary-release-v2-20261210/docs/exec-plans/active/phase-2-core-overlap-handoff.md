# Phase 2 Core-Slice Overlap Handoff

Date: 2026-09-20 (Asia/Manila)  
Status: `CORE_SLICE_READY_FOR_PRODUCT_OWNER_REVIEW / G2_IN_REVIEW_NO_GO`  
Phase 3 starts recorded: `0`

This is the required checkpoint for the Product Owner-approved overlap rule. It is not the completed G2 handoff and must not be moved to `completed/` until every cloud/runtime gate passes.

## Verified core outcome

- Manual `New Project`, confirmed Opportunity conversion and the CRM-import contract all reach the same `createProject(command)` boundary and the same reopenable Project Workspace.
- A NEW Opportunity can be explicitly confirmed and converted in one user action; successful conversion changes the action to `Open project`.
- `Add Map` uses an actual selected PNG/JPEG/WebP file, a SHA-256-backed private-map contract and per-map placement of existing Signs; the local authenticated contract survives Project reopen.
- The shared Project context persists Survey, Concept, Pricing and Proposal stage events. The visible workspace uses `Details → Survey → Mockups → Proposal`, reveals `Handoff` only after `agreement_executed`, and does not use a generic Next/Confirm stage chain.
- Landing → Opportunities → Projects → Project Workspace stays inside the same Vuely-first shell; canonical Logo links to `/`, desktop/tablet navigation remains viewport-fixed, and mobile keeps the fixed equivalent navigation.
- Runtime business surfaces contain no Project sample fallback, fake coordinates, fake maps or localStorage success state.

## Implemented surfaces and boundaries

- Pages: `/`, `/login`, `/opportunities`, `/projects`, `/projects/new`, `/projects/[projectId]`.
- Project APIs: `/api/projects`, `/api/projects/[projectId]`, `/api/projects/[projectId]/opportunities`, `/api/projects/[projectId]/workflow`, `/api/projects/map-assets`, `/api/projects/[projectId]/maps/[mapId]/asset`.
- Core contracts: `packages/workflow-core/` and `packages/vertical-signage/`; Workflow Core imports from vertical packages remain `0`.
- Project persistence adapter: `apps/web/src/lib/projects/`.
- Database facts: `supabase/schemas/31_*` through `36_*`, Project grants/RLS and the reviewed forward-only Project migrations.

## Current-diff verification

| Check                                                 | Result                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| Project non-cloud Playwright suite                    | `11/11` passed on `http://127.0.0.1:3019` in `44.6s`                    |
| Login/OAuth/magic-link/five-viewport Playwright suite | `5/5` passed in `14.6s`                                                 |
| Vitest `apps packages`                                | `64` files passed, `486` tests passed, `2` explicit cloud tests skipped |
| Node/DB/workspace/landing contracts                   | `124/124` passed                                                        |
| Focused Project DB contracts                          | `40/40` passed                                                          |
| G2 verifier contract                                  | `9/9` passed; candidate correctly returns `NO_GO`                       |
| TypeScript                                            | Web, Workflow Core and Vertical Signage direct checks exit `0`          |
| ESLint                                                | Web, Workflow Core and Vertical Signage source checks exit `0`          |
| Production Next build                                 | exit `0`; all application and API routes emitted                        |
| Workspace and migration validation                    | both exit `0`                                                           |

The source gate additionally fixed duplicate accessible loading names: the route skeleton is now `Loading project workspace`, while the list state is `Loading project list`.

## Evidence

- [G2 verification report](../../../.scratch/phase-2-project-dual-entry/g2-verification-report.md)
- [G2 fail-closed candidate](../../../.scratch/phase-2-project-dual-entry/g2-evidence.candidate.json)
- [Phase 2 task contract](../../../.scratch/phase-2-project-dual-entry/README.md)
- [Accepted Vuely-first UI evidence](../../ui-evidence/phase-2-project-dual-entry-workspace.md)
- [Manual cloud return template](../../../.scratch/phase-2-project-dual-entry/g2-cloud-evidence-return-template.md)

## Open G2 gates — owner, impact and release condition

| Open gate                                                  | Owner                                                                        | Impact                                                                           | Release condition / next verification                                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Reviewed migration-history alignment                       | Product Owner / Tech Lead                                                    | G2 cannot be `GO`; remote objects are present but deployment history is unproven | Follow the forward-only cloud runbook and return redacted catalog/history evidence                    |
| Real `20 → 1` Opportunity conversion and provenance `100%` | Product Owner provides two real active-member sessions and authorized inputs | Real idempotency remains unverified                                              | Run `scripts/g2/run-real-gate.sh`; return Project/link counts and IDs only in redacted aggregate form |
| Real link/unlink audit and cross-tenant denial             | Product Owner                                                                | P0 tenant/identity integrity keeps WBS 2.5–2.8 `IN_REVIEW`                       | Same real gate; Project ID changes `0`, audit coverage `100%`, unauthorized successes `0`             |
| Real workflow reopen and premature-Handoff rejection       | Product Owner                                                                | Remote stage persistence is unverified                                           | Persist Survey/Concept/Pricing/Proposal, reopen, and prove premature Handoff successes `0`            |
| Real private map upload/reopen/cross-tenant denial         | Product Owner supplies one authorized floor-plan file                        | Storage behavior remains unverified despite clean remote catalog                 | Upload once, reopen with placements, cross-tenant reads `0`                                           |
| `100` warm create samples                                  | Product Owner                                                                | p95 and real trace coverage are unknown                                          | success `100%`, p95 `<500ms`, trace coverage `100%`                                                   |
| Runtime acceptance                                         | Product Owner                                                                | Phase 2 cannot become `DONE`                                                     | Review the running flow and return written acceptance                                                 |

No cloud rows were created by this development task, so there are no cleanup primary keys.

## Next-stage overlap guard

Phase 3 may start only after the Product Owner explicitly accepts this core-slice checkpoint under CR-007. Until the P0 gates above close, the next task may perform independent evidence research, UI contracts and work that does not consume unverified tenant/idempotency/storage behavior. It must not mark Phase 2 `DONE`, reinterpret the three-origin/idempotency contract, fabricate cloud evidence or expose fake runtime data.
