# SignFlow MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production MVP that discovers explainable US sign opportunities and converts one supported sign type into a field-calibrated concept, versioned quote, client Proposal, seller/client bilateral signature, and production handoff.

**Architecture:** A multi-tenant Next.js App Router application uses Supabase Auth, PostgreSQL/PostGIS, private Storage, Realtime and Queues. Durable pgmq jobs ingest signals and invoke an external Python image/PDF worker; TypeScript owns application services while deterministic code owns authorization, pricing, geometry and state.

**Tech Stack:** Node.js 24 LTS, pnpm/Turborepo, Next.js App Router, TypeScript 5.9+, React, Tailwind/shadcn, Supabase Auth/PostgreSQL 17/PostGIS/Storage/Realtime/Queues/Cron, server-managed AI provider adapters, Python 3.13 external worker, OpenCV/NumPy/Pillow/libvips, Vitest, pgTAP, Playwright, pytest.

**Spec:** `docs/superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md`; product baseline, evidence and contracts:

- `docs/vuely-benchmark-mvp-prd.md`
- `docs/research/us-sign-lead-source-catalog.md`
- `docs/research/model-api-cost-routing.md`
- `docs/research/vuely-video-evidence-matrix.md`
- `docs/research/vuely-pricing-settings-reference.md`
- `docs/research/gap-resolution-industry-design.md`
- `docs/technical/complete-technical-specification.md`
- `docs/technical/supabase-database-schema-spec.md`
- `docs/business/saas-pricing-and-unit-economics.md`
- `docs/templates/quote-and-proposal-spec.md`
- `docs/templates/mockup-pipeline-spec.md`
- `docs/templates/proposal-pdf-page-spec.md`

## Global Constraints

- Target one US city connector first: Austin Socrata dataset `8wgz-z8nv`.
- Target one sign type first: front-lit channel letters with optional raceway.
- A Project can be created manually, converted from an Opportunity, or imported; lead ingestion is never a mandatory Project prerequisite.
- All Project entry paths call one `createProject(command)` service and produce projects with identical downstream capabilities.
- No automated cold email, SMS, autodialing, or autonomous outreach.
- An uncalibrated concept is `VISUAL_ONLY` and cannot produce a `FIRM` quote.
- Published Proposal, Quote and accepted Concept versions are immutable snapshots.
- Every domain query and background step is scoped by `organization_id`.
- Node.js 24 LTS is the minimum application runtime; Supabase Edge Functions are limited to webhook/short I/O work.
- AI cannot alter logo paths, physical dimensions, placement polygons or pricing calculations.
- Users never select an AI model or provider; routing is server-managed and requires eval approval.
- Production uses Supabase Pro or higher; Free projects are local experiments only.
- Paddle is the SaaS subscription/transaction/refund/tax source of truth; local entitlements derive only from verified events and reconciliation.
- Workflow Core must not import signage modules; signage is a vertical pack and a pickleball-court test fixture proves contract portability.

## Planned File Structure

```text
apps/web/                    Next.js routes, application services and product UI
apps/image-worker/           pgmq consumer, OpenCV/libvips/PDF/provider adapters
packages/contracts/          command/event/JSON schemas
packages/domain/             deterministic business rules
packages/workflow-core/      vertical-neutral workflow contracts
packages/vertical-signage/   signage survey/scene/render/pricing/proposal adapters
packages/vertical-pickleball-fixture/ test-only portability adapter
packages/database/           generated Supabase types and query adapters
packages/ai-platform/        registry, routing, eval and cost ledger
supabase/schemas/            declarative database source of truth
supabase/migrations/         generated and reviewed forward migrations
supabase/tests/              pgTAP and cross-tenant RLS tests
tests/contract/              source/API contracts using fixed official samples
tests/e2e/                   highest-seam browser journeys
tests/visual/                mockup/PDF golden
```

For every task below, product `app/` and `src/` paths are rooted at `apps/web/`; Python `rendering/` paths are rooted at `apps/image-worker/`. New tasks must write the expanded monorepo path explicitly.

---

## Phase 0 — Evidence Freeze and Technical Spikes（1 周）

### Task 0.1: Freeze observed contracts

- [ ] Convert Project/Sign/Map/Contact/Surveyor fields from the 19/19 evidence matrix into JSON Schema 2020-12 fixtures.
- [ ] Convert all observed Pricing defaults into seed data; tag every value `source=VUELY_OBSERVED_2026_08_28`, but require organization confirmation before production use.
- [ ] Create the 10-page Proposal template schema and longest-value fixture.
- [ ] Record every non-observed choice in an ADR: cleanup model adapter, pricing order, PDF import boundary, bilateral signature ceremony, Paddle boundary and portable Core boundary.

