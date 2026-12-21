# Task 38 — Analyze Original behavior with generated mockups

- **Status:** `IN_REVIEW` — read-only state-machine analysis is documented; no Original behavior code was changed.
- **Owner:** Frontend engineering.
- **Source:** Product Owner numbered request on 2026-11-01.

## Requested behavior

- If an active generated 3D sign is displayed, clicking `Original` should return to the erased, sign-free clean plate.
- If there is no active generated 3D sign, clicking `Original` should return to the selected photo's pre-Cleanup original.

## Current behavior — OBSERVED

1. The `Original` button in `CleanupToolbar` submits Cleanup operation `RESTORE`.
2. `RESTORE` clears `cleanup_sessions.active_cleanup_version_id`. `cleanupSessionView()` then selects the pre-Cleanup Survey baseline; it does not select the erased clean plate.
3. The editor's saved 3D result is bound to the active `cleanPlateId`. During restore the 3D output is hidden optimistically. Once the cleanup ID becomes null, the old generated output no longer matches `generationPhotoKey` and remains hidden.
4. `Restore removed mockup` is a separate action for an archived generation and only applies while its original clean plate is still active.

Key code/data paths: `cleanup-controls.tsx` (`CleanupToolbar`), `cleanup-controls-session.tsx` (`onRestore`, `optimisticRestore`, candidate selection), `cleanup-ui-model.ts` (`cleanupSessionView`, `cleanupPresentation`), `mockup-editor.tsx` (`cleanPlateId`, `generationPhotoKey`, saved image selection), `supabase/schemas/62_cleanup_sessions.sql` (`RESTORE`), and the mockup generation placement readback contract.

## State model — OUR DESIGN, derived from the requested behavior

| Visible state | Base identity | `Original` target |
| --- | --- | --- |
| Raw photo, no active cleanup | Survey baseline | No-op; remain on raw photo |
| Erased clean plate, no active 3D output | Active cleanup version | Clear active cleanup and show Survey baseline |
| Generated DAY/NIGHT 3D output | Same active cleanup version plus generated job | Hide/rollback only the generated layer and show the same erased clean plate; keep the cleanup version active |

The transition from generated output to clean plate must not call Cleanup `RESTORE`, because that mutation destroys the active clean-plate identity. The transition from a clean plate with no 3D output may call `RESTORE`. The current implementation takes the latter transition in both cases, so it does not meet the requested conditional behavior.

## Required regression before implementation

- With only a cleanup result active, `Original` clears that cleanup and shows the original Survey photo.
- With a generated 3D result active, `Original` hides DAY/NIGHT output and shows the same cleanup version without changing its active ID.
- Re-entering the generated preview after the second transition should be governed by an explicit product decision; the current request does not say whether to retain the generated job for easy return or archive it.
- Archived mockup restore must remain unavailable when its cleanup ID no longer matches the selected photo's active clean plate.

No database or Gemini action was performed. **Next action:** Product Owner review of this state contract, then implement in a separately scoped code change.
