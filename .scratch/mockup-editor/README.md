# Mockup editor HTML-to-React handoff — 2026-10-09

Status: `IN_REVIEW` (Product Owner visual acceptance pending).

## 2026-10-27 Task 16 — Stitch Create Mockup page

See [task contract 16](./16-stitch-create-mockup-page.md). The supplied Stitch screenshot is used as a structural reference only. The Product Owner clarified that the replica must remain unlinked and must not replace the existing Cleanup route. `/projects/:projectId/mockups/new` continues to render Cleanup; a separate Stitch page route has not yet been implemented. Visual and five-viewport acceptance remain open.

## Task contract and evidence

- `OBSERVED — user-supplied reference`: `stitch_ui_interface_replication (5).zip` contains `code.html` and `screen.png`. Its visible content is a full-page light editor with a project shell, selected Sign/Mockup label, centered portrait photo, floating Cleanup/Group controls, grid/unit controls and bottom photo selector. This is evidence of the requested layout, not permission to reuse its Vuely mark, Taco Bell imagery, sample customers or simulated AI result.
- `OBSERVED — repository`: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md` requires the shared SignFlow application shell and current Project/Sign continuity; `docs/templates/mockup-pipeline-spec.md` requires real photo/calibration evidence and no fake cleanup success.
- `OUR DESIGN — implementation boundary`: `/projects/:projectId/mockups/new?signId=:signId` uses the current Sign's persisted photo projection and the Project Details `pin_label`, `color`, `pin_shape`, and `border`. The photo fits the available stage using its actual image aspect ratio; if stored dimensions differ, decoded image dimensions take precedence. Local photo/unit selection works. Cleanup now reproduces the reference prompt, 500-character counter and Clean action, but Clean explicitly asks for a removal area because the existing cleanup command requires a mask/rectangle. Group likewise explains its unavailable operation. Neither pretends to save or starts paid AI. No database migration or cloud write was made for this UI navigation task.

## Acceptance checks on current diff

- `E2E_BASE_URL=http://127.0.0.1:3020 ./node_modules/.bin/playwright test tests/e2e/project-detail-replication.spec.ts --grep 'Sign Mockups stage menu|New Mockup uses|New Mockup routes|Create mockup opens|Mockup editor renders' --workers=1` → exit `0`, `5 passed`. Covers three entry surfaces, two different Signs, five viewport sizes, image loading, no horizontal overflow, keyboard open/Escape, no console errors, no fabricated cleanup success.
- The top-stage menu was also repeated three times with real pointer clicks → exit `0`, `3 passed`. `INFERRED`: Playwright's auto-scroll locator click occasionally moved this hover menu beneath the sticky header; clicking the already-visible menu item's measured screen coordinates removed that test race. This does not alter product navigation.
- `./node_modules/.bin/vitest run apps/web/app/application-shell.test.ts 'apps/web/app/projects/[projectId]/project-overview-model.test.ts'` → exit `0`, `37 passed`.
- `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` → exit `0`.
- `./node_modules/.bin/eslint ...changed TSX and E2E files...` → exit `0` (existing Next pages-directory warning only).
- `cd apps/web && ./node_modules/.bin/next build` → exit `0`; route `/projects/[projectId]/mockups/new` included.
- `git diff --check` → exit `0` before this record.
- After reading Project Details pin metadata: TypeScript check, ESLint, five targeted E2E cases, production build, and `git diff --check` were rerun on the current diff and all exited `0`.
- `2026-10-10 current diff`: `./node_modules/.bin/playwright test tests/e2e/project-detail-replication.spec.ts --grep 'Sign Mockups stage menu|New Mockup uses|New Mockup routes|Create mockup opens|Mockup editor renders' --workers=1` → exit `0`, `5 passed`. The editor test verifies five viewports, actual Sign icon shape/color/border in heading and thumbnail, the image's 3:2 ratio at desktop/mobile, keyboard Cleanup interaction and no fabricated success. `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` → exit `0`; targeted ESLint → exit `0` (existing pages-directory warning); `cd apps/web && ./node_modules/.bin/next build` → exit `0`. Initial test runs failed because the local server was stopped, then exposed and helped fix a null-photo render and popover layering defect; the final run is the evidence of current behavior.

The separate post-migration Project-open error was reported by the Product Owner as no longer reproducible. No cloud database or project-read-path change was made as part of this Mockup UI work.

Screenshots: `new-mockup-1440x900.png`, `new-mockup-1280x720.png`, `new-mockup-768x1024.png`, `new-mockup-390x844.png`, `new-mockup-360x800.png`, and `cleanup-360x800.png` in this directory.

## Open acceptance item

Owner: Product Owner. Compare the six screenshots with the uploaded reference and approve the intentional differences (SignFlow shell/branding, real project photo, no simulated cleanup). Until accepted, UI remains `IN_REVIEW`; functional cleanup processing remains blocked on a real removal-area selection and image-service/safety gates. Next action: review the screenshots, then scope the mask interaction and command separately.

## 2026-10-10 Core measurement and navigation follow-up

- `OBSERVED — user report`: a Survey photo has a saved Core measurement, but the Mockup editor still shows `VISUAL_ONLY`; the portrait-photo bottom controls exceed the photo boundary, and project-flow pages need a route back to their parent. The user confirmed the lower-left label is fixed `1ft grid` when a valid current Core exists, independent of the selected display unit. The user explicitly requested **not** to run Playwright in this follow-up.
- `OBSERVED — repository`: Survey readiness accepted current Core Width/Height events with `CALIBRATION_REVIEW_REQUIRED`, while the Mockup editor selected only `FIELD_CALIBRATED`. Survey events in `57_survey_photo_state.sql` deliberately remain pending independent verification. This is the discrepancy; it does not authorize making a pending reference eligible for precise quotation.
- `OUR DESIGN — implementation`: one current-photo Core selector now drives Survey readiness and the Mockup badge. It requires current Sign/photo association, Width or Height, Core flag, positive real length and positive pixel scale, and either review-pending or field-calibrated accuracy. The editor displays fixed `1ft grid` for that reference; otherwise it remains `VISUAL_ONLY · No scale`. A pending reference still carries the calibration-review tooltip and must remain excluded from downstream field-calibrated/firm-quote gates. Project Details, photo editor and Mockup received parent navigation affordances. The portrait-photo bottom badge and unit selector share a 30px height and wrap within narrow photo frames.
- `OBSERVED — current-diff checks`: `./node_modules/.bin/vitest run apps/web` exited 0 (`94` files passed; `509` tests passed, `2` cloud tests skipped). `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json`, targeted ESLint, `cd apps/web && ./node_modules/.bin/next build`, and `git diff --check` exited 0. The tests cover the parsed Survey projection through the shared Core selector, current Core Height, stale photo, non-Core, blocked, zero real size, zero pixel scale, and the fixed badge text. A static CSS contract test covers bounded bottom controls, but not rendered viewport geometry.
- `NOT VERIFIED`: current-diff five-viewport visual/keyboard/console and logged-in persisted-data E2E were not run per user request; real production project data were not read or changed. This is still `IN_REVIEW`, not visual or product acceptance. Owner: Product Owner for visual acceptance and authorization of an interactive local run; engineering for any regression found then. Next action: inspect the real project once interactive testing is authorized, including the exact current photo version and badge after refresh.