**Gate:** No UI field required by the benchmark is represented only in prose; every field has type, nullability, validation, owner and version rule.

### Task 0.2: Geometry and cleanup spikes

- [ ] Collect 20 façade photos with two independent field measurements per plane.
- [ ] Implement four-point homography, second-reference validation and multi-plane rejection.
- [ ] Run 30 cleanup samples with editable remove/keep masks, candidate segmentation and inpainting.
- [ ] Measure median/95p size error, outside-mask change, edge breaks and human correction time.

**Gate:** median dimension error ≤2%, 95p ≤5%, and outliers are blocked by confidence; 80% cleanup samples need ≤3 minutes manual correction.

### Task 0.3: Pricing, PDF, weak-network and bilateral-signature spikes

- [ ] Reproduce 30 historical shop quotes as golden fixtures with explicit Basis of Estimate.
- [ ] Render 10 projects in portrait/landscape using longest names, addresses and terms; run text extraction and visual goldens.
- [ ] Test iOS Safari/Android Chrome offline draft, app kill, resumable upload and duplicate submit.
- [ ] Test proposal supersede, token expiry/revoke, duplicate Seller/Client sign commands, immutable executed PDF and hash replay.

**Gate:** every price difference is explained by policy/rounding; no PDF clipping; no lost/duplicate survey asset; each party signature is written exactly once and the executed agreement is reconstructable.

---

## Phase A — Foundation and Opportunity Wedge

### Task 1: Bootstrap application and provision multi-tenant infrastructure

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `apps/web/next.config.ts`, `apps/web/tsconfig.json`
- Create: `apps/web/app/layout.tsx`, `apps/web/app/(app)/layout.tsx`, `apps/web/app/sign-in/page.tsx`
- Create: `apps/web/src/auth/context.ts`, `apps/web/src/auth/policies.ts`, `apps/web/src/supabase/server.ts`, `client.ts`
- Create: `supabase/config.toml`, `supabase/schemas/00_extensions.sql`, `01_schemas_roles.sql`, `10_identity.sql`, `90_rls_grants.sql`
- Test: `apps/web/src/auth/policies.test.ts`, `supabase/tests/tenant_isolation.sql`, `tests/e2e/auth-boundary.spec.ts`

**Interfaces:**
- Produces: `getOrganizationContext(): Promise<{ userId: string; organizationId: string; role: Role }>`
- Produces: `assertPermission(context, action, resource): void`
- Produces: `createServerSupabaseClient(): SupabaseClient<Database>`

- [ ] **Step 1: Initialize local Supabase and declarative schema workflow**

Run `supabase init`, pin dependencies and commit the lockfile. Configure `supabase/schemas/` as the source of truth. Use `env()` for secret config and confirm variable names without printing values. Generate migrations with `supabase db diff`; do not create production schema by clicking Studio.

- [ ] **Step 2: Write authorization tests**

```ts
it('rejects cross-organization resources', () => {
  const ctx = { userId: 'u1', organizationId: 'o1', role: 'SALES' as const };
  expect(() => assertPermission(ctx, 'project:read', { organizationId: 'o2' }))
    .toThrow('FORBIDDEN');
});
```

Run: `pnpm test -- apps/web/src/auth/policies.test.ts`  
Expected: FAIL because `assertPermission` is not defined.

- [ ] **Step 3: Implement Supabase SSR identity, membership and RLS**

Use the current official Supabase cookie-based Next.js server client and publishable key in the browser. Define roles OWNER, ADMIN, SALES, ESTIMATOR, DESIGNER, SURVEYOR and permission constants. Authorization comes from active membership rows, never `user_metadata` or an organization ID in request JSON. Enable RLS, add `TO authenticated` plus organization predicates, and test SELECT/INSERT/UPDATE/DELETE across two organizations.

- [ ] **Step 4: Add protected app shell and auth E2E**

Verify unauthenticated `/opportunities` redirects to sign-in and a user cannot request another organization's resource even with a forged URL ID.

- [ ] **Step 5: Verify and commit**

Run: `pnpm typecheck`, `pnpm test`, `supabase db reset`, database tenant tests, and `pnpm exec playwright test tests/e2e/auth-boundary.spec.ts`.  
Commit: `feat: establish multi-tenant application foundation`.

### Task 1A: Subscription entitlements, usage ledger and Paddle boundary

**Files:**
- Modify: `supabase/schemas/20_billing.sql`, `supabase/schemas/90_rls_grants.sql`
- Create: `apps/web/src/modules/billing/entitlements.ts`, `usage.ts`, `paddle-webhook.ts`, `paddle-reconciliation.ts`
- Create: `apps/web/app/api/webhooks/paddle/route.ts`, `apps/web/app/(app)/settings/billing/page.tsx`
- Test: `apps/web/src/modules/billing/usage.test.ts`, `supabase/tests/billing_ledger.sql`, `tests/e2e/quota-boundary.spec.ts`

