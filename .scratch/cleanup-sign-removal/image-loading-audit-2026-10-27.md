# Image loading and restore audit (tasks 8, 9, 11, 12, 15)

Date: 2026-10-27
Scope: local source and test audit only. No Cleanup/Gemini requests, cloud writes, or real-photo switching were performed during this audit. The Product Owner has since allowed real ABA photo switching; that permission does not authorize another paid Cleanup request. No local app server was listening on ports 3000, 3001, 3002, or 3018 during this audit.

## Summary

| Task | Audit status | Evidence-based conclusion                                                                                                                                                                                                                                                          | Remaining verification                                                                                                                                                                                                      |
| ---: | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|    8 | `IN_REVIEW`  | After remains the visible base while Before loads or fails; comparison starts at 0 with Before clipped. After readiness is set by a native image load event plus complete/naturalWidth/currentSrc checks (not by waiting on `decode()`). Real Sign 5 Before/After were both displayed and compared. | Real cold image load is still several seconds (Before 2.9–5.4s, After 3.7–7.3s); reduce cold-load latency and remeasure.                                                                                                 |
|    9 | `IN_REVIEW`  | Real GET-only Playwright A→Sign 4 Photo 19→A→reload kept Sign 5 Photo 20 active version 12 and both original/After assets. No Cleanup POST occurred. Revisit/reload used cached resources; cold resource durations varied (After 3.7/7.3s, Before 2.9/5.4s).                          | ABA persistence is proven for these existing saved photos. CORS timing hides final-storage bytes and independent decode time; measure those only if storage exposes safe timing metadata. Do not click Cleanup.               |
|   11 | `IN_REVIEW`  | Restore sets the visible image to the baseline optimistically before the RESTORE command returns. A mocked Playwright assertion requires the original URL within 300 ms and checks the restore overlay text.                                                                       | The E2E was not run in this audit; real image/network timing and persisted restore completion remain unmeasured.                                                                                                            |
|   12 | `IN_REVIEW`  | For a photo explicitly known to be new (`cleanupSessionId === null`), the button can be enabled before the session GET finishes if the project API reports image cleanup available. The mocked E2E holds that GET, checks enabled within 300 ms, then submits one mocked GENERATE. | Verify current production capability response and the current page behavior. Credentials and an enabled worker still gate actual server-side availability; model evaluation is not the gate for GENERATE/REFINE capability. |
|   15 | `IN_REVIEW`  | On initial page read, the active saved cleanup version is resolved from the project mockup projection and passed directly to the canvas. Real Sign 5 Photo 20 opened on saved version 12; after switching away/back and reloading, both Before/After sources remained correct. | The saved version is persistent and immediately selected, but cold image visibility remains 3.7–7.3s for After. Cache-hit refresh was 0ms new resource time in the same browser session; cold and other-device behavior remains. |

## Implementation evidence

### Follow-up real-photo verification (2026-10-27)

- `tests/e2e/cleanup-real-single-photo.spec.ts`, action `inspect-persistence`, passed against Sign 5 / Photo 20 and Sign 4 / Photo 19. It only performs GET reads, switches A→B→A, reloads, checks the persisted version and both images, and asserts no Cleanup POST.
- Cold image resource timings varied between runs: After 3.7s and 7.3s; Before 2.9s and 5.4s. A→B→A return/reload did not require a new transfer in the browser cache. Cross-origin timing did not expose final storage bytes or independent decode duration.
- Sign 5 version 12 visual review found the sign/light halo removed with no obvious seam or layer. The numeric report passed its boundary checks, but texture-energy comparison is `INCONCLUSIVE` (`REFERENCE_ENERGY_BELOW_FLOOR`); this single low-texture wall does not prove texture continuity across materials.
- Quality report is stored at `.scratch/cleanup-sign-removal/sign5-version12-texture-seam-quality-2026-10-27.json`.

### Follow-up local Cleanup Playwright verification (2026-10-27)

