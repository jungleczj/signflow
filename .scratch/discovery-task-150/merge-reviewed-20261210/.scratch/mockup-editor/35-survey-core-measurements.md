# Task 35 — 2D artwork placement and Survey-calibrated sign dimensions

- **Status:** `IN_REVIEW` — photo-scoped 2D interaction and inline dimension editing are implemented locally. The 28px blue badge stays on one line and clamps horizontally within the photo while remaining anchored to the selected artwork. A combined browser run exposed a 390×844 collision between the blue badge and bottom controls. The Product Owner clarified that only the `Overall` label may move when a collision occurs; the unit selector stays in its existing position, and the blue badge remains attached to the selected artwork. This collision behavior still needs implementation and viewport verification.
- **Owner:** Frontend engineering.
- **Source:** Product Owner numbered request on 2026-11-01, attached measurement screenshot, and follow-up confirming that size edits must resize the sign geometry.
- **Scope:** Only the 2D artwork overlay. Generated 3D placement and its lighting behavior are outside this task.

## User action and acceptance

1. Double-click the 2D artwork (or focus it and press Enter/Space) to select it. The blue bounds, resize handle, delete `×`, and Survey-derived dimension badge stay attached to that artwork.
2. Drag the artwork to move it. Drag the lower-right handle to resize it while preserving the uploaded artwork aspect ratio. Keep the artwork within the photo bounds.
3. Double-click the blue width × height badge to edit both values in place, inside the same badge. Enter saves, Escape cancels, and leaving the fields saves. Reject non-positive/non-finite or out-of-photo dimensions.
4. Editing either physical axis proportionally resizes the 2D artwork; it does not stretch the logo. The blue badge and `Overall` readout stay synchronized across `IN / FT / CM / M / PX`.
5. Store canonical inches and placement by photo. A→B→A restores each photo's own placement/dimensions; deleting the artwork removes only the current photo's assignment and leaves another photo's assignment and the shared artwork source intact.
6. The next explicit Generate reads the current photo's saved 2D placement. Editing never starts a paid Gemini request.
7. Use only the current photo's current Survey Core scale. Without a qualifying scale, do not invent physical dimensions or reuse another photo's measurement.

## Evidence and implementation boundary

- **OBSERVED — Survey persistence:** `supabase/schemas/57_survey_photo_state.sql` records photo-bound core measurement metadata, and `58_survey_photo_measurement_projection.sql` only exposes current measurements for the current photo processing version and assigned Sign.
- **OBSERVED — current editor data:** `mockup-read-model.ts` carries the photo's `pixelsPerInch`; `MockupEditor` passes the selected photo's artwork, scale, and photo-specific keys to `CleanupPhotoCanvas`.
- **INFERRED — estimate:** `photoWidthPixels × placementWidthRatio ÷ pixelsPerInch` yields estimated physical width. Height follows the artwork's aspect ratio; this scalar estimate is not perspective-correct wall-plane measurement.
- **OUR DESIGN — state:** normalized `x/y/width` placement and canonical physical inches are saved in browser localStorage under project/sign/photo-scoped keys. Existing photo-to-artwork assignment is separately persisted by the photo artwork assignment path. No database migration is needed for this local draft behavior.
- **OUR DESIGN — generation:** `generateMockup()` reads the selected photo's placement from the same storage key, so the next explicit Generate receives the edited geometry. It does not call Gemini during move, resize, delete, or dimension edit.
- **UI evidence:** the user supplied the dimension reference screenshot and explicitly said the delete mark and blue bounds appear on double-click and remain bound to the artwork. Existing Vuely application-shell evidence is linked from `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`.

## Current verification and remaining gate

