# Owner rollout — photo-scoped artwork

The local Task 29 implementation is ready for owner-run cloud rollout. The migration is additive and generated from the versioned schema sources:

`supabase/migrations/20261031150000_mockup_photo_scoped_artwork.sql`

## Run the rollout

1. Review the migration above and its sources:
   - `supabase/schemas/39a_mockup_photo_artwork_assignments.sql`
   - `supabase/schemas/41_mockup_workspace_cleanup_projection.sql`
   - `supabase/schemas/83_mockup_photo_scoped_artwork.sql`
2. Run `supabase db push --linked --dry-run`.
3. Continue only if the reviewed pending list contains the Task 29 migration and there are no unrelated migrations or historical drift. If anything else appears, stop and report the dry-run output.
4. The database owner may then run `supabase db push --linked` to apply the forward migration.
5. Run this read-only postcheck in Supabase SQL Editor and return the single result row:

```sql
select
  to_regclass('signage.photo_artwork_assignments') is not null as assignments_table_exists,
  to_regprocedure('api.upload_artwork_to_photo(bigint,bigint,bigint,jsonb,text,text,text)') is not null as upload_rpc_exists,
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl on true
    join pg_roles r on r.oid = acl.grantee
    where n.nspname = 'api'
      and p.proname = 'upload_artwork_to_photo'
      and r.rolname = 'authenticated'
      and acl.privilege_type = 'EXECUTE'
  ) as authenticated_can_upload,
  exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'signage'
      and c.relname = 'mockup_generation_jobs'
      and t.tgname = 'mockup_generation_artwork_photo_scope'
      and not t.tgisinternal
  ) as generation_photo_guard_exists,
  exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'signage'
      and c.relname = 'sign_concept_versions'
      and t.tgname = 'sign_concept_artwork_photo_scope'
      and not t.tgisinternal
  ) as concept_photo_guard_exists;
```

Expected values: all five columns are `true`. This query returns schema metadata only; it does not expose tenants, photos, artwork, or identities.

Do not run a reset, rollback, or manual schema edit. If a rollout fails after the migration starts, stop and report the exact command error; resolve with a reviewed forward migration.
