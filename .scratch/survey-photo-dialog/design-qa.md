# Survey photo dialog — 2026-10-04

## Task contract

- OBSERVED: User-supplied `codex-clipboard-07755bcd-e7b4-4e3d-b824-7b7eda33f84c.png` shows a near-fullscreen photo dialog with a header, large letterboxed image, right inspector, assigned Sign chips, three action rows, facade direction pills and remove action.
- OUR DESIGN: Preserve that layout and control hierarchy in SignFlow's existing **daylight** palette, per the Product Owner's explicit follow-up. Do not copy the reference photo/brand image into product assets; display the actual uploaded photo instead.
- OUR DESIGN: Unsupported photo mutations remain visibly disabled rather than giving a false success. The existing Add Measurement journey may open the selected saved photo.

## Visual check

Playwright captured the dialog at 1440×900, 1280×720, 768×1024, 390×844 and 360×800 in this directory. Browser checks found no page errors or horizontal overflow. Desktop follows the two-column hierarchy; under 760 px it stacks photo and inspector with internal scrolling. `prefers-reduced-motion: reduce` was set during capture.

INFERRED difference from the reference: the screenshot uses a nighttime palette and a Taco Bell image. Both were intentionally replaced by SignFlow's daylight palette and the user's real saved photo. The local E2E fixture is a one-pixel red image, so the screenshot validates layout and asset selection, not photographic composition.

## Functional check and remaining gate

The targeted E2E opens photo 2 rather than photo 1, checks the saved asset URL, verifies unavailable controls are disabled, tests Escape/focus restoration and passes that same photo to Add Measurement. The full Survey suite, TypeScript and lint are separate execution evidence. Product Owner visual acceptance and an authenticated real-photo check remain open; do not mark this UI stage DONE until those gates close.

## Final design QA

- Source: `/var/folders/l5/164spx8n27nbbtz29bp4kf1m0000gn/T/codex-clipboard-07755bcd-e7b4-4e3d-b824-7b7eda33f84c.png`, 2048×1164 px, desktop modal open, dark palette.
- Implementation: `.scratch/survey-photo-dialog/dialog-1440x900.png`, 1384×828 px dialog element in a 1440×900 CSS viewport at device scale 1; the source's CSS viewport/pixel density is unknown, so proportions rather than exact pixels were compared. Both images were opened in one comparison input. Focused regions: header, assigned Sign group and action stack were readable in that full-view comparison. Additional implementation screenshots at 1280×720, 768×1024, 390×844 and 360×800 are adjacent files.
- Typography and copy: title, subtitle, photo heading, badge and action labels retain the reference hierarchy. Actual photo number and Sign names are data-driven. The reference's dark text rendering is intentionally inverted for the requested daylight palette.
- Layout and rhythm: approximately two-thirds image / one-third inspector on desktop; photo/inspector stack below 900 px. The first comparison found a P2 header too tall and an assigned-Sign block too short, which placed action rows too high. Header padding/size, 48 px grid gap, 166 px desktop assignment block, and remove-button flow were adjusted. The post-fix 1440×900 capture aligns the action stack and remove row with the source's normalized proportions.
- Colors and tokens: white surface, slate text, soft slate borders and subtle red removal are intentional SignFlow daylight translations. Dark letterboxing is retained around the image for photo legibility.
- Image/asset quality: production view in the in-app Browser displayed the project's actual saved storefront photo, not the reference's Taco Bell image. The E2E fixture is a red single-pixel image and tests sizing/crop only. No reference brand image was copied into the app.
- Responsive/interaction evidence: five viewport screenshot pass, horizontal overflow 0 and console errors 0; 768 px tablet changed from cramped side-by-side to stacked layout after review. Actual local photo dialog was opened from Project signs in the in-app Browser. Focus restoration, selected-photo handoff and disabled unsupported controls were tested in the 7/7 Survey E2E suite. Web TypeScript, scoped ESLint and targeted stage model tests passed.
- Remaining P3: exact icon strokes/antialiasing and reference font rasterization differ; no P0/P1/P2 visual mismatch remains after the second comparison. Product Owner visual acceptance and unsupported photo-action implementation remain separate gates.

final result: passed
