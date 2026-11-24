# 任务 22 — 真实立体招牌重建

- **状态：** `IN_REVIEW`。2026-10-31 Project 11 / Sign 5 的真实页面单次生成已成功保存 DAY/NIGHT，Product Owner 表示当前生成基本正常；此前 2026-10-30 的 `503 MOCKUP_MODEL_NOT_APPROVED` 是历史失败，不能代表当前路由。仍未通过的是斜墙、环境对象保持以及不同选项组合下的视觉验收；本轮不重新核对数据库，也未重复付费生成。
- **优先级：** `P0`（Product Owner 于 2026-10-30 明确指定）；优先打通 Generate Mockup → Gemini → 自动保存 → 当前照片展示的真实纵向闭环。
- **Owner：** Mockup / `vertical-signage` engineering；Product Owner 验收视觉。
- **完整实施计划：** [2026-10-29-realistic-3d-sign-mockup.md](../../docs/superpowers/plans/2026-10-29-realistic-3d-sign-mockup.md)。

## 已确定的核心实现

**OUR DESIGN：** 服务端从用户当前选择构造一套版本化、覆盖不同招牌类型/材料/立面/照明状态的通用提示词。把**已擦除并保存的照片、当前上传的 artwork、用户移动/缩放后的放置参考图、完整提示词和结构化参数快照**一起交给 Gemini 图像模型，生成真实立体招牌。模型负责材质、深度感与环境光影；程序确定性地校验参数、位置、尺寸、版本、Logo/建筑保真与结果状态。Canvas 2D 贴图不再是任务 22 的主生成方案。

**颜色规则：** 参考图的 face 紫色、LED 紫色、return 黑色仅是一个示例。模板中 face、return、trim、LED、背景板颜色都来自用户所选的具体值；不适用字段按招牌类型省略。关闭发光时不得生成光晕，关闭背景板时不得添加背景板。

**OBSERVED / 任务 22 三张示例图复核（2026-10-30）：** 图一是白天原场景上的可编辑 2D 标识；图三是相同建筑上的白天立体字；图二是整张场景转换后的夜景，天空、墙面、檐口、玻璃、植被、地面均随夜间环境光和曝光变化，发光字附近墙面保留较亮的局部受光，向周围逐渐衰减到更暗的环境，发光颜色只投射到物理受照区域。DAY/NIGHT 保持同一建筑线、门窗、物体、Logo 字形、位置和尺度。**OUR DESIGN / 验收：** 夜间不能是白天背景只点亮招牌，也不能是四周均匀压暗；光源附近最亮并自然向外衰减，环境本身仍须呈现真实夜景，且此环境调整不能改变招牌。使用页面实际选中的已保存擦除后图、artwork 和 Composition 参数做模型候选，不能以合成店面代替真实页面验收。

**OUR DESIGN / Task 24 Product Owner clarification (2026-10-31):** The DAY version preserves the selected face/return colors and dimensional construction in the original daylight scene, with the sign LEDs off and no halo or light spill. NIGHT keeps the same sign geometry and selected colors, turns on the selected Front-lit/Halo/Combination lighting, and converts the entire environment to night. This keeps the sample's daytime colored sign separate from its nighttime emitted light.

**OBSERVED / Product Owner oblique NIGHT feedback (2026-10-31):** The supplied slanted-facade screenshot shows the NIGHT sign too screen-horizontal and visually detached. Product Owner also requires an approximately 8 p.m. post-sunset scene and exact size/position agreement across three layers: placed 2D artwork, 3D DAY and 3D NIGHT. **OUR DESIGN:** the placed 2D artwork is the canonical image-space anchor; both 3D sign faces must match its silhouette, center, bounds, scale and per-glyph positions pixel-for-pixel. NIGHT follows the same wall vanishing directions and selected mounting contacts while changing only environment light/exposure, using a darker sky and ambient scene. The prompt contract is locally tested; a new oblique paired render is still required to verify model adherence.

**OBSERVED / Product Owner environment consistency requirement (2026-10-31):** Original, cleaned base, DAY and NIGHT must retain the same non-target scene objects and their positions; only the selected sign and its necessary removal, shadow or light effects may differ. **INFERRED / current code:** Cleanup composites only its cumulative erase mask and verifies that pixels outside the mask exactly match the original baseline. **OUR DESIGN:** Mockup prompts treat CLEAN_PLATE as the authoritative environment; worker QA compares the non-sign edge structure across DAY/NIGHT and rejects missing, added or shifted structure while allowing night exposure changes. Synthetic tests cover missing and shifted window structure. The check is image-structural rather than semantic and skips the sign placement zone, so visual acceptance on an actual photo remains open.

