# Phase 2 Project Dual Entry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver one tenant-safe, idempotent Project creation path used by manual entry, Opportunity conversion and CRM import, plus the accepted Vuely-first Projects/New Project/4+1 Workspace experience.

**Architecture:** `packages/workflow-core` owns vertical-neutral Project commands, results, stage events and milestone contracts. `packages/vertical-signage` registers `SIGNAGE` objects and milestones without creating a Core→vertical dependency. Next.js route handlers authenticate the actor and delegate to a Supabase adapter whose database RPC performs Project, link, stage-event, audit and outbox writes atomically; read routes use tenant-scoped projections. The browser has no service-role key, and no database transaction waits for map, Storage or another third party.

**Tech Stack:** TypeScript 5.9, React 19, Next.js 15 App Router, Vitest, Playwright 1.55, PostgreSQL 17/PostGIS through declarative Supabase schema files, existing semantic CSS tokens.

**Spec:** [`../specs/2026-08-30-ui-design-system-and-interaction-design.md`](../specs/2026-08-30-ui-design-system-and-interaction-design.md), [`../../ui-evidence/phase-2-project-dual-entry-workspace.md`](../../ui-evidence/phase-2-project-dual-entry-workspace.md), [`../../technical/complete-technical-specification.md`](../../technical/complete-technical-specification.md), [`../../technical/supabase-database-schema-spec.md`](../../technical/supabase-database-schema-spec.md), [`../../../.scratch/phase-2-project-dual-entry/README.md`](../../../.scratch/phase-2-project-dual-entry/README.md)

## Execution Status — 2026-09-18

This table is the current task-level execution record. The detailed checkboxes below preserve the original red/green implementation sequence and are not evidence by themselves.

|                                Task | Status               | Authoritative evidence                                                           |
| ----------------------------------: | -------------------- | -------------------------------------------------------------------------------- |
|                         0 — UI gate | `COMPLETE`           | Product Owner written acceptance; `5a94a4d`, `f76937e`, `efa732f`                |
|                   1 — Workflow Core | `COMPLETE`           | `19fc4f4`; deterministic command/origin tests                                    |
|                 2 — Signage adapter | `COMPLETE`           | `aebc5ac`; `SIGNAGE` registration and milestone tests                            |
|              3 — Schema fact source | `COMPLETE`           | `fe5d1aa`, `fcc645b`; tenant/RLS/grant/RPC contracts                             |
|            4 — Application boundary | `COMPLETE`           | `7aed222`; authenticated HTTP/Supabase adapter tests                             |
| 5 — Integrated UI and three origins | `COMPLETE`           | `9299a86`, `44d62b6`, `a4f26f8`; local G2 journeys                               |
|              6 — Origin convergence | `COMPLETE`           | `9299a86`; manual/conversion/CRM contract tests                                  |
|               7 — Link/unlink audit | `COMPLETE`           | `a021add`; Project identity/audit/replay tests                                   |
|              8 — Additive migration | `WAITING_HUMAN_GATE` | `2bef94c`; local composition `20/20`, remote run not authorized to agent         |
|                     9 — G2 evidence | `IN_REVIEW`          | `0c90e31`, `efa732f`; local E2E `8/8`, five viewports, cloud/performance missing |
|               10 — Handoff/new task | `NOT_STARTED`        | Requires fully passing G2 and Product Owner runtime acceptance                   |

Task completion here means the planned local implementation task is evidenced. It does not change WBS 2.1–2.8 to `DONE` or G2 to `GO`; those remain `IN_REVIEW / NO_GO` until the remote gate passes.

### Open Product Owner decision: safe 100-sample performance method

The plan requires 100 authenticated warm calls to the Project-create boundary with p95 `<500ms`, while the production-only database rules prohibit test tenants and uncontrolled test rows. There is no approved Project-delete API, so 100 unique manual creates would leave production pollution and cannot be selected implicitly. Before the performance gate runs, the Product Owner must approve one exact method:

1. use one real approved creation command followed by 99 same-key idempotent replays, clearly reporting that p95 measures the create endpoint including its replay path; or
2. provide another explicit production-safe fixture and exact-key cleanup path that does not violate immutable audit/event/history rules.

Until that choice is written, no agent or automated suite may generate 100 unique production Projects or add a hidden cleanup/reset path.

## Global Constraints

- Do not begin Tasks 1–9 until the Product Owner records explicit acceptance of the current Option B UI, `Production`/`Production handoff` copy, blocker/activity/error contract and intentional Vuely differences.
- All `MANUAL | OPPORTUNITY_CONVERSION | CRM_IMPORT` calls converge on `createProject(command)`; `originOpportunityId` is nullable and origin never controls authorization or downstream capability.
- Every write carries `organizationId`, `actorUserId`, `idempotencyKey` and `traceId`; Opportunity conversion replay/concurrency returns one Project ID and one active origin link.
- `verticalKey` is server-fixed to `SIGNAGE`; the customer UI exposes zero vertical selectors.
- Workflow Core imports no opportunity or signage package. Signage registers through Workflow Core public interfaces.
- Shop Location is never used as a Project Site, Client Location or Sign Location.
- Current stage is a cache; append-only `project_stage_events` is authoritative. A status-only write without an event is forbidden.
- Project, stage, audit, origin link and outbox are committed in one short database transaction. No map/geocode/Storage/network request occurs inside that transaction.
- All exposed tenant tables contain `organization_id`, use explicit grants, force RLS and check active membership; P0 permission and idempotency evidence cannot be replaced by mocks.
- Browser preview is available without login, but unauthenticated users may not persist, upload remotely, notify, or view real tenant data.
- Schema fact source is `supabase/schemas/`; migration is exact mechanical composition. Agents never push or mutate the cloud Supabase project.
- UI reuses the existing Vuely-first shell, canonical Logo and semantic tokens. It does not copy Vuely branding, copy, customer assets, templates or source.
- Five required viewports are `1440×900`, `1280×720`, `768×1024`, `390×844`, `360×800`; overflow and console errors must be zero.

