# Task 31 — Persisted adjustment for generated 3D signs

**Status:** `IN_REVIEW`.

## User contract

After a 3D sign is generated, the user can move and resize it. The **Done** action applies changed geometry by starting exactly one new generation job; unchanged geometry exits without a model request. The chosen geometry is reused for both Day and Night, returns after switching photos or reloading, and successful regeneration replaces the active result for that photo.

## Initial findings

- **OBSERVED:** The editor has an Adjust control and drag/keyboard frame, but the generated result is a flattened image; the frame is only a preview of the next generation coordinates.
- **OBSERVED:** Adjustment geometry is currently stored in browser `localStorage`; current generation read responses return image URLs and status but omit the `manifest.placement` already saved on the job.
- **OBSERVED:** Day and Night share one generation manifest/placement, but no pixel-level check compares the sign bounds in the two returned images.
- **OUR DESIGN:** Read the saved placement back from the current generation job and use it as the authoritative adjustment state. Do not trigger Gemini while dragging. Pressing **Done** after a real position/size change starts one existing generation job using the edited geometry; no change means no request. If the active result already has Night, preserve and generate the Day/Night pair even if the Night preview preference is off. The successful job replaces the active photo result through the existing current-job pointer.

## Acceptance

1. Dragging/resizing changes the visible adjustment frame; **Done** starts exactly one generation request carrying the new geometry. Pressing **Done** without a change starts no request.
2. The saved job returns that geometry; after clearing local browser storage and reloading, the editor restores it from the server.
3. Day/Night use the same saved job placement; when the current result has both variants, adjustment regenerates both from the same geometry and switching preview mode does not change geometry.
4. Switching A→B→A restores the active generation and its saved placement for A.
5. Changes to schema sources are included in a new forward migration; the owner manually runs the cloud dry-run/push/postcheck.

The adjust frame indicates the target region while the flat Gemini result remains visible behind it. On Done, the adjusted geometry is sent with the existing clean plate, artwork, selected attributes, and prompts to the model; the displayed sign pixels change when the new image is saved successfully. Output-image geometry is not independently measured by the current model pipeline, so passing local tests proves that both variants use the same requested geometry, but does not prove the model's rasterized sign boundaries are pixel-identical.

## Current-diff verification (2026-10-31)

- `E2E_BASE_URL=http://127.0.0.1:3021 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --grep 'committing a changed 3D sign adjustment' --workers=1 --reporter=line` → exit `0`, `1 passed`. It verifies unchanged Done sends no request; changed geometry sends one request; saved Day and Night URLs become active; Night remains generated when the prior result had a Night image even when the composition preference is off; clearing browser placement and reloading restores the saved geometry. Generation HTTP is stubbed; Gemini and cloud are not called.
- `pnpm --filter @signflow/web exec vitest run src/lib/projects/mockup-generation-client.test.ts src/lib/projects/mockup-generation-worker.test.ts src/lib/projects/mockup-generation-http.test.ts 'app/projects/[projectId]/mockups/new/mockup-generation-input.test.ts'` → exit `0`, `38 passed`.
- `node --test scripts/db/mockup-generation-placement-readback-contract.test.mjs` → exit `0`, `2 passed`.
- `pnpm --filter @signflow/web typecheck` → exit `0`.
- `pnpm db:validate` → exit `0`.
- `pnpm exec eslint ...` on the changed TS/TSX/E2E/contract files → exit `0`; after resolving two hook dependency warnings, no lint warnings remain other than the repository's existing pages-directory notice.
- `git diff --check` → exit `0`.
- A final rerun of the focused Playwright case on 2026-11-01 could not start Chromium: macOS `MachPortRendezvous` returned `Permission denied` before the test body. The earlier 2026-10-31 run of the same focused case passed `1/1`; this rerun failure is an execution-environment limitation, not an assertion failure.

## Remaining review gates

- Owner must manually run the rollout in [`owner-placement-readback-rollout-2026-10-31.md`](./owner-placement-readback-rollout-2026-10-31.md); until then, cloud readback after browser-storage loss is not verified.
- A real provider result was not requested to avoid an unapproved paid call. The current automated evidence proves the same placement is submitted once and shared by the saved Day/Night job, but does not prove the model's rasterized sign boundaries are pixel-identical. Do not mark DONE until the owner migration check and intended real-image review are recorded.