**Interfaces:**
- Produces: `reserveUsage(context, metricKey, quantity, sourceId): Promise<UsageReservation>`
- Produces: `settleUsage(reservationId, providerCostCents): Promise<UsageEvent>`
- Produces: `releaseUsage(reservationId, reason): Promise<void>`
- Produces: `getEntitlements(organizationId): Promise<EntitlementSnapshot>`

- [ ] **Step 1: Write quota and idempotency tests**

Assert that a successful saved image decrements one credit, provider failure/QA rejection decrements zero, the same idempotency key settles once, and exhausted quota rejects before calling a provider. Add seat and shop-location boundary tests using the definitions in ADR-0002.

- [ ] **Step 2: Implement append-only usage and credit ledgers**

Create plan/price/entitlement/subscription/usage/credit/vendor-cost tables. Reservation and settlement must be transactional; balances are derived from ledger events, not mutable counters. Scope all organization data and keep billing provider IDs in a private schema.

- [ ] **Step 3: Implement Paddle webhook verification, idempotency and reconciliation**

Verify `Paddle-Signature` against the unmodified raw body, store provider event ID before applying it, reject invalid signatures with zero writes, and make repeated delivery return the existing result. Property-test out-of-order events and reconcile ambiguous/gapped state against Paddle. Never store payment-card data.

- [ ] **Step 4: Build business-language billing UI**

Display Seats, Shop Locations, New Projects, AI Image Credits, Raw Signals and Places Enrichments. Do not display provider/model names. Existing projects and exports remain accessible when a quota is exhausted.

- [ ] **Step 5: Verify and commit**

Run billing unit/database tests and E2E at one-before-limit, exact-limit, exhausted, add-on and webhook-replay boundaries. Recalculate the $249/$649/$1,499 100%-usage COGS table.  
Commit: `feat: add auditable subscription entitlements`.

### Task 1B: Server-managed AI registry, evaluation and cost routing

**Files:**
- Modify: `supabase/schemas/80_ai_audit_outbox.sql`
- Create: `packages/ai-platform/src/registry.ts`, `router.ts`, `cost.ts`, `schemas.ts`
- Create: `packages/ai-platform/src/providers/openai.ts`, `bfl.ts`, `google.ts`, `alibaba.ts`
- Test: `packages/ai-platform/src/router.test.ts`, `tests/contract/ai-provider-contracts.test.ts`

**Interfaces:**
- Produces: `routeAiTask(taskKey, context): Promise<ApprovedModelRoute>`
- Produces: `recordAiAttempt(input): Promise<AiRequestId>`
- Produces: `calculateAcceptedResultCost(attempts): MoneyCents`

- [ ] **Step 1: Write routing hard-gate tests**

Reject models without a passing eval, allowed US region, effective rate card, required edit capability or budget headroom. When two approved models pass, choose the lowest predicted accepted-result cost; never accept a provider/model parameter from the end user.

- [ ] **Step 2: Implement registry and rate-card history**

Persist model version, capabilities, regions, input/output limits, prompt/schema version, quality gate and effective-dated native-currency rate cards. No API key or secret belongs in these tables.

- [ ] **Step 3: Implement finite fallback and attempt ledger**

Retry only transient errors within the task policy, then use the next evaluated fallback, then create a manual-review item. Record input/output hashes, usage, native/USD cost, latency, QA and credit delta for every attempt.

- [ ] **Step 4: Add provider contracts without enabling production**

Implement adapters for the four initial eval families. Alibaba Wan 2.6 uses the US-region endpoint in its production candidate config; Seedream, Tencent and Baidu remain disabled until a separate region/DPA/license gate passes.

- [ ] **Step 5: Verify and commit**

Run fixed response/error fixtures, primary outage/fallback/manual-queue tests, and the 100-image evaluation runner in dry-run mode. Production flags remain off until real eval evidence exists.  
Commit: `feat: route ai tasks by evaluated quality and cost`.

### Task 2: Ingest Austin permit signals idempotently

**Files:**
- Modify: `supabase/schemas/30_lead_intelligence.sql`
- Create: `src/modules/opportunities/adapters/types.ts`
- Create: `src/modules/opportunities/adapters/austin-sign-permits.ts`
- Create: `src/modules/opportunities/normalize.ts`, `src/modules/opportunities/ingest.ts`
- Create: `apps/web/src/jobs/enqueue-ingest-source.ts`, `apps/image-worker/lead_worker/consumer.py`
- Test: `tests/fixtures/austin-sign-permits.json`, `tests/contract/austin-sign-permits.test.ts`, `src/modules/opportunities/ingest.test.ts`

