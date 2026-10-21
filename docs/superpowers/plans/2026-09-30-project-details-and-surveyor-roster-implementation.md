# Project Details and Surveyor Roster Implementation Plan

## 2026-10-01 correction — persistent Project Sign placements

- Status: `IN_REVIEW` pending Product Owner acceptance and manual cloud migration execution.
- `OBSERVED`: the current Project map interaction lets a user choose a map position and drag a Sign pin.
- `INFERRED`: the previous workspace implementation persisted only `signage.signs`; map coordinates remained in React `createdDrafts`, so refresh removed the pin even though the Sign record survived.
- `OUR DESIGN`: map-originated Sign creation now saves the Sign and `sign_map_pins` row atomically; moving or placing an existing Sign uses a tenant-scoped, versioned, idempotent upsert. No command deletes another Sign or placement.
- Historical Signs without a persisted pin are not assigned fabricated coordinates. They remain visible in the map's `Unplaced` list and can be explicitly positioned by the user.
- Cloud dependency: Product Owner manually reviews and executes `supabase/migrations/20261001101500_project_sign_placement_persistence.sql`; agents do not execute cloud DDL/DML.
- Verification contract: focused client/HTTP/port tests, schema/migration composition tests, Project detail E2E for refresh persistence, multiple Sign visibility, keyboard/pointer move persistence, TypeScript, lint, database validation, and production build.
- Current-diff evidence (2026-10-01): Web Vitest `328 passed / 2 skipped`; focused Sign unit tests `43 passed`; Project detail Playwright `16 passed`; Sign schema/migration and related database static tests `35 passed`; TypeScript, scoped ESLint, migration validation, workspace verification, and Next production build all exit `0`.
- Real authenticated read evidence: Project `7` reopens with both previously created Signs (`monument`, `test`) visible in the map's `Unplaced` list. No cloud mutation was performed during this check.
- Manual cloud gate: migration SHA-256 is `0c0c2d7ce9b2077cf03cbdcde62b855729d5bd8f740d9c060b1a2d15b1c5e0b3`; after forward apply, run `supabase/tests/project_sign_placement.contract.sql` and then obtain action-time approval before mutating a real Project for browser verification.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the local-only Project Details editor with the supplied long modal and a real tenant-safe database update, reuse the same field hierarchy in the light-mode embedded New Project page, and add the minimum owner/admin-managed Surveyor email roster used by Project assignment.

**Architecture:** New additive Supabase schema files define the organization Surveyor roster, legacy-compatible Project Surveyor links, versioned/idempotent RPCs, audit records, outbox events, RLS, and explicit grants. Next.js handlers authenticate the actor and call typed Supabase ports; the Project UI and Settings consume those handlers and never use a service key or local success override.

**Tech Stack:** PostgreSQL 17/Supabase declarative schemas, TypeScript 5.9, React 19, Next.js 15 App Router, Vitest 3, Playwright 1.55, existing semantic CSS tokens.

**Spec:** [`../specs/2026-09-30-project-details-and-surveyor-roster-design.md`](../specs/2026-09-30-project-details-and-surveyor-roster-design.md)

## Global Constraints

- Keep Project addresses US-only and persist `address_line_1`, `city`, `region`, `postal_code`, `country_code = 'US'`, and paired optional coordinates.
- Adding a Surveyor creates only an organization roster record. It does not create an Auth user, send email, grant login access, or notify anyone.
- Every write carries organization, actor, idempotency key, command hash, and trace ID.
- All tenant tables carry `organization_id`, force RLS, and reject cross-tenant access.
- Existing member-backed `signage.project_surveyors` rows remain readable and valid.
- Project updates use expected-version optimistic concurrency and do not change workflow milestones or immutable Proposal/Signature/Handoff artifacts.
- `supabase/schemas/` remains the database fact source; the migration is generated mechanically from the new schema files.
- Do not apply migrations or other writes to the cloud Supabase project. A responsible human performs the forward migration.
- Use the exact supplied modal hierarchy and copy; do not introduce a different palette, typeface, or layout language.
- Reuse one Project Details form surface for edit and create. Edit renders it in the long dialog; create renders it inline on `/projects/new` in light mode.
- The Projects header `New Project` entry retains its route but has no leading plus glyph and no text underline.
- Required UI viewports are `1440×900`, `1280×720`, `768×1024`, `390×844`, and `360×800`, with zero horizontal overflow and zero console errors.
- Preserve unrelated uncommitted user changes and the frozen landing page.

## File map

