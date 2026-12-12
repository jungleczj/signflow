# 真实立体招牌 Mockup 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将用户上传的 2D artwork，按当前选定的招牌属性，通过 Gemini 图像模型转换为已擦除照片上的真实立体招牌，自动保存可迭代的日间和夜间效果。

**Architecture:** 以结构化 SignSpec、放置参数和版本化通用提示词为唯一生成输入；将已保存的 clean plate、原始 artwork 和放置参考图作为多模态输入交给 Gemini。模型负责视觉重建、材质与光影；确定性代码负责参数校验、尺寸与位置合同、版本归属和输出保真检查。成功结果保存为新版本并更新当前指针，原始照片与历史版本不覆盖。

**Tech Stack:** Next.js/React、`vertical-signage` 领域包、现有私有 Storage/项目读写契约、服务端 Model Registry 与 Gemini 图像模型。

**Spec:** [Mockup 图片生成与尺寸逻辑规格](../../templates/mockup-pipeline-spec.md)；本计划记录 Product Owner 2026-10-29 至 2026-10-30 对任务 22 的补充决定。现有模板规格偏向确定性 Canvas 渲染；本计划将**视觉像素生成**改为 Gemini 主路径，几何/尺寸/权限及建筑和 Logo 保真约束仍按根 `AGENTS.md` 执行。

## Global Constraints

- 状态：`IN_REVIEW`；这是实施计划，尚未实现或验收。Owner：Mockup / `vertical-signage` engineering；Product Owner 验收视觉效果。
- 只以当前 UI 中用户实际选择的招牌类型、材料、face/return/trim/LED 颜色、照明、背景板/安装、日夜选项和 artwork 生成。紫色 face/LED 与黑色 return **仅是参考图示例**，不能成为默认或固定提示词。
- 输入底图只能是已保存的擦除后照片。未重建的 2D artwork 与生成后的招牌都只在 After 图层；Before 始终是原始照片。
- 位置、尺寸、价格、权限和状态机由确定性代码处理；无校准时产物标记 `VISUAL_ONLY`，不能生成精确报价。
- 保护建筑线、门窗、相邻物体及 artwork 的字形、比例、文字、轮廓；模型结果必须经系统 QA。模型配置、提示词版本、usage、费用与延迟留后台，不回显模型名给最终用户。
- 没有云端 Supabase 代理写入；若实现需要 schema 变更，遵循 `supabase/schemas/` → 新 migration → 负责人手动 forward push。

## 证据、范围与差距

- **OBSERVED / 用户参考：** 图一是可移动的 2D logo，图二为夜间立体发光字，图三为日间立体字。图例选择 face 紫、发光紫、return 黑；用户随后明确要求所有颜色从当前选择动态取值。
- **OBSERVED / 当前代码：** `apps/web/src/lib/projects/mockup-renderer.ts` 用 Canvas 2D 贴 artwork，并用固定夜间覆暗/模糊阴影表现发光；`packages/vertical-signage/src/mockup-domain.ts` 的 `SignSpecVersion` 目前只有单一 sign type、`raceway`、`faceColor`。现有 Composition UI 的更多选项还没有完整进入版本化生成输入。
- **INFERRED / 缺口：** 仅把前端选择拼到一段自由文本会导致保存、复现与属性匹配失真；需要一个经校验的参数快照和稳定的 prompt builder。Canvas 2D 贴图无法承担用户指定的真实立体材质与环境光影。
- **OUR DESIGN / 主路径：** 使用一个覆盖不同立面、材料、招牌类型和照明状态的通用系统模板，针对当前选择填充参数，再把 clean plate + artwork + placement reference 一并发给 Gemini 图像模型。不得针对 Sign 5 或图例颜色写特例。

## 生成输入与参数映射

