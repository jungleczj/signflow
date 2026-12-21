# Task 19 — Append Composition controls to all Project Mockups pages

- **Owner:** Frontend engineering
- **Status:** `IN_REVIEW`
- **Scope:** Convert the supplied Stitch HTML content beginning at `COMPOSITION` to React and append it beneath the existing canvas on every Project Mockups page, including `/projects/:projectId/mockups/new?signId=:signId`. Keep the SignFlow shell, saved Cleanup image, Before/After control, and existing links intact. This is a frontend-only change.
- **Reference:** `/Users/chenzhijiang/Downloads/stitch_ui_interface_replication (6).zip` (`code.html`, `screen.png`).

## Evidence and contract

- **OBSERVED — reference:** The HTML after the canvas contains Composition / Artwork, fabrication controls, Text Lines, a separate Night View card, and a centered Generate Mockup action. The supplied HTML uses sample company/artwork data, CDN styling and DOM-only mock interactions; none are product data or implementation dependencies.
- **OBSERVED — current app:** Project Mockups are available from the shared `?stage=mockups` page and the Cleanup editor route `/mockups/new?signId=...`. The Cleanup editor already reads the saved Cleanup image and preserves the original/compare control. The shared project-asset API supports persisted Artwork uploads.
- **INFERRED — available product contract:** Artwork supports PNG, JPEG and SVG through the existing upload API. The provided reference's other fabrication controls have no persisted contract in the Cleanup editor; do not fabricate server behavior or route the reference CTA through the existing CREATE_CONCEPT/render flow.
- **OUR DESIGN:** Reuse the reference HTML structure and its visual styling, with project data in place of sample Xfinity content. Mount Composition, separate Night View, and the bottom action area on both Project Mockups surfaces. `Upload Artwork` is enabled and uploads PNG/JPEG/SVG using the existing asset API. Keep non-persisted controls visibly unavailable. Do not add database, backend, Gemini, or mockup-generation behavior.

## Acceptance

1. Both the shared Project Mockups page and the Cleanup editor page show the converted appended sections.
2. Saved Cleanup output remains the canvas background and existing original/compare interaction remains available.
3. Composition handles empty and persisted Artwork without sample content; Upload Artwork accepts PNG, JPEG and SVG and refreshes the saved Artwork projection.
4. Night View is a separate card. The appended Generate Mockup CTA does not invoke the existing mockup generation/render workflow.
5. At 360×800, 390×844, 768×1024, 1280×720, and 1440×900: no horizontal overflow; no browser/console errors; focus is visible and Reduced Motion is respected.
6. Complete a diff review and record current-diff tests. Human visual acceptance is required before marking the UI task `DONE`.

## Current implementation evidence (2026-10-29)

- **OBSERVED:** React sections are mounted after both the shared Mockups grid and the Cleanup editor canvas. The Cleanup editor's Upload Artwork calls the existing project asset API and refreshes the saved project projection. No Gemini or cloud write is used in the local E2E fixture.
- **OBSERVED:** Local typecheck and shared-stage fixture tests passed before the current scope correction. The Cleanup route's recent five-viewport test has a known failure in its frame-ratio assertion / unauthenticated asset console errors and must be rerun and resolved before visual QA is considered clean.
- **NEXT:** Complete current-diff verification, then Product Owner visual acceptance on the actual Project 11 Mockups page. Keep `IN_REVIEW` until that review.
