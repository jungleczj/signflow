# Task 22 candidate route, forward migration

**Owner action only.** The agent must not execute a cloud Supabase write or migration.

1. Review `supabase/schemas/82_mockup_candidate_execution.sql` and the mechanically generated `supabase/migrations/20261031013000_mockup_candidate_execution.sql`. This migration replaces only `private.start_mockup_generation` and `private.claim_mockup_generation`; it does not update registry rows or overwrite the deployed migration 81.
2. From this checkout run `SUPABASE_TELEMETRY_DISABLED=1 pnpm exec supabase db push --linked --dry-run`. Review the **entire** pending migration list and history. Proceed only if it contains this target migration and every other pending item has already been reviewed, with no drift.
3. The Product Owner manually runs `SUPABASE_TELEMETRY_DISABLED=1 pnpm exec supabase db push --linked`.
4. Run the read-only `owner-mockup-candidate-postcheck-2026-10-31.sql` in Supabase SQL Editor and return its single result row. Expect `target_migration_recorded=true`, `candidate_route_identity_matches=true`, both pending-candidate and endpoint flags true, both functions `security_definer=true` with empty search paths, and both service-only flags true.

This change permits the pinned model as a candidate while the route is `PENDING_EVALUATION`. It does not mark the route evaluated or approved. The server provider must explicitly accept the same candidate state and still run output QA before saving; otherwise the job will fail after claim.
