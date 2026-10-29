# Cleanup #15 — fast photo switching with saved results

**Owner:** Tech Lead / Cleanup implementer
**Status:** `IN_REVIEW`
**Opened:** 2026-10-27

## User-visible outcome

When switching among photos in one project, a photo with a saved Cleanup version should show that saved after image promptly. The app must read the existing stored result; it must not submit another Gemini job. The original remains the comparison before image and the comparison control remains available.

## Current evidence

- **OBSERVED (current diff):** The initial Mockup workspace includes each photo's `activeCleanupVersionId` and its saved asset URL, so the client need not wait for a Cleanup session request to learn which after image to display.
- **OBSERVED (current diff):** `CleanupPhotoCanvas` remounts on photo identity changes and clears its loaded-image marker. A saved after image therefore gates removal of `Loading latest image…` on a new `onLoad` event.
- **OBSERVED (current diff):** The image URL passes through the project asset authorization route, which checks membership/readability, signs a Storage URL, redirects, and then downloads the image. Unselected saved after images are not warmed in advance.
- **INFERRED:** The combination of a cold image request and reset loaded marker explains why switching can leave the loading state visible even though the saved version ID was already present in the workspace. No current timing trace separates authorization, redirect, Storage transfer, and decode duration.

## Scope and ownership

- Keep the existing membership and asset authorization path; do not expose public Storage URLs.
- Warm only already-saved Cleanup images in the currently open project; no model or database writes.
- Add a user-flow regression test for saved-after photo switching and A→B→A.
- Record cold and warm request/decode timings separately. A warmed switch should reveal the saved after image within 250 ms; cold timings must be measured and reported, not inferred from mocks.

## Acceptance

1. A photo with a saved active Cleanup version renders that version as After; no Gemini request or Cleanup command occurs during photo switching or reload.
2. Switching A→B→A keeps each photo's own original Before and latest saved After; no black frame and no stale photo result.
3. When the saved After asset has been warmed, the loading status is removed within 250 ms of selection and the image is decoded before display.
4. The comparison slider remains interactive and anchored to the original photo versus the latest saved version.
5. Authorization and tenant checks on the image route remain in force.

## Verification and next action

- **OBSERVED:** The focused browser test previously timed out waiting for a post-selection request because the prefetch request occurred during initial page setup; after moving the listener before navigation, the test observed the prefetch before selection.
- **LOCALLY VERIFIED:** `E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --workers=1 --reporter=line` passed `4/4`. The two-photo regression measured the warmed selection transition under 250 ms and confirmed A→B→A image identity. Image responses are mocked.
- **LOCALLY VERIFIED:** Cleanup UI model and canvas tests passed `33/33` after decode gating.
- **REAL VERIFIED (2026-10-27, read-only):** Authenticated Project 11 inspect switched Sign 38/Photo 19 → Sign 39/Photo 20 → back, then reloaded. It passed `1/1`, preserved the saved active version, and sent no Cleanup POST. Cold After loaded in `5,372 ms`, Before in `4,002 ms`, while both loaded from browser cache in `0 ms` after reload. The second photo has no saved Cleanup version, so this run does not prove prewarming another saved After.
- **IN REVIEW:** Cold page display still takes roughly 4–5 seconds. Owner: Tech Lead. Next action: repeat the authenticated read-only timing with a second photo that already has a saved Cleanup version and verify its warmed switch; do not submit Cleanup/Gemini.

## Decision log

- 2026-10-27: Keep asset access through the existing authorized `/api/projects/{projectId}/assets/{hash}` route. Preloading changes when the image is fetched; it does not change access policy, persistence, or Gemini execution. Warm saved versions across the open project because the photo picker can switch between signs.