| 输入                                                                        | 来源                                  | 模型指令与保真约束                                                                                          |
| --------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `cleanPlateVersionId`、图像 hash                                            | 当前照片最新已保存的擦除版本          | 唯一场景底图；DAY 保留未安装区域原像素；NIGHT 保留建筑、环境结构与相机视角，同时转换整张场景的夜间光照      |
| `artworkVersionId`、hash、透明 PNG/SVG                                      | 当前选定并上传的 artwork              | 保留文字、路径、相对比例、负空间和品牌形状；SVG 先安全栅格化为模型可读图，同时保存原 SVG/hash               |
| `signType`、`fabrication`、`materials`                                      | Composition 控件                      | 只表现该类型和工艺对应的厚度、边缘、表面与安装件；无关字段不编造                                            |
| `faceColor`、`returnColor`、`trimColor`、`ledColor`                         | 颜色选择器                            | 使用用户选择的规范化 sRGB 值及可选供应商色号；分别控制字面、侧边、包边和灯光，不能互相代用                  |
| `illuminationMode`、`backgroundEnabled`、`backerMaterial/Color`、`mounting` | 开关、下拉框                          | 条件化生成：关闭发光时无 halo/LED spill；关闭背景板时不添加板；选项缺失时不猜造                             |
| `placement`：中心点、宽度比例、旋转、可选墙面平面/遮挡                      | 用户移动/缩放 2D artwork 后的画布状态 | 先由确定性代码生成放置参考图/轮廓与允许编辑区域；模型必须遵守位置、比例和透视                               |
| `renderMode`：DAY 或 NIGHT                                                  | Night View 选择                       | 两版从相同 clean plate、artwork、spec 和 placement 冻结快照生成，不把 NIGHT 当作 DAY 的再次编辑             |
| `userRefinement`、`parentRenderId`                                          | 用户后续对话                          | 将新要求附加到同一系统模板，并以当前最新已处理图作为编辑目标；同时提供冻结原始 artwork/clean plate 保真参照 |

提交前校验互斥与依赖：例如 `illuminationMode=NONE` 时即使用户预选了 LED 颜色，也不得在画面生成光；`backgroundEnabled=false` 时不得画背景板；不存在 return 的类型不能强制生成侧边。未提供物理尺寸时只传相对画布位置和大小，绝不让模型猜英寸。

当前 UI 的选项映射需要覆盖全项，不能把 12 类招牌统一说成 channel letters：

| UI 类型                                                  | 模板条件段                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Channel Letters、Channel Shape                           | 独立字形/形状、可见厚度和适用的 face/return/LED；不自动添加整体箱体            |
| Cabinet/Lightbox Sign                                    | 整体箱体、面板、边框与箱体安装；按已选照明模式决定面板透光                     |
| Dimensional Letters                                      | 独立立体字与接触阴影；无照明时不附加 LED                                       |
| Monument Sign、Pylon Sign、Blade Sign                    | 各自的独立承载结构与透视；安装方式和背景板须与选择一致，不能凭空添加支柱/刀牌  |
| Vinyl、Vehicle Wrap、Window Graphics、Wall Mural、Banner | 保持对应平面介质的真实视觉；**不伪造立体字或 return**，即使任务名称含“3D 重建” |

灯光映射覆盖 Front-lit、Halo、Combination、Non-illuminated；Mount 覆盖 Flush/Raceway/Backer；材料覆盖 Acrylic/Polycarbonate/Aluminum。Face/Return/LED 的开关与 “From artwork/Custom color” 来源先求出最终规范色值，再进入模板。Beta 类型也必须有独立受控映射与测试；某种组合若没有真实定义，提交前明确阻止并给可操作原因，不能悄悄生成另一种招牌。

### Fabrication 颜色来源互斥与灯光联动（2026-12-12）

**OBSERVED / 已观察**　当前编辑器选择 `Custom color` 会自动打开该行开关，切回 `From artwork` 不会自动关闭。生成时，Face、Return 的开关还决定是否单独制作面板或侧边，LED 开关决定是否发光。关闭部件与保留部件原色有不同效果。

**OUR DESIGN / 修改计划，待确认交互**　仅调整当前 Artwork 的 Face、Return、LED 三行及其与 Lighting 的联动。三行各自独立，同一行的颜色来源互斥。