---

### Task 0: Record the Product Owner UI gate

**Files:**

- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`
- Modify: `docs/project-management/change-requests/CR-008-four-plus-one-project-navigation.md`
- Modify: `.scratch/phase-2-project-dual-entry/README.md`

**Interfaces:**

- Consumes: Product Owner message accepting Option B, `Production` navigation copy, `Production handoff` page title and blocker/activity/error states.
- Produces: an auditable `ACCEPTED` UI contract that authorizes Tasks 1–9 but does not authorize cloud writes.

- [ ] **Step 1: Record the exact acceptance**

  Update the evidence header to `WORKSPACE_DETAILED_CONTRACT_ACCEPTED`, quote the acceptance date and record these exact visible labels:

  ```text
  Details → Survey → Mockups → Proposal → Production
  Page title after execution: Production handoff
  Internal event: handoff_released
  ```

- [ ] **Step 2: Align CR-008 without changing its domain invariant**

  Replace the visible fifth-nav label `Handoff` with `Production`; retain `handoff_released`, `ExecutedAgreement` prerequisite, immutable package and deep-link blocker.

- [ ] **Step 3: Prove documentation consistency**

  Run:

  ```bash
  pnpm exec prettier --check docs/ui-evidence/phase-2-project-dual-entry-workspace.md docs/project-management/change-requests/CR-008-four-plus-one-project-navigation.md .scratch/phase-2-project-dual-entry/README.md
  git diff --check -- docs/ui-evidence/phase-2-project-dual-entry-workspace.md docs/project-management/change-requests/CR-008-four-plus-one-project-navigation.md .scratch/phase-2-project-dual-entry/README.md
  ```

  Expected: both commands exit `0`; no statement labels an inferred SignFlow behavior as Vuely-observed.

- [ ] **Step 4: Commit**

  ```bash
  git add docs/ui-evidence/phase-2-project-dual-entry-workspace.md docs/project-management/change-requests/CR-008-four-plus-one-project-navigation.md .scratch/phase-2-project-dual-entry/README.md
  git commit -m "docs: accept phase 2 project workspace contract"
  ```

### Task 1: Create the vertical-neutral Project command contract

**Files:**

- Create: `packages/workflow-core/package.json`
- Create: `packages/workflow-core/tsconfig.json`
- Create: `packages/workflow-core/tsconfig.build.json`
- Create: `packages/workflow-core/src/project-types.ts`
- Create: `packages/workflow-core/src/project-milestones.ts`
- Create: `packages/workflow-core/src/create-project.ts`
- Create: `packages/workflow-core/src/create-project.test.ts`
- Create: `packages/workflow-core/src/index.ts`
- Modify: `pnpm-lock.yaml`

**Interfaces:**

- Consumes: no vertical package; a `ProjectCreationPort` supplied by an application adapter.
- Produces: `CreateProjectCommand`, `CreateProjectResult`, `ProjectCreationPort`, `createProject(command, port)` and `PROJECT_MILESTONES`.

- [ ] **Step 1: Write the public types and failing origin-contract tests**

  Define the command with these stable fields:

  ```ts
  export type ProjectOrigin =
    | "MANUAL"
    | "OPPORTUNITY_CONVERSION"
    | "CRM_IMPORT";

  export type CreateProjectCommand = Readonly<{
    organizationId: string;
    actorUserId: string;
    idempotencyKey: string;
    traceId: string;
    origin: ProjectOrigin;
    originOpportunityId: string | null;
    externalImportRef: string | null;
    verticalKey: "SIGNAGE";
    client: Readonly<{ name: string }>;
    project: Readonly<{ name: string; notes: string }>;
    site: Readonly<{
      addressLine1: string;
      city: string;
      region: string;
      postalCode: string;
      countryCode: "US";
      latitude: number | null;
      longitude: number | null;
    }>;
    contacts: readonly Readonly<{
      name: string;
      email: string | null;
      phone: string | null;
      role: "PRIMARY" | "ADDITIONAL";
    }>[];
    maps: readonly Readonly<{
      clientMapId: string;
      type: "SATELLITE" | "FLOOR_PLAN" | "INTERIOR";
      label: string;
      assetHash: string | null;
    }>[];
    verticalPayload: unknown;
  }>;
  ```

  Tests must assert: manual without Opportunity is accepted; conversion without Opportunity is rejected; CRM import requires `externalImportRef`; any vertical key other than `SIGNAGE` is rejected at the server boundary.

- [ ] **Step 2: Run the test and prove the package is absent**

  Run:

  ```bash
  pnpm --filter @signflow/workflow-core test
  ```

  Expected: fail because `@signflow/workflow-core` or `createProject` is not implemented.

- [ ] **Step 3: Implement deterministic validation and atomic-port delegation**

  Use a discriminated result rather than exceptions for expected domain rejection:

  ```ts
  export type CreateProjectResult =
    | Readonly<{ status: "CREATED" | "REPLAYED"; projectId: string }>
    | Readonly<{
        status: "REJECTED";
        reason:
          | "ORIGIN_OPPORTUNITY_REQUIRED"
          | "EXTERNAL_IMPORT_REF_REQUIRED"
          | "IDEMPOTENCY_CONFLICT"
          | "OPPORTUNITY_NOT_CONFIRMED"
          | "VERTICAL_PAYLOAD_INVALID";
      }>;

  export interface ProjectCreationPort {
    createAtomically(
      command: CreateProjectCommand,
    ): Promise<CreateProjectResult>;
  }
  ```

  `createProject` validates origin fields, non-blank client/project/site fields and a primary-contact maximum of one, then calls `createAtomically` exactly once. It does not generate IDs, inspect signage fields or import Opportunity Core.

- [ ] **Step 4: Add the eight stable milestone identifiers**

  Export this exact tuple and its type:

  ```ts
  export const PROJECT_MILESTONES = [
    "details_complete",
    "codes_ready",
    "survey_complete",
    "concept_selected",
    "pricing_frozen",
    "proposal_published",
    "agreement_executed",
    "handoff_released",
  ] as const;
  ```

  Test uniqueness, order and absence of signage-specific names.

- [ ] **Step 5: Verify package boundaries**

  Run:

  ```bash
  pnpm install --lockfile-only
  pnpm --filter @signflow/workflow-core test
  pnpm --filter @signflow/workflow-core lint
  pnpm --filter @signflow/workflow-core typecheck
  pnpm --filter @signflow/workflow-core build
  ```

  Expected: all exit `0`; `rg -n "opportunity-core|vertical-signage|sign_type" packages/workflow-core` returns no dependency/import hit.

- [ ] **Step 6: Commit**

  ```bash
  git add packages/workflow-core pnpm-lock.yaml
  git commit -m "feat: define project creation workflow contract"
  ```

### Task 2: Register signage Project objects and milestone mapping

**Files:**

- Create: `packages/vertical-signage/src/project-adapter.ts`
- Create: `packages/vertical-signage/src/project-adapter.test.ts`
- Modify: `packages/vertical-signage/src/index.ts`
- Modify: `packages/vertical-signage/package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**