**Interfaces:**
- Produces: `SourceAdapter.fetch(cursor): AsyncIterable<SourcePage>`
- Produces: `SourceAdapter.normalize(raw): NormalizedSignal`
- Produces: `ingestSignal(signal, organizationId): Promise<{ signalId: string; created: boolean }>`

- [ ] **Step 1: Save a legally reusable official response fixture**

Fixture includes two rows and the observed official fields: permit ID/number/description/dates/status/subtype/work type/installation/removal/engineering/illumination/variance/face area/address/coordinates/applicant.

- [ ] **Step 2: Write adapter contract tests**

```ts
it('uses source identity and preserves provenance', () => {
  const signal = adapter.normalize(fixture[0]);
  expect(signal.sourceRecordId).toBe(fixture[0].permit_id);
  expect(signal.sourceUrl).toContain('8wgz-z8nv');
  expect(signal.location.state).toBe('TX');
});
```

Also assert a repeated source record/version hash creates no duplicate.

- [ ] **Step 3: Implement adapter and cursor workflow**

Use Socrata POST `/api/v3/views/8wgz-z8nv/query.json`, explicit selected fields, date filter, stable ordering and page size. Store source cursor only after the page transaction succeeds. Rate limits throw RetryableError; invalid schema throws FatalError.

- [ ] **Step 4: Implement raw evidence retention**

Store normalized fields plus `raw_payload_hash`; store the required immutable raw JSON in private Supabase Storage with retention/license metadata. Never include raw contact data in application logs.

- [ ] **Step 5: Verify and commit**

Run contract tests twice against the fixture and assert row counts remain unchanged.  
Commit: `feat: ingest Austin sign permit opportunities`.

### Task 3: Match, score, review and create Projects through either entry path

**Files:**
- Create: `src/modules/opportunities/match.ts`, `score.ts`, `stages.ts`, `convert.ts`
- Create: `src/modules/projects/create-project.ts`, `src/modules/projects/origin.ts`
- Create: `app/(app)/opportunities/page.tsx`, `app/(app)/opportunities/[id]/page.tsx`
- Create: `app/(app)/projects/page.tsx`, `app/(app)/projects/new/page.tsx`
- Create: `app/api/opportunities/[id]/qualify/route.ts`
- Create: `app/api/projects/route.ts`, `app/api/projects/[id]/opportunity-links/route.ts`
- Test: `src/modules/opportunities/score.test.ts`, `convert.test.ts`, `src/modules/projects/create-project.test.ts`, `tests/e2e/opportunity-to-project.spec.ts`, `tests/e2e/manual-project.spec.ts`

**Interfaces:**
- Consumes: `NormalizedSignal`, organization context
- Produces: `scoreOpportunity(input): ScoreSnapshot`
- Produces: `createProject(command: CreateProjectCommand): Promise<ProjectId>`
- Produces: `convertOpportunity(id, actor, idempotencyKey): Promise<ProjectId>`; delegates to `createProject`

- [ ] **Step 1: Encode score examples as tests**

```ts
it('penalizes an already-engaged sign company applicant', () => {
  const result = scoreOpportunity({
    signalType: 'SIGN_PERMIT', daysUntilEffective: 20,
    verticalFit: 12, hasWebsite: true, hasPhone: true,
    independentSources: 2, applicantIsSignCompany: true
  });
  expect(result.total).toBe(62);
  expect(result.reasons).toContainEqual(expect.objectContaining({ code: 'SIGN_COMPANY_APPLICANT', points: -30 }));
});
```

Write boundary tests for Hot 75, Review 55, Nurture 35 and duplicate penalty.

- [ ] **Step 2: Implement explainable scoring and deterministic matching**

Normalize address and phone; match exact source ID, then Place ID, then normalized address. Do not merge fuzzy business names automatically; create a review suggestion.

- [ ] **Step 3: Build review UI**

List/map filters: score band, signal type, observed date, territory, assignee, stage. Detail shows score breakdown, source link, evidence, duplicate suggestions and actions Qualify/Nurture/Archive.

- [ ] **Step 4: Implement the unified Project creation service**

Define `ProjectOrigin = MANUAL | OPPORTUNITY_CONVERSION | CRM_IMPORT`. `originOpportunityId` is nullable. In one transaction create Project, ProjectContact, optional origin link and audit event. Require the same organization and an idempotency key. Write tests proving a MANUAL Project has all downstream capabilities and can later be linked to an Opportunity without changing Project ID.

- [ ] **Step 5: Implement direct New Project and atomic Opportunity conversion**