- [ ] **Face / Return**　推荐取消重复的颜色开关，只保留 `From artwork` 与 `Custom color` 二选一。若保留现有布局，左侧开关只表示自定义改色。选原稿时关闭并锁定开关，不能直接打开。选自定义时自动开启，手动关闭即回到原稿。两种方案都要保留部件是否制作的独立语义，不能因切回原色而移除面板或侧边。
- [ ] **色块**　仅在该行有效且选中自定义时允许编辑。切回原稿可记住上次自定义色，但不向生成或提案传递旧色值。
- [ ] **LED**　保留发光开关。关闭时同步为 `Non-illuminated` 并禁用颜色选项与色块。开启时恢复上次有效灯型，允许原稿色或自定义灯色。选择 `Front-lit`、`Halo`、`Combination` 时同步开启，选择 `Non-illuminated` 时同步关闭。平面招牌按现有规则禁用 Return 和 LED。Night View 只控制是否生成夜景。
- [ ] **验收**　Mockup 负责人先展示两种布局及部件启用方式，待产品负责人确认后实施。逐行验证切换、键盘操作、不同 Artwork 间切换、刷新和历史版本回读。对照界面、实际生成请求和提案用色，确认无残留改色、无错误发光、无部件丢失，且不追改已保存版本。

## 通用参数化提示词模板（英文，完整主提示词）

以下是**模板**，不是包含示例颜色的硬编码提示词。服务端先从版本化 SignSpec 生成经过转义/校验的 `{{...}}` 字段；`{{OPTIONAL_*}}` 由确定性条件分支展开或整段省略。用户补充要求只能进入 `{{USER_REFINEMENT}}`，不得覆盖系统保真规则。

