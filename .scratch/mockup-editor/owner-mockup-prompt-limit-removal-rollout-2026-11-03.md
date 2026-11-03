# Mockup prompt length limit removal

## Change

The forward migration `supabase/migrations/20261103090001_mockup_prompt_limit_removal.sql` drops the 12,000-character check from `signage.mockup_generation_jobs` and replaces it with a non-empty prompt check. It updates `private.start_mockup_generation` to keep rejecting empty prompts while accepting longer ones. The DAY/NIGHT prompt template is unchanged.

## Owner-run rollout

From the repository root, review the pending migration list before any cloud write:

```sh
supabase db push --linked --dry-run
```

The migration depends on the Task 40 photo-scoped/no-Cleanup schema (88/89). If either is still pending, first follow the [Task 40 rollout](./owner-task40-photo-scoped-generation-rollout-2026-11-02.md) and verify its [postcheck](./owner-task40-photo-scoped-generation-postcheck-2026-11-02.sql); do not apply this prompt-limit migration by itself to an older start RPC.

Proceed only if the pending list contains the reviewed migration `20261103090001_mockup_prompt_limit_removal.sql`, contains no unrelated unreviewed migrations, and reports no historical drift. If the Task 40 prerequisite is pending, include its reviewed migration and follow its rollout first. The project owner may then run:

```sh
supabase db push --linked
```

Then run the read-only postcheck in `owner-mockup-prompt-limit-removal-postcheck.sql` and confirm:

- `prompt_constraint_exists = true`
- `prompt_constraint_is_unbounded_and_nonempty = true`
- `start_rpc_is_unbounded_and_nonempty = true`
- `old_limited_constraint_remains = false`
- `cleanup_version_nullable = true`
- `no_cleanup_source_helper_exists = true`
- `start_rpc_allows_no_cleanup = true`

The development agent does not execute cloud Supabase migrations.