- Started an isolated Next.js dev server at `http://localhost:3105` with `NEXT_DIST_DIR=.next-cleanup-e2e-20261027`; stopped it after testing and restored the generated `next-env.d.ts` reference. No Gemini call or cloud write occurred.
- Command: `E2E_BASE_URL=http://localhost:3105 pnpm exec playwright test tests/e2e/cleanup-automatic-journey.spec.ts tests/e2e/cleanup-failure-return.spec.ts tests/e2e/cleanup-image-loading.spec.ts --workers=1`
- Result: first run `6 passed` in 14.4s; after the original-image priority tweak, the full set was rerun and `6 passed` in 15.1s, and the image-loading subset separately passed `4/4` in 5.2s. The automatic journey injects two consecutive HTTP 503 status reads after a single mocked GENERATE; the progress overlay remains visible, transient status-error copy stays hidden, polling recovers, and no duplicate command is submitted. The same suite covers mocked A→B→A persistence, return after background completion, normal generated-result presentation, one REFINE against the latest output, job-failure recovery, and Before/After loading behavior.
- Scope: browser-level UI and API route fixtures only. This does not replace the existing real Sign 5 read-only ABA evidence or prove provider/database behavior during a live generation.

### Cold-load path review (read-only)

- `cleanup-session-contract.ts` builds saved Cleanup URLs with `?download=1`, but `cleanup-ui-model.ts` strips that parameter for display. Both Before and After therefore use the authorized project asset endpoint's signed-URL redirect path; preserving `download=1` would instead make the server download, range-read, hash-check, buffer, and return the full image. That alternate path is not a justified speed optimization.
- The page gives After high priority and initially requests Before at low priority. This turn changes Before to high priority as soon as the comparison slider moves above 0; Playwright verifies that the attribute changes and After remains visible while Before is blocked. This proves priority signaling, not a real-world time reduction. Prewarming non-selected After images still relies on normal browser cache and does not hold decoded bitmaps.
- Decision: keep current tenant checks and signed-URL image route; do not switch display to server-buffered `download=1`. The dynamic Before priority improvement is implemented and fixture-tested, but real cold-load benefit is unmeasured. Next, measure same-photo cold reads with browser cache disabled, separating same-origin redirect, Storage response, transfer, `img.load`, and `img.decode`; compare the same session before/after the priority change.

### Tasks 8 and 15: initial Before/After presentation

- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:285-292` resolves the active cleanup background from the selected photo's `cleanupSessionId`, `activeCleanupVersionId`, and saved cleanup records.
- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:468-475` passes the original photo plus the already-resolved saved After URL and the known-state flags into `CleanupPhotoCanvas`.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:181-194` selects the persisted active asset unless Restore is pending; `:258-266` keeps the image layer hidden behind a loading state until the decision is known and the candidate URL has loaded.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:847-909` renders the two-image comparison when there is an active After and keeps the loading message outside the image until After is ready.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.tsx:419-449` checks the reused `<img>` after its native `load` event and requires `complete`, positive `naturalWidth`, and the expected `currentSrc`; it deliberately does not gate visibility on `decode()`. `:461-473` gives After high fetch priority and async decoding.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx:74-90` asserts the initial comparison position is 0, the Before remains in the tree but is clipped, one image preload exists, and After is high priority.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.test.tsx:40-74` asserts SSR includes both the persisted After and original URL while preserving the slider at 0. This proves markup selection, not a browser paint or storage round trip.
- `tests/e2e/cleanup-image-loading.spec.ts:270-303` asserts After stays visible while Before is deliberately blocked, no global loading status covers it, and both sides remain visible as the slider moves.
- `tests/e2e/cleanup-image-loading.spec.ts:305-348` holds After while confirming Before is preloaded but hidden; the original is not revealed until After finishes.
- `tests/e2e/cleanup-image-loading.spec.ts:350-372` aborts Before and asserts After pixels remain rendered, avoiding a black comparison surface.

### Tasks 9 and 15: warming saved assets and ABA behavior

- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:36-50` starts one low-priority browser `Image` preload per saved asset URL, decodes on load, and removes failed URLs from the warm set.
- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:293-306` warms saved results for all non-selected project photos whenever the selected photo/workspace changes.
- `tests/e2e/cleanup-image-loading.spec.ts:374-423` provides two saved-photo fixtures, waits for the other After to be requested before switching, asserts a switch under 250 ms with the decoded image complete, then checks A→B→A→B retains the expected cleaned hash. These API and images are Playwright route fixtures; this test never contacts Gemini or Supabase.
- `tests/e2e/cleanup-automatic-journey.spec.ts:405-433` separately asserts on reload and A→B→A that photo A uses its saved After hash and slider starts at 0 while its cleanup session read is deliberately held. This is an in-memory local route fixture.
- URL warming is opportunistic: the set records an asset before decoding; failure removes it. There is no shared decoded-bitmap store, eviction policy, or explicit preload completion state. Browser cache/decode reuse supplies the speedup, so the fixture's `<250ms` bound cannot predict a cold request or a different browser/device.

### Task 11: restore interaction

- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:187-189` switches the displayed active asset to the baseline as soon as `optimisticRestore` is true.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:730-745` sets that optimistic state and the restore progress state before awaiting the command; `:790-793` rolls the image back to the saved active version on command failure.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:929-952` has a direct restore handler, including restore-before-session-read for known saved outputs.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-status-polling.ts:15-18` selects `Restoring the original photo…` for RESTORE.
- `tests/e2e/cleanup-automatic-journey.spec.ts:490-508` holds the session read, clicks Original, requires the original image URL within 300 ms and checks the restore-specific overlay before releasing the read. The same test uses mocked routes and a local image fixture; it does not verify the remote DB/storage write duration.

### Task 12: Cleanup readiness

- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:472-475` allows pre-session start only for a photo whose session id is explicitly `null` and only when the workspace capability is `available`.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx:219-234` incorporates that pre-session capability into both button availability and write permission; `:712-726` applies the same guard before sending a command.
- `apps/web/src/lib/projects/server-project-dependencies.ts:211-219` derives the capability from `GEMINI_API_KEY` and `CLEANUP_WORKER_ENABLED`; missing key or disabled worker correctly keeps a real operation unavailable.
- `apps/web/src/lib/projects/cleanup-session-http.ts:285-301` explicitly exempts direct full-image `GENERATE` and `REFINE` from the legacy DETECT model-evaluation gate.
- `tests/e2e/cleanup-automatic-journey.spec.ts:352-362` holds the first session GET, expects Cleanup enabled within 300 ms, clicks it once, and confirms a single mocked GENERATE command. It proves the no-wait path only when the mock project response says `imageCleanup.available: true`.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx:214-230` asserts the button stays disabled when capability/approval is absent. Therefore “always enabled” is not the implemented contract: fresh-photo readiness is immediate conditional on server capability and active write approval.

