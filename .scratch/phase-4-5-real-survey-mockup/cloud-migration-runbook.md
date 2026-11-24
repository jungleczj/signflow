# Phase 4–5 cloud migration runbook

Owner: Product Owner / authorized database operator  
Agent authority: generate and review only; do not execute cloud DDL/DML.

## Files to review and apply

Apply in this order using the existing production migration procedure:

1. `supabase/migrations/20260921120000_real_survey_mockup.sql`
2. `supabase/migrations/20260921123000_mockup_commands.sql`
3. `supabase/migrations/20260921150500_mockup_workspace_projection_fix.sql`
4. `supabase/migrations/20260923123000_mockup_cleanup_finalizer.sql`
5. `supabase/migrations/20260923133000_mockup_workspace_cleanup_projection.sql`
6. `supabase/migrations/20260923150000_project_sign_commands.sql`

All six files are exact generated compositions of their corresponding files in `supabase/schemas/`; do not edit deployed migrations. The third migration is the required roll-forward repair for the already-deployed Mockup workspace projection: it maps the public JSON `created_at` field to the persisted `concept_decisions.decided_at` column. The fourth adds a server-only cleanup state finalizer. The fifth exposes the immutable cleanup version selected by each concept. The sixth adds the authenticated, tenant-derived, version-locked and idempotent command required to add a real Sign to an existing Project. A failure must be repaired with another new forward migration.

As of 2026-09-24, read-only verification confirmed migrations 1–6 and the private bucket at runtime. No Survey/Mockup migration in this runbook remains pending.

## Storage prerequisite

After the migrations, review and manually execute [`manual-cloud-apply.sql`](./manual-cloud-apply.sql) to create one private Storage bucket named `project-assets`:

- Public access: disabled
- File size limit: 12 MB
- Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `image/svg+xml`

Application validation further restricts site photos to JPEG/PNG/WebP and treats SVG as artwork only. Objects use the content-addressed path `<organizationId>/project-assets/<sha256>`; project/sign ownership is enforced by the immutable database version row and authenticated command.

## Post-apply evidence

Run [`post-migration-verification.sql`](./post-migration-verification.sql) read-only and return the unredacted structural result only. Do not return user rows, object names, access tokens, or PII.

Expected structural result:

- all ten version/job tables resolve;
- all ten tenant tables have RLS enabled and forced;
- authenticated can execute only the public command/projection functions;
- anon cannot execute them;
- the private `project-assets` bucket exists and is not public;
- both image routes remain `PENDING_EVALUATION` until the fixed provider evaluation is approved.

## Provider enablement

Do not enable cleanup merely because an API key exists. After the fixed evaluation passes:

1. record provider/model/version, evaluation evidence, unit cost and limits in the private Model Registry;
2. set the approved primary route to `APPROVED` through a reviewed forward migration or authorized operational procedure;
3. configure server-only `BFL_API_KEY`, `BFL_FILL_EVALUATED=1`, `BFL_CLEANUP_EXECUTOR_ENABLED=1`, and `BFL_CLEANUP_QA_APPROVED=1` only after the protected-region QA gate is approved;
4. verify finite retry, delivery-host allowlist, keep-mask drift rejection and accepted-result accounting;
5. approve Gemini only after it independently passes the same evaluation. It must not be an untested fallback.

## Roll-forward rule

No reset, drop, truncate, destructive rollback, or migration-history fabrication is allowed. If apply or verification fails, stop writes for this feature, preserve the evidence, and ship a new forward migration.
