# Owner rollout — generated sign adjustment readback

The local implementation stores the requested Day/Night placement in the existing generation job manifest. The new read RPC returns that geometry so the Adjust frame restores from the saved generation after navigation or reload.

## Owner-run cloud steps

1. Review `supabase/migrations/20261031195000_mockup_generation_placement_readback.sql`.
2. Run `supabase db push --linked --dry-run` and review the complete pending list. Stop if it contains an unreviewed migration, unexpected drift, or does not include this migration.
3. If the list is clean, the owner runs `supabase db push --linked`.
4. Run [the read-only postcheck](./owner-placement-readback-postcheck-2026-10-31.sql). Expected: one `private.read_mockup_generation` row, `returns_placement = true`, authenticated execution true, anon execution false.

The coding agent has not executed cloud SQL or pushed this migration. Until the owner completes these steps, server readback after browser storage loss is not cloud-verified.