- `apps/web/app/projects/[projectId]/project-details-model.ts`: pure editor draft, US address parsing, validation, and payload construction.
- `apps/web/app/projects/[projectId]/project-details-dialog.tsx`: supplied long dialog and its client-side interaction state.
- `apps/web/app/projects/project-details-fields.tsx`: shared light Project Details field hierarchy for edit and create.
- `apps/web/app/projects/new/new-project-form.tsx`: embedded New Project composition using the shared field surface.
- `apps/web/app/projects/project-list.tsx`: plain `New Project` entry without a plus glyph or underline.
- `apps/web/src/lib/surveyors/surveyor-roster-http.ts`: authenticated roster HTTP policy and parsing.
- `apps/web/src/lib/surveyors/surveyor-roster-client.ts`: browser calls for roster list/add/status changes.
- `apps/web/src/lib/surveyors/supabase-surveyor-roster-port.ts`: RPC adapter.
- `apps/web/app/api/organization/surveyors/route.ts`: roster GET/POST route.
- `apps/web/app/api/organization/surveyors/[surveyorId]/route.ts`: roster activate/disable route.
- `apps/web/app/settings/organization-surveyor-roster.tsx`: Settings roster management UI.
- `apps/web/src/lib/projects/project-details-client.ts`: browser Project update command.
- `supabase/schemas/43_organization_surveyor_roster.sql`: roster, roster audit/idempotency, RLS, and roster RPCs.
- `supabase/schemas/44_project_details_commands.sql`: additive Project Surveyor link and Project detail update command.
- `supabase/schemas/45_project_details_workspace_projection.sql`: Project Workspace projection replacement for roster-backed Surveyors.
- `supabase/schemas/46_project_details_grants.sql`: explicit revokes and grants for the new tables/functions.
- `supabase/schemas/47_project_create_roster_upgrade.sql`: forward replacement of the already-deployed create-Project RPC so New Project persists roster-backed Surveyors.
- `supabase/tests/project_details_management.contract.sql`: database behavior contract for manual execution after migration.
- `scripts/db/project-details-schema-contract.test.mjs`: local schema and migration composition contract.
- `tests/e2e/project-detail-replication.spec.ts`: long modal and persistent interaction flow.
- `tests/e2e/settings-surveyor-roster.spec.ts`: owner/admin roster management flow.

---

### Task 1: Define the Project Details editor model

**Files:**

- Create: `apps/web/app/projects/[projectId]/project-details-model.ts`
- Create: `apps/web/app/projects/[projectId]/project-details-model.test.ts`
- Modify: `apps/web/app/projects/[projectId]/project-workspace.tsx`

**Interfaces:**

- Consumes: `WorkspaceScreenData` with contact IDs, phone numbers, legacy Surveyors, and roster Surveyors.
- Produces: `ProjectDetailsDraft`, `ProjectDetailsUpdateInput`, `projectDetailsDraftFromWorkspace()`, `parseUsProjectAddress()`, `validateProjectDetailsDraft()`, and `projectDetailsUpdateInput()`.

- [ ] **Step 1: Write failing tests for current display addresses and the supplied editor data**

```ts
it.each([
  [
    "1840 Riverside Drive, Austin, TX, 78741",
    {
      addressLine1: "1840 Riverside Drive",
      city: "Austin",
      region: "TX",
      postalCode: "78741",
    },
  ],
  [
    "2200 Congress Avenue, Austin, TX 78701",
    {
      addressLine1: "2200 Congress Avenue",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
    },
  ],
])("parses %s", (value, expected) => {
  expect(parseUsProjectAddress(value)).toEqual({
    ...expected,
    countryCode: "US",
  });
});

it("rejects an international or incomplete address without inventing fields", () => {
  expect(parseUsProjectAddress("CR3R+5M7, Quepos, Costa Rica")).toBeNull();
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
pnpm --filter @signflow/web test -- 'app/projects/[projectId]/project-details-model.test.ts'
```

Expected: FAIL because `project-details-model.ts` does not exist.

- [ ] **Step 3: Implement the pure types and parser**

```ts
export type ProjectDetailsContactDraft = Readonly<{
  key: string;
  id: string | null;
  name: string;
  email: string;
  phone: string;
}>;

export type ProjectDetailsDraft = Readonly<{
  clientName: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  contacts: readonly ProjectDetailsContactDraft[];
  surveyorRosterIds: readonly string[];
  notes: string;
}>;

export type ProjectDetailsUpdateInput = Readonly<{
  expectedVersion: number;
  clientName: string;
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
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    role: "PRIMARY" | "ADDITIONAL";
  }>[];
  surveyorRosterIds: readonly string[];
  notes: string;
}>;
```

The parser must support both accepted formats in Step 1, uppercase the two-letter state, retain a ZIP+4 suffix, and return `null` for missing street/city/state/ZIP.

- [ ] **Step 4: Add validation tests for required fields, contact email, coordinate pairing, and duplicate Surveyors**

```ts
expect(validateProjectDetailsDraft(validDraft)).toEqual({});
expect(
  validateProjectDetailsDraft({ ...validDraft, clientName: "" }),
).toMatchObject({ clientName: "Client Name is required." });
expect(
  validateProjectDetailsDraft({ ...validDraft, address: "Austin" }),
).toMatchObject({ address: "Enter a complete US address." });
expect(
  validateProjectDetailsDraft({ ...validDraft, latitude: 30, longitude: null }),
).toMatchObject({ address: "Location coordinates must be saved together." });
```

- [ ] **Step 5: Implement draft conversion and payload construction, then verify GREEN**

Run:

```bash
pnpm --filter @signflow/web test -- 'app/projects/[projectId]/project-details-model.test.ts'
```

Expected: PASS with parser and validation cases green.

- [ ] **Step 6: Commit the editor model**

