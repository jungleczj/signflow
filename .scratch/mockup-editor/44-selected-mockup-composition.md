# Task 44 — Restore saved Composition when selecting a generated Mockup

**Status:** `IN_PROGRESS` (saved values now render locally even when the Artwork record is missing; cloud readback, Sign 6 source-asset recovery, and real-page A→B→A remain open)
**Owner:** Engineering

## Request

When a user selects a photo thumbnail that already has a generated 3D Mockup (including Sign 4 and Sign 6), expand Composition and show the attributes saved for that selected photo.

## Acceptance

1. Selecting a photo with a saved Mockup opens Composition without requiring a second click.
2. Composition shows the selected photo's persisted generated-sign inputs (`spec`, night-view setting, and Artwork when its source record is available); it must not show another photo's draft or fall back to an empty artwork prompt. Text Lines are outside this restore request because no text-line value was part of its saved generation contract.
3. Switching between generated and ungenerated photos shows the correct per-photo saved values and keeps any ungenerated photo's current draft intact.
4. The behavior remains correct after A→B→A and page reload. Selecting thumbnails performs no generation or other paid model call.

## Implementation and evidence

- `OBSERVED`: Composition is mounted with `expanded=true` and keyed by Sign/photo, so normal photo selection already opens it. The missing behavior was photo-specific saved values: the front-end read contract returned placement only, while Composition preferences used one project-wide localStorage key.
- `INFERRED`: generated job manifest retained its `spec`, `nightView`, and artwork version, but `private.read_mockup_generation` did not expose those fields to the UI. Consequently Sign 4/6 could display the latest project draft/defaults instead of the settings that produced its image.
- `OUR DESIGN`: return only the frozen input fields needed to restore editable Composition (`spec`, `nightView`, `artworkVersionId`) through the existing membership-checked generation read path. Store subsequent drafts under project/sign/photo keys; when that photo has no local draft, hydrate its successful saved generation snapshot. Preserve the legacy project-level preference as an initial fallback for ungenerated photos. Selecting a thumbnail remains read-only and does not call Generate.
- Implemented client/API readback and photo-scoped preference restoration. The panel remains expanded on a new selection. Artwork selection falls back to the saved generation's artwork ID where no photo-specific selection exists.
- New forward source/migration: [`92_mockup_generation_composition_readback.sql`](../../supabase/schemas/92_mockup_generation_composition_readback.sql) / [`20261103100000_mockup_generation_composition_readback.sql`](../../supabase/migrations/20261103100000_mockup_generation_composition_readback.sql). Owner rollout and boolean-only postcheck: [rollout](./owner-task44-composition-readback-rollout-2026-11-03.md), [postcheck](./owner-task44-composition-readback-postcheck-2026-11-03.sql).
- `LOCALLY VERIFIED` (2026-11-04): five focused web test files pass, 38 tests total; DB readback/schema contract passes 2/2; `pnpm db:validate`, targeted ESLint, and full Web typecheck pass. The component interaction harness now mocks `useCallback` and `useId`, avoiding an invalid React hook call after the preference hook was added. The unrelated provider test's mock signature was also corrected, clearing the previous typecheck blocker.
- `NOT VERIFIED`: the `Text Lines` section's `+ Add Line` control has no handler or persisted line model. This task restores the frozen sign Composition spec and selected Artwork ID only; it does not restore editable text-line content. Text Lines behavior needs its own explicit scope and persistence contract; it is not a blocker for this photo-selection restore task.
- `OBSERVED` (2026-11-04, authenticated Chrome, Project 11): Sign 5 → Sign 4 → Sign 5 restores Sign 5's Composition, but Sign 4 displays a saved Day/Night Mockup with an empty Artwork/Composition panel. Sign 6 also displays a saved preview with an empty panel. Reloading Sign 5 and selecting Sign 4 reproduces the blank panel. No Cleanup, Generate, upload, or Gemini call was made.
- `OUR DESIGN`: when a successful photo-scoped saved generation exists, its frozen spec/night mode must override stale local preferences for that same photo. A persisted empty artwork selection must not suppress the artwork used by the saved generation, provided that artwork is still assigned to the selected photo. A user's explicit artwork edit in the current panel session remains authoritative.
- `LOCALLY VERIFIED` (2026-11-04): added those precedence rules and interaction regressions. The focused composition/editor suite passes 24/24; Web typecheck, targeted ESLint, `pnpm db:validate`, and `git diff --check` exit 0. The live Sign 4/6 failure remains, so this local fix alone does not close the task.
- `INFERRED`: the remaining blank state is consistent with either missing cloud readback fields (`spec`, `nightView`, `artworkVersionId`) or a missing active photo-level Artwork assignment. The current UI cannot distinguish these causes by itself.
- `OBSERVED`: the owner has returned the boolean/status-only live diagnostic. It reports missing readback fields and the Sign 4/6 Artwork conditions described below; no additional diagnostic query is needed.