- Focused Vitest covers dimension estimate/formatting, units, aspect locking, artwork selection, inline input presence, and photo-scoped removal.
- The Task 35 fixture E2E covers selection, drag persistence, inline edit/save, A→B→A, and delete. The delete `×` is a child of the selected artwork overlay, remains inside that artwork's measured bounds, and is asserted not to be pinned to the photo frame's upper-right corner after movement and resizing across five viewports. The code checks all four artwork corners against the actual photo-frame hit target and chooses an available corner when an interactive control overlaps it; the test confirms the × receives the click.
- **PASS:** `pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' 'app/projects/[projectId]/mockups/new/mockup-artwork-overlay-removal.test.tsx' --reporter=dot` — 20 tests passed.
- **PASS:** `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --workers=1 --reporter=line` — 1 passed. The test uses mocked API responses and does not invoke Gemini or write project data.
- **PASS (2026-11-03, focused test):** Task 35 Playwright test — 1 passed across 1440×900, 1280×720, 768×1024, 390×844, and 360×800. It asserts the badge stays a single row at or below 30px and inside the photo. Screenshots: `.scratch/mockup-editor/evaluation/task35-{1440x900,1280x720,768x1024,390x844,360x800}.png`.
- **PASS (2026-11-03, alpha-bound regression):** the transparent 200×80 SVG fixture has visible pixels at x=40, y=20 with size 120×40. Playwright verifies the blue selection frame is exactly the visible 20%/25%/60%/50% region and double-click immediately opens the inline dimension inputs at 1440×900, 1280×720, 768×1024, 390×844, and 360×800. Resizing the viewport is polled until layout settles before comparing geometry; screenshots are saved as `.scratch/mockup-editor/evaluation/task35-alpha-{1440x900,1280x720,768x1024,390x844,360x800}.png`.
- **IN REVIEW (2026-11-03, combined regression):** 5-test Task 35/41/43 browser run — 4 passed; Task 35 failed at 390×844 because the blue tag bounds overlap the bottom controls. The Product Owner clarified that the `Overall` label should move only when it collides; the unit selector must remain in its existing position. Any collision fix must preserve the blue badge's attachment to the 2D artwork.
- **PASS:** Web TypeScript check, targeted ESLint, and `git diff --check`. The default Playwright Chromium binary is denied by macOS before test execution; the installed Chrome executable completed the same E2E successfully.
- **PASS:** the dimension badge has `12px` text, `28px` minimum height, and `4px 8px` padding in display and edit modes. The Task 35 Playwright fixture checks that its contents fit, preserves keyboard selection and Reduced Motion behavior, captures all five required viewports, and was repeated 3 times successfully with zero console/page errors and no horizontal overflow. Screenshots: `.scratch/mockup-editor/evaluation/task35-{1440x900,1280x720,768x1024,390x844,360x800}.png`.
- **OBSERVED — root cause/fix:** the badge was an absolutely positioned child of the artwork overlay; its shrink-to-fit width was therefore capped by the logo's width and wrapped multi-unit text. The marker now uses content width capped to the photo frame, shifts horizontally only as needed to stay inside the photo, and keeps the displayed measurement on one line. On small screens it still moves below the artwork when the upper gap cannot fit it.
- Browser-local placement/dimension edits are not cross-device server persistence. No paid model call, cloud write, or database mutation was made.
- **IN REVIEW (2026-11-03, post-fix verification):** TypeScript, targeted unit tests, Prettier, and `git diff --check` pass. The five-viewport Playwright run was attempted with both installed Chrome and Playwright Chromium, but macOS denied browser startup (`bootstrap_check_in ... Permission denied` / SIGABRT or SIGTRAP) before any test ran. The required collision regression is to relocate only the `Overall` label, keep the unit selector fixed, and verify clear space around the grid control plus unit-button hit testing and comparison-slider dragging. No post-fix screenshots were produced in this environment.
- **IN REVIEW (2026-11-03, live Chrome/CUA read-only check):** The authenticated `http://localhost:3018/projects/11/mockups/new?signId=39` page was inspected without invoking Cleanup, Generate, upload, or any server write. At 1440×900, 1280×720, 768×1024, 390×844, and 360×800, the current Sign 1 photo showed no Survey dimension marker (`data-testid="sign-dimension-marker"` absent), so the approved collision branch could not be exercised against live project data. The unit selector remained visible and in its default lower-right position at every viewport; its measured boxes were respectively `x=1218..1379, y=738.5..768.5`; `1058..1219, y=631.8..661.8`; `546..707, y=439.2..469.2`; `222..353, y=251.2..281.2`; and `192..323, y=231.2..261.2`. The photo-scoped 2D artwork was selected for inspection then deselected by switching back to the initially selected Sign 5 photo. No horizontal document overflow was observed. These are live-page geometry observations, not proof of the collision relocation branch; no screenshot artifact was saved.
- **Browser limitation (earlier attempt):** default sandboxed Playwright startup failed with macOS `bootstrap_check_in` permission errors. The installed browser can run when the local test process receives the required process permission.
- **Live data boundary:** the authenticated Project 11 / Sign 5 page currently displays an existing generated 3D render, so this view does not contain the 2D transparent logo needed to demonstrate Task 35's alpha-bounds selection. Do not start another paid generation to create a test fixture.
- **Next action:** keep Task 35 `IN_REVIEW` pending five-viewport browser verification and a no-write live example that displays a 2D transparent artwork. Cross-device persistence also remains open; placement and dimensions are still stored in browser-local storage.