- Consumes: `CreateProjectCommand`, `PROJECT_MILESTONES` from `@signflow/workflow-core`.
- Produces: `validateSignageProjectPayload(value)`, `signageProjectRegistration` and normalized Sign/map-placement rows.

- [ ] **Step 1: Write failing adapter tests**

  Use this payload contract:

  ```ts
  export type SignageProjectPayload = Readonly<{
    signs: readonly Readonly<{
      clientSignId: string;
      name: string;
      color: string;
      pinShape: "MONUMENT" | "WALL" | "PYLON";
      border: boolean;
      pinLabel: string;
      placements: readonly Readonly<{
        clientMapId: string;
        x: number;
        y: number;
      }>[];
    }>[];
  }>;
  ```

  Assert color matches `#RRGGBB`, labels are 1–3 characters, normalized coordinates are within `0..1`, every placement references an input map and each `(sign,map)` pair is unique.

- [ ] **Step 2: Run the focused test and observe failure**

  ```bash
  pnpm --filter @signflow/vertical-signage test -- project-adapter.test.ts
  ```

  Expected: fail because `project-adapter.ts` is absent.

- [ ] **Step 3: Implement the adapter and UI-stage mapping**

  Export a registration object that maps internal milestones without changing them:

  ```ts
  export const signageProjectRegistration = {
    verticalKey: "SIGNAGE",
    stages: {
      details: ["details_complete", "codes_ready"],
      survey: ["survey_complete"],
      mockups: ["concept_selected"],
      proposal: ["pricing_frozen", "proposal_published", "agreement_executed"],
      production: ["handoff_released"],
    },
  } as const;
  ```

  The adapter returns normalized rows only; it does not write a database or call `createProject` itself.

- [ ] **Step 4: Verify dependency direction and tests**

  ```bash
  pnpm install --lockfile-only
  pnpm --filter @signflow/vertical-signage test
  pnpm --filter @signflow/vertical-signage lint
  pnpm --filter @signflow/vertical-signage typecheck
  rg -n "vertical-signage" packages/workflow-core
  ```

  Expected: package commands exit `0`; final `rg` exits `1` with no reverse dependency.

- [ ] **Step 5: Commit**

  ```bash
  git add packages/vertical-signage pnpm-lock.yaml
  git commit -m "feat: register signage project payload"
  ```

### Task 3: Add Project schema, RLS, atomic commands and read projections

**Files:**

- Create: `supabase/schemas/31_project_domain.sql`
- Create: `supabase/schemas/32_project_commands.sql`
- Create: `supabase/schemas/33_project_workspace_api.sql`
- Create: `supabase/schemas/99_project_grants.sql`
- Create: `scripts/db/project-schema-contract.test.mjs`
- Modify: `scripts/db/generate-schema-migration.test.mjs`
- Modify: `package.json`

