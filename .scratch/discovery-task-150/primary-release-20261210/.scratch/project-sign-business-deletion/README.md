# Sign business deletion — integration gate

## Task contract

- **OUR DESIGN:** A Sign may be removed from active Project, map, and Edit Survey views after Site Survey starts. Related immutable Survey/Mockup versions remain in the database; map pins are removed and only that Sign's nonterminal render jobs become `CANCELLED`. The confirmation explains the irreversible business deletion and the hidden related data.
- **OUR DESIGN:** Any published Proposal, executed agreement, or released Handoff blocks deletion. Deleting the currently selected concept's Sign demotes the Project milestone to `survey_complete`; deleting an unrelated Sign leaves the selected milestone unchanged.
- **OBSERVED:** The previous physical `signage.signs` delete fails with `PROJECT_SIGN_IN_USE` because versioned evidence has restricting foreign keys.

## Forward migration and verification

- Source: `supabase/schemas/56_project_sign_business_deletion.sql`.
- Mechanically composed migration: `supabase/migrations/20261004144000_project_sign_business_deletion.sql`.
- Local static composition/contract test: `node --test scripts/db/project-sign-business-delete-contract.test.mjs`.
- Local schema check: `node scripts/db/validate-migrations.mjs`.
- Database behavior contract for **manual execution after the owner applies the forward migration**: `supabase/tests/project_sign_business_delete.contract.sql`. It wraps fixtures in `BEGIN`/`ROLLBACK` and checks in-use deletion, projections, no physical evidence loss, scoped render cancellation, no downstream publish, idempotency, legacy concept invalidation, and published-stage rejection.

## Open integration risk

- **INFERRED / owner: Project workflow:** Historical `concept_selected` stage events without `metadata.signId` cannot be associated with one Sign. The deletion command conservatively demotes `current_milestone` when any Sign is deleted in that state. The existing event-based draft projection may still show the stale concept name until it is made milestone-aware; do not treat that displayed draft as publishable. The database `PUBLISH_PROPOSAL` guard rejects it while milestone is `survey_complete`. Unlock condition: a later workflow-projection change derives selected concept only when the current milestone and active Sign agree, with regression tests for legacy events. Next verification: manually exercise legacy deletion and attempt publish against the migrated database.
- **OBSERVED / owner: Product Owner + database operator:** No cloud migration or database behavior test has been run by the agent. The production database is shared, so only the designated owner may review, dry-run, and apply the forward migration, then return the results before this feature can be accepted as live.

## 2026-10-04 live error follow-up

- **OBSERVED:** A user deletion attempt returned `PROJECT_SIGN_IN_USE` with trace `c1cbd9c9-60e1-485f-95e9-9643308a7ff4`. The API maps a database `23503` during DELETE to that code. The pre-migration routine physically deletes `signage.signs`, which can hit evidence foreign keys; the new routine updates `deleted_at` instead.
- **INFERRED:** The most likely cause is that the forward migration has not been applied to the Supabase project used by the running app. A partial/wrong-project application or a remaining FK on pin removal is less likely but not excluded by the trace alone.
- **Owner:** Product Owner/database operator. Run `verify-remote-readonly.sql` against the app's designated Supabase project and return the three booleans. If the column/function are absent and legacy physical delete is present, review/dry-run and manually apply `20261004144000_project_sign_business_deletion.sql`; do not rerun it blindly if the state is partial. Then run `project_sign_business_delete.contract.sql` and retry one explicitly approved in-use Sign deletion through the app.
- **Impact until resolved:** In-use Signs cannot be deleted in the live database even though the client UI and local contracts support business deletion. Do not mark this feature DONE.