```text
TASK: Create a photorealistic architectural sign mockup by transforming the supplied ARTWORK into a physically believable sign on the supplied CLEAN_PLATE image.

INPUT IMAGES:
1. CLEAN_PLATE is the already-cleaned site photograph and the sole scene base. Do not restore the removed old sign.
2. ARTWORK is the exact logo/lettering reference. Preserve its spelling, glyph shapes, proportions, spacing, alignment, icon shapes, and negative spaces.
3. PLACEMENT_REFERENCE shows the intended location, scale, orientation, and approximate footprint on CLEAN_PLATE. Follow it; do not move or resize the sign.
{{OPTIONAL_CURRENT_RENDER_INPUT}}

SPECIFICATION (all colors are user-selected values, not examples):
- Sign type: {{SIGN_TYPE}}. Fabrication/style: {{FABRICATION}}.
- Face material: {{FACE_MATERIAL}}. Face color: {{FACE_COLOR_SRGB}}{{OPTIONAL_FACE_COLOR_CODE}}.
- Return/side material: {{RETURN_MATERIAL_OR_NOT_APPLICABLE}}. Return/side color: {{RETURN_COLOR_SRGB_OR_NOT_APPLICABLE}}.
- Trim/edge: {{TRIM_DESCRIPTION_OR_NONE}}. Trim color: {{TRIM_COLOR_SRGB_OR_NOT_APPLICABLE}}.
- Installation/mounting: {{MOUNTING_DESCRIPTION}}. Depth/standoff visual target: {{DEPTH_DESCRIPTION_OR_UNSPECIFIED}}.
- Backer/background panel: {{BACKER_DESCRIPTION_OR_EXPLICIT_NONE}}.
- Selected illumination mode (NIGHT only; LEDs stay OFF in DAY): {{ILLUMINATION_MODE}}. LED/light color: {{LED_COLOR_SRGB_OR_NOT_APPLICABLE}}.
- Output view: {{RENDER_MODE}}. Scene lighting: {{SCENE_LIGHTING_INSTRUCTIONS}}.

RECONSTRUCTION:
Turn only the ARTWORK into the specified dimensional sign. Render material response, realistic face/side depth, edge highlights, mounting and contact shadow according to the selected attributes and the existing camera perspective. Preserve local wall texture and camera perspective. Calibrate exposure, white balance, contrast, reflections and shadows for the requested DAY or NIGHT view while keeping architecture and framing unchanged.
{{OPTIONAL_SIGN_TYPE_RULES}}
{{OPTIONAL_MATERIAL_RULES}}
{{OPTIONAL_BACKER_RULES}}
{{OPTIONAL_ILLUMINATION_RULES}}
{{OPTIONAL_FACE_RETURN_COLOR_BOUNDARY_RULES}}

2D/DAY/NIGHT REGISTRATION — HARD REQUIREMENT: Treat the placed 2D artwork defined by PLACEMENT_REFERENCE as the canonical image-space anchor. The front-face silhouettes in 3D DAY and 3D NIGHT must match that 2D placement and each other pixel-for-pixel: identical image-space center, silhouette coordinates, outer bounds, width, height, scale, baseline, orientation, perspective projection and per-glyph positions. Use the same PLACEMENT_REFERENCE and receiving-plane perspective for both 3D views. Do not translate, resize, rotate, reshape or re-space the sign between views. Only environment lighting, exposure and selected light emission may change.

DAY/NIGHT COMPONENT COLORS — HARD REQUIREMENT: Carry the exact same selected sign type, fabrication, material, mounting and component-color assignments into DAY and NIGHT. If a component source is CUSTOM, use that exact selected color on every corresponding fabricated surface; a CUSTOM face color replaces every original ARTWORK color across all front-facing letters, symbols and logo segments. If a source is ARTWORK, preserve its exact per-component artwork color mapping in both views. Never independently recolor a component for DAY or NIGHT. Illumination may change apparent brightness, but must not change material hue or component color assignment. Return color belongs only on narrow extruded sidewalls; it must not spill onto or tint the front face.

DAY VIEW: preserve the original daylight exposure and site colors. Keep edits local to the sign and physically affected nearby surfaces; do not globally recolor or repaint the scene. Show the selected face, return, trim, material, depth, and physically plausible contact shadow. Keep the sign's LED system switched off in DAY, even when a NIGHT lighting mode is selected: no LED emission, halo or light spill. Preserve selected face and return colors as ordinary unlit sign materials.
NIGHT VIEW: use the exact same projected front-face artwork geometry, image-space center, outer bounds, scale, baseline, mounting footprint and materials as the 2D placement and DAY. Convert the entire site photograph into a credible scene around 8 p.m. after sunset: use a deep navy or near-black sky and make the whole environment distinctly darker than DAY, including wall, glass, ground, vegetation and distant surroundings. Match the Task 22 reference's spatially varying exposure: the selected sign light is strongest at its physically illuminated wall area and fades smoothly outward into darker surroundings, while unlit areas remain naturally dark. Keep facade detail legible where ambient, street or sign light reaches it; do not give every corner equal exposure, leave daylight patches, crush the scene to featureless black, or simply apply a uniform dark overlay. Change only environmental exposure and light falloff; keep the sign geometry, selected colors, construction, position and scale unchanged. On an oblique wall, align the sign baseline and mounting assembly to the wall's vanishing directions, even when the baseline is diagonal in image coordinates. Keep the selected mounting interface physically attached to the receiving plane without unexplained floating gaps. If illumination is selected, turn on the sign lighting according to the selected mode and LED color, illuminating only the sign and physically affected nearby surfaces; do not invent unrelated lit windows or spread the sign's LED color across the whole facade. If illumination is disabled, keep it unlit.
Apply only the paragraph for the requested Output view.

PRESERVATION:
Do not change the building outline, roofline, windows, doors, facade seams, neighboring objects, camera framing, or protected site details. Do not invent new letters, logos, sign panels, supports, lights, or decoration that the specification does not request. Do not alter ARTWORK text or geometry. DAY changes stay local to the sign and physically affected surfaces; NIGHT may relight the whole environment while preserving its geometry and contents.
{{OPTIONAL_USER_REFINEMENT}}

OUTPUT: one full-frame edited image at the input aspect ratio, with no labels, measurements, UI handles, masks, red/blue boxes, comparison divider, captions, or watermark.
```

`{{OPTIONAL_SIGN_TYPE_RULES}}` 与 `{{OPTIONAL_MATERIAL_RULES}}` 由**受控映射表**按 UI 枚举展开，不让用户自由文本决定结构。例如 channel letters 用独立字形/return，cabinet/lightbox 用整体箱体；金属、亚克力等材质仅改变可见反射和边缘。发光规则按 `NONE/FRONT_LIT/HALO/BACK_LIT` 等实际支持值条件化；未支持的 UI 选项在接入前明确标为不可生成，不能静默替换成另一类型。面色与 return 色同时启用时，`{{OPTIONAL_FACE_RETURN_COLOR_BOUNDARY_RULES}}` 必须把完整正面限制为用户所选 face 色、只把窄的实体侧壁限制为 return 色；在斜墙透视中按招牌自身的三维表面归属，而不是按屏幕位置分类，并禁止颜色越界、混合或渐变。 `{{OPTIONAL_USER_REFINEMENT}}` 格式为 “Additional user adjustment: …; all preservation and specification rules above remain in force.”

