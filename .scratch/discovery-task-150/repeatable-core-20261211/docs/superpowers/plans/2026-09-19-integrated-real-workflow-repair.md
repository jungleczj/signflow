# Integrated Real Workflow Repair Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver one local SignFlow flow with the accepted landing page, real Project location maps, working Project stages, and usable ranked/paginated/exportable Opportunities.

**Architecture:** Serve the byte-identical accepted landing artifact through the Next.js root route; use shared pure models for maps, pagination/export, scoring, and persisted stage-event projections; keep every Supabase mutation behind authenticated, idempotent commands. The running product never treats browser-local state as a saved Project artifact.

**Tech Stack:** Next.js 15, React 19, TypeScript 5.9, Vitest, Playwright, Google Maps Embed API, Supabase/Postgres declarative schemas.

**Spec:** `docs/superpowers/specs/2026-09-19-integrated-real-workflow-repair-design.md`

## Global Constraints

- Do not redesign the accepted landing page.
- Do not fabricate Project, map, contact, Sign, score, or coordinate data.
- Do not execute cloud Supabase writes.
- Preserve the Vuely-first shared shell and fixed navigation contract.
- Every behavior change follows failing test → minimal implementation → fresh verification.

---

### Task 1: Same-origin landing page and global Logo contract

**Files:**
- Modify: `apps/web/next.config.ts`
- Modify: `apps/web/app/application-shell.tsx`
- Modify: `prototypes/signflow-landing-page/index.html`
- Create: `apps/web/public/landing/index.html`
- Create: `apps/web/public/landing/assets/*`
- Test: `prototypes/signflow-landing-page/landing-app-integration.test.mjs`
- Test: `tests/e2e/g1-quality-gates.spec.ts`

**Interfaces:** Produces same-origin `/`, `/opportunities`, and Logo `href="/"`.

- [x] Write tests asserting `/` renders the accepted landing content, both landing CTAs resolve to `/opportunities`, and every application Logo resolves to `/`.
- [x] Run the tests and verify failure against the previous two-port/replacement-page contract.
- [x] Add a byte-identical deployable mirror, serve it through the first-party Next root route, and change shell Logo href to `/`.
- [x] Run focused integration, build, browser and HTTP asset checks.

### Task 2: Real Project map and empty New Project state

**Files:**
- Create: `apps/web/app/projects/project-google-map.tsx`
- Create: `apps/web/app/projects/project-map-model.ts`
- Create: `apps/web/app/projects/project-map-model.test.ts`
- Modify: `apps/web/app/projects/new/new-project-form.tsx`
- Modify: `apps/web/app/projects/new/sign-map-editor.tsx`
- Modify: `apps/web/app/projects/[projectId]/project-workspace.tsx`

**Interfaces:** Produces `buildProjectGoogleMapsEmbedUrl(apiKey, location)` and a reusable `ProjectGoogleMap`.

- [x] Write tests proving empty forms contain no sample values or fabricated coordinates and complete addresses build encoded Google Maps Embed URLs.
- [x] Run tests and verify the previous fake defaults fail them.
- [x] Implement the shared map model/component, empty form state, real-address preview, and workspace map rendering.
- [x] Run focused unit/component tests and map E2E checks.

### Task 3: Working artifact-driven Project stages

**Files:**
- Create: `apps/web/app/projects/[projectId]/project-stage-drafts.ts`
- Create: `apps/web/app/projects/[projectId]/project-stage-drafts.test.ts`
- Modify: `apps/web/app/projects/[projectId]/project-workspace.tsx`
- Test: `tests/e2e/project-workspace.spec.ts`

**Interfaces:** Produces per-Project projections derived from persisted `project_stage_events` and semantic workflow commands.

- [x] Write tests proving every visible stage action calls a real command, changes a persisted event-derived state, or navigates to its prerequisite/result stage.
- [x] Run tests and verify dead buttons fail.
- [x] Implement the minimum Survey, Mockups, Proposal, and conditional Handoff surfaces without localStorage or fake success.
- [x] Run focused tests and keyboard navigation checks.
- [ ] Product Owner manually applies `20260919111000_project_workflow_actions.sql` and returns catalog/reopen evidence.