```bash
git add 'apps/web/app/projects/[projectId]/project-details-model.ts' 'apps/web/app/projects/[projectId]/project-details-model.test.ts' 'apps/web/app/projects/[projectId]/project-workspace.tsx'
git commit -m "feat: define project details editor model"
```

### Task 2: Add the organization Surveyor roster schema

**Files:**

- Create: `supabase/schemas/43_organization_surveyor_roster.sql`
- Create: `scripts/db/project-details-schema-contract.test.mjs`
- Modify: `scripts/db/project-schema-contract.test.mjs`

**Interfaces:**

- Consumes: `app.organizations`, `app.organization_members`, `app.profiles`, `private.has_active_membership()`, and `private.has_organization_role()`.
- Produces: `signage.organization_surveyors`, `private.organization_surveyor_audit_events`, `private.organization_surveyor_idempotency`, `api.organization_surveyors(uuid)`, `api.add_organization_surveyor(...)`, and `api.set_organization_surveyor_status(...)`.

- [ ] **Step 1: Write a failing static schema contract**

```js
test("organization Surveyors are tenant-owned, audited, idempotent, and admin-managed", async () => {
  const sql = await schema("43_organization_surveyor_roster.sql");
  assert.match(
    sql,
    /create table signage\.organization_surveyors[\s\S]*organization_id bigint not null/i,
  );
  assert.match(sql, /unique \(organization_id, normalized_email\)/i);
  assert.match(
    sql,
    /private\.has_organization_role\([\s\S]*array\['owner', 'admin'\]/i,
  );
  assert.match(
    sql,
    /create table private\.organization_surveyor_audit_events/i,
  );
  assert.match(sql, /create table private\.organization_surveyor_idempotency/i);
  assert.doesNotMatch(sql, /invite|send.*email|auth\.admin/i);
});
```

- [ ] **Step 2: Run the contract and verify RED**

Run:

```bash
node --test scripts/db/project-details-schema-contract.test.mjs
```

Expected: FAIL because schema file 43 is absent.

- [ ] **Step 3: Implement the roster tables and invariants**

Use `normalized_email = lower(btrim(email))`, a conservative email shape constraint, `status in ('active','disabled')`, coherent disabled metadata, positive versions, tenant-scoped foreign keys, forced RLS, and append-only audit triggers. Do not store invitations, Auth IDs, tokens, or delivery state.

- [ ] **Step 4: Implement roster projection and commands**

The projection returns only rows in the actor's active organization:

```sql
create function api.organization_surveyors(p_actor_user_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
```

The add and status commands must verify `auth.uid()`, active membership, owner/admin role, idempotency replay/hash conflict, and tenant scope. Add returns `surveyor_id`, `version`, and `replayed`; status returns `surveyor_id`, `status`, `version`, and `replayed`.

- [ ] **Step 5: Run the schema contracts and verify GREEN**

Run:

```bash
node --test scripts/db/project-details-schema-contract.test.mjs scripts/db/project-schema-contract.test.mjs
```

Expected: PASS; no invite or email-delivery primitive is present.

- [ ] **Step 6: Commit the roster schema fact source**

```bash
git add supabase/schemas/43_organization_surveyor_roster.sql scripts/db/project-details-schema-contract.test.mjs scripts/db/project-schema-contract.test.mjs
git commit -m "feat: add organization surveyor roster schema"
```

### Task 3: Add the Surveyor roster application boundary

**Files:**

- Create: `apps/web/src/lib/surveyors/surveyor-roster-http.ts`
- Create: `apps/web/src/lib/surveyors/surveyor-roster-http.test.ts`
- Create: `apps/web/src/lib/surveyors/supabase-surveyor-roster-port.ts`
- Create: `apps/web/src/lib/surveyors/supabase-surveyor-roster-port.test.ts`
- Create: `apps/web/src/lib/surveyors/surveyor-roster-client.ts`
- Create: `apps/web/src/lib/surveyors/surveyor-roster-client.test.ts`
- Create: `apps/web/app/api/organization/surveyors/route.ts`
- Create: `apps/web/app/api/organization/surveyors/[surveyorId]/route.ts`

**Interfaces:**

- Consumes: the three roster RPCs from Task 2 and the existing verified-actor/active-membership server pattern.
- Produces: `SurveyorRosterEntry`, `SurveyorRosterPort`, `handleSurveyorRosterList()`, `handleAddSurveyor()`, `handleSetSurveyorStatus()`, `loadSurveyorRoster()`, `addSurveyor()`, and `setSurveyorStatus()`.

- [ ] **Step 1: Write failing handler tests for authentication, authorization, normalization, and idempotency**

```ts
it("rejects non-admin add without calling the port", async () => {
  const add = vi.fn();
  const response = await handleAddSurveyor(
    requestWithEmail("field@example.com"),
    deps({ role: "sales", add }),
  );
  expect(response.status).toBe(403);
  expect(add).not.toHaveBeenCalled();
});

it("normalizes email and supplies server-owned command fields", async () => {
  const add = vi.fn(async () => ({
    surveyorId: "8",
    version: 1,
    replayed: false,
  }));
  const response = await handleAddSurveyor(
    requestWithEmail(" Field@Example.COM "),
    deps({ role: "admin", add }),
  );
  expect(response.status).toBe(201);
  expect(add).toHaveBeenCalledWith(
    expect.objectContaining({
      email: "field@example.com",
      organizationId: "7",
      actorUserId: "user-a",
    }),
  );
});
```