## 调用、保存与迭代闭环

1. 用户调整 2D artwork 的位置/大小，选择属性；界面保持这份 Composition 状态。点击生成后，服务端验证组织/项目/照片/artwork 归属、版本、spec 枚举、颜色和幂等键，冻结输入 manifest。
2. 由冻结输入生成 DAY；如果用户启用 Night View，再把已验收的 DAY 结果作为 `CURRENT_RENDER` 几何参照，连同相同的 clean plate、artwork、放置参考图和 NIGHT 提示词生成夜景。记录 prompt version、输入 hash、模型版本、usage、费用、延迟和 trace id；密钥仅在服务端。
3. Gemini 返回图片后，先保存候选文件与 hash，检查可解码、尺寸/比例、Logo 形状/文字、放置范围、建筑和照片非编辑区域差异。系统 QA 失败保留候选及日志供诊断，但不宣称成功或改动当前可见版本；成功则原子地保存新 render version 并更新当前指针，页面直接展示结果，不增加“使用预览/保存”按钮。
4. 用户不满意时从当前最新**已保存**图继续调整：保持相同系统模板、spec、原始 clean plate、artwork 和 placement；追加用户要求，将最新渲染图作为编辑输入。输出形成新的 immutable version 并覆盖界面的当前指针；原始资料和历史版本仍可追溯。
5. 刷新、照片 A→B→A 或项目重开时，先读取当前已保存版本并显示。Before 始终原始照片；After 始终最新已保存效果。用户拖出 Before 时，2D artwork 和 3D 结果都不可叠在原图上。
6. 供应商失败按有限重试/已评测 fallback/人工队列处理，不重复扣费或重复生成；UI 只显示等待、成功结果或真实失败，技术细节留结构化日志。模型离线评测是路由准入，**不在页面加载时触发，也不应让尚未点击生成的照片进入质量验收状态**。

## 文件边界与实施任务

| 责任                   | 预计文件                                                                                      | 最小可验证结果                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 参数合同与版本         | `packages/vertical-signage/src/mockup-domain.ts`、现有 `supabase-mockup-port.ts`、相应 schema | UI 选择全部进入不可变 manifest，读回与提交一致                        |
| 提示词构建             | 新的 `packages/vertical-signage/src/mockup-prompt.ts` 与单测                                  | 各枚举/颜色/可选段生成稳定 prompt；没有紫/黑固定值或无关板/发光       |
| 图像模型适配与任务     | 服务端 Mockup 应用服务/worker、Model Registry、API 合同测试                                   | clean plate + artwork + placement + prompt 送给 Gemini；失败/重试幂等 |
| 结果验证和版本持久化   | 现有 render asset/Storage 服务、合同与 E2E                                                    | 候选保存、保护检查、成功更新当前指针、失败保留旧图                    |
| 编辑画布与日夜/迭代 UI | `mockups/new/mockup-editor.tsx`、`cleanup-controls.tsx` 与组件/E2E                            | 2D artwork 仅 After，位置/大小可调；DAY/NIGHT 和 A→B→A 正确           |

### Task 1 — 锁定 SignSpec、放置与画布合同

- [ ] 为不同 sign type、材料、face/return/trim/LED 颜色、发光、背景板、安装、日夜和放置写 failing domain/HTTP contract tests，包括“不适用字段不伪造”与 `VISUAL_ONLY`。
- [ ] 扩充版本化类型、校验和持久化字段；若需 schema 变更，仅生成新 migration 交负责人手动部署。
- [ ] 运行定向 domain/HTTP 测试，确认 UI 选择写入后可完整读回、跨照片不串值。

### Task 2 — 落地完整通用提示词模板

- [ ] 为 `buildMockupPrompt(spec, placement, renderMode, refinement?)` 写 failing tests：换任意 face/return/LED 色值会改变相应段、无发光不出现 halo、无背板不出现 panel、日夜来自同一冻结输入、用户文本不覆盖保护条款。
- [ ] 在 vertical pack 中实现上述模板和 sign type/material/illumination 受控条件段，保存 prompt version 与构建输入 hash。
- [ ] 运行 prompt 单测并审阅实际生成文本，覆盖当前 12 类 sign type、4 类 lighting、3 类 mount、3 类 material，以及两种墙面、发光/不发光、背板/无背板和不同颜色组合。