**OUR DESIGN / Generated sign placement editing (2026-10-31):** After a saved 3D result exists, the image toolbar exposes an `Adjust` toggle. It edits a transparent target frame aligned to the existing sign bounds, never places the uploaded 2D artwork over the generated image. Dragging and resizing persist the same per-photo artwork placement used as the 2D anchor. Day and Night share this single placement record; switching preview modes makes no model request. The existing generation action becomes `Update Mockup` and submits one new paired render with that placement, so the model re-renders and saves DAY/NIGHT from the same coordinates. Editing is unavailable while a generation is running. **Acceptance:** drag and resize the target; verify the normalized placement survives refresh and changes the command/idempotency key; switch DAY/NIGHT and verify the coordinates remain identical; verify original-image comparison never shows the 2D artwork overlay.

**Implementation in current diff (2026-10-31):** The generated-sign target frame uses the persisted normalized `x/y/width` placement for the selected photo/artwork. Pointer and keyboard edits write the same local placement key that the existing generation command reads; a drag does not submit a job. A saved render exposes `Adjust`/`Done` and changes the existing action to `Update Mockup`. Updating creates a new generation request whose DAY/NIGHT pair receives that one placement; after-mode remains the generated bitmap, and the comparison Before remains the original photo. No schema, route, database or provider behavior changed. **Verification:** see this turn's completed checks below; E2E API responses are locally intercepted and do not call Gemini or write Supabase.

**Verification on current diff (2026-10-31):** `pnpm --filter @signflow/web test` passed 131 files / 981 tests with 2 skipped; `pnpm --filter @signflow/vertical-signage test` passed 6 files / 126 tests; lint/typecheck passed for both packages; `cleanup-image-loading.spec.ts` passed 10/10 against local port 3018 with intercepted APIs. E2E includes generated-sign drag/resize, DAY/NIGHT placement identity, update submission and A→B→A/reload restoration. The structural QA fixtures reject missing DAY windows and shifted NIGHT windows while accepting exposure-only changes. No Gemini request or Supabase write was made in this turn.

**OBSERVED / Product Owner screenshot feedback (2026-10-31):** On an oblique facade, the selected return color can bleed into the face. **OUR DESIGN:** classify the full front face and narrow extruded return sidewalls by their 3D construction relative to the sign, preserve a hard material boundary under perspective, and prohibit return color from occupying the face plane. The prompt test covers a contrasting custom face/return palette; the rendered image still needs a fresh visual check after prompt changes.

**OBSERVED / Task 24 Sign 5 run (2026-10-31):** The updated DAY/NIGHT prompts were submitted once through Project 11 Sign 5; job 6 reached `SUCCEEDED` with both saved images, and Playwright confirmed the switch loads different images with no generation POST. The current saved clean plate is near-frontal and the Composition reads colors from ARTWORK, so this run verifies DAY/NIGHT behavior but does not close the contrasting-color oblique-wall case.

**透视与立体几何（Product Owner 2026-10-30 补充验收）：** 对正视和斜视照片都从已擦除底图读取墙面线条、门窗边界、消失方向与局部墙面法线；2D 放置参考仅表达位置、近似图像占比和旋转，不替代建筑透视。斜视时，字形、背板、安装点处于同一立面，面板随墙面透视缩短，实体厚度沿立面法线呈现，侧面可见程度、遮挡、接触/投影与现有光源一致；正视时避免凭空制造强烈斜角。非墙面类型遵循实际载体表面。所有几何判断仅为视觉效果，不产生可计价的实测尺寸；未校准仍为 `VISUAL_ONLY`。模型提示词无法保证结果正确，真实验收需对正视与明显斜视的 clean plate 各出结果，逐项核对建筑边线、招牌面/侧厚、安装接触、投影和 Logo 保真；不合格结果不得标为通过。

