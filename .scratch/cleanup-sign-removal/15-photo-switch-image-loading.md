# Cleanup #15 — fast photo switching with saved results

**Owner:** Tech Lead / Cleanup implementer
**Status:** `IN_REVIEW`
**Opened:** 2026-10-27

## User-visible outcome

When switching among photos in one project, a photo with a saved Cleanup version should show that saved after image promptly. The app must read the existing stored result; it must not submit another Gemini job. The original remains the comparison before image and the comparison control remains available.

## Current evidence

- **OBSERVED (current diff):** The initial Mockup workspace includes each photo's `activeCleanupVersionId` and its saved asset URL, so the client need not wait for a Cleanup session request to learn which after image to display.
- **OBSERVED (current diff):** `CleanupPhotoCanvas` remounts on photo identity changes and clears its loaded-image marker. A saved after image therefore gates removal of `Loading latest image…` on a new `onLoad` event.
- **OBSERVED (current diff, 2026-11-01):** After the verified actor and active membership are established and `project_mockup_workspace` returns, the workspace response now includes 10-minute transformed signed Storage URLs for each original project photo and only that photo's active saved Cleanup result. The client read model prefers these URLs; absent or failed signatures retain the existing authorized project-asset proxy URL. Historical Cleanup versions and artwork are not signed by this path.
- **OBSERVED (current diff):** Existing Mockup editor prewarming uses each photo's saved asset URL, so it can prewarm the active Cleanup output across the open project. No Cleanup/Gemini command is involved in URL signing or photo switching.
- **OBSERVED (2026-11-03 current diff):** The workspace primary photo URL is a signed 1600-pixel display URL. `projectAssetVariantUrl` intentionally leaves non-project-proxy URLs unchanged, so using it for a thumbnail kept the 1600-pixel display URL instead of requesting the existing 128×96 thumbnail transform.
- **OUR DESIGN (2026-11-03):** Photo thumbnails now select the read model's existing project-scoped fallback URL when the primary URL is signed Storage, then apply `variant=thumbnail`. This goes through the already-authorized asset-read route and its existing transform-to-original fallback; the main Before/After display URL and its authorization remain unchanged. This reduces the requested thumbnail dimensions by code contract, but actual transferred bytes and end-to-end latency have not been measured.
- **OBSERVED / OUR DESIGN (2026-11-03):** When the Cleanup session and its baseline photo version match the currently selected photo and the signed Storage URL is available, the Before comparison reuses that already authorized URL. A stale session or non-signed source continues to use the versioned `/api/projects/:projectId/assets/:hash` baseline. This removes a duplicate proxy hop without weakening hash/version matching or auth.
- **OBSERVED (2026-11-03 authenticated browser, cache disabled, read-only):** Before deferring the zoom-dialog images, one Sign 5 reload took `8,522 ms` until both 447×447 comparison images were loaded and decoded. After the change, a cache-disabled reload took `6,348 ms`; the workspace request took `2,015–2,771 ms` in these two single samples. The first sample's Server-Timing was identity/membership `437–680 ms`, workspace read `397–419 ms`, and URL signing `862–1,089 ms`. CDP identified a direct original-image response of about `22.6 KB` in `1.1–2.1 s`, and a clean-plate response of about `243.7 KB` in `1.9–2.0 s`. Cross-origin Resource Timing did not expose body sizes, so byte counts came from browser network completion events. This is two single samples, not a median. No Cleanup, Generate or Gemini request was made.
- **OBSERVED (2026-11-03 authenticated browser, normal browser cache state):** Sign 5→Sign 4 took about `8.9 s` to show the newly selected photo; returning to Sign 5 took about `3.1 s`. During Sign 4 load, Storage delivered a displayed image of about `1.8 MB` in `4.8 s` and another of `743 KB` in `3.9 s`. This demonstrates that a saved photo can still sit behind multi-second read/transfer on selection; the measurements were taken once and do not satisfy the 250 ms/1.5 s goals.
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
4. A cold Before/After image is measured end to end, including its image decode; the 1.5-second target is assessed from real signed-Storage reads, not fixture timing.
5. The comparison slider remains interactive and anchored to the original photo versus the latest saved version.
6. Authorization and tenant checks on the image route remain in force.

## Verification and next action

