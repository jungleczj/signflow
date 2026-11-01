# Task 23 — Full-width photo card and comparison edge controls

- **Status:** `IN_REVIEW`
- **Owner:** Frontend engineering
- **Source:** Product Owner numbered request on 2026-10-30.
- **Reference:** `.scratch/mockup-editor/new-mockup-1440x900.png` is the previous photo-card visual evidence (`OBSERVED`).

## User action and acceptance

1. The photo area uses the previous card-base layout. The outer card spans the same content width as the Composition/Night View cards below it; the fitted photograph remains centered inside it, and the space outside the photograph is black.
2. Photo actions and notes are arranged at the four corners of the outer card rather than sitting on the photograph. The progress mask remains bounded to the actual image.
3. The Before/After comparison remains bounded to the fitted photograph. At either image edge the circular handle is centered exactly on the image boundary, so only its inward half circle, white diameter line and one directional arrow remain visible; pointer and keyboard can still reach 0% or 100%.
4. Verify desktop and mobile layout, slider pointer and keyboard interaction, no horizontal overflow, and no accidental Cleanup/Gemini request during UI tests.
5. The fitted photograph has square corners against the black card; no rounded clipping at its four image corners (Product Owner clarification on 2026-10-30).
6. The black card has the same rendered height as the original photograph; corner actions are overlaid within that height, without adding a toolbar row (Product Owner clarification on 2026-10-30).
7. Cleanup and Original use the same black background and white text as the other corner controls (Product Owner screenshot clarification on 2026-10-30).
8. Before and After labels move outside the fitted photograph into the black left and right gutters (Product Owner screenshot clarification on 2026-10-30).

## Current evidence and next step

- `OBSERVED`: the outer photo card now spans the same content width as Composition and Night View; the fitted image stays centered with a black surround, square corners, and matching card/image height.
- `OBSERVED`: the Before/After labels remain outside the photo; their mobile styles contract into the black gutters. The comparison line and half-circle handle reach both exact image edges, and the directional arrow changes at the selected edge.
- `LOCALLY VERIFIED`: `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-photo-card-task23.spec.ts --workers=1 --reporter=line` → exit `0`, 1 test passed across 1440×900, 1280×720, 768×1024, 390×844 and 360×800. Checks card alignment/height, black pixels outside the image, square clipping, external labels, no horizontal overflow, pointer and keyboard movement to 0/50/100, and zero write requests. Chromium required the approved local elevated test run because macOS blocks its MachPort rendezvous in the default sandbox.
- `LOCALLY VERIFIED`: `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' --reporter=dot` → exit `0`, 2 files and 20 tests passed. `git diff --check` passed.
- `IN_REVIEW`: Product Owner visual acceptance on the current app remains open; the automated fixture does not claim acceptance of every real photo or account-specific layout.
- `OUR DESIGN`: no Cleanup/Gemini call, data write, or backend behavior is used by this layout change.