- [ ] **Step 2: Run handler tests and verify RED**

Run:

```bash
pnpm --filter @signflow/web test -- src/lib/surveyors/surveyor-roster-http.test.ts
```

Expected: FAIL because the roster boundary is absent.

- [ ] **Step 3: Implement typed handler and client contracts**

```ts
export type SurveyorRosterEntry = Readonly<{
  id: string;
  email: string;
  status: "active" | "disabled";
  version: number;
}>;

export type SurveyorRosterPort = Readonly<{
  list(actorUserId: string): Promise<readonly SurveyorRosterEntry[]>;
  add(command: AddSurveyorCommand): Promise<SurveyorMutationResult>;
  setStatus(
    command: SetSurveyorStatusCommand,
  ): Promise<SurveyorMutationResult & { status: "active" | "disabled" }>;
}>;
```

Map duplicate email and stale version to `409`, invalid email to `400`, unauthenticated to `401`, non-admin/cross-tenant to `403`, and unexpected database failure to `502` with a trace ID.

- [ ] **Step 4: Write failing Supabase port tests, implement the three RPC calls, and verify GREEN**

Run:

```bash
pnpm --filter @signflow/web test -- src/lib/surveyors
```

Expected: PASS and exact RPC argument assertions for list/add/status.

- [ ] **Step 5: Wire the two route modules without a secret client**

Both routes use `createServerSupabaseClient()`, verified claims, the active membership lookup, and `createSupabaseSurveyorRosterPort()`. Neither route imports `server-secret.ts`.

- [ ] **Step 6: Commit the roster application boundary**

```bash
git add apps/web/src/lib/surveyors apps/web/app/api/organization/surveyors
git commit -m "feat: expose organization surveyor roster"
```

### Task 4: Build the Settings Surveyor roster manager

**Files:**

- Create: `apps/web/app/settings/organization-surveyor-roster.tsx`
- Create: `apps/web/app/settings/organization-surveyor-roster.test.tsx`
- Modify: `apps/web/app/settings/settings-panel.tsx`
- Create: `tests/e2e/settings-surveyor-roster.spec.ts`
- Modify: `apps/web/app/globals.css`

**Interfaces:**

- Consumes: `loadSurveyorRoster()`, `addSurveyor()`, and `setSurveyorStatus()` from Task 3.
- Produces: a Settings → Organization roster list, email form, activate/disable controls, and accessible loading/empty/error states.

- [ ] **Step 1: Write the failing browser flow**

Route GET and POST with Playwright, open `/settings?tab=organization`, enter `field@example.com`, select Add Surveyor, return the new row, and assert the normalized email is visible. Assert a `sales` response exposes the list but disables management controls.

- [ ] **Step 2: Run the focused E2E test and verify RED**

Run:

```bash
E2E_BASE_URL=http://localhost:3018 pnpm exec playwright test tests/e2e/settings-surveyor-roster.spec.ts
```

Expected: FAIL because the Surveyors settings section is absent.

- [ ] **Step 3: Implement the roster component**

Use a labelled email input, `Add Surveyor` submit button, live status region, retry button, and per-row Activate/Disable action. Keep entered email after failure. Do not render invitation or notification copy.

- [ ] **Step 4: Integrate the component into only the Organization tab**

Remove the local-only organization success copy for this section. The existing unrelated settings fields remain unchanged and must not claim server persistence.

- [ ] **Step 5: Run component/E2E checks and verify GREEN**

Run:

```bash
pnpm --filter @signflow/web test -- app/settings/organization-surveyor-roster.test.tsx
E2E_BASE_URL=http://localhost:3018 pnpm exec playwright test tests/e2e/settings-surveyor-roster.spec.ts
```

Expected: PASS for admin add/status behavior, read-only non-admin state, and retry.

- [ ] **Step 6: Commit the Settings roster UI**

```bash
git add apps/web/app/settings apps/web/app/globals.css tests/e2e/settings-surveyor-roster.spec.ts
git commit -m "feat: manage surveyor roster in settings"
```

### Task 5: Add the atomic Project Details database command

**Files:**

- Create: `supabase/schemas/44_project_details_commands.sql`
- Create: `supabase/schemas/45_project_details_workspace_projection.sql`
- Create: `supabase/schemas/46_project_details_grants.sql`
- Create: `supabase/tests/project_details_management.contract.sql`
- Modify: `scripts/db/project-details-schema-contract.test.mjs`

**Interfaces:**

- Consumes: roster IDs from Task 2, existing Client/Location/Contact/Project tables, Project idempotency/audit/outbox tables, and current Project Workspace RPC.
- Produces: legacy-compatible Project Surveyor links, `api.update_project_details(...)`, and Project Workspace Surveyors shaped as roster or legacy member assignments.

- [ ] **Step 1: Extend the failing static contract**

Assert the new schema files contain:

```js
assert.match(
  commands,
  /alter table signage\.project_surveyors[\s\S]*organization_surveyor_id bigint/i,
);
assert.match(
  commands,
  /num_nonnulls\(surveyor_user_id, organization_surveyor_id\) = 1/i,
);
assert.match(commands, /create function api\.update_project_details/i);
assert.match(commands, /for update/i);
assert.match(commands, /PROJECT_VERSION_CONFLICT/i);
assert.match(commands, /PROJECT_DETAILS_UPDATED/i);
assert.match(commands, /project\.details\.updated/i);
```

- [ ] **Step 2: Run the schema contract and verify RED**

Run:

```bash
node --test scripts/db/project-details-schema-contract.test.mjs
```

Expected: FAIL because schema files 44–46 are absent.

- [ ] **Step 3: Implement the additive assignment shape**

Make `surveyor_user_id` nullable, add `organization_surveyor_id`, add the XOR constraint, tenant FK, active unique index, membership trigger only when `surveyor_user_id` is non-null, and roster-active validation inside the update command.

- [ ] **Step 4: Implement `private.authenticated_update_project_details` and the API wrapper**

Use this public signature:

```sql
api.update_project_details(
  p_project_id bigint,
  p_expected_version bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (project_id bigint, resulting_version bigint, replayed boolean)
```

Validate exact payload keys, one or zero Primary contacts, unique persisted contact IDs, unique Surveyor roster IDs, same-tenant ownership, active roster status, paired coordinates, and `countryCode = 'US'`. Lock the Project before version comparison. Preserve legacy member-backed Surveyor assignments. Soft-remove only omitted roster-backed assignments.

- [ ] **Step 5: Replace the Project Workspace projection**

Each Surveyor JSON object must include `kind = 'ROSTER' | 'MEMBER'`. Roster objects include `roster_id`, email, status, and assignment timestamps. Member objects retain `user_id` and existing timestamps. No cross-tenant roster row can join the projection.

- [ ] **Step 6: Add explicit grants and database behavior SQL**

Revoke all new table/function access from `public` and `anon`; grant only required SELECT/RPC execution to `authenticated` and service access to `service_role`. The pgTAP contract exercises owner/admin roster add, non-admin rejection, duplicate email, disabled assignment rejection, stale Project version, replay, contact soft removal, roster assignment, audit, outbox, and cross-tenant denial using rows created by the test transaction.

- [ ] **Step 7: Run schema contracts and verify GREEN**

Run:

```bash
node --test scripts/db/project-details-schema-contract.test.mjs scripts/db/project-schema-contract.test.mjs
pnpm db:validate
```

Expected: PASS locally. The pgTAP behavior file is prepared but not run against the cloud before human migration approval.

- [ ] **Step 8: Commit the Project database command**

```bash
git add supabase/schemas/44_project_details_commands.sql supabase/schemas/45_project_details_workspace_projection.sql supabase/schemas/46_project_details_grants.sql supabase/tests/project_details_management.contract.sql scripts/db/project-details-schema-contract.test.mjs
git commit -m "feat: persist project detail updates"
```

### Task 6: Add the Project Details HTTP, port, and browser client

**Files:**

- Modify: `apps/web/src/lib/projects/project-http.ts`
- Modify: `apps/web/src/lib/projects/project-http.test.ts`
- Modify: `apps/web/src/lib/projects/supabase-project-port.ts`
- Modify: `apps/web/src/lib/projects/supabase-project-port.test.ts`
- Create: `apps/web/src/lib/projects/project-details-client.ts`
- Create: `apps/web/src/lib/projects/project-details-client.test.ts`
- Modify: `apps/web/app/api/projects/[projectId]/route.ts`

**Interfaces:**

- Consumes: `ProjectDetailsUpdateInput` from Task 1 and `api.update_project_details` from Task 5.
- Produces: `UpdateProjectDetailsCommand`, `UpdateProjectDetailsResult`, `handleUpdateProjectDetails()`, `ProjectProjectionPort.updateDetails()`, `projectDetailsIntentKey()`, and `submitProjectDetailsUpdate()`.

- [ ] **Step 1: Write failing HTTP tests**

Cover missing/oversized idempotency key, unauthenticated `401`, inactive member `403`, invalid address/contact/Surveyor payload `400`, server-owned field rejection, stale version `409`, and successful command construction.

```ts
expect(updateDetails).toHaveBeenCalledWith(
  expect.objectContaining({
    organizationId: "7",
    actorUserId: "user-a",
    projectId: "41",
    expectedVersion: 3,
    clientName: "Northstar Dental Group",
    surveyorRosterIds: ["8"],
    idempotencyKey: "project-details:41:3:attempt-a",
  }),
);
```

- [ ] **Step 2: Run the focused HTTP test and verify RED**

Run:

```bash
pnpm --filter @signflow/web test -- src/lib/projects/project-http.test.ts
```

Expected: FAIL because the PATCH handler and port method do not exist.

- [ ] **Step 3: Implement strict HTTP parsing and error mapping**

Compute the command hash from canonical business fields plus organization and Project IDs. Do not accept organization, actor, hash, trace, or idempotency values from JSON.

- [ ] **Step 4: Write failing Supabase port tests, implement `updateDetails`, and verify GREEN**

The RPC arguments must exactly match the signature from Task 5. Reject missing IDs, non-positive versions, and non-boolean replay flags with `ProjectDatabaseError`.