- **OBSERVED:** The focused browser test previously timed out waiting for a post-selection request because the prefetch request occurred during initial page setup; after moving the listener before navigation, the test observed the prefetch before selection.
- **LOCALLY VERIFIED:** `E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --workers=1 --reporter=line` passed `4/4`. The two-photo regression measured the warmed selection transition under 250 ms and confirmed A→B→A image identity. Image responses are mocked.
- **LOCALLY VERIFIED:** Cleanup UI model and canvas tests passed `33/33` after decode gating.
- **REAL VERIFIED (2026-10-27, read-only):** Authenticated Project 11 inspect switched Sign 38/Photo 19 → Sign 39/Photo 20 → back, then reloaded. It passed `1/1`, preserved the saved active version, and sent no Cleanup POST. Cold After loaded in `5,372 ms`, Before in `4,002 ms`, while both loaded from browser cache in `0 ms` after reload. The second photo has no saved Cleanup version, so this run does not prove prewarming another saved After.
- **LOCALLY VERIFIED (2026-11-01):** `pnpm --dir apps/web exec vitest run src/lib/projects/mockup-http.test.ts src/lib/projects/mockup-read-model.test.ts src/lib/projects/cleanup-background.test.ts src/lib/projects/server-project-dependencies.cleanup.test.ts` passed `4/4` files / `22/22` tests. The fixture verifies auth → active membership → workspace-read → private signed-URL order, direct Before and active After URLs, no signing of historical Cleanup/artwork, fallback to the old proxy on a signing failure, and no Cleanup write. The server dependency test verifies a 600-second transformed URL is created through the session Supabase client. `pnpm --dir apps/web typecheck`, targeted ESLint, and `git diff --check` all exited `0`.
- **LOCALLY VERIFIED (2026-11-01, signed-URL expiry fallback):** Read-path regression command passed `4/4` files / `24/24` tests, covering workspace signing, URL validation, active-Cleanup selection, proxy route authorization and existing Cleanup behavior. `pnpm --dir apps/web exec vitest run src/lib/projects/project-asset-read.test.ts` passed `17/17`. Focused fixture Playwright command `E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --workers=1 --reporter=line --grep 'recovers expired signed|does not retry a failed authorized proxy fallback'` passed `2/2`; expired signed Before/active After recover through the project-scoped display proxy in the main and zoom views, a failed proxy fallback stabilizes without retry, and no Cleanup/generation POST is sent. `git diff --check` passed.
- **IN REVIEW (current shared-tree typecheck):** `pnpm --filter @signflow/web typecheck` currently exits `2` due to unrelated `apps/web/app/projects/[projectId]/project-overview-model.test.ts` imports of missing `currentSignMockupDisplay` and `currentOverviewMockupCount`. This is outside Task 15 ownership and was not changed here. Focused Task 15 tests and E2E above pass.
- **OBSERVED (2026-11-02 measurement access check):** The local process inventory listed a listener on port 3000, but an unauthenticated GET from this execution environment to `http://127.0.0.1:3000/api/projects/11/mockup` failed at TCP connect (`curl` status `000`, `ECONNREFUSED`). No browser session, cookies, or credentials were accessed or copied. This environment therefore cannot produce a real signed-Storage cold-load measurement in this turn; the result is an access limitation, not a measurement of application latency.
- **OBSERVED (current source):** The Mockup workspace GET already returns sanitized `Server-Timing` durations for `identity_membership`, `workspace_read`, and `display_url_signing`, plus a signed-asset count. The response does not need to log signed URL contents. These timings can separate server-side setup once an authenticated browser request is available; Storage body transfer and decode still require browser resource/image timings. No code change is needed to add server-side segmentation.
- **LOCALLY VERIFIED (2026-11-03 thumbnail URL fix):** `pnpm --dir apps/web exec vitest run src/lib/projects/project-asset-url.test.ts` passed `1/1` file, `4/4` tests, including signed-primary → authorized 128×96 thumbnail fallback routing and preservation of signed URLs when no fallback exists. `pnpm --filter @signflow/web typecheck`, targeted ESLint for the changed editor/helper files, `pnpm exec prettier --check` for the changed files and this task record, and `git diff --check` all exited `0`.
- **IN REVIEW:** Deferring the zoom-dialog images improved the single cold sample from `8.52 s` to `6.35 s`, but the 1.5-second end-to-end target remains unmet. The real Sign 5→4 switch took `8.9 s`, and 4→5 took `3.1 s`; a displayed Sign 4 image transfer reached `1.8 MB / 4.8 s`. Workspace authorization/read/signing takes about `2–2.8 s`. Owner: Tech Lead. Next action: reduce the first workspace/readiness critical path without bypassing project authorization and resize large display renditions while retaining full resolution for the explicitly opened zoom view; then collect at least three cache-disabled cold runs plus A→B→A warm timings. Separate auth, workspace, signing, Storage body and image decode durations. Do not submit Cleanup/Gemini.

## Decision log

- 2026-10-27: Keep private asset reads authorized; prewarming changes request timing, not persistence or Gemini execution.
- 2026-11-01: Keep the private bucket and all membership/project checks. Sign only hashes already present in the authorized workspace and only for original photos plus their active saved Cleanup output. Direct signed URLs are short-lived bearer URLs, so the API response is `private, no-store`; never log their contents. Failed signing leaves the existing proxy path usable.

## 2026-11-05 冷加载关键路径只读追踪