**日夜/迭代：** DAY 与 NIGHT 使用同一冻结 clean plate/artwork/spec/placement；先生成 DAY，再把该结果作为 NIGHT 的几何参照，以减少招牌字形、位置和建筑结构漂移。用户再次调整时，把最新已保存的处理结果与新的对话要求连同原系统模板、clean plate 和 artwork 一起提交，生成新版本；成功后自动保存并更新当前显示指针，历史版本不改写。

**图层：** 未重建的可移动/缩放 2D artwork 和已重建的 3D 结果只在 After；Before 始终为原始照片。拖动对比条露出 Before 时不显示 logo。

## 2026-11-01 并行审计补充（只读）

- **OBSERVED — prompt and request contracts:** selected sign type, material, mounting, lighting, face/return/LED toggles and color source/value reach the frozen prompt spec. It includes user-selected colors, DAY lights-off, an approximately 8 p.m. NIGHT scene, localized illumination falloff, oblique facade attachment, fixed non-sign objects, and matching placement/scale across 2D/DAY/NIGHT. Prompt contract tests passed `42/42`; worker tests passed `15/15`. These tests verify prompt construction and worker guard behavior, not general rendered-image compliance.
- **OBSERVED — Backer Mount:** local generation input now maps `Backer Mount` to an enabled backer using the selected material, Artwork color source, and white fallback. The previous `MOCKUP_BACKER_SPEC_REQUIRED` blocker is no longer current. This is a local implementation finding; it does not claim a new cloud change.
- **OBSERVED — NIGHT output guard:** when sign LEDs are enabled, worker QA rejects uniformly darkened NIGHT output and accepts a synthetic sample with brighter pixels near the sign and darker pixels farther away. This is a placement-bound luminance heuristic; it does not prove that a real light source caused the gradient, that its falloff looks natural, or that other visual requirements passed.
- **INFERRED — remaining output evidence:** current checks do not establish correct face/return color boundaries, no light spill in DAY, exact 2D/DAY/NIGHT position and scale, or perspective-correct geometry on an oblique facade. The localized-light fixture is synthetic, and structural image checks are not semantic preservation proof.
- **INFERRED — oblique placement limitation:** `buildPlacementReference()` axis-aligns the flat artwork over the clean plate; it has no facade quadrilateral/homography. The prompt's exact flat-anchor match and perspective-attached 3D sign cannot both be guaranteed on a strongly oblique wall. Current placement input also fixes rotation to `0`.
- **Next action:** keep 22/24 `IN_REVIEW`. Review existing saved DAY/NIGHT output and available real-photo evidence first; close the remaining gates with visual evidence for selected colors, DAY no-glow, shared 2D/DAY/NIGHT geometry, and oblique facade attachment. Use a new paired generation only if existing saved evidence cannot answer those checks. No cloud SQL or paid generation was performed in this audit.

## 现状差距与验收

- **OBSERVED：** 目前 `mockup-renderer.ts` 是 Canvas 2D 贴图；`SignSpecVersion` 仅保存少量属性。当前 UI 选项不能证明模型会按每个选项生成。2D 放置参数当前仅按照片/artwork 保存在本机浏览器，尚未进入服务端生成输入。
- **INFERRED：** 先扩展版本化 SignSpec 与读写合同，才能保证提示词、模型请求、生成结果和刷新/A→B→A 恢复使用同一套参数。
- **验收：** 两组以上相反配色、至少两类招牌、发光/不发光、背景板/无背景板、两类墙面（其中至少一张正视、一张明显斜视）；验证 prompt/manifest 与 UI 一致、最终结果保留 logo 字形和建筑结构、正/斜视的建筑透视与招牌立体几何相符、DAY/NIGHT 一致、自动保存与迭代可读回。无校准保持 `VISUAL_ONLY`。
- **本轮证据：** `packages/vertical-signage/src/mockup-prompt.ts` 构造器及 27 个定向测试已在包测试 111/111、typecheck、lint 下通过；该结果只证明提示词合同，不代表生成闭环已跑通。
- **下一步：** 对真实照片候选完成固定质量评测；Sign 4 夜景 v1/v2 的玻璃与地面仍偏亮，不能据此批准路由。通过后从 `supabase/schemas/` 生成并审查新前滚迁移，由负责人手动 dry-run、推送和后检。再用 Playwright 在当前选中照片上执行一次 Generate，核对 DAY/NIGHT、自动保存、刷新与 A→B→A。模型付费调用、云端 schema 部署仍遵守仓库阶段门和负责人手动操作边界。