**Interfaces:**

- Consumes: authenticated actor, active membership, `CreateProjectCommand` JSON and command hash.
- Produces: tenant tables, `api.create_project(jsonb)`, `api.link_project_opportunity(...)`, `api.unlink_project_opportunity(...)`, `api.project_workspace(...)`, `api.projects_page(...)`.

- [ ] **Step 1: Write the failing static schema contract**

  Assert the four schema files exist and mechanically prove these rules:

  ```text
  PROJECT_ORGANIZATION_REQUIRED
  PROJECT_RLS_REQUIRED
  PROJECT_ACTIVE_MEMBERSHIP_REQUIRED
  PROJECT_ORIGIN_LINK_UNIQUE
  PROJECT_PRIMARY_CONTACT_UNIQUE
  PROJECT_SIGN_MAP_PIN_UNIQUE
  PROJECT_STAGE_EVENT_APPEND_ONLY
  PROJECT_COMMAND_IDEMPOTENCY_REQUIRED
  PROJECT_DATA_API_GRANTS_EXPLICIT
  ```

  The test must also reject `shop_location_id` in Project Site definitions and reject grants to `anon` for write RPCs.

- [ ] **Step 2: Run the static test and observe missing schema**

  ```bash
  node --test scripts/db/project-schema-contract.test.mjs
  ```

  Expected: fail with `31_project_domain.sql is required`.

- [ ] **Step 3: Define tenant-owned Project data**

  `31_project_domain.sql` creates `app.clients`, `app.contacts`, `app.client_locations`, `app.projects`, `app.project_sites`, `app.project_contacts`, `app.project_opportunity_links`, `app.project_stage_events`, `app.project_maps`, `signage.signs` and `signage.sign_map_pins`. Every table has `organization_id`; foreign keys include organization; `project_opportunity_links` has one active `ORIGIN` link per opportunity; `project_contacts` has one primary per project; pin coordinates have `0 <= x <= 1` and `0 <= y <= 1`.

  Add a trigger that rejects UPDATE/DELETE on `project_stage_events`. Do not add cascade deletion from Opportunity to Project.

- [ ] **Step 4: Implement the atomic RPCs**

  `api.create_project` must:
  1. require `auth.uid()` to equal the command actor;
  2. resolve one active membership and ignore browser-supplied organization overrides;
  3. lock/check `private.idempotency_keys` by `(organization_id,'CREATE_PROJECT',key)` and compare request hash;
  4. require a `CONFIRMED` Opportunity for conversion;
  5. return the stored Project ID on identical replay and raise `IDEMPOTENCY_CONFLICT` on a different hash;
  6. insert Client/Contact/Site/Project/Maps/Signs/Pins, the initial `details_complete` stage event, audit and outbox in the same transaction;
  7. never call extensions or HTTP.

  Link/unlink RPCs preserve Project ID and append actor/time/before/after audit events.

- [ ] **Step 5: Implement RLS and explicit grants**

  All exposed tables enable and force RLS. Policies are `TO authenticated`, use active membership and organization equality, and UPDATE includes SELECT, USING and WITH CHECK. Revoke direct writes when the RPC is the approved mutation path. Grant authenticated execution only on approved API functions; revoke `PUBLIC` and `anon` execution.

- [ ] **Step 6: Implement tenant-scoped list/detail projections**

  `api.projects_page` uses keyset order `(updated_at desc,id desc)` and returns project identity, stage, address, Sign/map counts and latest event. `api.project_workspace` returns one Project, Contacts, Sites, Maps, Signs, Pins, active Opportunity links and ordered stage events, failing closed when any row organization differs.

- [ ] **Step 7: Validate schema source before generating migration**

  ```bash
  node --test scripts/db/project-schema-contract.test.mjs
  pnpm db:validate
  ```

  Expected: both exit `0`; no destructive SQL finding.

- [ ] **Step 8: Commit schema fact source only**

  ```bash
  git add supabase/schemas/31_project_domain.sql supabase/schemas/32_project_commands.sql supabase/schemas/33_project_workspace_api.sql supabase/schemas/99_project_grants.sql scripts/db/project-schema-contract.test.mjs package.json
  git commit -m "feat: define tenant-safe project schema"
  ```

### Task 4: Implement Project HTTP boundaries and Supabase adapters

**Files:**

