# Owner rollout — restore the current Mockup photo projection

The owner reports that Task 29 migration `20261031150000_mockup_photo_scoped_artwork.sql` was executed. That migration redefined `api.project_mockup_workspace` from the older schema 41 body. The older body lists every immutable `photo_versions` row, while the current Survey projection intentionally lists one active root photo per Survey photo. This can expose derived versions as repeated Mockup thumbnails.

The additive repair is generated from `supabase/schemas/88_mockup_photo_scoped_workspace_projection.sql`:

`supabase/migrations/20261102100000_mockup_photo_scoped_workspace_projection.sql`

It restores the latest generated-mockup workspace projection, keeps Survey's current-photo projection, and adds photo ownership to the artwork projection. It does not delete or rewrite any photo rows.

## Apply safely

From the repository root, run:

```sh
supabase db push --linked --dry-run
```

Proceed only if the dry-run shows `20261031150000_mockup_photo_scoped_artwork.sql` is already recorded/applied and lists only the reviewed repair migration `20261102100000_mockup_photo_scoped_workspace_projection.sql` as pending. If the October migration is still pending, or any other migration/history drift appears, stop and return the dry-run list. Do not rerun the October migration and do not manually edit or repair migration history.

If the dry-run matches, the database owner runs:

```sh
supabase db push --linked
```

Then run the read-only catalog postcheck in [owner-photo-scoped-artwork-postcheck-2026-11-02.sql](./owner-photo-scoped-artwork-postcheck-2026-11-02.sql).

Expected: all capability/projection booleans are `true`, including `anonymous_cannot_upload`; both migration-history booleans must also be `true`. The SQL reads catalog metadata only and returns no business records. If any field is false, stop before retrying Upload Artwork and return the row.

## Behavioral acceptance after postcheck

Reload Project 11 Mockups. The selector should show one active thumbnail for each Survey photo, not intermediate/derived photo versions. Then perform one intended artwork upload on the selected photo, switch to another photo and back, and reload to verify the assignment persists. Do not delete photo rows or use image-hash UI deduplication to conceal incorrect projection data.