### Task 3 — Gemini 生成、QA 与自动保存

- [ ] 为多图请求、供应商超时、重复提交、候选 QA 拒绝和成功保存写 failing adapter/应用服务合同测试。
- [ ] 通过服务端 Model Registry 调用已通过任务评测的 Gemini 图像模型；只发送已授权的 clean plate/artwork/放置图与完整 prompt。
- [ ] 保存候选、验证结构与 Logo 保真，成功时原子更新当前 render pointer；记录模型和费用但不在 UI 展示供应商细节。
- [ ] 跑合同/集成测试；真实付费调用只在 UI 人工阶段门允许后进行一次授权验证，不做重复付费探测。

### Task 4 — DAY/NIGHT、画布迭代与实际验收

- [ ] 写 failing UI/E2E：2D logo 可移动/缩放且只在 After；比较条 0/50/100% 的 Before 纯原图；成功自动展示保存；A→B→A 与刷新保持最新；二次对话以最新图继续并保留选色。
- [ ] 接入 DAY/NIGHT、进度与后续迭代；已保存版本优先显示；失败保留上一版且给可关闭的简洁错误。
- [ ] 跑定向测试及五视口/控制台/键盘/Reduced Motion 验证；由 Product Owner 对真实照片的两版效果书面验收。

## 验收标准与阶段门

1. **属性匹配：** 改变用户选定的 face、return、LED、材料、类型、背景板或照明，prompt、manifest 和最终视觉都相应变化；例图紫/黑仅用于一个验收 fixture，另用相反配色证明无硬编码。
2. **真实效果：** DAY 有立体厚度、材质、正确侧面与接触阴影；3D DAY 与 NIGHT 的招牌正面投影必须与放置后的 2D artwork 轮廓、位置、大小、透视、字形和安装足迹完全一致，且昼夜彼此像素对齐。用户选择的属性和组件颜色映射在昼夜保持一致；`CUSTOM` face 色覆盖全部正面 logo 部件，`ARTWORK` 则在两种视图保留同一套原始组件配色。斜墙上沿立面透视贴合安装。NIGHT 目标为日落后约晚上 8 点，天空、墙面、玻璃、植被和地面共同变暗，按选定灯光颜色产生物理可信的局部照明。关闭发光时任何模式都没有 LED 辐射。
3. **保真和失败语义：** logo 字形、文字、比例和建筑/门窗边界保护检查通过才显示为成功；QA 失败可诊断但不替换当前图。任何候选结果都留后台可追溯。
4. **持久闭环：** 成功后无保存按钮；刷新、A→B→A、再次编辑后读取最新保存版本。旧版本、clean plate、原图和 artwork 不丢失；幂等重试不产生重复版本。
5. **前后图层：** 2D artwork 与 3D 效果只在 After，Before 原图不含任何叠加；可拖动比较条，位置/大小编辑在切换缩略图后仍保持。
6. **边界：** 无校准仍为 `VISUAL_ONLY`；模型不能决定尺寸、报价、权限或业务状态。系统 QA、固定评测、UI 人工阶段门及云端手动部署要求保留。

## 风险与下一动作

- **模型漂移：** 提示词无法单独保证建筑/Logo 不变；用放置参考图、冻结输入和输出差异/轮廓 QA 限制，失败保留上一版。Owner：Mockup engineering；解除：目标 fixture 与一张授权实图通过 QA/视觉验收。
- **UI 参数与持久化差距：** 当前 `SignSpecVersion` 不足，若不补合同会出现“控件已选但生成忽略”。Owner：vertical-signage/data；解除：Task 1 读回测试与负责人必要迁移后检。
- **单图夜景真实性：** 模型对场景曝光与反射存在不确定性；必须从同一 clean plate 独立生成 DAY/NIGHT 并比对结构。Owner：Mockup engineering；解除：日夜固定测试集和 PO 实图验收。
- **阶段状态：** 本计划不等于实施完成；下一步先确认已有 Mockup UI 人工验收与当前数据接口，再按 Task 1→2→3→4 做最薄闭环。