## 2026-11-04 — Saved values without an Artwork record

- `OBSERVED`: the owner-provided diagnostic shows Sign 6's successful generation retained its frozen `spec` and Artwork ID, but the referenced Artwork row is absent. The editor used to render all editable Composition controls only inside the `hasArtwork` branch, so it hid the saved sign parameters and displayed the generic empty-Artwork prompt.
- `OUR DESIGN`: a saved successful generation must still expose its saved sign type and fabrication attributes even if its source Artwork record is unavailable. Do not fabricate a logo or claim the missing asset is restored; preserve the saved rendered mockup and keep the existing Artwork actions available.
- Implemented a shared fabrication-controls renderer and a saved-spec fallback panel for the missing-Artwork branch. The generic “Add artwork or text…” empty prompt is suppressed for that generated photo.
- `PASS` (2026-11-04, local fixtures): `Task 44 shows saved sign attributes when its Artwork record is missing` passes in Playwright; together with Task 43/44/35 focused browser cases, 6/6 pass. `mockup-editor.test.tsx` passes 14/14 and Web TypeScript passes. The fixtures block API writes and do not prove cloud state.
- `BLOCKED`: the owner-provided cloud capability diagnostic showed that `read_mockup_generation` did not expose the required fields. Schema 92 has not been independently verified in the cloud. Repository policy requires the owner to run the documented dry-run, decide whether to push, and return the read-only postcheck; no cloud SQL was executed by the agent.
- `NEXT`: after the owner completes the documented dry-run/push/postcheck, recheck Sign 4 A→B→A/reload. For Sign 6, recover the original Artwork asset from its recorded storage location if it still exists; never invent replacement artwork. `Text Lines + Add Line` remains outside this specific restore fix.

## 2026-11-04 Legacy Artwork compatibility fix

- `OBSERVED`：只读代码审查发现，`artworksForPhoto()` 和画布预览筛选都只接受 `photoVersionId === currentPhotoId`，会丢弃历史上没有照片绑定的 Artwork。Task 29 明确要求这类旧素材保持原来的跨照片可见性；只过滤显式绑定到其他照片的新版素材。
- `OUR DESIGN`：未绑定照片的旧 Artwork 继续可见，并可被保存的生成快照按 Artwork ID 选中；有明确其他照片 ID 的素材仍被排除。新上传 Artwork 仍只分配给当前照片。
- 已修复 Artwork 列表与画布预览的兼容筛选，并加入回归测试：两张照片都能看到 legacy Artwork，各自不能看到另一张照片明确绑定的新版 Artwork。
- `PASS`：`pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-crop-dialog.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-save.test.ts' --reporter=dot` → 3 files / 26 tests passed；Web typecheck、目标 ESLint、`git diff --check` 通过。
- `PASS`（2026-11-04，本地 Playwright 夹具）：`Task 44 restores saved Composition and legacy Artwork per photo` 通过 1/1；夹具验证已保存照片恢复 sign type、material、mount、lighting、face color、fabrication/night-view 状态和 Artwork，A→B→A 后 A 的值恢复，照片切换无写请求。此测试模拟 API 响应，不证明云端 RPC 或真实照片 assignment 已正确。
- `NOT VERIFIED`：负责人诊断已返回，但还没有在云端应用 schema 92，也没有在真实页面验证新读回。Sign 4 的 legacy Artwork 本地投影兼容测试已通过；Sign 6 的原 Artwork 记录缺失，尚未确认 Storage 对象是否可恢复。`Text Lines + Add Line` 缺少 handler 与持久化模型，仍在当前验收范围外等待明确合同。