Projects list always shows `New Project`. Opportunity conversion pre-fills editable fields and delegates to the unified service. Repeated conversion calls return the existing Project ID. Project origin is attribution metadata and must not appear in authorization decisions.

- [ ] **Step 6: Verify and commit**

Run: `pnpm test -- apps/web/src/modules/projects/create-project.test.ts apps/web/src/modules/opportunities/convert.test.ts`; `pnpm exec playwright test tests/e2e/manual-project.spec.ts tests/e2e/opportunity-to-project.spec.ts`.  
Expected: both creation paths pass, duplicate conversion creates one Project, and a manual Project can be linked later.

E2E: open Hot lead → verify evidence → Qualify → project opens with prefilled name/address/source.  
Commit: `feat: score and qualify sign opportunities`.

## Phase B — Project and Survey

### Task 4: Project aggregate and guarded stage state machine

**Files:**
- Modify: `supabase/schemas/40_projects.sql`
- Create: `apps/web/src/modules/projects/state-machine.ts`, `service.ts`
- Create: `app/(app)/projects/page.tsx`, `app/(app)/projects/[id]/layout.tsx`, `page.tsx`
- Test: `src/modules/projects/state-machine.test.ts`, `tests/e2e/project-stepper.spec.ts`

**Interfaces:**
- Produces: `transitionProject(projectId, event, actor): ProjectStageEvent`
- Produces: `getProjectReadiness(projectId): ReadinessCheck[]`

- [ ] **Step 1: Write transition table tests**

Assert OPPORTUNITY→QUALIFIED is allowed, SURVEY_PENDING→PRICING is rejected when no calibrated concept exists, and terminal WON/LOST transitions are audited.

- [ ] **Step 2: Implement append-only stage events**

The current stage is derived/cached from the latest event; every event includes actor, timestamp, from/to, reason and metadata.

- [ ] **Step 3: Build project details and stepper**

Fields match the PRD: client, address/map, multiple contacts, surveyors, notes and origin evidence. Each step shows completed/blocked and a concrete blocker.

- [ ] **Step 4: Add optimistic concurrency**

Mutations carry `expectedVersion`; conflicting edits return 409 with the latest aggregate version.

- [ ] **Step 5: Verify and commit**

Run state tests and simultaneous-edit E2E.  
Commit: `feat: add guarded project workspace`.

### Task 5: Mobile survey, photo intake, rectification and measurement

**Files:**
- Modify: `supabase/schemas/50_survey_artwork.sql`
- Create: `apps/web/src/modules/surveys/templates.ts`, `calibration.ts`, `tokens.ts`
- Create: `app/survey/[token]/page.tsx`, `app/api/survey/[token]/submit/route.ts`
- Create: `app/(app)/projects/[id]/survey/page.tsx`
- Test: `src/modules/surveys/calibration.test.ts`, `tokens.test.ts`, `tests/e2e/mobile-survey.spec.ts`

**Interfaces:**
- Produces: `calibrateMeasurement(rectification, measurement): CalibrationResult`
- Produces: `issueSurveyToken(surveyId, expiresAt): string`
- Produces: `getConceptAccuracyLevel(survey): 'VISUAL_ONLY' | 'FIELD_CALIBRATED'`

- [ ] **Step 1: Write geometry tests**

```ts
it('computes scale after rectification', () => {
  const result = calibrateMeasurement(identityRectification, {
    p1: [0, 0], p2: [960, 0], realLengthInches: 120
  });
  expect(result.pixelsPerInch).toBe(8);
  expect(result.accuracyLevel).toBe('FIELD_CALIBRATED');
});
```

Add tests for unit conversion, self-intersecting quads, expired tokens and >5% secondary-reference error.

- [ ] **Step 2: Implement private client uploads**

Use private Supabase Storage upload policies restricted by organization, survey and MIME/size; prefer new content-hash paths over overwrite. Strip unnecessary EXIF GPS from exported client assets while retaining authorized project coordinates separately.

- [ ] **Step 3: Build mobile checklist flow**

Facade, wall sign, electrical, access and landlord/permit sections; enforce required answers/photos/one core measurement; offline queue may retry but cannot mark complete until server confirms.

- [ ] **Step 4: Build square-up and measurement editor**

Canvas stores normalized four-point facade quad and normalized measurement endpoints. Server recomputes calibration rather than trusting browser-computed scale.

- [ ] **Step 5: Verify and commit**

Playwright mobile viewport: anonymous token → photos → quad → 10 ft line → completion; expired/revoked link is denied.  
Commit: `feat: capture calibrated mobile site surveys`.

## Phase C — Artwork and Deterministic Mockup

### Task 6: Artwork versions and channel-letter sign specification