## 2026-11-05 拖动后可直接缩放

- `OBSERVED`：move 模式 pointerdown 之前只更新位置，不把当前 artwork 设为选中；因此需要选中态渲染的 8 个 resize handles 不出现。
- `OUR DESIGN`：拖动 Logo 即选择它；用户松开鼠标后可立即缩放或编辑尺寸，点击图片空白处仍可取消选择。
- `PASS`：TDD 回归在修复前观察到 `data-selected=false`，修复后断言通过；独立 3018 fixture E2E 的拖动、选中、缩放柄路径由并行代理运行 1/1 通过。定向 Vitest 3 files / 34 tests、Web typecheck、Prettier、`git diff --check` 通过。主代理重跑 E2E 时 Chrome 子进程以 SIGABRT 退出，测试断言未执行。
- `IN REVIEW`：长组合 E2E 已通过拖动/缩放段，后续切到 Photo 2 时在 `Expand` 按钮状态断言失败；正在只读确认该测试夹具及断言是否符合缩略图切换时保留 Composition 展开/收起状态的需求。此失败未被算作本次修复通过。
- 390×844 `Overall` 标签避让（单位切换保持原位）、跨设备保存与真实照片验收仍开放。未调用 Cleanup、Gemini、Generate、上传或数据库写入。

## 2026-11-05 Overall 碰撞避让

- `OUR DESIGN`：当 `Overall` 与蓝色尺寸胶囊、单位控件、网格标签或图片操作控件重叠时，只把 `Overall` 移到图片内最近的空位；单位切换保持原坐标，蓝色尺寸胶囊仍贴着 Logo。没有碰撞时不改变标签位置。
- `PASS`：先新增失败测试，再实现纯几何避让函数；定向函数测试 2/2，相关组件套件 4 files / 44 tests 通过，Web typecheck、目标 ESLint、Prettier 和 Playwright `--list` 通过。
- `IN REVIEW`：Task 35 五视口 E2E 已更新为检查碰撞时 Overall 避让、无碰撞不移动和单位控件坐标不变；真实 Playwright 启动在 macOS Chromium `bootstrap_check_in ... Permission denied (1100)` 后 SIGABRT，未进入页面和断言。3000 服务 HTTP 200；CUA 发现 Mac 锁定，无法取得现有 Chrome 页面的布局证据。
- **Next action**：解锁 Mac 并允许 Chrome 子进程正常启动后重跑五视口 E2E；用当前已有的 2D Artwork fixture 验证，不触发付费操作。Task 35 保持 `IN_REVIEW`。