## Safety boundary

Selecting photos is read-only. Do not trigger Cleanup, Generate, upload, or Gemini during Task 44 verification. Under the repository's data policy, the agent does not execute cloud Supabase SQL or migrations; the owner runs the documented rollout steps. No cloud SQL or migration has been executed by the agent.

## 2026-11-04 owner diagnostic result

- `OBSERVED` (owner-provided SQL result): the `read_mockup_generation` capability checks returned `false` for spec, night-view, and artwork-version readback. The same query found Sign 4's active successful job contains all three frozen inputs and its referenced Artwork record exists, but that Artwork has no active assignment to the job's photo (`active_artwork_count_for_photo = 0`). Sign 6's successful job also contains the frozen inputs, but its referenced Artwork record does not exist.
- `INFERRED`: Sign 4 has a legacy/unassigned Artwork that the workspace projection can return without a photo assignment; the local compatibility fix keeps it visible. Sign 6's source Artwork cannot be reconstructed from the Artwork record because that record is missing. The saved generation spec can still restore its non-artwork parameters once the read RPC returns them.
- `NEXT`: the owner should use the documented runbook to inspect the remote dry-run, push schema 92 only if the reviewed queue is clean, and run its read-only postcheck; then repeat Sign 4 A→B→A/reload. For Sign 6, determine whether the original Artwork object can be recovered from Storage; otherwise preserve the saved 3D result and report the unavailable input asset rather than fabricating one.

## 2026-11-05 scope audit

- `OBSERVED`: the original Task 44 request is only to restore the selected generated photo's saved Composition when selecting its thumbnail. It does not request a new Text Lines editor or persistence model.
- `OBSERVED`: `Text Lines` has only a heading and an unhandled `+ Add Line` control; neither the generation spec nor saved manifest includes text-line data.
- `OUR DESIGN`: keep Task 44 acceptance limited to restoring fields already present in the frozen generation snapshot. Track Text Lines separately if the product owner requests its behavior and persistence; do not expand this restore task into a new editor/data contract.
- Task 44 remains `IN_PROGRESS` because the cloud readback path and real Sign 4/6 A→B→A behavior are not verified, Sign 4 lacks a photo assignment, and Sign 6's source Artwork record is missing. Cloud SQL/migrations remain owner-executed under the repository's data policy.

## 2026-11-05 local postcheck hardening

- `OBSERVED`: the local SQL now checks that schema 92 returns the three frozen fields, that the `api.read_mockup_generation` wrapper delegates as `SECURITY INVOKER`, and that the expected `authenticated`/`anon`/`service_role` grants are intact. It resolves function OIDs with nullable `to_regprocedure`, so a missing function produces false checks rather than an exception.
- `PASS`: postcheck/schema contracts and the negative schema 89 comparison passed 4/4; route/client/editor readback tests passed 38/38; `pnpm db:validate` passed.
- `NOT VERIFIED`: no Supabase CLI or cloud SQL ran. The prior owner-provided readback diagnostic still reported the fields absent; after the owner-reported deployment, a fresh boolean-only postcheck and real Sign 4/6 A→B→A/reload are still required. Sign 4 photo assignment and Sign 6 missing Artwork record remain separate data conditions.

## 2026-11-05 Composition expansion state

