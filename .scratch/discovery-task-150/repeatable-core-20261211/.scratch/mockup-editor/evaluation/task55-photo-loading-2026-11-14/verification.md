# #55 photo read-path evidence — 2026-11-14

User scope: all photo thumbnails and the selected photo's large image. Preserve saved 3D results, project authorization, version matching and all unrelated UI. No cloud writes or model calls.

## Contract and implementation

- OBSERVED: existing photo strip used lazy/low thumbnails through individually authorized proxy requests. Saved 3D display waited for the generation GET. Historical real samples remain 6.35s cold; workspace 2–2.8s includes 0.86–1.09s signing. These are not current measurements.
- OUR DESIGN: return 128×96 signed thumbnail renditions in the authorized workspace response, eager native images, one thumbnail proxy fallback. Native images avoid Next Image's `img.src = img.src` ref callback on changing error handlers; the failing test observed duplicate proxy requests before this change.
- OUR DESIGN: display only the workspace's matching current job/photo/Cleanup image while details load. Temporary details failures preserve that authorized image. Successful empty reads and 4xx remove this provisional preview. Job metadata restores editing parameters independently.
- OUR DESIGN: reuse a rendition only after job ID, Cleanup and content hash match. Signature refresh clears caches/epoch while retaining the saved job so the version-checked response can replace its URL. No acceptance, QA, billing or mutation guard is relaxed.
- OBSERVED: the SQL source (`89_mockup_generation_without_cleanup.sql`) joins the current pointer to a succeeded job and current source. The read-only agent found no new P0/P1 after its two display-failure findings were fixed and tested.

## Current diff checks

| Command | Exit / result | Evidence |
| --- | --- | --- |
| `pnpm --dir apps/web exec vitest run src/lib/projects/mockup-photo-loading-task55.test.ts --silent` before implementation | 1; 3 expected failures | tool output; missing renditions and unsanitized thumbnail map |
| `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-photo-loading-task55.spec.ts --workers=1 --grep 1440` before implementation | 1; all-thumbnail check failed | tool output |
| `pnpm --dir apps/web exec vitest run mockup-photo-loading-task55 mockup-http mockup-read-model project-asset-read project-asset-url mockup-editor.test mockup-generation-preview-cache mockup-text --silent` | 0; 186 tests / 14 files | `unit.log.gz` |
| `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-photo-loading-task55.spec.ts tests/e2e/cleanup-image-loading.spec.ts --workers=1 --grep 'pending at\|different Cleanup version\|expired thumbnail\|Composition details temporarily\|expired saved 3D\|expired signed\|decod\|prewarm\|shows newly\|saved After'` | 0; 15 tests | `browser.log.gz` |
| `pnpm --filter @signflow/web typecheck` | 0 | tool output |
| `pnpm --filter @signflow/web lint` | 0 | tool output |

OBSERVED in isolated Playwright: 24 thumbnails load without scrolling; unselected large photos are not downloaded on open; saved 3D loads while generation details are held; the same rendition remains after matching details arrive; 403 thumbnail fallback occurs once; 500 details do not revert 3D; expired saved 3D refresh restores a new signed URL. Five viewport PNG/JSON artifacts cover 1440×900, 1280×720, 768×1024, 390×844, 360×800; no horizontal overflow or unexpected console errors in those cases, keyboard activation/focus and Reduced Motion checked. Fixture timings explicitly identify routed fixtures and do not prove real Storage performance. Visual design follows the existing strip/card language; no new visible UI is introduced.

## Remaining limits and failures

- Owner Codex / Product Owner: real account <=1s remains unverified. CUA reports local browser unavailable; no alternate browser-session extraction was attempted. Next check: at least three authorized cold reads with workspace Server-Timing, image transfers/decode and completion of all thumbnails plus the correct selected large image.
- Owner Codex: signing still awaits all photo display, saved DAY/NIGHT and thumbnail URLs (up to about 4N requests). Next optimization candidate: sign only the selected large assets plus all thumbnails; measure before asserting improvement. Default saved NIGHT may briefly show DAY until the job restores its preference; this fixture uses DAY and does not close that case.
- Owner Codex: an expanded browser run produced 42 passes / 4 failures (`expanded-regression.log.gz`): Composition expansion/sign-type persistence, replacement upload, Night View during 3D adjustment, archived restore. These remain open, are not counted as passes and are not established as pre-existing by this run. Next action: compare the specific failing journeys against the pre-#55 snapshot before attributing a regression.
- Owner Tech Lead / Codex: the additional `server-project-dependencies.cleanup.test.ts` suite cannot start because the unchanged import chain cannot resolve `server-only`. Its combined run had 81 passing tests and one suite-load failure. No test or dependency was deleted/relaxed. Next action: repair that suite's server-only test environment separately.

## Local checkpoint boundary

The runtime files already contain extensive unrelated uncommitted work. `integration.patch.gz` is only the exact #55 delta, with before/after SHA256 in `integration.json`; replay against matching snapshots was checked byte-for-byte. New helper and tests are tracked normally. This checkpoint does not pretend to be an independently buildable clean HEAD. Apply only to matching before hashes; never apply over the current already-updated workspace. The <=1s outcome is not DONE.
