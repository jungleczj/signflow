# Project Details Editing and Surveyor Roster Design

**Status:** `IN_REVIEW`  
**Date:** 2026-09-30  
**Scope:** Project Details editor, persistent Project detail updates, and a minimal organization Surveyor email roster

## Decision summary

The accepted minimum contract adds two connected capabilities:

1. replace the current local-only Project Details editor with the long, scrollable editor observed in the supplied screenshots; and
2. let an organization owner or administrator maintain a Surveyor email roster that Project editors can select from.

The roster is not an invitation system. Adding a Surveyor does not create an Auth user, send email, grant login access, or notify anyone. A roster entry is an organization-scoped operational contact identified by email.

Project addresses remain US-only in this increment. The international address and Plus Code changes discussed earlier are explicitly deferred.

## Evidence classification

- `OBSERVED`: the supplied screenshots show a tall `Edit Project` dialog with Client Name, Project Address, Contact Information, Add Contact, Add Surveyor, Project Notes, Cancel, and Save Changes.
- `OBSERVED`: Phase 2 Vuely evidence records Primary Contact, additional contacts, Surveyors, Notes, and a re-openable Project Details surface.
- `INFERRED`: Add Surveyor opens a selectable organization roster because the supplied screenshots do not show the expanded selector.
- `OUR DESIGN`: administrators add Surveyors to the organization as email-only roster entries without invitation, authentication, or notification.
- `OUR DESIGN`: Project detail updates use the repository's existing versioned, idempotent, tenant-scoped command pattern.

## Product behavior

### Project Details editor

The existing edit icon continues to open a modal dialog. The dialog reproduces the supplied hierarchy and copy:

- `Edit Project`
- `Update the project details, notes, and contact information.`
- required Client Name
- required Project Address with a location button and helper copy
- optional Contact Information cards
- Add Contact
- optional Surveyors and Add Surveyor
- optional Project Notes and helper copy
- Cancel and Save Changes

The desktop dialog is a rounded, centered surface with a viewport-bounded height and internal vertical scrolling. Email and Phone share a row on desktop and stack on narrow screens. Closing with the close button, Cancel, or Escape returns focus to the edit button.

The Project Address field displays one full US address. Before submission, deterministic application code parses it into `addressLine1`, `city`, `region`, and `postalCode`. It accepts the repository's current comma-separated display form and the conventional `ST ZIP` suffix. Unparseable addresses remain in the form and produce a field error; the application does not invent structured address data. The location button may capture browser latitude and longitude after an explicit user click. It does not reverse-geocode or replace the typed address.

Contact cards contain name, email, and phone. The first active contact is Primary and subsequent contacts are Additional. New contacts are created for the Client. Existing contacts retain their IDs and can be edited. Removing a contact ends only the Project association; it does not delete the Client contact row.

Add Surveyor opens the active organization Surveyor roster. Selected roster entries are stored as Project assignments. Historical assignments backed by authenticated organization members remain readable and are not rewritten by this feature.

Save Changes is disabled until the form is dirty and valid. While saving it shows a pending state. Success closes the dialog and refreshes the Project Workspace from the server. The current `Local draft` badge and local override state are removed.

### Organization Surveyor roster

Settings → Organization gains a Surveyors section visible to organization members and editable only by `owner` and `admin` roles.

An authorized administrator enters an email and selects Add Surveyor. The server trims and lowercases the email for uniqueness while retaining a display value. Duplicate active entries return a conflict and do not create another row. A roster entry can be disabled and later reactivated. Disable is non-destructive: historical Project assignments remain readable, while disabled entries disappear from new assignment choices.

The roster stores no invitation state. It performs no Supabase Auth administration, sends no email, and gives the email owner no application permissions.

## Data design

### Surveyor roster

Add `signage.organization_surveyors` with:

- `id bigint` identity primary key
- `organization_id bigint` tenant foreign key
- `email text`
- `normalized_email text`
- `status text` constrained to `active | disabled`
- `created_by_user_id uuid`
- `disabled_by_user_id uuid` nullable
- `created_at`, `updated_at`, and `disabled_at` timestamps
- `version bigint`

Constraints require non-blank email, normalized lowercase email, coherent disabled metadata, positive version, and tenant-scoped foreign keys. A unique index on `(organization_id, normalized_email)` prevents duplicates. RLS is enabled and forced. Active organization members may read their organization's roster; only owner/admin commands may add or disable entries.

Add a private, append-only Surveyor roster audit table containing organization, actor, action, before/after state, trace ID, and timestamp. Add an organization-scoped idempotency table for roster commands because existing Project idempotency records require a Project ID.