- `OBSERVED`: the photo-keyed `MockupCompositionPanel` remount reset its local `expanded` state to `true` on every thumbnail selection. That made ordinary photos ignore the user's current collapsed state.
- `OUR DESIGN`: keep the current expanded/collapsed choice in the stable `MockupEditor` parent across ordinary photo switches. When a distinct successful saved generation is selected and its frozen spec is restored, request expansion once for that generation. Failed, in-progress, or ungenerated photos do not trigger auto-expansion.
- Implemented controlled expansion props on the keyed panel and lifted the state to `MockupEditor`. The existing generation-ID guard prevents subsequent renders or a manual collapse from reopening the same saved generation.
- `PASS`: the new ordinary-photo-preserves-collapse and saved-generation-auto-expands interaction tests pass (2/2); `mockup-editor.test.tsx` passes 14/14; Web TypeScript check passes.
- `PASS`: the combined interaction/editor suite passes 20/20 after replacing a shallow-render assertion that searched inside an unrendered nested `MockupFabricationControls` component with a direct assertion that the saved generation's `material` and `faceColor` were restored to photo-scoped storage.
- `NOT VERIFIED`: Playwright E2E could not start Chromium in this environment (`bootstrap_check_in` permission denied), so this change is locally verified at component level only. The cloud readback and real Sign 4/6 A→B→A/reload gates above remain open.

## 2026-11-05 Photo-scoped Night View generation and preview separation

- `OBSERVED`: the Composition card is explicitly the option to generate an illuminated night version. The image-toolbar Day/Night selector chooses which saved render is displayed. The earlier photo-scoped write repair still allowed the Composition callback to also change a project-level canvas preview, coupling two distinct controls.
- `OUR DESIGN`: Composition persists only the selected photo's future generation choice. The image toolbar independently chooses the selected photo's saved DAY/NIGHT render; neither control changes another photo's state.
- The editor now removes that callback. Generate honors an explicit photo-scoped `nightView: false` even when the previous saved job contains a NIGHT image; a saved photo's initial preview mode reads only its own frozen choice, and otherwise defaults to DAY. A photo without a local preference keeps the existing generation default.
- `PASS`: regression tests cover DAY-only after a prior NIGHT result, photo-local preview defaults, and that toggling generation preference writes the selected photo without invoking the legacy preview callback. Task24 focused 5 files/48 tests, Task24/44 extended 7 files/72 tests, readback/postcheck SQL contracts 4/4, Web typecheck, target ESLint, Prettier and `pnpm db:validate` passed.
- `NOT VERIFIED`: Chromium was denied at startup, so no real browser assertions ran. Cloud readback and real Sign 4/6 A→B→A/reload remain open as recorded above. No model call or cloud SQL was made.

## 2026-11-05 readback chain audit

- `OBSERVED` (current source): schema 92 returns the frozen `spec`, `nightView`, and `artworkVersionId`; the API wrapper delegates to `private.read_mockup_generation`; `createMockupGenerationServerDependencies().readJob` maps these fields; the HTTP read handler returns the job; `loadCurrentMockupGeneration` validates and preserves them. The editor consumes the current photo's saved job, then `savedCompositionForPhoto` requires `SUCCEEDED`, matching cleanup identity, and a valid `spec`.
- `OBSERVED` (local verification): `pnpm --filter @signflow/web exec vitest run src/lib/projects/mockup-generation-client.test.ts src/lib/projects/mockup-generation-http.test.ts --reporter=dot` passed 2 files / 24 tests. `node --test scripts/db/mockup-generation-composition-readback-contract.test.mjs scripts/db/mockup-generation-composition-readback-postcheck-contract.test.mjs` passed 4/4.
- `INFERRED` (owner-provided live diagnostic): the remaining mismatch is upstream of the local RPC adapter/parser: earlier live capability checks returned false for the three fields while successful job manifests contained them. The local source cannot prove the current cloud function has since been replaced.
- `NOT VERIFIED`: a fresh cloud boolean-only postcheck and a photo-scoped live GET for Sign 4/6 followed by A→B→A and reload. Sign 4's source Artwork assignment is absent and Sign 6's Artwork record is absent; these are separate asset availability conditions, not proof that saved non-artwork spec fields are missing.
- `NEXT`: run the existing boolean-only postcheck after confirming the reviewed migration is deployed; then use the authenticated read-only page GET for the selected `projectId/signId/photoVersionId` and record only status, cleanup match, and presence booleans for the three fields. Do not call Cleanup, Generate, upload, or Gemini to perform this validation.
