# Task 21 — Mockup dropdowns, switches, and color pickers

- **Status:** `IN_REVIEW`
- **Owner:** Frontend engineering
- **Scope:** Frontend-only interaction improvements on both the shared Project Mockups page and `/mockups/new?signId=...`.

## User requirements

1. All dropdown menus use one visual and interaction style, matching the existing Channel Letters dropdown.
2. Every switch can be turned on and off with visible state feedback.
3. Clicking each color swatch opens a selectable color palette.

## Acceptance evidence

- Exercise Sign type, Lighting, Mount, and Material menus; selected values update, Escape/outside click dismisses, and only one picker is open at a time.
- Toggle Face, Return, LED, and Night View both on and off, and verify the visual/accessible state changes.
- Select colors for Face, Return, and LED and verify the selected values update on both Mockups surfaces.
- Switch among project photo thumbnails and verify the active Composition settings and logo selection are not reset. Reload on the same browser and verify they remain.
- Run targeted Playwright and web typecheck on the current diff. Keep this task `IN_REVIEW` until runtime verification is clean.

## Implementation notes

- Dropdowns share `MockupOptionPicker` and a single CSS module style, including keyboard focus restoration and selected-option navigation.
- Fabrication switches use the native button `switch` pattern and reflect state via `aria-checked` and the thumb position.
- All selections currently save automatically to browser `localStorage`, keyed by project, so switching photo thumbnails does not remount/reset the active Composition. This supports same-browser switching/reload but is not server-side concept persistence or cross-device sync.
- Upload Artwork replaces the active displayed artwork selection; Add another appends. Uploaded immutable versions remain in project asset history.
- The 2D artwork is editable only on the cleaned After image. Drag its body to move it, drag the lower-right handle to resize it, or focus it and use arrow keys / plus / minus. Layout is saved in this browser per project, photo, and artwork; the Before image never receives an artwork layer. This is an editable preview, not a server-saved 3D render.
- The comparison slider's hit area and handle remain inside the photo width. The resize square is visible while the artwork has focus and hides when focus leaves it.
- Example Return color is black (`#000000`); user's purple face/LED reference is documented in Task 22 and must use the chosen exact color value when that workflow is implemented.

## Current diff verification — 2026-10-30

- `OBSERVED`: `pnpm --filter @signflow/web typecheck` exited 0.
- `OBSERVED`: targeted `cleanup-controls.test.tsx` and `mockup-editor.test.tsx` passed 16/16.
- `OBSERVED`: Playwright fixture `keeps the active composition state while switching photo thumbnails` passed 1/1 after exercising artwork move, resize, Before/After pixels, slider edge bounds, resize-square blur, A→B→A, reload, sign type, and Night View state. It did not call Cleanup or Gemini.
- `INFERRED`: same-browser placement persistence follows from the tested localStorage path; cross-device/server persistence and real Project 11 visual acceptance remain open.