### Project Surveyor assignments

Extend `signage.project_surveyors` additively:

- make the existing `surveyor_user_id` nullable;
- add nullable `organization_surveyor_id` referencing the new roster with the same `organization_id`;
- require exactly one of `surveyor_user_id` or `organization_surveyor_id`;
- retain the existing active uniqueness rule for member-backed assignments;
- add the equivalent active uniqueness rule for roster-backed assignments.

Existing rows remain valid and unchanged.

### Project detail command

Add `api.update_project_details(...)` backed by a private authenticated command function. The command accepts:

- Project ID and expected Project version;
- client name and Project notes;
- structured US site address and optional paired coordinates;
- contacts with optional persisted IDs and `PRIMARY | ADDITIONAL` roles;
- active organization Surveyor roster IDs;
- idempotency key, command hash, and trace ID.

The transaction:

1. verifies `auth.uid()`, active membership, organization scope, command hash, and idempotency key;
2. locks the Project and rejects a stale expected version;
3. updates the Client name, Project notes, and existing Client Location;
4. creates or updates contact rows, restores or creates active Project links, and soft-removes omitted Project links;
5. verifies every selected Surveyor is active and belongs to the same organization, restores or creates roster-backed assignments, and soft-removes omitted roster-backed assignments;
6. increments Project version and `updated_at`;
7. writes `PROJECT_DETAILS_UPDATED` audit state and a `project.details.updated` outbox message; and
8. stores and returns the idempotent result.

The command does not change the current milestone and does not touch immutable sent Proposal, Signature, Agreement, or Handoff versions.

## Application boundaries

### Surveyor roster API

Add an authenticated organization Surveyor endpoint with:

- `GET`: tenant-scoped active and disabled roster projection;
- `POST`: owner/admin-only idempotent add command;
- `PATCH`: owner/admin-only idempotent activate/disable command.

The browser never receives a service-role or secret key. Error responses contain stable codes and trace IDs, never database messages or email values.

### Project API

Extend `/api/projects/[projectId]` with `PATCH`. The handler rejects server-owned fields, validates the US address, contacts, Surveyor IDs, expected version, and idempotency header, then delegates to the Supabase Project port. The handler maps:

- unauthenticated to `401`;
- inactive membership or cross-tenant access to `403`;
- invalid input to `400` or `422`;
- stale Project version or idempotency conflict to `409`; and
- unexpected database failures to a stable `502` response.

The client creates one idempotency key per edit attempt and retains it for retries of the same payload. A changed payload receives a new key. After success, the Project Workspace is fetched again instead of applying an optimistic local copy.

## Failure and accessibility behavior

- Validation moves focus to the first invalid field.
- A stale version keeps all edits visible and asks the user to refresh before retrying.
- Authorization changes fail closed; the application does not retain a false saved state.
- Roster load failure leaves existing Project data intact and shows a retry action.
- Disable conflicts do not remove historical Project assignments.
- The dialog uses native dialog focus containment, labelled controls, accessible error summaries, and focus return.
- Reduced Motion removes non-essential dialog and list transitions.
- Mobile layouts preserve safe-area spacing and prevent horizontal overflow.

## Verification

Implementation follows test-first development.

Database and command verification covers:

- owner/admin add and disable;
- non-admin and cross-tenant rejection;
- normalized duplicate email rejection;
- idempotent roster replay and conflicting replay;
- active versus disabled selection;
- legacy member-backed assignment preservation;
- Project update replay, stale version, contact primary uniqueness, contact soft removal, Surveyor synchronization, audit, outbox, and tenant isolation.

Application verification covers:

- HTTP parsing and status mapping;
- Supabase port RPC shapes and malformed-result rejection;
- Project client idempotency behavior;
- the long dialog structure and responsive layout;
- Add/Remove Contact;
- Add Surveyor from the real organization roster endpoint;
- success refresh from server data;
- error retention, Escape, focus trapping, and focus return;
- five required viewports, zero horizontal overflow, zero console errors, keyboard behavior, and Reduced Motion.

Static schema and generated migration checks run locally. The agent does not apply schema or Auth changes to the cloud Supabase project. A responsible human must review and manually forward-apply the generated migration before cloud behavior can be verified.

## Non-goals

- international addresses or Plus Codes;
- email invitations, authentication provisioning, login access, or notification delivery;
- automatic reverse geocoding;
- hard deletion of Surveyors or Client contacts;
- changing Project workflow milestone semantics;
- modifying immutable Proposal, Signature, Agreement, or Handoff artifacts.