**Files:**
- Modify: `supabase/schemas/50_survey_artwork.sql`, `supabase/schemas/60_mockup.sql`
- Create: `src/modules/artwork/normalize-svg.ts`, `parts.ts`
- Create: `src/modules/concepts/sign-spec.ts`, `placement.ts`, `render-contract.ts`
- Create: `app/(app)/artwork/page.tsx`, `app/(app)/projects/[id]/concepts/page.tsx`
- Test: `src/modules/artwork/normalize-svg.test.ts`, `src/modules/concepts/sign-spec.test.ts`

**Interfaces:**
- Produces: `normalizeSvg(input): NormalizedArtworkVersion`
- Produces: `validateSignSpec(spec): ValidatedChannelLetterSpec`
- Produces: `createRenderJobInput(conceptVersion): RenderJobInput`

- [ ] **Step 1: Write malicious and valid SVG tests**

Reject scripts, external URLs, foreignObject and event handlers; preserve path geometry/viewBox; convert text to paths before a client-visible render.

- [ ] **Step 2: Implement immutable artwork versions**

Original and normalized SVG are separate private assets with sha256; tags/project links do not mutate artwork bytes.

- [ ] **Step 3: Implement channel-letter schema**

Require physical dimensions, face/return/trim, depth, illumination, mounting and optional raceway. Material display color is separate from supplier code.

- [ ] **Step 4: Build placement editor**

Edit on rectified facade; store anchor, physical W/H, rotation and occlusion mask. Display live dimensions only for FIELD_CALIBRATED surveys.

- [ ] **Step 5: Verify and commit**

Run SVG security tests, typecheck and an E2E upload/place/save flow.  
Commit: `feat: add traceable artwork and sign concepts`.

### Task 7: Python/OpenCV render service and durable render workflow

**Files:**
- Create: `apps/image-worker/pyproject.toml`, `apps/image-worker/worker/main.py`
- Create: `apps/image-worker/rendering/models.py`, `homography.py`, `cleanup.py`, `channel_letters.py`, `day.py`, `night.py`, `drawings.py`, `qa.py`
- Create: `apps/web/src/jobs/enqueue-render-concept.ts`, `apps/web/src/modules/concepts/render-service.ts`
- Test: `apps/image-worker/tests/test_homography.py`, `test_channel_letters.py`, `test_qa.py`, `tests/contract/render-job.test.ts`

**Interfaces:**
- Consumes: `RenderJobInput` from the Mockup Pipeline Spec
- Produces: `RenderManifest { assets, hashes, qa, accuracyLevel }`
- Produces: `enqueueRenderConcept(input): Promise<RenderJobId>`

- [ ] **Step 1: Create golden geometry fixtures and failing tests**

```py
def test_reference_dimension_round_trip():
    h = compute_homography(SRC_QUAD, DST_QUAD)
    p1, p2 = transform_points(h, REFERENCE_POINTS)
    assert abs(distance(p1, p2) / 120 - 8.0) < 1e-6
```

Golden SVG/logo hash must remain unchanged through day/night outputs.

- [ ] **Step 2: Implement deterministic rectification and compositing**

Follow `docs/templates/mockup-pipeline-spec.md`: normalize, homography, calibration, SVG layers, contact shadow, warp back, dimension/cross-section assets. No image model is required for the first passing pipeline.

- [ ] **Step 3: Add optional cleanup behind explicit acceptance**

Manual remove/keep masks first; model-assisted mask/inpainting is a replaceable step. Persist clean plate plus diff preview and require ACCEPT before use.

- [ ] **Step 4: Orchestrate durable queue steps and progress**

Publish only serializable organization/job/trace IDs to a durable Supabase Queue. The external worker fetches private Storage objects, invokes the deterministic renderer/provider adapter, persists each content-hashed asset and writes Realtime-visible progress. Identical idempotency key returns the existing job/result; a worker crash must not double-create assets or decrement credits.

- [ ] **Step 5: Verify and commit**

Run `pytest`, TypeScript contract tests, retry a deliberately failed NIGHT step, and compare golden images within documented threshold.  
Commit: `feat: render calibrated channel-letter concepts`.

## Phase D — Quote, Proposal and Bilateral Signature

### Task 8: Versioned pricing book and quote calculator

**Files:**
- Modify: `supabase/schemas/70_pricing_proposal.sql`
- Create: `apps/web/src/modules/pricing/types.ts`, `calculate.ts`, `readiness.ts`, `versions.ts`
- Create: `app/(app)/settings/pricing/page.tsx`, `app/(app)/projects/[id]/quote/page.tsx`
- Test: `src/modules/pricing/calculate.test.ts`, `versions.test.ts`, `tests/e2e/quote.spec.ts`

