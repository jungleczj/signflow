# Mockup saved-render lifecycle rollout — 2026-11-01

This change gives a saved generated mockup a persistent, reversible lifecycle.
Archiving removes the exact generation's row from
`signage.mockup_generation_current`; it keeps the immutable generation job and
content-addressed Storage assets. Restore explicitly reattaches that same
successful job when its source photo and active Cleanup version are unchanged
and the photo has no other current generated result.

## Owner-run cloud steps

1. Review the schema source
   `supabase/schemas/87_mockup_generation_lifecycle.sql` and its mechanically
   composed migration
   `supabase/migrations/20261101130000_mockup_generation_lifecycle.sql`.
2. Run `supabase db push --linked --dry-run` from the repository root. Review
   the entire proposed list. Continue only if it contains the reviewed target
   migration and no unreviewed migration or historical drift. Otherwise stop
   and report the complete dry-run output.
3. If the dry-run is clean, manually run `supabase db push --linked`.
4. Run the read-only postcheck at
   `.scratch/mockup-editor/owner-mockup-generation-lifecycle-postcheck.sql`.
   Confirm all four routines exist, both private commands are SECURITY DEFINER
   with an empty search path, both `api` wrappers are invoker functions, and
   only `authenticated` receives EXECUTE among the application roles.

The coding agent must not run the linked dry-run, push, or cloud SQL. There is
no model request or Storage deletion in this rollout.

## Reversible behavior

- `DELETE /api/projects/{projectId}/mockup/generation` archives only the
  specified successful job if it is the current result; if the pointer is
  already empty, it records an idempotent archive no-op. A different current
  job is a conflict.
- `PUT /api/projects/{projectId}/mockup/generation` restores the specified
  successful job only when the source photo is still current, its Cleanup
  version remains active, no generation is running, and the current slot is
  empty or already points to that same job.
- Both commands derive the actor and organization from authenticated database
  context, check project membership, use idempotency keys, write audit events,
  and preserve all source and generated assets.

## State

Local implementation and contract tests are ready for review. Cloud deployment
and postcheck remain owner gates; the feature is not deploy-verified until they
are completed. The editor UI integration is a separate step and is not claimed
by this backend-only change.