### Task 4: Opportunity paging, filters, and CSV export

**Files:**
- Create: `apps/web/app/opportunities/opportunity-export.ts`
- Create: `apps/web/app/opportunities/opportunity-export.test.ts`
- Modify: `apps/web/app/opportunities/opportunity-workspace.tsx`
- Modify: `apps/web/app/opportunities/url-state.ts`
- Modify: `apps/web/app/opportunities/url-state.test.ts`
- Test: `tests/e2e/opportunity-discovery.spec.ts`

**Interfaces:** Produces bounded page navigation and `opportunitiesToCsv(records)`.

- [x] Write tests for page URL state, 50-row visible bounds, previous/next behavior, and escaped CSV with provenance URLs.
- [x] Run tests and verify previous recursive all-page rendering fails.
- [x] Fetch one page at a time, keep filters/sort/page in the URL, add result counts, and add current-result CSV download.
- [x] Run focused unit and E2E tests.

### Task 5: Evidence-derived scoring distribution

**Files:**
- Modify: `packages/opportunity-core/src/score-breakdown.ts`
- Modify: `packages/opportunity-core/src/score-policy.ts`
- Modify: `packages/opportunity-core/src/score-breakdown.test.ts`
- Modify: `apps/web/src/lib/sources/public-opportunity-service.ts`
- Test: `apps/web/src/lib/sources/public-opportunity-service.test.ts`
- Modify: `docs/PRODUCT_SENSE.md`

**Interfaces:** Produces policy `phase1-v2` and breakdown values derived only from observed evidence.

- [x] Write representative distribution tests proving missing facts earn zero, recency separates records, and one fixed score cannot dominate the fixture population.
- [x] Run tests and verify the previous v1 defaults fail.
- [x] Implement v2 evidence inputs and show policy/breakdown context in the Opportunity detail.
- [x] Run package/web tests and inspect the real local public endpoint shortlist/distribution.

### Task 6: Full verification and evidence update

**Files:**
- Modify: `docs/ui-evidence/phase-1-opportunity-discovery.md`
- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`
- Modify: `.scratch/phase-2-project-dual-entry/phase-2-verification-report.md`

- [x] Run focused Vitest suites, lint, typecheck, build, and DB validation.
- [x] Run Playwright across Opportunities → Project → all visible stages; separately verify the accepted landing root and app entry in-browser.
- [x] Capture five viewport evidence, zero horizontal overflow, zero console errors, fixed navigation, keyboard/focus, and reduced-motion results.
- [x] Review the relevant diff and document the remaining cloud/manual gate without claiming it complete.

### Task 7: Vuely functional benchmark and core-flow gap closure

**Files:**
- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`
- Create: `docs/research/2026-09-19-vuely-functional-flow-gap-audit.md`
- Modify: `docs/project-management/product-delivery-master-plan.md`

- [x] Use the completed 19/19 Vuely evidence matrix and cited Project/Survey/Mockup/Pricing/Proposal evidence; do not invent unobserved signature or handoff behavior.
- [x] Record the end-to-end object model, entry conditions, generated artifacts, direct-result actions, persistence/reopen behavior, and error/recovery behavior with `OBSERVED`, `INFERRED`, and `OUR DESIGN` labels.
- [x] Compare every observed core capability against the running SignFlow flow and classify each gap as `CORE BLOCKER`, `CORE FOLLOW-UP`, or `PERIPHERAL`.
- [x] Encode the remaining current-phase cloud blockers in the G2 verifier and place later-stage gaps in the delivery ledger with owner, release condition, and next verification action.
- [ ] Run the full landing → Opportunity → Project → Survey → Mockup → Pricing/Proposal → bilateral signature → Handoff path and preserve evidence.