- Create: `apps/web/src/lib/projects/project-http.ts`
- Create: `apps/web/src/lib/projects/project-http.test.ts`
- Create: `apps/web/src/lib/projects/project-read-model.ts`
- Create: `apps/web/src/lib/projects/project-read-model.test.ts`
- Create: `apps/web/src/lib/projects/supabase-project-port.ts`
- Create: `apps/web/src/lib/projects/supabase-project-port.test.ts`
- Create: `apps/web/src/lib/projects/server-project-dependencies.ts`
- Create: `apps/web/app/api/projects/route.ts`
- Create: `apps/web/app/api/projects/[projectId]/route.ts`
- Create: `apps/web/app/api/projects/[projectId]/opportunities/route.ts`
- Modify: `apps/web/package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**

- Consumes: `createProject` from Workflow Core, signage payload validation, authenticated Supabase client and Project RPCs.
- Produces: `POST /api/projects`, `GET /api/projects`, `GET /api/projects/:id`, link/unlink endpoint and normalized response errors with trace IDs.

- [ ] **Step 1: Write failing HTTP contract tests**

  Cover: missing auth `401`; inactive membership `403`; missing/oversized idempotency key `400`; invalid body `400`; vertical override rejected `400`; replay returns `200` with the same ID; first create returns `201`; idempotency conflict `409`; cross-tenant lookup is indistinguishable from `404`; unexpected failure returns a stable code and `x-trace-id`.

- [ ] **Step 2: Run tests and prove the boundary is absent**

  ```bash
  pnpm --filter @signflow/web test -- src/lib/projects/project-http.test.ts
  ```

  Expected: fail because `project-http.ts` is absent.

- [ ] **Step 3: Implement request parsing with server-owned fields**

  The browser body omits `organizationId`, `actorUserId`, `traceId` and `verticalKey`. `handleCreateProject` derives those from membership/server context and constructs:

  ```ts
  const command: CreateProjectCommand = {
    ...validatedUserInput,
    organizationId: membership.organizationId,
    actorUserId: membership.actorUserId,
    idempotencyKey,
    traceId,
    verticalKey: "SIGNAGE",
  };
  ```

  Reject duplicate `clientMapId`/`clientSignId`; do not log contact fields.

- [ ] **Step 4: Implement the Supabase adapter**

  `createAtomically` calls only `api.create_project`, maps known database codes to domain rejection and verifies the returned organization/project shape. Query adapters call only Project projections, validate every nested row organization and convert database numeric IDs to opaque strings at the HTTP boundary.

- [ ] **Step 5: Wire route handlers and package dependencies**

  Each route creates request-scoped dependencies and delegates to the tested handler. Route files contain no business logic and never instantiate a service-role browser client.

- [ ] **Step 6: Verify the boundary**

  ```bash
  pnpm install --lockfile-only
  pnpm --filter @signflow/web test -- src/lib/projects
  pnpm --filter @signflow/web lint
  pnpm --filter @signflow/web typecheck
  ```

  Expected: all exit `0`; tests prove every error body includes the same trace ID as the response header.

- [ ] **Step 7: Commit**

  ```bash
  git add apps/web/app/api/projects apps/web/src/lib/projects apps/web/package.json pnpm-lock.yaml
  git commit -m "feat: expose unified project application boundary"
  ```

### Task 5: Build the accepted Projects, New Project and Workspace UI

**Files:**

- Create: `apps/web/app/projects/page.tsx`
- Create: `apps/web/app/projects/loading.tsx`
- Create: `apps/web/app/projects/error.tsx`
- Create: `apps/web/app/projects/new/page.tsx`
- Create: `apps/web/app/projects/[projectId]/page.tsx`
- Create: `apps/web/app/projects/project-list.tsx`
- Create: `apps/web/app/projects/new/new-project-form.tsx`
- Create: `apps/web/app/projects/[projectId]/project-workspace.tsx`
- Create: `apps/web/app/projects/project-preview-data.ts`
- Create: `apps/web/app/projects/project-ui-model.ts`
- Create: `apps/web/app/projects/project-ui-model.test.ts`
- Modify: `apps/web/app/globals.css`
- Modify: `apps/web/app/opportunities/opportunity-workspace.tsx`

**Interfaces:**

- Consumes: Project list/detail APIs, accepted Option B UI contract and existing app shell/tokens.
- Produces: `/projects`, `/projects/new`, `/projects/:projectId` with preview fallback and no unauthenticated mutation.

- [ ] **Step 1: Write failing pure UI-model tests**

  Test `projectVisibleStages(workspace)` returns four stages before execution and five after execution, with visible label `Production`. Test `deriveProjectBlocker` returns concrete reason/next action for Survey, Mockups and Proposal. Test `projectMapPlacements` keeps the same Sign ID with independent coordinates per map.

- [ ] **Step 2: Run the focused test and observe failure**

  ```bash
  pnpm --filter @signflow/web test -- app/projects/project-ui-model.test.ts
  ```

  Expected: fail because Project UI modules do not exist.

- [ ] **Step 3: Implement Projects list states**

  Reuse the existing shell and semantic tokens. Add grid/list, search, stage filter, sort, `No projects yet`, `No results for filters`, loading, recoverable error and view-only states. `New Project` remains visible in every list/empty/filter state. Preview mode uses frozen data and sends zero mutation requests.

- [ ] **Step 4: Implement the full-page New Project form**

  Match accepted field order: Client/Project/Address → Signs/maps → Primary/Additional Contacts → Surveyor → Notes → ordinary page-bottom Cancel/Create. The map contains an upper-left Sign overlay list whose expanded row edits name, color, shape, border and pin label. Add Map uses `image/*`; preview mode reads locally with `FileReader`, while authenticated persistence uses the approved private-upload path only after the Storage contract is available. Map failure never blocks a manually entered address.

- [ ] **Step 5: Implement 4+1 Workspace content**

  Desktop uses the accepted horizontal stages and Details/map columns. Tablet/mobile shows the current stage plus an expandable list rather than compressing five columns. Survey, Mockups and Proposal each have their own content; blocked stages are clickable and show checklist/reason/next action. Recent changes is inline, never a right rail. `Production` is absent until `agreement_executed`, and the page title is `Production handoff`.

- [ ] **Step 6: Preserve preview and authenticated behavior**

  Unauthenticated/demo mode may browse the frozen UI but Create shows `Preview only — not saved` and sends no POST. Authenticated active members submit once with a generated idempotency key, disable repeat submission while pending, then navigate to the returned Project URL. Error handling retains the entered form and displays the trace ID.

- [ ] **Step 7: Point Opportunity preview to the same destination**

  Before real conversion is enabled, `Open project` navigates to a frozen Project workspace preview derived from the selected Opportunity. It does not create a second UI shell or conversion modal.

- [ ] **Step 8: Verify components and build**

  ```bash
  pnpm --filter @signflow/web test -- app/projects
  pnpm --filter @signflow/web lint
  pnpm --filter @signflow/web typecheck
  pnpm --filter @signflow/web build
  ```

  Expected: all exit `0`; UI exposes no vertical selector and no right Activity rail.

- [ ] **Step 9: Commit**

  ```bash
  git add apps/web/app/projects apps/web/app/opportunities/opportunity-workspace.tsx apps/web/app/globals.css
  git commit -m "feat: add accepted project workspace experience"
  ```

### Task 6: Enable manual creation and Opportunity conversion through one service

**Files:**

- Create: `apps/web/src/lib/projects/project-client.ts`
- Create: `apps/web/src/lib/projects/project-client.test.ts`
- Create: `apps/web/src/lib/projects/opportunity-conversion.ts`
- Create: `apps/web/src/lib/projects/opportunity-conversion.test.ts`
- Modify: `apps/web/app/projects/new/new-project-form.tsx`
- Modify: `apps/web/app/opportunities/opportunity-workspace.tsx`
- Modify: `apps/web/app/api/projects/route.ts`

**Interfaces:**

- Consumes: `POST /api/projects` and selected Opportunity identity/provenance.
- Produces: manual create, one-click conversion and CRM-import contract fixtures that all invoke the same HTTP/application service.

- [ ] **Step 1: Write failing convergence tests**

  Spy on the HTTP dependency and assert manual, conversion and CRM import each call `createProject` once, differ only in origin fields and use identical Project capability fields. Assert 20 conversion invocations reuse the same stable idempotency key derived from organization + Opportunity + conversion version.

- [ ] **Step 2: Run the tests and observe failure**

  ```bash
  pnpm --filter @signflow/web test -- src/lib/projects/project-client.test.ts src/lib/projects/opportunity-conversion.test.ts
  ```

  Expected: fail because conversion helpers do not exist.

- [ ] **Step 3: Implement manual create**

  Generate a new idempotency key when the user begins a fresh create intent and retain it across retry/re-render. On success replace the form action with navigation to `/projects/:id`; never fabricate success before an API response.

- [ ] **Step 4: Implement one-click conversion**

  Require the Opportunity record to be `CONFIRMED`; derive client/site/provenance from the selected read model; call the same endpoint with `OPPORTUNITY_CONVERSION` and `originOpportunityId`. Identical replay returns `Open project` for the same ID. Do not auto-convert on selection, qualification, page load or source sync.

- [ ] **Step 5: Add CRM import contract coverage without a vendor**

  Feed a deterministic fixture with `origin="CRM_IMPORT"` and `externalImportRef`, then assert the same service returns full Project capability. Do not add a CRM UI, connector or dependency in Phase 2.

- [ ] **Step 6: Verify conversion rules**

  ```bash
  pnpm --filter @signflow/web test -- src/lib/projects
  pnpm --filter @signflow/workflow-core test
  pnpm --filter @signflow/web typecheck
  ```

  Expected: all exit `0`; a repository-wide test spy reports three origins and one application-service implementation.

- [ ] **Step 7: Commit**

  ```bash
  git add apps/web/src/lib/projects apps/web/app/projects/new/new-project-form.tsx apps/web/app/opportunities/opportunity-workspace.tsx apps/web/app/api/projects/route.ts
  git commit -m "feat: converge project creation origins"
  ```

### Task 7: Add post-create Opportunity link and unlink commands

**Files:**

- Create: `packages/workflow-core/src/project-links.ts`
- Create: `packages/workflow-core/src/project-links.test.ts`
- Create: `apps/web/src/lib/projects/project-link-http.ts`
- Create: `apps/web/src/lib/projects/project-link-http.test.ts`
- Modify: `apps/web/app/api/projects/[projectId]/opportunities/route.ts`
- Modify: `apps/web/app/projects/[projectId]/project-workspace.tsx`

**Interfaces:**

- Consumes: existing Project ID, confirmed Opportunity ID, expected Project version and idempotency key.
- Produces: `linkOpportunity(command)` and `unlinkOpportunity(command)` preserving Project identity and appending audit/stage-neutral events.

- [ ] **Step 1: Write failing identity/audit tests**

  Assert link and unlink never return a new Project ID; every applied result contains actor, time, before link state, after link state and resulting aggregate version. Replays return the original result; a different request hash with the same key conflicts.

- [ ] **Step 2: Run the focused tests and observe failure**

  ```bash
  pnpm --filter @signflow/workflow-core test -- project-links.test.ts
  pnpm --filter @signflow/web test -- project-link-http.test.ts
  ```

  Expected: both fail because link services are absent.

- [ ] **Step 3: Implement Core and HTTP boundaries**

  Validate active link uniqueness and expected version in deterministic code, then delegate atomic persistence to the database RPC. The workspace exposes origin as read-only attribution and a permission-gated Link/Unlink action; origin never changes downstream capabilities.

- [ ] **Step 4: Verify and commit**

  ```bash
  pnpm --filter @signflow/workflow-core test
  pnpm --filter @signflow/web test -- src/lib/projects
  pnpm typecheck
  git add packages/workflow-core apps/web/src/lib/projects apps/web/app/api/projects apps/web/app/projects
  git commit -m "feat: audit project opportunity links"
  ```

### Task 8: Generate the additive migration and pass the human cloud gate

**Files:**

- Create: `supabase/migrations/20260917HHMMSS_project_dual_entry.sql`
- Modify: `scripts/db/generate-schema-migration.test.mjs`
- Create: `.scratch/phase-2-project-dual-entry/cloud-migration-runbook.md`
- Create: `.scratch/phase-2-project-dual-entry/post-migration-verification.sql`

**Interfaces:**

- Consumes: reviewed schema files from Task 3.
- Produces: exact composed migration, Product Owner runbook and read-only verification queries; no agent cloud mutation.

- [ ] **Step 1: Add the migration composition test**

  Assert the migration bytes equal this exact order:

  ```text
  31_project_domain.sql
  32_project_commands.sql
  33_project_workspace_api.sql
  99_project_grants.sql
  ```

- [ ] **Step 2: Generate one new migration**

  Replace `HHMMSS` with the actual UTC creation time and run once:

  ```bash
  node scripts/db/generate-schema-migration.mjs 20260917HHMMSS_project_dual_entry.sql 31_project_domain.sql 32_project_commands.sql 33_project_workspace_api.sql 99_project_grants.sql
  ```

  Never edit the generated migration directly; change schema source and regenerate with a new filename before deployment if review finds a defect.

- [ ] **Step 3: Write the human execution runbook**

  The runbook specifies fixed project ref `cqgahycxekkmjgowwldo`, the exact dry-run command, review checkpoints, manual forward-push command, roll-forward-only failure handling and post-migration read-only queries. It must explicitly forbid reset, rollback, drop, truncate, migration-history edits and test tenants.

- [ ] **Step 4: Validate locally**

  ```bash
  node --test scripts/db/generate-schema-migration.test.mjs scripts/db/project-schema-contract.test.mjs
  pnpm db:validate
  pnpm verify:workspace
  ```

  Expected: all exit `0`; migration equals schema composition.

- [ ] **Step 5: Stop for Product Owner/Tech Lead cloud execution**

  The responsible human runs the documented remote dry-run and forward push, then returns the command output with secrets removed. Until this happens, mark cloud schema, real concurrency and cross-tenant tests `UNVERIFIED`; do not proceed to G2 completion claims.

- [ ] **Step 6: Verify the returned cloud state read-only**

  Run only the approved read-only verification path. Confirm table/function existence, RLS forced, grants explicit, active-member access works, non-member access fails, 20 identical conversions return one Project/one link and a changed hash conflicts. Do not print contacts, tokens or sessions.

- [ ] **Step 7: Commit**

  ```bash
  git add supabase/migrations scripts/db/generate-schema-migration.test.mjs .scratch/phase-2-project-dual-entry
  git commit -m "feat: add reviewed project dual entry migration"
  ```

### Task 9: Prove G2 user journeys, accessibility, performance and stage evidence

**Files:**

- Create: `tests/e2e/g2-project-workflows.spec.ts`
- Create: `tests/e2e/g2-project-quality-gates.spec.ts`
- Create: `.scratch/phase-2-project-dual-entry/g2-readiness.cjs`
- Create: `.scratch/phase-2-project-dual-entry/g2-readiness.test.cjs`
- Create: `.scratch/phase-2-project-dual-entry/g2-verification-report.md`
- Modify: `docs/project-management/product-delivery-master-plan.md`
- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`

**Interfaces:**

- Consumes: merged Phase 2 implementation and human-returned cloud evidence.
- Produces: replayable G2 evidence for manual, conversion, import, duplicate, unauthorized, UI and performance gates.

- [ ] **Step 1: Write failing G2 journeys**

  E2E must cover:

  ```text
  manual: Projects → New Project → Create → reopen same workspace
  conversion: confirmed Opportunity → Create project → Open project
  import: CRM fixture → unified service → equal workspace capability
  duplicate: 20 conversion requests → one Project ID and one active origin link
  unauthorized: unauthenticated and cross-tenant writes → zero success
  link: manual Project link/unlink → unchanged Project ID with audit
  ```

  UI tests also cover loading, empty, filter-empty, validation, refresh failure, view-only permission, four stages before execution, five after execution, blocked-stage checklist and absence of vertical selector/right Activity rail.

- [ ] **Step 2: Run E2E and observe targeted failures**

  ```bash
  pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts tests/e2e/g2-project-quality-gates.spec.ts
  ```

  Expected before final fixes: failures identify concrete missing user journeys; no test is skipped or weakened.

- [ ] **Step 3: Add five-viewport visual evidence**

  Capture and commit screenshots for all five required viewports. For each, assert `scrollWidth === clientWidth`, console/page errors `0`, Sign editor position, ordinary page-bottom actions, 4→5 navigation and mobile current-stage disclosure. Golden names include route, state and viewport.

- [ ] **Step 4: Add keyboard, focus and Reduced Motion evidence**

  Keyboard-only flow must create the project, operate the Sign overlay, reveal validation summary and restore focus after errors. Reduced Motion context must report no entrance movement/step transition. Run an accessibility scan and record WCAG 2.2 AA blocking findings as `0`.

- [ ] **Step 5: Measure Project creation performance**

  Against the approved authenticated environment, run at least `100` warm Project-create samples excluding third-party map time; record data size, start/end boundaries, p50/p95 and failures. Gate is p95 `<500ms`, success `100%`, and every error includes a trace ID. Clean up only rows created by exact recorded primary keys through the Product Owner-approved path.

- [ ] **Step 6: Run the complete risk-matched suite**

  ```bash
  pnpm verify:workspace
  pnpm db:validate
  pnpm lint
  pnpm typecheck
  pnpm test
  pnpm build
  pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts tests/e2e/g2-project-quality-gates.spec.ts
  node --test .scratch/phase-2-project-dual-entry/g2-readiness.test.cjs
  ```

  Expected: all exit `0`; G2 readiness verifies three origin contracts, manual completion, 20→1 conversion idempotency, link identity preservation, event consistency, `SIGNAGE` registration, zero unauthorized success and UI evidence completeness.

- [ ] **Step 7: Audit completion requirement by requirement**

  In `g2-verification-report.md`, map every WBS 2.1–2.8 and G2 metric to the exact command, exit code, count, artifact and current-diff hash. Any missing Product Owner acceptance, cloud evidence, performance sample or cross-tenant test keeps the phase `IN_REVIEW/NO_GO`.

- [ ] **Step 8: Update the master ledger only from evidence**

  Set individual WBS items to `DONE` only when their own implementation, tests, evidence and approval are complete. Recalculate percentages according to the master-plan rules; do not set Phase 2 or G2 to GO because most tests passed.

- [ ] **Step 9: Commit**

  ```bash
  git add tests/e2e/g2-project-workflows.spec.ts tests/e2e/g2-project-quality-gates.spec.ts .scratch/phase-2-project-dual-entry docs/project-management/product-delivery-master-plan.md docs/ui-evidence/phase-2-project-dual-entry-workspace.md
  git commit -m "test: prove phase 2 project gate"
  ```

### Task 10: Stop at G2 and hand off to a new Codex task

**Files:**

- Create: `docs/exec-plans/completed/phase-2-project-dual-entry-handoff.md`
- Modify: `docs/exec-plans/index.md`

**Interfaces:**

- Consumes: a fully passing G2 verification report and Product Owner stage acceptance.
- Produces: Phase 2 handoff checklist and a new Phase 3 Codex task carrying the checklist.

- [ ] **Step 1: Write the handoff checklist**

  Include implemented routes/services/schema, immutable decisions, exact test commands/results, cloud migration evidence, UI screenshots, open risks, data cleanup keys, files owned, next-stage prerequisites and the statement that Phase 3 must not reinterpret Phase 2 origin/idempotency contracts.

- [ ] **Step 2: Verify handoff completeness**

  ```bash
  pnpm exec prettier --check docs/exec-plans/completed/phase-2-project-dual-entry-handoff.md docs/exec-plans/index.md
  git diff --check -- docs/exec-plans/completed/phase-2-project-dual-entry-handoff.md docs/exec-plans/index.md
  node --test .scratch/phase-2-project-dual-entry/g2-readiness.test.cjs
  ```

  Expected: all exit `0`; the handoff links every G2 artifact and has no unresolved P0/P1 item.

- [ ] **Step 3: Notify the Product Owner and wait for stage acceptance**

  Stop implementation. Report G2 metrics and artifact paths. Do not start Phase 3 in this task before the Product Owner accepts the stage.

- [ ] **Step 4: Create the next Codex task after acceptance**

  Create a new Project task with the exact Phase 3 objective and an explicit link to the handoff checklist. Wait until the new task is running, then stop this task as required by the delivery process.

## Self-Review Record

- **Spec coverage:** Tasks 1–3 cover WBS 2.1–2.2 and vertical registration; Tasks 4–6 cover 2.3–2.5; Task 7 covers 2.6; Tasks 5 and 9 cover 2.7; Tasks 8–9 cover 2.8 and every G2 metric; Task 10 covers the mandated phase handoff/new-task boundary.
- **Placeholder scan:** the plan contains no implementation placeholder, omitted error path or generic “write tests” instruction; every test step names assertions and commands.
- **Type consistency:** `CreateProjectCommand`, `CreateProjectResult`, `ProjectCreationPort`, eight milestone strings, `SIGNAGE`, the three origins and the visible `Production` label are stable across tasks.
- **Authority check:** Task 8 stops at the human cloud gate; Task 9 refuses G2 completion without returned cloud evidence and Product Owner acceptance.
