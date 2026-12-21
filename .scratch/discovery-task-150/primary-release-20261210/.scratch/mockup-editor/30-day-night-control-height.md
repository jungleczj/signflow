# Task 30 — Align Day/Night and Group control heights

**Status:** `DONE` — responsive browser measurements pass.

## Contract

The Day/Night preview switch and Group control share the same rendered height at desktop and phone widths.

## Evidence and implementation

- **OBSERVED:** Before the change, Playwright measured Day/Night at 30px and Group at 37px on the desktop editor.
- **OUR DESIGN:** Set the desktop switch to 37px and the phone switch to the responsive Group height of 32px. Adjust the switch buttons to fit inside each control height.
- **PASS:** The focused Playwright check compares both elements' `getBoundingClientRect().height` at 1280×720 and 390×844; both viewports pass.

## Verification

- `pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --grep 'matches the Day/Night switch height' --workers=1 --reporter=line` → exit `0`, 1 passed.
- `git diff --cached --check` → exit `0` before local commit.
