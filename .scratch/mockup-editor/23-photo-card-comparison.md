# Task 23 — Full-width photo card and comparison edge controls

- **Status:** `IN_PROGRESS`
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

- `OBSERVED`: `.stage` is full width, but the inner `.photoFrame` receives inline `fittedPhotoSize`, so the current dark card collapses to the width of a portrait photo. Controls are children of this inner frame.
- `OBSERVED`: the comparison native range spans the fitted photo, but its visual handle is clamped 22px inward and always displays two arrows; existing E2E covers Home/End but not pointer movement to both edges.
- `OUR DESIGN`: restore a full-width outer card with a centered fitted-photo inner frame; place controls in the outer card corners; retain the comparison, artwork editor, and progress mask inside the inner photo frame. Add edge-specific arrow state and pointer E2E.
