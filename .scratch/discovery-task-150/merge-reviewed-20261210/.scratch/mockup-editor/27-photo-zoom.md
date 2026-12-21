# Task 27 — Enlarge the current mockup photo

- **Status:** `IN_REVIEW`
- **Owner:** Frontend engineering
- **Source:** Product Owner numbered request on 2026-10-31: “图片点击可以放大看细节”.
- **Scope:** The current selected photo only. Provide an enlarged view of the current saved photo/result, keep the active Day/Night mode and original-vs-latest Before/After comparison semantics, and support mouse, keyboard, Escape, accessible close, and focus return. Clicking the actual comparison image opens the detail view. A centered `Click to zoom` affordance appears on image hover or keyboard focus; there is no separate top-corner zoom button. The existing full-width comparison slider remains unchanged.
- **OUR DESIGN:** The enlarged view is a read-only modal. It reads existing asset URLs and does not submit Cleanup, Gemini, generation, or persistence requests. Keep the centered affordance and modal within the existing photo card.
- **Evidence basis:** Apply `docs/FRONTEND.md`, `docs/QUALITY_SCORE.md`, and the Vuely-first shared-shell evidence in `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`. The image is existing project data; the zoom dialog is an `OUR DESIGN` detail view, not a new workflow surface.

## Acceptance contract

1. Clicking the displayed photo opens an enlarged, viewport-bounded image view; the view remains legible at 1440×900, 1280×720, 768×1024, 390×844, and 360×800 without horizontal overflow. The centered `Click to zoom` affordance appears on hover/focus, and no separate top-corner zoom button is shown.
2. When a saved cleanup/mockup result exists, the enlarged view presents that current After image and the original Before image with an accessible movable comparison control. It identifies the active Day/Night mode and uses the same selected output as the main photo.
3. When there is no saved After image, enlargement shows the current photo without implying that a result was generated.
4. Keyboard users can focus the centered affordance, open the view, move the comparison control, close with Escape or an accessible close button, and return focus to the centered affordance.
5. The view causes no non-GET requests, Cleanup/Gemini requests, or image generation writes; it produces no console errors.

## Evidence and status

- `OBSERVED`: The current image stage renders the After and Before layers in `CleanupComparison`; its full-width range input overlays the fitted image, while Cleanup, Day/Night, Group and placement controls occupy the stage corners.
- `INFERRED`: A zoom affordance must avoid intercepting the range input and existing artwork placement controls. The comparison in the modal must start from the current After result and reveal the original as the slider moves.
- `OBSERVED — implementation`: clicking the fitted photo image opens the detail view; a centered text button displays `Click to zoom` on hover or focus and provides the keyboard opener. The modal reads the original asset URLs, labels the current Day/Night output, overlays the original photo with a separate Before/After range control, and returns focus to the centered trigger on close. Slider drag remains unchanged and does not open the modal.
- `LOCALLY VERIFIED` (2026-11-02): `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-image-zoom-task27.spec.ts --workers=1 --reporter=line --output=/private/tmp/task27-zoom-final-clean/` → exit `0`, `1 passed` across 1440×900, 1280×720, 768×1024, 390×844, and 360×800. It checks a real image click at an unobstructed image point, the centered hover button, keyboard trigger, Escape and close button, focus return, comparison keyboard movement, unchanged main-slider drag behavior, Day/Night source/labels, bounded dialog/no horizontal overflow, reduced-motion preference, zero console/page errors, and zero writes against mocked API/images. After viewport changes, the centering check waits for the ResizeObserver-driven layout to settle.
- `LOCALLY VERIFIED`: targeted Vitest run for `mockup-editor.test.tsx`, `cleanup-controls.test.tsx`, and `cleanup-controls-session.test.tsx` → exit `0`, 3 files and 24 tests passed. `pnpm --dir apps/web exec tsc --noEmit` → exit `0`. Targeted ESLint → exit `0` (only the repository's existing Pages-directory informational warning). `git diff --check` on Task 27 files → exit `0`.
- **Stage:** `IN_REVIEW`; Product Owner visual acceptance remains a separate gate. No paid model request or cloud write was made.
