# Task 28 — Remove artwork from a mockup

**Original requirement:** When a 2D or 3D sign is hovered, show a top-right × control that can delete it.

**Current Product Owner direction (2026-11-02):** Remove the × from the 3D mockup interface. Keep the 2D artwork × attached to its artwork bounds. Existing restore support for renders archived by an earlier UI remains available.

**Overall status:** `IN_PROGRESS`

## Scope and contract

- **2D artwork subtask owner:** Codex
- **2D scope:** Remove an artwork from the currently selected photo's Composition assignment. Keep the immutable/shared Artwork source available; do not delete its file/version or write to the backend.
- **2D × placement:** Bind the × to the selected 2D artwork's own overlay bounds. It must move and resize with that artwork and must not be positioned at the photo frame's upper-right corner.
- A photo-scoped assignment is keyed by project, sign, and photo. Removing the final assigned artwork stores `[]`; an absent key means the user has not made a choice and may use the default first artwork.
- The × is a native, keyboard-operable button. Its action is local photo-composition state only.
- **3D saved-render lifecycle:** the visible 3D × is removed per the latest direction. The existing archive/restore API is left untouched; restore support remains for a render archived by an earlier UI, and still reattaches only the same successful job while its photo and active Cleanup source match.

## Acceptance

1. Activating the 2D artwork × removes that artwork from the current photo's Composition.
2. Removing the last artwork remains empty after reload and does not silently restore the first artwork.
3. The same source artwork remains available as an immutable source and can still be assigned to another photo.
4. Removing 2D artwork sends no network write, upload, or model request.
5. The 3D preview has no remove ×; its saved image, Day/Night selector and update action remain visible.
6. A previously archived 3D render can still be explicitly restored only if its original photo/Cleanup source remains current and no other render occupies the current slot.
7. Existing archive/restore commands remain authenticated, tenant-scoped and idempotent; they preserve immutable job history and do not call Gemini or delete Storage assets.
8. The owner must deploy the forward migration and run its read-only postcheck before restore of a previously archived render is called cloud-verified.

## Verification

- **2D artwork subtask: `IN_REVIEW`.** `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/project-mockup-composition.test.tsx' 'app/projects/[projectId]/project-mockup-composition-interaction.test.tsx' 'app/projects/[projectId]/mockup-composition-preferences.test.ts' --reporter=dot` — 3 files, 9 tests passed. The component interaction test invokes the actual remove handler, confirms the accessible native button, verifies saved `[]` survives a fresh mount, checks another photo keeps its own assignment, confirms source Artwork remains in props, and asserts no `fetch` call.
- **2D × geometry: PASS.** `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --workers=1 --output=/private/tmp/task35-playwright --reporter=line` — 1 test passed. The fixture checks the × is a DOM child of the 2D artwork, remains within its current bounds after move and resize, and is not anchored to the photo's upper-right across five viewport sizes. Screenshot evidence: `.scratch/mockup-editor/evaluation/task35-1440x900.png`.
- **PASS:** `pnpm --dir apps/web exec eslint 'app/projects/[projectId]/project-mockup-composition.tsx' 'app/projects/[projectId]/photo-artwork-selection.ts' 'app/projects/[projectId]/project-mockup-composition.test.tsx' 'app/projects/[projectId]/project-mockup-composition-interaction.test.tsx' --max-warnings=0`.
- **PASS:** `pnpm --dir apps/web exec tsc --noEmit -p tsconfig.json`.
- **PASS:** `git diff --check` for the Task 28 files.
- **Historical verification note:** the legacy `?stage=mockups` route and the old G4-UI-19 baseline did not reach this editor. The current focused tests use `/projects/:projectId/mockups/new?signId=...`; the archive/reload/restore fixture E2E below passes without changing route behavior.
- **3D archive/restore fixture E2E: PASS.** The fixture asserts the photo-card × starts hidden and is revealed by hovering the frame, then archives the saved mockup, preserves restore after reload, and restores the same mockup. Command: `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts -g 'archives and restores the saved 3D mockup through the photo editor' --workers=1` — 1 passed (3.1s), no cloud writes or model calls.
- **Updated 3D preview control: PASS.** The 3D preview no longer renders the `Remove saved mockup` button. A focused fixture asserts the 3D output, Day/Night selector, update action, and prior-archive restore remain available. The test passed 1/1; related editor and 2D overlay-removal tests passed 12/12.
- **3D saved-render backend: `IN_REVIEW`, cloud gate pending.** `DELETE`/`PUT /api/projects/{projectId}/mockup/generation` route handlers call the authenticated archive/restore RPCs. `node --test scripts/db/mockup-generation-lifecycle-contract.test.mjs` — 5 contract tests passed, including source/migration identity, tenant/current-source guards, reversibility, immutable asset retention, grants, and route/dependency contract. `pnpm --filter @signflow/web exec vitest run src/lib/projects/mockup-generation-lifecycle-http.test.ts` — 5 tests passed. `pnpm --dir apps/web exec eslint src/lib/projects/mockup-generation-lifecycle-http.ts src/lib/projects/mockup-generation-lifecycle-http.test.ts src/lib/projects/mockup-generation-lifecycle-server.ts 'app/api/projects/[projectId]/mockup/generation/route.ts' --max-warnings=0` — passed. `pnpm --dir apps/web exec tsc --noEmit -p tsconfig.json` — passed. `pnpm db:validate` — passed. `git diff --check` — passed. Migration was composed with `node scripts/db/generate-schema-migration.mjs 20261101130000_mockup_generation_lifecycle.sql 87_mockup_generation_lifecycle.sql`; owner-run cloud deployment/postcheck remains pending.
- **Overall status remains `IN_PROGRESS`.** The UI must call these persistent commands and be verified against the migrated database before Task 28 can be `DONE`.