- `OBSERVED`：`handleMockupWorkspace` in `apps/web/src/lib/projects/mockup-http.ts` waits in sequence for identity/membership, workspace read, and `workspaceWithDisplayUrls`; the latter signs all photo and active clean-plate hashes concurrently, but the workspace response waits for the entire signing batch. Existing `Server-Timing` separately reports `identity_membership`, `workspace_read`, and `display_url_signing`.
- `OBSERVED`：The 2026-11-03 authenticated cold-load samples were 8.522 s and 6.348 s. Workspace GET took 2.015–2.771 s, URL signing 862–1,089 ms, and displayed-image download/decode about 1.1–2.0 s. A Sign 4 image transfer was 1.8 MB / 4.8 s. These are single samples, not stable percentiles.
- `INFERRED`：The workspace GET alone exceeds the 1.5-second end-to-end target; reducing React decode or prewarming alone cannot meet the cold-load target. Signing and large-image transfer are both candidates on the critical path.
- `NEXT`：In an authenticated browser, run three cache-disabled cold loads for the same saved photo. Capture the three `Server-Timing` segments, CDP bytes/timing for both signed images, and the `HTMLImageElement.decode()` completion time. Choose any response-path or rendition-size change from those segment results. This session did not launch a browser/service or change code, database, or generation state.

## 2026-11-05 focused fixture follow-up

- `LOCALLY VERIFIED`: three targeted Playwright cases for saved After visibility, decode-before-switch, and retrying a failed prewarm passed against mocked fixture responses. The initial black-pixel expectation was stale: the fixture starts with After visible and uses a green After image. The assertion now waits for the image to complete and checks that green After pixel.
- `OBSERVED`: the broader composition-switch fixture then reaches an independent failure at `Resize artwork 1`: pointer drag changes the artwork position, but does not select the artwork, so resize handles are not rendered. This is recorded under Task 35 and is not an image-loading failure.
- `NOT VERIFIED`: no authenticated cache-disabled cold-load sample was collected in this run. The 1.5-second cold goal and 250 ms warm target remain open; the three mocked fixture passes do not prove real Storage latency.

## 2026-11-05 组合夹具回归更新

- `OBSERVED`：拖动 artwork 后 resize handle 不可见的 Task35 根因已修复：move pointerdown 会选中 artwork。独立 fixture E2E 由并行代理运行通过；主代理随后重跑时 Chrome 子进程 SIGABRT，未执行断言。
- `OBSERVED`：较长的 composition/photo-switch 测试已越过拖动和 resize 断言，随后失败在切到 Photo 2 后期待 `Expand` 可见的状态断言。该结果不是图片解码或延迟加载失败；等待只读核对 fixture 是否标记 Photo 2 为已保存 mockup、以及展开/收起是否应按当前 photo 状态恢复。
- `NOT VERIFIED`：本轮没有新的登录态冷读/热切真实计时；1.5 秒和 250ms 仍未达标。mocked prewarm/decode 通过不能替代 Storage 数据传输和图片解码的真实分段测量。

## 2026-11-05 首屏关键路径代码复核

- `OBSERVED`：`MockupEditor` 首屏 effect 等待 `loadMockupWorkspace()` 后才写入 workspace 并进入 `READY`；在此之前主图尚未挂载。
- `OBSERVED`：`handleMockupWorkspace` 顺序执行身份/成员校验、`project_mockup_workspace` 读取、`workspaceWithDisplayUrls` 签名；签名阶段对全项目原图与活动 clean plate 并行调用 Storage，但响应必须等整批 `Promise.all` 返回。
- `OBSERVED`：缩略图的原图/clean plate 预热只挂在 pointer enter、focus 和 click 上；第一次 click 会同时开始切换与预热，不能保证目标图在切换时已解码。
- `INFERRED`：静态链路与 2026-11-03 的真实样本一致：首屏 GET 的 2.0–2.8 秒本身已超过 1.5 秒，延迟加载其它照片的签名可以缩短首屏等待，但会把未预热照片的首次切换延迟转移到其选择时。
- `NEXT`：先取得三次登录态、禁缓存的冷加载分段数据，再实施只等待当前照片签名的变更；保留项目授权和当前 Before/After 的版本匹配。变更后另测未预热首次切换，不能用旧 fixture 的 mocked latency 判定达标。
- 本轮只读源代码审计；没有真实计时、代码改动、云端请求或 Gemini 调用。

## 2026-11-05 已保存 3D 后图切换链路复核

- `OBSERVED`：切换照片时编辑器先清空当前 `saved` generation，再通过 `loadCurrentMockupGeneration` 读取当前照片的 job；后图 URL 只能在该读取完成后确定。Client 使用 `cache: "no-store"`，服务端读回 DAY/NIGHT 并签名。
- `OBSERVED`：workspace 投影已带当前 generation ID 与内容 hash，但没有可直接显示的已签名 DAY/NIGHT URL；读回 job 时签图 URL 仍是当前必要请求。服务端把两张图的签名并发请求，但一张慢签名仍会拖住整个读取。
- `INFERRED`：这里存在明确的等待点，但尚无本轮真实计时，不能把它宣称为 1.5 秒目标的实测根因或承诺优化收益。
- `NEXT`：获得已登录解锁浏览器后，先采三次冷读和三轮 A→B→A 的 GET/Storage/decode 分段。再决定是否允许 workspace 立即用可验证的 generation ID/hash 预取后图，或将完整 generation 属性读回与预览 URL 解析拆开；必须保留照片、底图版本匹配并正确处理签名 URL 过期。不要在未经计时前改授权路径。
- 本轮无新的真实计时；既有 6.35 秒冷读、8.9/3.1 秒照片切换仍为历史样本。