**Interfaces:**
- Produces: `calculateQuote(input, pricingBookVersion): QuoteCalculation`
- Produces: `publishQuote(draftId): QuoteVersion`

- [ ] **Step 1: Write full calculation fixture**

Fixture includes materials, fabrication, install crew, bucket truck, travel, permit, contingency, markup, rush, minimum, tax and deposit. Assert internal cost, visible lines, total and gross margin separately.

- [ ] **Step 2: Implement decimal money arithmetic**

Store integer cents and decimal multipliers; never use binary floating-point for money totals. Implement `PricingPolicy` fields for markup scope, minimum/rush/tax stages, rounding scope/increment and advanced-component ADD/REPLACE/FALLBACK mode. Return a step-by-step `CalculationTrace`, not just line totals.

Seed the login-observed defaults from `vuely-pricing-settings-reference.md` into a benchmark fixture, not directly into production organizations. Each organization must explicitly accept/edit its rates. Implement ROM/BUDGETARY/FIRM gates and attach a Basis of Estimate snapshot.

- [ ] **Step 3: Implement budget/firm readiness**

VISUAL_ONLY forces budget range. FIELD_CALIBRATED permits firm only after required survey checks. Manual override requires reason and audit event.

- [ ] **Step 4: Build pricing settings and quote UI**

General, labor, equipment and channel-letter rule groups; internal margin never appears in client preview. Toggle each line's customer visibility.

- [ ] **Step 5: Verify and commit**

Snapshot a published QuoteVersion, change the PricingBook and assert old total remains unchanged. Add golden cases for every supported Channel Letter modifier and property tests for unit conversion, monotonic quantity, minimum/rush/discount ordering and rounding.  
Commit: `feat: calculate immutable sign quotes`.

### Task 9: Proposal publisher, client page, PDF and bilateral signature

**Files:**
- Modify: `supabase/schemas/70_pricing_proposal.sql`
- Create: `apps/web/src/modules/proposals/schema.ts`, `publish.ts`, `tokens.ts`, `events.ts`, `signature-ceremony.ts`
- Create: `app/(app)/projects/[id]/proposal/page.tsx`, `app/p/[token]/page.tsx`
- Create: `app/api/p/[token]/events/route.ts`, `app/api/p/[token]/sign/route.ts`
- Create: `apps/web/src/jobs/enqueue-publish-proposal.ts`, `apps/web/src/modules/proposals/pdf.ts`
- Test: `src/modules/proposals/publish.test.ts`, `signature-ceremony.test.ts`, `tests/e2e/proposal-bilateral-signature.spec.ts`

**Interfaces:**
- Produces: `publishProposal(draftId): Promise<ProposalVersion>`
- Produces: `recordProposalEvent(token, event): Promise<void>`
- Produces: `createSignatureCeremony(proposalVersionId): Promise<SignatureCeremony>`
- Produces: `signProposal(context, ceremonyId, role, evidence): Promise<SignatureResult>`

- [ ] **Step 1: Write immutability and bilateral-signature tests**

Publishing locks concept/quote/terms/content hashes. Seller signs first; Client signing fails before Seller, for expired/revoked token, mismatched version or missing identity/consent. Duplicate sign is idempotent, and any frozen-hash change invalidates the old ceremony.

- [ ] **Step 2: Implement controlled section schema**

Use the conditional 10-page template in `proposal-pdf-page-spec.md`; render only sanitized text and approved asset IDs. Pricing presentation is TOTAL_ONLY, VISIBLE_LINES, GOOD_BETTER_BEST or HIDDEN. A Custom PDF is only a page background with manually positioned semantic fields; do not attempt arbitrary PDF semantic parsing.

- [ ] **Step 3: Build secure Client Page and event collection**

Token hash in DB, raw token in URL only; expiry/revoke. Events are opened, section_viewed, option_selected, commented, seller_signed, client_signed, executed, declined and include server timestamp.

- [ ] **Step 4: Generate deterministic PDF in workflow**

Render the same ProposalVersion to HTML and Chromium PDF. Wait for fonts/images, run token/overflow/text-extraction checks, and store HTML/PDF hashes plus renderer version. Store private draft PDF and the two-signature executed PDF. Retry PDF step without republishing or resending email.

- [ ] **Step 5: Verify and commit**

E2E: publish → seller sign → email link stub/fixture → client view → select → comment → client sign → executed → project advances and executed PDF downloads. Replay the same Workflow Core contract with the pickleball fixture.  
Commit: `feat: publish and execute bilaterally signed proposals`.

## Phase E — Handoff, Feedback and Production Hardening

### Task 10: Production handoff and actual-cost learning loop

