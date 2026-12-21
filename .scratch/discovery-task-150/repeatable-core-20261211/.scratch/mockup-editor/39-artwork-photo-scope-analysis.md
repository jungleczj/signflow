# Task 39 — Analyze artwork assignment scope

- **Status:** `IN_REVIEW` — read-only data-flow and requirement-conflict analysis is documented; no upload/assignment code was changed.
- **Owner:** Frontend engineering.
- **Source:** Product Owner numbered request on 2026-11-01.

## Recommendation — OUR DESIGN

Bind a new upload or replacement only to the currently selected photo by default. Reuse the same artwork on another photo through an explicit assignment action. This prevents an upload on photo B from silently changing photo A, keeps each image's layout and 3D generation independent, and avoids submitting unrelated artwork to a paid generation.

Do not automatically fan out a new upload to every photo. Retain the ability to reuse the same immutable artwork version on multiple photos when the user explicitly chooses it from the artwork library/assignment flow.

## Existing user requirements that need to coexist

- **OBSERVED — Task 29, newer and more specific:** replacing/uploading while photo A is selected binds that new version only to A; A→B hides it; B→A restores it. Uploading on B does not overwrite A.
- **OBSERVED — earlier Logo sync request:** the user also wanted an already uploaded logo to be available when switching from photo A to B. The current `From Library` control is only a stub; it does not create an assignment.
- These requirements conflict only if “available on B” is interpreted as automatic cross-photo binding. They fit together if upload remains photo-scoped and the user explicitly assigns an existing artwork version to another photo.

## Current behavior — OBSERVED

- The editor filters out photo-scoped artwork unless its `photoVersionId` matches the selected photo; legacy unscoped artwork remains visible on all photos because its target cannot be inferred.
- Selection state is keyed by project/sign/photo. `Upload Artwork` replacement stores only the new ID for the current photo; `Add another artwork` appends only to that photo.
- The upload request carries the selected `photoVersionId`; server/schema contracts associate that immutable version with that exact photo.
- Generate requires exactly one active artwork and validates that its photo ID matches the selected photo. The generation request includes only the selected photo and that artwork.
- A→B→A restores each photo's selection from its photo-scoped key.

Relevant sources: [Task 29 contract](./29-photo-scoped-artwork.md), `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx`, `apps/web/app/projects/[projectId]/photo-artwork-selection.ts`, and `supabase/schemas/39a_mockup_photo_artwork_assignments.sql` / `83_mockup_photo_scoped_artwork.sql`.

## Risks and next action

- Automatic sharing can display the wrong logo on a different storefront photo and can submit the wrong artwork if selection is not carefully isolated.
- Current photo-only assignment means the earlier “logo appears on B” interaction is incomplete until explicit library assignment exists.
- **Recommendation:** keep upload/current-photo semantics and later wire `From Library` to explicitly assign the existing version to the target photo. Preserve the one-photo/one-artwork generation contract.
- No migration, database query, upload, or Gemini call was performed. **Next action:** Product Owner review of this assignment rule; implementation is separate from this analysis request.

## Acceptance for this analysis

1. Separate storing one immutable artwork file from assigning that artwork to a photo; the upload should not duplicate or fan out the source file.
2. Preserve Task 29: a new upload/replacement is assigned to the currently selected photo, and Generate sends only that photo's explicitly selected artwork.
3. Satisfy the earlier cross-photo logo reuse request through an explicit `From Library` assignment to the selected photo; the same artwork version may then be assigned to multiple photos without re-uploading it.
4. Keep each photo's placement/dimensions independent because camera perspective, sign area, and scale can differ across photos.

**Owner:** Frontend engineering for the analysis; Product Owner for any later change to the default assignment rule. **Implementation next action:** if cross-photo reuse is needed in the current UI, wire `From Library` to add the chosen existing artwork to the selected photo only; keep automatic fan-out off by default.
