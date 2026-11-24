# Task 29 — Photo-scoped 2D artwork uploads

**Status:** `IN_REVIEW` — local implementation and targeted verification are complete. The Product Owner reports that the forward migration was executed; the post-migration catalog and migration-history checks are still pending.

## Contract

When a user uploads or replaces artwork while a photo is selected, the artwork belongs only to that photo. Switching to another photo must not show that new upload or submit it for generation. Switching back must restore the upload. Composition settings remain at their existing project scope.

## Findings

- **OBSERVED:** The mockup workspace previously flattened artwork across the project, and the upload request carried only project and sign IDs.
- **INFERRED:** Because `artwork_versions` is Sign-scoped, a new photo association is required to persist this user-requested behavior across reloads and generation jobs.
- **OUR DESIGN:** Store the photo association in an append-only, tenant-scoped `signage.photo_artwork_assignments` table. Keep legacy artwork with no association readable as before because its original target photo cannot be inferred safely. New uploads require the current photo ID. Reject a photo-scoped artwork if a generation or concept write tries to use it on another photo.

## Implementation

- The browser upload form sends `photoVersionId`; the server includes it in the idempotent command hash and requires it for `ARTWORK`.
- `api.upload_artwork_to_photo` records the immutable artwork version and its photo association atomically.
- The workspace projection returns each artwork's photo ID. The editor filters newly scoped artwork by the selected photo, stores artwork selection per project/sign/photo, and checks the photo again before generation.
- Database triggers reject cross-photo use of newly scoped artwork in both mockup generation jobs and saved concept versions.
- Legacy artwork remains visible across photos until a user uploads a replacement for a selected photo. Existing legacy rows are not auto-assigned because the intended photo is not derivable from current records.

## Verification

- **PASS:** `pnpm --filter @signflow/web test` — 131 files passed, 2 skipped; 984 tests passed, 2 skipped.
- **PASS:** Focused Playwright tests on local port 3021 — newly uploaded artwork is hidden on photo 2 and restored on photo 1; multipart upload includes the current photo ID (2 passed).
- **PASS:** `node --test scripts/db/mockup-photo-artwork-scope-contract.test.mjs` — 4 schema/migration contract tests passed.
- **PASS:** `pnpm --filter @signflow/web exec tsc --noEmit -p tsconfig.json` and targeted ESLint.
- **OBSERVED:** Before migration execution, the owner-run catalog diagnostic returned `assignments_table_exists=false`, `upload_rpc_exists=false`, and `command_runtime_exists=true`. The missing table and RPC explain why the application could not atomically register the photo-scoped artwork after Storage upload/replay.
- **OBSERVED — owner report:** The Product Owner reports executing `20261031150000_mockup_photo_scoped_artwork.sql` on 2026-11-02. No post-migration result has been returned yet.
- **INFERRED — projection regression:** the Task 29 migration redefines `api.project_mockup_workspace` from an older body that reads every immutable `photo_versions` row. The current Survey source intentionally filters to root photos (`source_survey_photo_version_id is null`). This mismatch can make derived versions appear as repeated selector thumbnails. Exact cloud row identities behind the reported duplicates remain unverified. A separate additive repair preserves the current generated-mockup projection and adds photo assignment metadata; see [the owner rollout](./owner-photo-scoped-workspace-projection-rollout-2026-11-02.md).
- **PENDING:** Read-only postcheck of the table, forced RLS, upload RPC grants/runtime access, both cross-photo guards, and migration history. The agent did not write to the cloud database.

## Acceptance

1. Uploading artwork while photo A is selected associates it only with photo A.
2. A→B hides that artwork; B→A restores it.
3. Uploading a different replacement while B is selected does not replace A's association.
4. Generation or concept persistence rejects newly scoped artwork on a different photo.
5. Cloud migration is pushed by the owner and the read-only postcheck confirms the relation, RPC grants, and guards.

The local UI and service-level acceptance checks are complete. The task remains `IN_REVIEW` until the migration postcheck and a real upload/reload acceptance are verified against the shared production database.