**Files:**
- Modify: `supabase/schemas/70_pricing_proposal.sql`
- Create: `apps/web/src/modules/handoff/create.ts`, `actual-cost.ts`, `win-loss.ts`
- Create: `app/(app)/projects/[id]/handoff/page.tsx`, `app/(app)/analytics/page.tsx`
- Test: `src/modules/handoff/create.test.ts`, `actual-cost.test.ts`, `tests/e2e/approved-handoff.spec.ts`

**Interfaces:**
- Produces: `createHandoff(executedAgreementId): ProductionHandoff`
- Produces: `recordActualCost(handoffId, lines): MarginVariance`
- Produces: `recordWinLoss(projectId, outcome): void`

- [ ] **Step 1: Write traceability tests**

Assert handoff references exactly the bilaterally executed ProposalVersion, QuoteVersion, ConceptVersion and both signature-event hashes; a later draft cannot leak into the package.

- [ ] **Step 2: Build handoff package**

Include executed images, dimensions, SignSpec, materials/colors, cross-section, scope, exclusions, survey evidence and executed agreement. Label it “production input,” not permit/fabrication drawing.

- [ ] **Step 3: Implement actual cost and margin variance**

Actual lines use the same cost categories as QuoteLines; report estimate vs actual by category and total without rewriting quote history.

- [ ] **Step 4: Add source-to-revenue analytics**

Show signal source → qualified → proposal → approved/won and revenue attribution; include “unknown/not enough data” instead of inventing causality.

- [ ] **Step 5: Verify and commit**

E2E one complete project and assert lineage IDs at every boundary.  
Commit: `feat: hand off approved work and capture outcomes`.

### Task 11: Compliance, security, observability and launch gate

**Files:**
- Modify: `supabase/schemas/30_lead_intelligence.sql`, `supabase/schemas/80_ai_audit_outbox.sql`
- Create: `apps/web/src/modules/compliance/suppression.ts`, `retention.ts`
- Create: `src/observability/events.ts`, `src/observability/redaction.ts`
- Create: `tests/security/tenant-isolation.test.ts`, `token-access.test.ts`, `suppression.test.ts`
- Create: `tests/e2e/golden-journey.spec.ts`, `docs/runbooks/render-failures.md`, `docs/runbooks/source-failures.md`

**Interfaces:**
- Produces: `isContactable(contact, channel): ContactabilityDecision`
- Produces: `redactLogPayload(input): SafeLogPayload`

- [ ] **Step 1: Write suppression precedence tests**

An opted-out email remains suppressed after the same contact is rediscovered from another source. Transactional Proposal email requires an existing project relationship and is separately classified.

- [ ] **Step 2: Add security tests**

Enumerate every organization-owned table/API. Test cross-tenant IDs, share-token brute-force limits, revoked tokens, MIME spoofing, SVG payloads and private Supabase Storage access.

- [ ] **Step 3: Add operational telemetry**

Metrics: source freshness/error, ingest duplicates, queue duration/retry/dead-letter, render failure class, Proposal publish/view/seller-sign/client-sign/executed, email suppression. Logs contain IDs, not raw customer content.

- [ ] **Step 4: Run the launch golden journey**

Austin signal → explain score → qualify → mobile survey → calibration → channel-letter day/night → firm quote → Proposal → seller sign → client sign → handoff → actual cost. Capture timings and verify no manual database edit.

- [ ] **Step 5: Run final gates and commit**

Run typecheck, all unit/contract/integration/E2E/security tests, production build and dependency audit.  
Commit: `chore: enforce SignFlow MVP launch gates`.

## Rollout Checkpoints

1. **Internal alpha after Task 3:** real opportunity ingestion and human review only.
2. **Design partner alpha after Task 5:** three invited sign shops use project + survey; no customer-facing output.
3. **Private beta after Task 9:** one city, channel letters only, customer Proposal enabled with manual QA.
4. **Paid beta after Task 11:** source/quote/render reliability targets met, compliance and support runbooks active.

## Self-Review

- Spec coverage: opportunity, project, survey, artwork, mockup, pricing, Proposal, bilateral signature, handoff, learning, security and compliance each map to a task.
- Highest-seam test: one golden E2E verifies source-to-handoff lineage; module tests cover money, geometry and state boundaries.
- Type consistency: `OrganizationContext`, `NormalizedSignal`, `ScoreSnapshot`, `ProjectStageEvent`, `CalibrationResult`, `RenderJobInput/Manifest`, `QuoteVersion`, `ProposalVersion`, `SignatureCeremony`, `ExecutedAgreement` and `ProductionHandoff` each have one owning module.
- Scope control: only Austin and front-lit channel letters; autonomous outreach, broad sign-code guarantees and ERP remain excluded.
- Placeholder scan: no implementation step depends on unspecified mock data or an unnamed provider.