## Storage and authorization boundary

- `apps/web/src/lib/projects/project-asset-read.ts:33-75` requires a verified actor, active membership, and project asset ownership before returning an asset. It uses `project_asset_readable` first and falls back to the authorized project workspace projection.
- The direct `?download=1` branch at `apps/web/src/lib/projects/project-asset-read.ts:77-105` returns bytes with `private, max-age=300`; the non-download branch at `:107-117` returns a signed URL with the same five-minute private cache header and a ten-minute signature.
- `apps/web/src/lib/projects/cleanup-session-contract.ts:358` constructs cleanup asset URLs with `?download=1`, while `cleanup-ui-model.ts` strips that query on rendering a project asset URL. Thus the visible comparison path uses the signed-URL branch unless the caller explicitly retains the download query. This deserves a focused trace/timing check; it is not evidence that authorization should be removed.
- This audit found no basis to remove project/membership checks. Safe optimization should preserve tenant checks and measure whether `project_asset_readable` is fast; the fallback full workspace read occurs only when that check returns false or errors.

## Verification performed

- Command: `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-controls-session.test.tsx' 'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' 'app/projects/[projectId]/mockups/new/cleanup-ui-model.test.ts'`
- Result: exit 0; 3 files passed, 33 tests passed, 315 ms.
- E2E source reviewed but not run in this audit: `tests/e2e/cleanup-image-loading.spec.ts` and `tests/e2e/cleanup-automatic-journey.spec.ts`. No server was listening on ports 3000, 3001, 3002, or 3018, and this read-only audit avoided starting one that would write build/cache artifacts outside this report.
- No real photo or provider request was issued. The user's ABA authorization permits switching existing photos; do not issue another paid Cleanup while collecting these measurements.

## Next validation action

Run the existing saved-image E2E tests against the current branch/server, then—using only already-saved images and no Cleanup command—capture Project 11 / Sign 5 / Photo 20 and any additional photos the Product Owner authorizes for ABA. Record request timing, response status/cache headers, bytes, `img.decode()` completion, image URL/hash, visible pixels, and session active version before and after A→B→A. Keep the original hash as Before and newest persisted hash as After. Update task rows 8, 9, 11, 12, and 15 in the canonical task ledger after that evidence is collected.