- [ ] **Step 5: Implement the browser client and tests**

```ts
export async function submitProjectDetailsUpdate(
  projectId: string,
  input: ProjectDetailsUpdateInput,
  idempotencyKey: string,
  fetcher: typeof fetch = fetch,
): Promise<UpdateProjectDetailsResult>;
```

Send `PATCH`, same-origin credentials, JSON body, and the idempotency header. Preserve stable `code`, HTTP status, and trace ID in `ProjectDetailsUpdateError`.

- [ ] **Step 6: Wire `PATCH` in the existing Project route and run all focused tests**

Run:

```bash
pnpm --filter @signflow/web test -- src/lib/projects/project-http.test.ts src/lib/projects/supabase-project-port.test.ts src/lib/projects/project-details-client.test.ts
```

Expected: PASS with no service-role client import.

- [ ] **Step 7: Commit the Project update application boundary**

```bash
git add apps/web/src/lib/projects apps/web/app/api/projects/[projectId]/route.ts
git commit -m "feat: expose project details update command"
```

### Task 7: Reproduce the shared Project Details surface for edit and create

**Files:**

- Create: `apps/web/app/projects/[projectId]/project-details-dialog.tsx`
- Create: `apps/web/app/projects/project-details-fields.tsx`
- Modify: `apps/web/app/projects/[projectId]/project-overview.tsx`
- Modify: `apps/web/app/projects/[projectId]/project-workspace.tsx`
- Modify: `apps/web/app/projects/new/new-project-form.tsx`
- Modify: `apps/web/app/projects/project-list.tsx`
- Modify: `apps/web/app/globals.css`
- Modify: `tests/e2e/project-detail-replication.spec.ts`

**Interfaces:**

- Consumes: Task 1 editor model, Task 3 roster client, Task 6 Project update client, and `onProjectRefresh()`.
- Produces: screenshot-matched modal, matching light-mode embedded New Project form, real contacts/Surveyor interactions, address location capture, save/create/error states, and focus restoration.

- [ ] **Step 1: Replace the local-draft E2E assertion with a failing persisted-flow assertion**

The test must:

1. open the dialog named `Edit Project`;
2. assert screenshot copy and section order;
3. assert internal scrolling reaches Project Notes and actions;
4. add an Additional contact and select a roster Surveyor;
5. PATCH `/api/projects/41` with expected version and structured data;
6. return an updated GET workspace;
7. assert the card renders the refreshed server values; and
8. assert `Local draft` is absent and focus returns to Edit.

Add a create-flow assertion that the Projects header entry reads only `New Project`, opens `/projects/new`, and the inline page exposes the same section order and interactions without dialog semantics.

- [ ] **Step 2: Run the focused E2E test and verify RED**

Run:

```bash
E2E_BASE_URL=http://localhost:3018 pnpm exec playwright test tests/e2e/project-detail-replication.spec.ts -g "Project Details edit"
```

Expected: FAIL because the current dialog is local-only and has different fields/copy.

- [ ] **Step 3: Extract the shared fields and implement `ProjectDetailsDialog`**

Keep `project-overview.tsx` responsible for the overview only. The dialog owns draft state, dirty comparison, roster loading, geolocation state, validation focus, idempotency-key rotation after payload changes, and submit state.

`ProjectDetailsFields` owns only the visible field hierarchy and callbacks. It must not fetch, persist, or choose between create and edit commands.

Render exact visible labels:

```text
Edit Project
Update the project details, notes, and contact information.
Client Name *
Project Address *
Contact Information (optional)
Primary Contact
Contact Name
Email
Phone
Add Contact
Surveyors (optional)
Add Surveyor
Project Notes (optional)
Cancel
Save Changes
```

- [ ] **Step 4: Implement contact and Surveyor interactions**

Add Contact appends a real card with Remove. The first card is Primary. Add Surveyor opens a keyboard-accessible list of active roster emails with selected state. Disabled entries and legacy member assignments are not offered as new choices; legacy assignments remain visible as read-only chips.

- [ ] **Step 5: Implement real save and refresh**

On success close the dialog and call `onProjectRefresh()`. On failure keep the dialog and all inputs open, show the stable failure message and trace ID, and focus the error summary without resetting the form.

- [ ] **Step 6: Recompose the existing New Project route**

Keep the existing real `createProject(command)` boundary, map, and Sign workflow. Replace its separate Project/contact/Surveyor/notes markup with the shared field surface. Render the surface inline inside a light-mode page card (never a dialog), with `Back to Projects`, `New Project`, the supplied helper copy, and bottom `Cancel` / `Create Project` actions. The organization roster replaces the raw Surveyor user ID input.

- [ ] **Step 7: Match the supplied responsive visual contract**

Use the existing Inter font and semantic tokens. Set a viewport-bounded dialog with internal scrolling, the supplied rounded white surface, thin neutral borders, muted helper text, desktop email/phone columns, mobile stacking, and footer actions aligned to the lower right. Add only 100–150ms opacity/transform transitions and disable them under Reduced Motion.

- [ ] **Step 8: Run the Project detail and New Project E2E suites and verify GREEN**

Run:

```bash
E2E_BASE_URL=http://localhost:3018 pnpm exec playwright test tests/e2e/project-detail-replication.spec.ts
```

Expected: all Project detail replication tests pass, including existing map multiple-pin and drag behavior.

- [ ] **Step 9: Commit the shared surface**

```bash
git add 'apps/web/app/projects/[projectId]' apps/web/app/globals.css tests/e2e/project-detail-replication.spec.ts
git commit -m "feat: persist project details from replicated dialog"
```

### Task 8: Generate the migration and complete verification evidence

**Files:**

- Create: `supabase/migrations/20260930110335_project_details_and_surveyor_roster.sql` using the repository generator.
- Modify: `design-qa.md`
- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`
- Modify: `docs/project-management/product-delivery-master-plan.md`
- Modify: `docs/superpowers/plans/2026-09-30-project-details-and-surveyor-roster-implementation.md`
- Create: `.scratch/project-detail-reference/project-details-editor-<viewport>.png` for each required viewport.

**Interfaces:**

- Consumes: schema files 43–47 and all preceding application/UI work.
- Produces: one additive migration, local verification record, five viewport artifacts, and an explicit manual cloud gate.

- [ ] **Step 1: Add and run a failing migration-composition assertion**

Extend `scripts/db/project-details-schema-contract.test.mjs` to call `composeSchemaMigration()` with files 43–47 and assert source markers occur in numeric order. Run it before generating the migration; it must fail while the expected migration file is absent.

- [ ] **Step 2: Generate, never hand-write, the migration**

Run with a timestamp obtained immediately before execution:

```bash
node scripts/db/generate-schema-migration.mjs 20260930110335_project_details_and_surveyor_roster.sql 43_organization_surveyor_roster.sql 44_project_details_commands.sql 45_project_details_workspace_projection.sql 46_project_details_grants.sql 47_project_create_roster_upgrade.sql
```

Review the generated file for exact source markers and absence of `drop`, `truncate`, unconditional bulk update/delete, and database reset commands.

- [ ] **Step 3: Run database and workspace verification**

```bash
node --test scripts/db/project-details-schema-contract.test.mjs scripts/db/project-schema-contract.test.mjs scripts/db/generate-schema-migration.test.mjs
pnpm db:validate
pnpm verify:workspace
```

Expected: all exit `0`.

- [ ] **Step 4: Run application verification**

```bash
pnpm --filter @signflow/web test
pnpm --filter @signflow/web lint
pnpm --filter @signflow/web typecheck
pnpm --filter @signflow/web build
E2E_BASE_URL=http://localhost:3018 pnpm exec playwright test tests/e2e/settings-surveyor-roster.spec.ts tests/e2e/project-detail-replication.spec.ts
```

Expected: all exit `0`, console errors `0`, and existing Project map tests remain green.

- [ ] **Step 5: Capture the five required viewport artifacts**

Capture the open long dialog at `1440×900`, `1280×720`, `768×1024`, `390×844`, and `360×800`. Record horizontal overflow count `0/5`, console error count `0/5`, keyboard focus order, Escape/focus return, and Reduced Motion behavior in `design-qa.md`.

- [ ] **Step 6: Record the manual cloud gate**

Mark the feature `IN_REVIEW`, not `DONE`. Record:

- owner: Product Owner / database operator;
- impact: cloud save and roster behavior remain unavailable until migration is applied;
- unblock condition: human-reviewed forward migration applied to the fixed project ref;
- next verification: run `supabase/tests/project_details_management.contract.sql` and one authenticated owner/admin Project edit without exposing email or tokens.

- [ ] **Step 7: Update evidence and current plan status**

Map screenshot states to `OBSERVED`, Surveyor selection expansion to `INFERRED`, and email-only roster to `OUR DESIGN`. Record every command, exit status, runtime, and artifact path from the current diff.

- [ ] **Step 8: Commit the generated migration and verification record**

```bash
git add supabase/migrations supabase/tests/project_details_management.contract.sql design-qa.md docs/ui-evidence/phase-2-project-dual-entry-workspace.md docs/project-management/product-delivery-master-plan.md docs/superpowers/plans/2026-09-30-project-details-and-surveyor-roster-implementation.md .scratch/project-detail-reference
git commit -m "test: verify project details surveyor workflow"
```

Stop at `IN_REVIEW` and request Product Owner review. Do not run a cloud migration, notification, Auth mutation, or any other external write.

## Execution record — 2026-09-30

Status: `IN_REVIEW — LOCAL IMPLEMENTATION AND AUTOMATED EVIDENCE COMPLETE; CLOUD DATABASE GATE OPEN`

### Delivered current-diff behavior

- `OBSERVED`: the supplied long Edit Project hierarchy, copy, white rounded surface, neutral borders, section order, contact card, location action, Project Notes, and lower-right actions are implemented on the real Project route.
- `OBSERVED`: `/projects/new` is a full embedded page rather than a modal and reuses the same visible Project Details hierarchy in forced light mode. The Projects header entry reads only `New Project`; it has no leading plus and no underline.
- `INFERRED`: the long editor uses a viewport-bounded dialog, independently scrollable field surface, sticky action footer, Escape close, focus return, validation focus, and Reduced Motion equivalence.
- `OUR DESIGN`: owner/admin-managed organization Surveyor emails are tenant roster records only. Adding one does not invite, notify, create an Auth user, or grant login. Project create/edit selects active roster records and preserves legacy member assignments as read-only.
- `OUR DESIGN`: Project Details saves through a versioned/idempotent real PATCH boundary. The command atomically updates client name, US Project Site, contacts, notes, and roster assignments, then reloads the server projection; it never reports a local-only success.

### Current verification evidence

- `npx playwright test tests/e2e/project-detail-replication.spec.ts tests/e2e/project-list-replication.spec.ts tests/e2e/settings-surveyor-roster.spec.ts tests/e2e/g2-project-quality-gates.spec.ts tests/e2e/g2-project-workflows.spec.ts --grep-invert "G2-CLOUD" --workers=1` → exit `0`, `28/28` passed.
- Direct local Web Vitest → exit `0`, `325` passed and `2` explicit cloud tests skipped.
- Direct local Web TypeScript and ESLint → exit `0` with no diagnostics or warnings.
- Direct local `vertical-signage` Vitest → exit `0`, `82/82` passed.
- `node --test scripts/db/project-details-schema-contract.test.mjs scripts/db/project-schema-contract.test.mjs scripts/db/generate-schema-migration.test.mjs` → exit `0`, `39/39` passed.
- `node scripts/db/validate-migrations.mjs` and `node scripts/verify-workspace.mjs` → exit `0`.
- Local Next production build → exit `0`; compilation, type validation, page generation, trace collection, and route manifest completed. Next's internal legacy ESLint adapter logged a missing `eslint-plugin-react-hooks` root symlink from the interrupted offline pnpm repair, while the repository's direct ESLint command independently passed.
- The pnpm wrappers were not used as passing evidence because their dependency-status hook attempted blocked npm-registry DNS access. The same scripts were run through the already-installed local binaries without downloading or changing dependencies.

### Visual and accessibility artifacts

- `.scratch/project-detail-reference/project-details-editor-1440x900.png`
- `.scratch/project-detail-reference/project-details-editor-1280x720.png`
- `.scratch/project-detail-reference/project-details-editor-768x1024.png`
- `.scratch/project-detail-reference/project-details-editor-390x844.png`
- `.scratch/project-detail-reference/project-details-editor-360x800.png`
- Required viewport horizontal overflow: `0/5`; console/page errors: `0/5`.
- The long field surface scrolls at all five viewports, footer actions remain visible, Escape closes, focus returns to Edit, and Reduced Motion animation duration is `<=0.01ms`.

### Open manual gate

- Owner: Product Owner / database operator.
- Impact: cloud roster reads/writes and Project Details persistence are unavailable until the reviewed forward migration is applied.
- Unblock condition: manually review and forward-apply `supabase/migrations/20260930110335_project_details_and_surveyor_roster.sql` to the fixed production project; no reset, rollback, or migration-history fabrication.
- Next verification: manually run `supabase/tests/project_details_management.contract.sql`, then perform one authenticated owner/admin roster add and one authenticated Project edit while recording only redacted counts/IDs.
- Local pgTAP status: not run because the local Supabase/Docker socket is unavailable. Static schema, migration composition, RLS/grant, idempotency, audit, and projection contracts passed; this does not replace the behavior contract.
- Cloud writes performed by the implementation agent: `0`.

## Execution addendum — 2026-10-01 address autocomplete and map placement repair

Status: `IN_REVIEW — LOCAL IMPLEMENTATION VERIFIED; LIVE GOOGLE ACCOUNT GATE OPEN`

- Added authenticated Google Places Autocomplete (New) and Place Details server boundaries with session tokens, minimal field masks, US structured-address validation, attribution, abort/debounce behavior, and manual-entry degradation.
- Reused the same address combobox in `/projects/new` and the long Edit Project dialog. Selected results persist the existing site fields and latitude/longitude; initial stored values do not trigger provider requests.
- Replaced the lower-left unplaced list with map-embedded `Position required` markers. Every Sign with a stored placement renders at its saved `mapId/x/y`; missing historical coordinates are not invented.
- Corrected optimistic placement reconciliation: the new coordinate survives an immediate stale server read and is removed from optimistic state only after exact server confirmation.
- Fresh verification: focused unit tests `15/15`; full Web Vitest `341` passed + `2` cloud-only skipped; full Project Detail E2E `19/19`; direct TypeScript and ESLint exit `0`. The E2E explicitly returns the old coordinate once after save, proves hover does not change geometry, proves a no-move pointer press performs no write, drags a refreshed historical Sign, and places/reopens a previously unplaced historical Sign.
- No new database migration is needed. Existing site coordinate and Sign placement schema is reused. Agent cloud writes: `0`.
- Owner: Product Owner / Google Cloud administrator. Unblock condition: enable Places API (New), apply server-key restrictions and budget/quota alerts, then run one authenticated live New/Edit selection without exposing the key. The provider's free monthly cap is limited and not an unlimited free API.
- Live probe result: configured key present; Google returned `403 PERMISSION_DENIED` with Places API (New) disabled. This is the current reason every query has zero candidates. The app now reports the configuration fault explicitly; it does not mislabel it as zero matches.
