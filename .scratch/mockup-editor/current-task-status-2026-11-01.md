# Cleanup / Mockup numbered task status — 2026-11-01

This is the current status snapshot for numbered requests 1–32. It supersedes older status statements in historical appendices where they conflict. Evidence remains labeled as observed implementation/test evidence; it does not imply Product Owner visual acceptance or a real Gemini result unless stated.

## Tasks 1–15

The current Cleanup audit records **11 DONE, 4 IN_REVIEW, 0 BLOCKED**. The four open tasks are:

- **1 — Illuminated-sign cleanup: `IN_REVIEW`.** Sign 5's saved version 14 removed the sign and visible glow, but weak shadow, tone and texture acceptance remains inconclusive.
- **9 — Before/After cold loading: `IN_REVIEW`.** Hot A→B→A is fast, but the latest recorded cold load is about 5–6 seconds against the 1.5-second goal; private asset authorization and Storage transfer are both measured contributors.
- **10 — Seamless wall texture/color after cleanup: `IN_REVIEW`.** Current texture assessment is inconclusive; the single Sign 5 sample does not establish the general case.
- **15 — Loading latest saved image: `IN_REVIEW`.** Saved output persistence is verified, but cold-load target is not met.

Tasks 2–8 and 11–14 are recorded `DONE` with fixture and/or read-only real-page evidence. Task 16's earlier Stitch page request was cancelled and moved to Task 19. Task 17's analysis is tracked separately below.

## Tasks 17–32

|   # | Status                     | Current state / remaining gate                                                                                                                                                                                                                                                                                                                                                                                                           |
| --: | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  17 | `IN_PROGRESS`              | Sign 5 wall-tone/shadow analysis only, per instruction not to change code. Version 14 analysis found bottom-12% brightness −8.57 and lower-left −13.34 against the original; after lower wall vs upper wall was +1.87. Weak-shadow detection and texture remain unproven.                                                                                                                                                                |
|  18 | `DONE`                     | The requested rollback checkpoint was created locally as `11bb226`; no push.                                                                                                                                                                                                                                                                                                                                                             |
|  19 | `IN_REVIEW`                | Composition and related sections were appended to the Mockups surfaces and artwork upload is wired. Five-viewport/real Project 11 visual acceptance and the full reference-match review remain open.                                                                                                                                                                                                                                     |
|  20 | `IN_REVIEW`                | Legacy `?stage=mockups` redirect to `?stage=details#mockups` is implemented and has focused unit/type/lint evidence. Browser verification of the redirect and anchor on the active app remains open.                                                                                                                                                                                                                                     |
|  21 | `IN_REVIEW`                | Shared dropdowns, switches, and color pickers work in local tests; current preferences are browser-local. Cross-device persistence and owner visual acceptance remain open.                                                                                                                                                                                                                                                              |
|  22 | `IN_REVIEW`, P0            | Gemini generation and saved DAY/NIGHT output have succeeded on Project 11 / Sign 5, and the owner said the core generation is basically working. Attribute fidelity, oblique wall attachment, exact 2D/DAY/NIGHT geometry, night exposure and scene preservation still need visual acceptance. No database recheck is currently requested.                                                                                               |
|  23 | `IN_REVIEW`                | Full-width black photo card, square photo corners, external Before/After labels and edge-to-edge comparison passed a local five-viewport Playwright fixture (1/1) plus 20 focused Vitest tests. Product Owner visual acceptance on the current app remains open.                                                                                                                                                                                 |
|  24 | `IN_REVIEW`                | Day/Night prompt and control behavior plus structural safeguards have local tests; an updated oblique real paired render is still needed to verify attachment, colors and strict placement consistency.                                                                                                                                                                                                                                  |
|  25 | **No current task record** | The repository has no numbered request/contract for Task 25. No requirement or status is inferred for this number.                                                                                                                                                                                                                                                                                                                       |
|  26 | `IN_PROGRESS`              | Attribute-driven regeneration is not closed. The reported failure's exact job error/spec snapshot is not yet recorded; local test coverage exists, but no repeated paid request should be used to diagnose it.                                                                                                                                                                                                                           |
|  27 | `NOT_STARTED`              | Photo zoom/detail view.                                                                                                                                                                                                                                                                                                                                                                                                                  |
|  28 | `NOT_STARTED`              | Remove control on 2D/3D artwork hover.                                                                                                                                                                                                                                                                                                                                                                                                   |
|  29 | `IN_REVIEW`                | Photo-scoped artwork upload passes local tests. Owner-run migration rollout and read-only postcheck remain pending.                                                                                                                                                                                                                                                                                                                      |
|  30 | `DONE`                     | Day/Night control height matches Group at desktop and mobile viewports in the recorded Playwright check.                                                                                                                                                                                                                                                                                                                                 |
|  31 | `IN_REVIEW`                | Adjust now submits changed geometry once, avoids a request on unchanged Done, restores placement from saved job readback, and shares placement across Day/Night. Focused fixture test previously passed 1/1; local unit/schema/type/lint checks pass. Owner migration/postcheck and real output review remain. The 2026-11-01 Playwright rerun could not launch Chromium because macOS denied `MachPortRendezvous` before the test body. |
|  32 | `IN_REVIEW`                | This is global logic for every Project in the active authorized organization, not a Project 11 special case. The project-parameterized read projection and set-based Projects-list aggregate contain no Project/Sign/photo hardcoding. Product Owner reported migration `20261101100000` applied; live Project 11 readback now shows 3 mockups in the stage, Survey, and Sign 4/5/6 cards, while Proposal remains 0 proposal-ready under its existing acceptance/calibration rule. The Projects list loaded in Chrome; its activity label is visible but does not independently attribute the timestamp to the mockup. Focused Vitest 78/78, DB contracts 5/5, migration validator, Web typecheck, targeted ESLint, and task-scoped formatting pass. Five live Details viewports have zero horizontal overflow. Playwright could not launch Chromium due macOS denial before test body; manual live readback verifies the deployed read path. |

## Highest-impact open work

1. **Task 26:** capture the failed regeneration's safe error code and frozen spec, then fix the actual failing boundary.
2. **Task 22 / 24 / 31:** finish the requested real-image visual checks for selected attributes, oblique attachment, Day/Night alignment and adjustment persistence.
3. **Tasks 9 / 15:** cold image loading remains several seconds, above the 1.5-second target.
4. **Tasks 1 / 10 / 17:** Sign 5 cleanup wall tone, weak shadow and texture quality are not yet proven.
5. **Task 23:** code and fixture acceptance are complete; Product Owner visual review remains open.

Current audit basis: `.scratch/cleanup-sign-removal/tasks-1-16.md`, `.scratch/mockup-editor/22-3d-sign-reconstruction-plan.md`, task contracts 16, 19–24, 26, 29–31, and their recorded verification evidence. Task 25 has no source record in those files.

## 2026-11-09 Task 48 mock 更新失败（追加）

- **Owner：**Codex（本地生成服务连通性）；Product Owner（真实生成图验收）。
- **Status：**IN_PROGRESS。
- **Acceptance：**更新请求能到达图像供应商；成功时新 Mockup 持久化并在刷新后读回；失败时保留旧保存图并显示可操作的失败状态。
- **OBSERVED 根因：**本机 job 19 / trace `9d092cc5-c5ef-4aae-a29b-180380d9bb18` 在 provider `FETCH` 阶段以 `CONNECT` 失败，耗时约 10.4s；因此没有新图可保存，保留旧图符合当前数据保护行为。失败当时开发服务未配置代理环境，而 Node `fetch` 默认未启用环境代理。本机代理 `127.0.0.1:7897` 当前监听；以 Node `--use-env-proxy` 对供应商域名做不带 key 的 HEAD，返回 HTTP 404，证明网络出口可达且没有触发生成/计费。
- **处理：**已停止无代理的 Next dev 进程，并以 `NODE_OPTIONS=--use-env-proxy`、`HTTP_PROXY/HTTPS_PROXY=http://127.0.0.1:7897`、`NO_PROXY=localhost,127.0.0.1` 重启；Next 15.5.2 报告 `Ready in 1324ms`。未修改应用代码、未重试付费生成。
- **下一步：**经产品页面对原目标发起一次受控 Generate，并确认任务成功、新 DAY/NIGHT 资产保存及刷新读回；现有 job 19 保持失败且不自动重试。

## 2026-11-09 Task 48 真实生成与刷新读回（追加）

- **Status：**DONE。
- **OBSERVED：**仅点击一次 `Update Mockup`，Project 11 / Sign 1 / photo 10 创建 job 20。DAY 与 NIGHT 的 provider、QA、storage 阶段均 `ok`，complete 与 scheduled callback 均 `ok`；没有重复提交。
- **刷新验收：**刷新 `/projects/11/mockups/new?signId=24` 后，服务端通过 generation `read_rpc` 与 `read_sign` 重新读取 job 20；保存图片资源 GET 返回 HTTP 200，页面显示 DAY 预览。刷新后的全页截图：`/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/outputs/signflow-task48-mockup.jpg`。
- **根因修复：**开发服务使用 `NODE_OPTIONS=--use-env-proxy` 与本机代理环境后，原 `FETCH/CONNECT` 故障消失。当前本地服务可更新 mock；未来若重启服务，仍需带同一组代理环境变量。
- **范围/费用：**没有改应用源码；本轮只发起上述一次已成功的 DAY/NIGHT 生成。未运行自动化测试。


## 2026-11-11 Task 42 替换后恢复入口真实缺口与本地闭环（追加）

- **OBSERVED：**替换Artwork后原job恢复引用未登记；既有恢复夹具提前seed localStorage，未覆盖真实替换产生入口。浏览器回归进一步发现乐观workspace保留旧currentJobId，晚到读取可重新缓存旧3D并清除刚登记的归档。
- **IMPLEMENTED / OUR DESIGN：**普通Upload与Crop在POST确认成功后立即登记该照片旧job引用、失效缓存并仅清除匹配photo/expected job的current摘要；取消/失败不登记，GET读回失败保留已提交恢复入口。其他照片与不可变历史不改。
- **当前diff证据：**主代理定向Vitest 5文件52/52、DB静态合同20/20、Web typecheck、目标ESLint/Prettier/diff检查退出0；独立代理以无seed归档的普通Upload与Crop夹具验证取消→替换→A→B→A→刷新→原Artwork+3D恢复，2/2、14.7s。全部夹具API拦截，非云端事务验收。独立审查代理因额度限制中止，主代理完成成功/失败、照片范围与恢复权限边界复核。
- **范围/下一动作：**#42保持IN_PROGRESS；Owner Codex/Tech Lead。真实已有3D替换/配对恢复仍待指定可恢复照片验收；清理浏览器存储或换浏览器后的恢复发现不由本轮保证。证据与最小可逆增量见[本轮证据](./evaluation/task42-restore-reference-2026-11-11.md)。源文件与历史未提交功能交织，不能混合提交；本轮仅将已验证最小补丁和证据单独归档为本地检查点，不称源码已完整提交。


## 2026-11-11 Task 47 贴墙接触与最终 DAY 参考纠正（追加）

- **负责人反馈：**job42 NIGHT不接受，原话“3D 招牌不真实，像浮在墙上”；不保存该候选。
- **OBSERVED / IMPLEMENTED：**新增回归先复现DAY合成削弱模型侧壁/接触像素，现保留窄接触内核后在原截止边界内羽化；NIGHT Halo路径与远处保护区不扩大，不额外绘制二维阴影/光。另新增Worker回归复现NIGHT CURRENT_RENDER取raw patch而非已保存DAY；现从最终mergedDay裁同一ROI传入NIGHT，实际像素hash与保存图一致，Provider请求数量保持2次。
- **当前diff验证：**Worker/ROI 2文件52/52；Web typecheck、限定ESLint/Prettier、目标diff检查退出0。明确保留模型原生侧壁/接触与墙面纹理，不替换成固定Logo/项目/色值专用分支。完整命令、红绿与最小可逆增量见[本轮证据](./evaluation/task47-contact-and-day-reference-2026-11-11.md)。本轮未调用付费模型，没有新依赖/供应商或云端DDL。
- **未完成/下一动作：**#47保持IN_REVIEW；Owner Codex/Imaging。实图扁平、绿色字面均匀和红光轮廓仍有模型自身风险，缺job42原始patch，不能将两个代码缺陷认作全部原因。当前spec缺真实挤出/离墙/墙平面输入，参考图片不等于几何锁。连续失败后停止同路径付费重试；先验证同一可追溯几何/安装输入的局部样例和侧壁、接触遮挡、材质受光，再做新图产品验收；无可靠尺寸保留VISUAL_ONLY。源文件仍与历史未提交功能交织，本轮单独归档已验证增量和证据，不以文档检查点冒充源码完整提交或真实感已修复。


## 2026-11-12 Add Line / Add Text 截图需求启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。本轮为现有 Mockup 阶段内的明确 UI 需求，未新开阶段。
- **OBSERVED：**负责人截图1要求 Text Lines 的新增/删除/排序、Primary、每行 sign type、文字输入、字体、七档字重、Outline、Spacing，以及选定 sign type 后的 Fabrication。截图2要求移除颜色复核提示文字及 Review DAY/NIGHT candidate、Save reviewed mockup 操作；不改变 MANUAL_REVIEW 或保存规则。
- **并行预检：**主代理拥有新文字UI与两个现有入口接入/截图2局部移除；独立代理只读核对文字到Artwork/生成合同；另一代理仅拥有新 mockup-text-lines-model.ts 与其测试。无共享文件写、云端DB写、付费生成或新依赖。汇合门为真实组件交互、五视口与已有Composition回归。
- **验收合同 / OUR DESIGN：**Add Text 与 Add Line 打开同一行编辑器；文字、字体/字重、描边、间距立即预览；行独立配置、鼠标及键盘排序、删除与焦点恢复；草稿按Project/Sign/Photo隔离并刷新恢复。复用现有Vuely-first token。截图的Roboto改用仓库已有Inter及系统字体，不引入字体网络请求。
- **边界：**现有生成合同仅消费一个已上传Artwork和一套spec，不支持TextElement[]。按AGENTS.md UI-first门，本轮先交可操作UI/本地草稿，未验收不启用文字驱动的云端写或付费生成，不将文字草稿冒充已生成Mockup；既有Artwork生成仍保留。文字发布前转path/独立spec到生成的接入作为视觉验收后的下一动作，owner Codex。
- **下一动作：**先用失败用例证明按钮缺口，完成最小实现与当前diff验证；本轮不更改其它可见UI。

## 2026-11-12 Add Line / Add Text 与截图2定向验证（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`，等待 Product Owner 书面 UI 验收；未把本地文字草稿宣称为已保存或已生成的 Mockup。
- **IMPLEMENTED / OUR DESIGN：**两个入口已共用文字行编辑器；新增/删除/Primary、拖拽与键盘排序、独立sign type、字体/七字重、Outline/Spacing及Fabrication草稿齐备；按Project/Sign/Photo存取，切换和刷新恢复；整行Canvas PNG在主照片和放大预览一致，照片内删除同步文字行。字体使用已有Inter/系统字体；无新依赖、云端写或付费调用。文字草稿不冒充ArtworkVersion，Generate明确拦截未接入的文字输入，既有单Artwork路径保留。
- **截图2：**仅隐藏指定颜色复核状态的说明、Review DAY/NIGHT candidate与Save reviewed mockup；未改任务状态、QA、保存指针或自动接受候选。其它错误与复核状态不变。
- **当前diff证据：**7文件83项定向测试、6/6浏览器检查、pnpm lint与pnpm typecheck退出0。五视口横向溢出0/5、console/pageerror 0/5、固定导航偏移≤1px、焦点与Reduced Motion通过。浏览器检查含真实PNG解码、完整Latin/Arabic text run字距测量、放大、删除/焦点、A→B→A与刷新恢复；所有API非GET请求被fixture拦截，writes=[]。审查发现的zoom漏文字与逐字素破坏shaping均已修正并重测。完整命令/三方核对/边界见[UI证据合同](../../docs/ui-evidence/mockup-text-lines-2026-11-12.md)，产物位于evaluation/text-lines-2026-11-12/。
- **既有失败保留：**代理初次全Web基线运行另见mockup-bottom-layout.test.ts移动CSS检查、server-project-dependencies.cleanup.test.ts缺server-only；未改/跳过/放宽。两项不在本次83项定向集合中，不宣称全仓测试通过。
- **下一动作 / owner：**Product Owner验收截图1文字区域；Codex随后接TextElement持久化/发布前path和逐行fabrication生成合同，当前不消耗真实租户数据或模型预算。现有主编辑器与大量历史未提交改动交织；仅独立新模块可安全checkpoint，不混合提交其它任务。


## 2026-11-12 Add Line 卡片样式与控件高度反馈启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。本轮仅纠正现有文字UI，不启动新阶段或真实文字生成。
- **OBSERVED — 用户最新要求：**展开卡片的样式、颜色和背景尽量与Artwork一致；文字输入只调整高度、宽度不变，且高度要与下拉框相同；新截图明确Fabrication为Halo / Flush Mount / Acrylic三个纵向排列、无左侧文字标签的下拉框。
- **并行预检：**主代理独占mockup-text-lines.tsx/.module.css与测试/证据/台账写入；独立代理只读对照Artwork实际class/token和最小验收。无共享写、数据库写、模型调用或新依赖。
- **最小合同 / OUR DESIGN：**卡片复用Artwork的surface/border/10px圆角；输入与三个Fabrication下拉按Artwork32px制作选项等高，保留输入原宽度；Fabrication在新增行后即显示并可选择，不再被尚未选择sign type隐藏，保留按行独立草稿。三个下拉纵向排列并保留可访问名称。
- **下一动作：**用定向用例验证未选sign type时三个选项仍显示，再改最小CSS/可见条件；浏览器实测高度、颜色/背景、五视口、键盘与草稿恢复；当前diff验证后仅提交本轮可分离修改。


## 2026-11-13 Add Line 卡片、Fabrication 与等高输入验收（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`，本轮视觉反馈已实现，待Product Owner目视接受。文字真实生成仍按原门禁未启用，不把本轮样式修正当作云端业务完成。
- **IMPLEMENTED / OUR DESIGN：**文字卡片使用与Artwork相同的白色surface、border和10px圆角；输入宽度及20px文字字号保持，外部高度42px降为32px，与下拉框等高。Fabrication按新截图无左侧可见标签、纵向显示Halo / Flush Mount / Acrylic三个下拉，新增行后即能选择；可访问名称与各行草稿独立性保留。
- **并行资源实际情况：**本轮只读审查代理因usage allocation用尽未执行；主代理自行完成实际Artwork卡片对照，没有将未执行的代理包记为完成。无云端DB写、模型调用、依赖或其它页面改动。
- **当前diff验证：**75项定向测试、6/6浏览器检查、pnpm lint和pnpm typecheck退出0。五视口实测输入与下拉全部32px；文字卡片背景rgb(255,255,255)、border rgb(214,211,209)、圆角10px与同页真实Artwork fixture卡片一致；宽度公式未变。横向溢出0/5、console/pageerror0/5、固定导航偏移0、键盘焦点/Reduced Motion通过，writes=[]。产物evaluation/text-lines-style-2026-11-13/；精确命令与前置失败原因见[追加UI证据](../../docs/ui-evidence/mockup-text-lines-2026-11-12.md#2026-11-13-card-and-control-height-correction)。
- **验证前置修正：**首次tsc与Next启动生成types竞争导致TS6053，生成稳定后原命令通过。旧浏览器流程补齐zoom按钮hover状态、异步PNG与剩余line ID一致性等待后通过，未force/skip或删减断言。
- **提交边界 / 下一动作：**仅提交本轮文字组件/CSS/组件合同测试、证据与台账追加；主编辑器已有交织变更及上一轮未提交的完整E2E fixture继续保留，不混入本轮commit。Product Owner复核新的五视口文字区域。

## 2026-11-13 Text Lines 真实生成实施启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。负责人回复“可以，开始 shis”，按上下文“开始实施”记录为现有文字UI书面验收并授权接入真实生成；仍属当前Mockup阶段，不启动下一产品阶段。
- **并行预检 / 文件所有权：**domain代理独占新composition合同与shared prompt；字体代理独占新path renderer/测试/类型/许可；worker代理独占worker和其测试；主代理拥有准备API/客户端/现有编辑器集成、依赖安装、计划/证据/台账。共享接口已明确，SQL/付费调用无并行副作用，汇合后主代理统一回归。
- **任务合同 / OUR DESIGN：**文字先由准确冻结字体转path，再与已授权Artwork合成一份不可变SVG；每行spec/位置/字体与path hash嵌套现有manifest.spec.composition，复用JSONB原样读回，无DDL。整份组合使用现有有限日夜生成，不按行增加付费调用；worker不得套Primary统一着色。APPEND保留源Artwork，但同样会归档当前Mockup，必须复用既有确认与expected-current冲突门，不能静默执行。
- **字体边界：**默认先支持仓库真实Inter400/500/600/700，缺少准确字体/字重/字形/复杂布局时，在上传/付费前明确失败并保留草稿；不把Canvas hash冒充path hash、不静默换字体。新增精确fontkit2.0.4动机/许可/成本/安全/替代见ADR-0007。
- **计划 / 下一动作：**见docs/superpowers/plans/2026-11-13-text-lines-generation.md，先红后绿实现最薄默认Inter文字→组合资产→生成→冻结输入读回。无真实租户写、云端migration或付费生成已由本条记录发生。

## 2026-11-13 Text Lines 生成接入与本地闭环验证（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。已接受的UI保持；当前工作区已接通文字→准确字体path→组合Artwork→既有生成API→冻结输入回读。本地证明不冒充真实租户持久写/付费结果/生成图产品验收，不启动下一阶段。
- **OUR DESIGN / 实现：**每行保存字体/字重/Outline/Spacing/颜色/Fabrication/placement及font/path hash；可混合原Logo或纯文字，组合只上传一份。准备API校验actor/membership/project/sign/photo与源hash；排队前服务端重建相同路径与资产快照。APPEND复用现有替换确认、expected-current、幂等和恢复引用；Keep/切图不上传，失败保留草稿，刷新重试复用活动组合资产。worker逐元素颜色/照明QA，不把Primary颜色套到其它行，不按行增加模型请求。
- **OBSERVED / 回归修正：**真实path SVG旧density144会放大而拒绝冻结尺寸，组合改为72；字体验证与路径哈希在真实Sharp输入上测试。浏览器发现并修复root barrel带Node代码、过滤数组不稳定引发render循环、回读把Primary spec套到Logo、review候选被本地草稿挡住。生产构建发现既有SVG尺寸RegExp的backtick转义被minifier错误输出，保留regex hex转义后构建成功。未改其它页面可见UI。
- **当前diff验证：**vertical-signage214/214；Web定向242/242；Playwright12/12（纯文字、两行+Logo、空缓存回读/重复生成、失败重试、取消/替换、切图、候选图与删除后Logo路径、五视口）。pnpm lint/typecheck各6任务退出0；优化生产build退出0，两个API trace都包含四个Inter字体。五视口高度仍32px、卡片与Artwork一致、零横向溢出/console错误与键盘/Reduced Motion证据保留。精确命令/产物见evaluation/text-generation-2026-11-13/verification.md、local-flow.json、build-font-traces.json及原style截图JSON。
- **并行实际情况：**三个独立包产出已由主代理读取代码、集成并重跑；后续代理额度限制无法提供独立最终审查，主代理完成差异与边界审查，不将不可用审查记为已执行。无云端DB写、migration、发布/push或付费调用。
- **提交边界：**保留原有未提交任务。逐文件cached patch检查证实editor/worker/generation与旧任务交织，不能把整文件混入commit。可分离新模块、domain新增合同/prompt、依赖、字体许可、UI回读模块、测试/证据与本条记录本地checkpoint；交织部分已精确归档integration-only.patch.gz与before/after SHA256，不宣称该checkpoint是独立完整功能分支。
- **剩余验收 / owner / 影响 / 下一动作：**Product Owner目视实际生成输出、Codex在明确预算下完成一次真实会员/存储/模型/回读验证；解除前不认定云端文字生成已实测。准确可发布字体当前Inter400/500/600/700；Arial/Georgia/其它字重或缺字/复杂布局会提前明确失败并保留草稿。未知3D Return、颜色或混合NIGHT仍按既有QA人工检查，不自动保存。

## 2026-11-13 图像模型成本调研（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户要求调研Gemini以外更划算的图像模型；交付为官方API费率、可编辑性、多参考输入费用和同口径预算，不是换模型实施或生成质量验收。
- **并行预检 / 实际：**主代理只读查欧美候选/Google基线/当前3–5参考调用；独立代理并行查国内候选/地域/规格，均已返回官方链接；主代理独占新研究文件与本条追加。无共享源码写、云端写或付费副作用。
- **OBSERVED / 结果：**官方FLUX3Klein 1K$0.009、2K$0.014且参考图包含价；Ideogram4.5编辑VeryLow$0.008/Low$0.03；Qwen2.1Turbo北京/美国入口¥0.10；Seedream5Flash¥0.12且输入免费；Hy3.5Preview1K/2K约¥0.15。FLUX2Pro多参考另计MP，4参考1MP输出算例$0.09；不能与其$0.03文生图起价混淆。OpenAI旧mini已计划12月1日关闭，不建议新接。完整价格/来源/获取限制见docs/research/mockup-image-api-pricing-2026-11-13.md。
- **验证 / 边界：**2026-11-13直接官方页或官方索引，币种/分辨率/质量档/输出与输入计价分开；预算仅算每套DAY+NIGHT2次输出，不冒充当前生产账单或实测合格成本。未切换模型、修改注册表、安装依赖、调用付费API或上传客户图片。
- **下一动作 / owner / 解除条件：**Product Owner决定候选及评测预算，Codex再用冻结招牌集比较质量、时延、重试与cost_per_accepted_result；候选未过评测前维持现有主/备模型。本次调研单独本地提交，不混入原交织代码。

## 2026-11-13 主流图像模型价格与效果扩展交付（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户追加“哪个效果最好”“所有主流模型、价格和效果”，本轮继续只读调研，不启动选型实施或新阶段。
- **并行实际：**国内、海外、独立榜单三个只读包已返回官方来源；主代理核对价格、档位与计算并独占研究文件。最终额外独立文档复审因代理usage limit未执行，由主代理人工完成，不记作独立复审通过。
- **OBSERVED / 交付：**研究补齐OpenAI、Google、BFL、Seedream、Qwen、MiniMax、Meta、Microsoft、xAI、Krea、Ideogram、BRIA、Luma、Stability、Recraft、Adobe、Runway、Wan、Hy、Kling、HiDream、Leonardo、Reve、Midjourney、Z-Image、百度，并标Imagen/Nova Canvas等退役。官方价与AA/Arena效果分开；未知直连报价、会员费、参考费、区域和质量档均明确标识。质量上限为GPT2.5/2.6第一梯队是榜单观察，不是本项目实测。
- **当前diff验证：**`pnpm exec prettier --check docs/research/mockup-image-api-pricing-2026-11-13.md`退出0；Python逐项复算10项预算/百分比/像素计价算术退出0，51个唯一来源URL；主代理逐行审查质量档/编辑输入费与未知项。文档只读研究无需产品回归，未调用模型或上传客户图。
- **三方核对：**无UI变更、无需改变Vuely合同；沿用仓库固定集、冻结hash、几何保护及cost_per_accepted_result规则；当前产物只证明价格/能力/公开榜单研究，不证明真实API账号可用或招牌质量。
- **剩余项 / owner / 影响 / 下一动作：**Product Owner审阅调研并决定候选和预算；Codex再用同一冻结招牌集测质量、实际总价、重试和时延。Adobe/MAI/Leonardo/Reve精确直连单价及Luma美元换算仍需相应账户报价；未知项不阻断本轮研究交付，但未核前不作生产成本承诺。未改Model Registry、路由、供应商或代码；仅本轮研究及台账追加本地提交、不push。

## 2026-11-13 人民币单张成本归一与当前型号核对（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户要求所有价格使用同一单位，随后询问项目是否调用Nano Banana2.1；延续本轮研究，不更改产品或模型路由。
- **合同 / 并行预检：**主代理独占研究报告/台账、统一人民币元/输出张和限定云端SELECT；独立只读包核对四参考公式/分辨率/质量档。无共享写、付费图像调用或租户数据读取。独立包已完成，指出Muse无原生2K、Seed5.5按总像素、四输入包含源店面、Ideogram编辑High另价，均已体现在报告。
- **OBSERVED / 汇率来源：**CFETS官方搜索索引记录2026-11-13 09:15 USD/CNY中间价6.7152，主代理检索核到；独立包未取得同日数值，不冒充双重确认。动态官网正文没有返回报价，报告明确标注获取方式。按该统一测算汇率用Decimal换算，银行实际结算/手续费另计。
- **交付 / INFERRED：**补25行1K/2K输出人民币价格、14行总共4输入+1输出人民币模型费、18行明确配置/厂商/榜单样例。未知token/credit/会员单张成本不硬算。Nano Banana2.1输出预算1K ¥0.2256、2K ¥0.3384、4K ¥0.7588，另计输入/思考；不能用Gemini3.1Flash或旧Pro当当前账单。
- **OBSERVED / 当前云端：**核对唯一linked项目ref后，`supabase db query --linked`限定SELECT route_key/provider/model_id/status及两个image_size标量，返回image.mockup.generate / GOOGLE / gemini-nano-banana-2.1 / PENDING_EVALUATION，image_size标量为空。原目录CLI配置local_smtp解析失败，临时最小配置避免修改仓库；沙箱DNS失败后提升只读网络查询退出0。无DDL/DML/迁移或Model Registry修改，未打印secret/token/PII。代码只传aspectRatio、未显式imageSize；PENDING候选固定2.1，但不能宣称所有APPROVED模型分支永久只允许2.1。
- **定向验证：**Decimal逐行生成57行换算/已知输入算式，关键Nano1K/2K/4K、Seed5.5四参考及GrokMedium四参考断言退出0；独立包14行四参考核算一致。`pnpm exec prettier --check docs/research/mockup-image-api-pricing-2026-11-13.md`及目标`git diff --check`退出0；最终格式化后重跑并隔离暂存。无代码变更，不将研究验证说成成片实测。
- **风险门 / 下一动作：**统一币种消除美元/人民币混比，仍不抹平质量档、分辨率和输入差异。未知报价/合格率由供应商账户报价及后续固定集测试解除，owner Codex；Product Owner选择预算。仅本轮研究追加与台账追加本地提交，不push、不启动付费测试。

## 2026-11-13 字节与Google比较口径澄清（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户质疑是否换汇及字节为何更贵；本轮只解释/纠正比较展示，无模型/代码改动。
- **并行预检 / 合同：**核心为同一1K输出的汇率与输入费复算；官方价格读取和本地Decimal计算为独立只读检查，文档/台账由主代理独占。没有必要拆出共享比较结论的文件写任务或付费调用。
- **OBSERVED / 验证：**再次核官方火山价格页5.5输入¥0.05/输出≤2.61MP ¥0.13、Flash输入免费/输出¥0.12；Google2.1输出USD0.0336。Decimal复算USD0.0336×6.7152=¥0.22563072，5.5四参考为¥0.33；退出0。Prettier check和目标diff check退出0。
- **INFERRED / 修正：**汇率已换算，原聊天表混列字节含输入总额与Google输出下限，虽标至少仍易误导。不能据此断言5.5实际总费更高；需Google实际usage。报告新增显著澄清。Flash ¥0.12在该条件下低于Google输出下限，不等同质量结论。未知Google输入/思考费用仍由真实usage解除，owner Codex。

## 2026-11-13 Gemini3.8Flash收费及36倍调用增幅只读排查（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。用户询问3.8Flash为何收费，并报告调用量增36倍；已核用途及聚合记录，但缺指标/窗口/基数，不能宣称根因或修复。已异步询问请求次数/token/费用及对比时间段。
- **并行预检 / 实际：**主代理独占云端限定SELECT、Cleanup历史检测和报告/证据/台账；独立只读包查照片分类触发、缓存与重试，已汇合。无共享源码写、付费请求或租户内容读取。
- **OBSERVED / 结果：**云端image.photo.scene_classify及旧image.cleanup.detect为gemini-3.8-flash；Cleanup生成/精修与Mockup生成是NanoBanana2.1。PHOTO上传后会尝试分类，Generate前ensure补分类；已分类直接返回，20次轮询是DB读取，不是20次模型调用；单次分类一次fetch，已提交且结果不确定不自动重发。缓存按root版本，非跨独立root全局hash去重。分类未保存usageMetadata，不能重算实际token费用。
- **OBSERVED / 云端证据：**唯一linked项目正确ref已核，2026-11-13T11:32:19Z SELECT聚合最近30天：34个旧Flash DETECT job，12个保存成功请求usage（10-25五个/10-26七个）；失败/取消/复核usage为0不代表未收费。分类call-start 2条，11-10/11-11 UTC各1，均保存结果；两个root同一hash。只证明有限应用记录，不是Google项目所有请求或36倍归因。临时最小配置只读命令退出0，无业务DDL/DML/迁移/模型配置修改；无secret、PII、客户图片/提示词输出。
- **当前diff验证：**聚合JSON与SELECT-only SQL、五个相关源码hash落evaluation/model-billing-audit-2026-11-13/；Python断言34/12/2/2/0退出0；Prettier check（三个研究/JSON文件）及目标git diff check退出0。没有代码改动，不运行付费复现或将静态审查冒充缓存实测。
- **未闭合 / owner / 影响 / 下一动作：**Product Owner补Google控制台同一模型的指标、两个窗口和绝对值；Codex再对账应用时间线及未覆盖的本地脚本/共享key/失败请求。36倍根因仍未知，不据2条分类断言账单无异常；未盲目关功能/换模型。只读研究证据先独立本地提交，状态保留IN_PROGRESS，不push。

## 2026-11-13 Gemini服务端密钥替换（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。负责人明确要求将本项目全部Gemini API密钥替换为本轮提供的新值。密钥正文、前后缀、指纹不进入台账/源码/提交；本记录只保留范围与验证。
- **并行预检 / 实际：**主代理独占私密配置、进程重启及本条追加；独立代理只读源码和运行文档，未读取.env或接触密钥。全项目含ignored的.env文件扫描确认只有apps/web/.env.local的一条GEMINI_API_KEY含实际配置；.env.example为空模板。未发现Vercel链接/Supabase Functions或第二份Gemini secret store。Google Maps/Places变量不用于Gemini，保持原值。
- **实施 / OUR DESIGN：**原子替换Git忽略且未跟踪的apps/web/.env.local中唯一GEMINI_API_KEY，权限0600，脱敏前后对比确认其余配置逐字节不变。Cleanup检测/生成/精修、Mockup日夜出图、照片分类、preview和评测脚本共用该变量；独立Cleanup worker启动脚本也加载同文件，本次进程清点无独立worker在运行。
- **当前验证：**使用当前Next依赖实际@next/env加载后，与私密配置中的新值内存比较匹配，退出0且不输出值；新密钥不出现在任何Git跟踪文件，忽略规则和0600检查退出0。首次验证路径未匹配pnpm依赖布局，改由next自身createRequire解析后通过，未安装依赖或改源码。
- **重载 / 健康：**核实旧开发launcher属于本工作区后SIGTERM正常退出；沙箱内启动因监听EPERM失败，提升后pnpm dev恢复3000，Next显示已加载.env.local并Ready。受限网络curl000不视作应用故障；提升后的只读GET / HTTP200、监听PID28918。本轮未调用任何模型/生成API，未证明新凭据在Google端的权限或余额。
- **交付边界：**本次仅本地项目秘密配置替换和服务重启，无供应商/路由/Registry/DB修改、无发布/push。只提交这条脱敏台账，不提交密钥文件或其它未完成变更；原36倍增幅归因仍待用户账单指标/时间窗，不能因换key就声称成本问题已修复。

## 2026-11-13 Composition卡片独立生成与文字故障排查（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。用户要求每个Composition卡片右上角增加Generate Mockup，并测试修复文字招牌无法生成；不改变其它页面和布局。
- **任务合同 / OUR DESIGN：**卡片按钮只提交当前Artwork或当前文字行，保留其原画布位置与既有Night View；底部按钮继续提交整套Composition。重复点击/运行中禁用，空文字禁用。先复现失败边界，再作最小修复；不得把内存queue fixture说成真实付费出图。
- **并行预检：**主代理独占mockup-editor.tsx、共用卡片CSS、集成测试/证据/台账；text_line_model独占mockup-text-lines三个组件/样式/测试文件；text_contract_audit只读诊断文字准备/上传/生成链路。共享云端、付费调用与同文件写均不并行。汇合点为真实HTTP handler的隔离E2E、lint/typecheck及diff审查。
- **对标证据 / OBSERVED：**已回看Vuely 11-text-raceway contact sheet及docs/ui-evidence/mockup-text-lines-2026-11-12.md；原图没有逐卡生成按钮，新增位置与作用是用户本轮明确要求（OUR DESIGN），复用现有卡片颜色/按钮token。
- **验证边界 / OBSERVED：**CUA返回Local browser use is disabled in Work settings；不可读取或绕过真实浏览器会话。先使用现有Playwright软件测试harness，真实用户失败码已异步询问；无云端写/付费调用。

- **2026-11-13追加范围 / IN_PROGRESS：**用户报告Sign3之前生成的3D又显示2D。只读发现canvasGeneratedImageUrl被非匹配本地文字草稿清空，仍存在的生成结果因此被原图+2D预览替代（INFERRED，尚未读取Sign3内容）。补充合同：已有有效生成结果在添加/编辑/刷新文字草稿时保持显示，放大图一致；无云端写或重新付费生成。先用隔离fixture复现再最小修复。

- **2026-11-14追加范围 / 合同：**用户要求艺术/广告类字体。独立字体包负责5款官方开源TTF、OFL、固定文件/hash及真实路径渲染；主代理负责选择时使用该字体真实400字重、浏览器加载/预览和生成E2E。不新增依赖、不替换模型，字体不只增加下拉名称。既有Arial/Georgia预览范围不擅自冒充可发布。
- **OBSERVED / 3D红测试：**saved旧Artwork结果加载正常；添加文字草稿后After src从保存结果hash变成原图hash，隔离Playwright红测退出1，证明显示级回退；不据此宣称读取了Sign3或其资产已丢失。修复合同为保留已有有效结果及候选，明确placement编辑仍可进入2D。旧review测试删除草稿后清空结果的断言随本轮用户要求更新为保留结果，仍验证重新生成原Logo无composition。


## 2026-11-14 全量状态同步（追加；覆盖旧状态快照）

**范围与方法 / OBSERVED：**按编号核对旧表及后续逐日证据，采用最新有依据的记录。编号 1–53 中有 **48 项已登记**：14 `DONE`、24 `IN_REVIEW`、9 `IN_PROGRESS`、1 `DEFERRED`；25、33、34、36、37 没有独立任务记录，不计为待办。旧表遗漏了 #22 的独立范围，#48 也曾在后续故障后重新打开；本节的统计取代旧表头数字，旧表及历史追加不覆盖。

| 当前状态 | 编号 | 说明 |
| --- | --- | --- |
| `DONE` | 2–8、11–14、18、30、41 | 沿用已有关闭证据；#41 已取得视觉接受。 |
| `IN_REVIEW` | 1、10、17、19–24、27、29、31、32、35、38、39、44–47、50–53 | 已有相应实现、分析或候选；尚需下列验收。#22 保留 P0。 |
| `IN_PROGRESS` | 9、15、26、28、40、42、43、48、49 | 真实场景、性能目标或确认保存链路未闭合。 |
| `DEFERRED` | 16 | 用户已取消独立页面，相关范围转 #19，不重开。 |

- **#1/#10/#17，Product Owner + Codex：**同一 Sign 5 输入对照擦除后的墙面、纹理、色调和阴影。已有保存结果；仍需接受弱阴影和纹理边界。
- **#9/#15，Codex：**最近可引用的真实冷读仍为 6.35 秒，切换约 8.9/3.1 秒；预热夹具通过。下一步登录态分段测速，解除条件为冷读 ≤1.5 秒、热切换 ≤250 ms。
- **#19–24/#27/#29/#31/#32/#35/#38/#39，Codex + Product Owner：**原合同保留。分别复核编辑器/旧入口、真实 3D 属性与夜景、放大与照片级素材/定位读回、上游状态、尺寸与交互，以及两项只读分析结论。fixture 和分析没有提升真实 UI 验收状态；#32 仍需真实产物刷新后跨阶段一致。
- **#26/#28/#40/#42/#43，Codex：**定向复核属性更新、生命周期恢复与照片隔离。#42 已验真实取消及本地成对归档恢复，待确认替换、刷新和真实恢复；#43 已有弹窗接受与真实裁切即时读回，仍需同素材切图/刷新、恢复原 SVG、去背景及关联 3D 的完整验证。
- **#44–46，Codex + Product Owner：**#44 云端读回能力已有结构后检和真实四图/切换刷新 8/8，仍未等同迁移历史对齐或产品关闭；#45 已用原始 DeepSeek SVG 核对 alpha 边界，待对应实图蓝框/尺寸验收；#46 有无 Cleanup 的真实保存证据，DAY/NIGHT 与刷新 4/4，保留 `IN_REVIEW`。
- **#47/#48/#49/#51/#52，Product Owner + Codex：**11-11 上游 HTTP 402 是历史阻断，服务恢复后已有真实候选，不将历史错误延用为当前 `BLOCKED`。#52 普通入口已有 Job47 成对候选、刷新解码，未保存；#47/#51 仍需自然发光验收；#49 仍需真实昼夜输入与转换效果；#48 要以成功更新、确认保存及刷新读回关闭。优先复核已有候选，避免为同步状态重复付费。
- **#50/#53，Product Owner + Codex：**不改尺寸时不舍入、放大自然比例及 in/sq in 一致性有本地证据；仍需在真实 Sign3 页面按相同输入核对。

**本轮未编号事项（同一台账）：**

| 事项 | 状态 | 证据、owner 与下一步 |
| --- | --- | --- |
| Add Line / Add Text 样式、32px 等高及三个 Fabrication 选择 | `DONE` | 既有书面授权进入后端实现；当前五视口回归验证通过。新逐卡动作单独验收。 |
| 每张 Composition 卡独立生成、文字生成入口及后台接入 | `IN_REVIEW` | Codex：文字、Artwork 各自提交，整套入口保留；旧 Survey 入口改为打开真实编辑器。隔离环境跑通真实文字准备、SVG 上传验证、生成请求与读回；待 Product Owner 在真实账号试一次普通文字生成，确认模型结果。 |
| Sign3 报告的已生成 3D 回到 2D | `IN_REVIEW` | Codex：复现文字草稿遮住已有结果，已修复并验证刷新及放大图；未直接检查 Sign3 账号。下一步先刷新确认已有结果，不要求重新生成。 |
| 五款招牌字体 | `IN_REVIEW` | Codex：Anton、Bebas Neue、Lobster、Pacifico、Alfa Slab One 的真实字体加载、字形转路径与提交通过；待产品目视验收。 |
| 图像模型费率、统一币种与效果调研 | `IN_REVIEW` | 调研已交付；Product Owner 选择候选与预算，Codex 再用冻结招牌集测合格成本。模型路由未改。 |
| Gemini 3.8 Flash 收费与 36 倍增幅 | `IN_PROGRESS` | 只读核对已完成；Product Owner 补同指标时间窗和绝对值，Codex 对账。归因未确认。 |
| 本地 Gemini 密钥轮换与开发服务 | `IN_REVIEW` | 本地配置已替换并重新启动服务，未验证 Google 计费权限或用新凭据完成真实生成。 |

**验证 / OBSERVED：**见[本轮验证记录](./evaluation/card-generation-2026-11-13/verification.md)。本轮状态同步不执行云端写入或付费调用，不修改任何阶段门；[研发主台账](../../docs/project-management/product-delivery-master-plan.md)只记录阶段和链接。编号及阶段的只读审计并行完成；编号代理的后续细化受额度限制，由主代理核对已有证据。

**本地提交 / OBSERVED：**功能与可分离测试提交 `e4c5cd9`；主编辑器与历史改动交织，本轮精确补丁已随提交归档并验证可重放，工作区代码可运行。OFL 原始文本保留上游 CRLF/行尾空格，已逐份校验 SHA256；其他本轮暂存内容通过 diff whitespace 检查。

## 2026-11-22 新需求「任务 2」Proposal 长页 UI 预览（追加）

- Owner：Codex。状态：IN_PROGRESS。用户要求先生成独立 UI 预览供验收，暂不修改正式 Proposal/Mockup 页面、按钮逻辑或真实数据。此编号属于本轮新增需求，不覆盖历史 Cleanup/Mockup #2。
- 验收条件：未创建 Proposal 时入口显示 Build Proposal；已有草稿时显示 Edit Proposal；按六张截图顺序组织 Sign Specifications → Front View / Cross-section → Per-element dimensions / Colors / Options → Price estimate → Local Sign Codes → Details；Calculate 展示价格明细预览，支持关闭、range 切换。预览使用明确标注的示意信息，不将法规、尺寸、估价写成真实业务结果。
- 并行预检：主代理独占 `.scratch/proposal-builder-preview/`、本台账追加和最终 Git 提交；独立代理负责任务 1 的 `apps/web/app/settings/**`、定向测试和 `.scratch/settings-pricing/`。两包不共享代码/服务端状态，均无云端、付费或通知副作用；汇合门为逐图核对、五视口、无溢出/console error、键盘焦点与 Reduced Motion。
- 下一动作：生成本地 HTML 可操作预览和截图，交 Product Owner 书面验收；未经确认不接入正式产品逻辑。合同与预览见 `.scratch/proposal-builder-preview/README.md` 和 `index.html`。


## 2026-11-22 新增 UI 任务统一登记与执行边界（追加）

负责人要求复用本文件，所有新 UI 任务及进度仅在此追加，不新建/覆盖任务清单。预览 HTML、截图及说明仅为验收材料，不另行维护任务状态。

| 本轮编号 | 用户任务 | Owner | 状态 | 验收条件 | 下一动作 |
| --- | --- | --- | --- | --- | --- |
| 任务 1 | 按两张 Vuely 截图预览 Settings → Pricing 价格配置页 | Codex | IN_PROGRESS | 先展示独立 UI 预览；包含分类、Channel Letters 基础价、材料成本、工时、折叠和输入状态；五视口、焦点/Reduced Motion、零溢出/console error；负责人书面认可后才可正式实现 | 停止尚未批准的正式接入，提供 `.scratch/settings-pricing/index.html` 与截图供预览；不得真实保存价格 |
| 任务 2 | Mockup 的 Build Proposal / Edit Proposal 入口及按截图顺序的长页卡片 | Codex | IN_PROGRESS | 无 Proposal 显示 Build Proposal，已有草稿显示 Edit Proposal；规格→双图→元素尺寸/颜色/选项→估价→法规→生成详情；Calculate 的明细弹层、range、关闭/焦点；本轮只交 UI 预览 | 提供 `.scratch/proposal-builder-preview/index.html`、长页及明细截图；未经负责人确认不得改正式按钮/Proposal 逻辑 |

- **负责人纠正 / 当前边界。** 任务 1 最初已派发正式接入实现，推进过早；已立即通知代理停止，转为独立预览；如产生代理自己的产品变更，只恢复其自身增量，不能丢弃原有修改。任务 2 始终只生成独立预览。本轮验收前禁止新增真实价格/Proposal 持久化、通知、计费、付费生成和云端写入。
- **跟踪方法。** 每次取得实测证据、收到负责人意见或完成正式实现时，在本文件末尾追加日期、任务编号、状态、证据、剩余项和下一动作。预览准备好仍最高 IN_REVIEW；书面验收不自动表示真实业务能力 DONE。


## 2026-11-22 Project overview mockup compact grid / IN_REVIEW（追加）

- Owner：Codex。用户要求将每个 Mock 卡片紧凑顺序排列，并在图片左上角显示对应 Sign 标记；pill 背景与 Day + Night 样式一致。
- 实现：桌面 3 列、平板 2 列、手机 1 列，间隔 20px；左上角显示 Sign pin 与名称，右上角保留模式 pill 和就绪勾号；创建按钮、生成失败信息、空状态及 16:9 完整预览保留。
- 验证：隔离 Web 167 文件通过、2 云端门控跳过；1611 测试通过、2 跳过；类型和 lint 通过。主工作区相关 60 测试、类型、lint、diff check 通过。Chrome 调试连接未附着，Playwright Chromium 在 macOS sandbox 启动受限，故无本轮截图或五视口实测。证据 `evaluation/mockup-grid-layout-2026-11-22.md`。
- 状态 IN_REVIEW。下一动作：在可用浏览器核对卡片布局，并补齐五视口、溢出、console、键盘/焦点、Reduced Motion 证据；Product Owner 视觉验收后再关闭。

- **2026-11-22 徽标比例微调（追加）/ IN_REVIEW。** 负责人要求左上 Sign 标记及右上 Day/Night/绿色勾号整体缩小约15%，文字、图标和间距同步缩放。两个完整容器设置 `scale(0.85)`，分别保持左/右对齐；照片和卡片尺寸不变。回归合同测试1/1、scoped ESLint、TypeScript、Prettier及 `git diff --check` 退出0。Chrome debugger未附着，未能截取调整后实图；五视口仍待可用浏览器核验。证据 `evaluation/mockup-grid-layout-2026-11-22.md`。下一步在可用浏览器核验并完成UI验收。 本地提交 `d8b72f8`（同一卡片任务）。

- **2026-11-22 移除重复卡片头部（追加）/ IN_REVIEW。** 负责人要求移除每卡片重复显示的 mockup 数量、Create mockup 按钮与状态行。现统一使用区块级 New Mockup 菜单；生成图片的 Sign/模式徽标及完整预览保留，无图卡片保留 Sign 身份和当前状态/指引。UI 合同测试2/2在主工作区与隔离工作区通过，main scoped lint/类型/Prettier/diff check通过。当前Chrome debugger未附着，五视口实图检查待完成。证据 `evaluation/mockup-grid-layout-2026-11-22.md`。状态仍IN_REVIEW。 本地提交 `d8b72f8`（同一卡片任务）。


## 2026-11-22 新增任务 3：美国 50 州 Local Sign Codes 官方来源调研（追加）

- Owner：Codex。状态：IN_PROGRESS。用户要求调研美国每州招牌法规，明确 SignFlow Local Sign Codes 的实际含义。
- 验收条件：覆盖 50 州（DC 另作补充）；逐州提供官方州级招牌/Outdoor Advertising 入口、适用范围与本地市县代码/许可的管辖边界；区分 on-premise 商业招牌、off-premise / highway billboard、建筑/电气/无障碍要求；禁止将某市数字或公路广告牌规则泛化全州；记录核查日期、官方链接、信息缺口与对项目的实现影响。
- 并行预检：两路研究代理各负责25州、各自产物文件；主代理负责联邦/地方层级核对、合并与本台账追加，继续独占两项UI预览验收。研究只读联网、不操作云端/产品、不产生付费调用，文件无重叠。
- 交付：`docs/research/us-local-sign-codes-2026-11-22.md`，为调研证据报告，不另建任务清单。
- 下一动作：搜索各州交通部门/立法机构/建筑主管部门的官方资料，归纳项目需要的地址→管辖区→有效法规/许可证证据；两项UI任务仍等待负责人预览与书面认可。


## 2026-11-22 UI 验收与任务 2 尺寸标注反馈（追加）

- **任务 1 / IN_PROGRESS**：负责人回复“符合预期开始实施”，书面认可价格配置预览；只授权任务1正式实现，不自动认可任务2。下一动作：复用现有Settings壳层接入已认可UI、完成定向验证；真实价格保存需要版本/租户/权限契约，不得以本地假保存代替。
- **任务 2 / IN_PROGRESS**：负责人指出尺寸测量需有线段、头尾箭头或头尾竖线。验收条件追加：正视图宽高标线两端有清晰端点短线；剖面深度/高度/宽度用双向箭头，响应式缩放后仍可见。主代理独占预览SVG；不改正式Proposal。下一动作：将marker改为可直接观察的SVG线/箭头路径并截图复核。
- **并行资源事实**：三名子代理先后返回额度限制错误；主代理继续处理可做关键路径，不将中断工作记为完成。已产出的资料和后续工具恢复结果逐项复核后使用。


## 2026-11-22 任务 1 正式 UI 验证结果（追加）

- Owner Codex / IN_REVIEW。认可的价格配置UI已接入 `/settings?tab=pricing`，Core/Channel Letters、19个字段、材料/工时折叠、金额输入精度/负数检查齐。其它Settings页不变；正式页沿用既有8个Settings入口，未删除其它入口，区别于独立预览4栏；待负责人最终确认这一集成差异。
- **当前 diff 实测**：组件3/3、真实页面Playwright五视口＋既有Surveyor设置回归6/6；工作区lint/typecheck均退出0。五视口零溢出、零console/page error、零API写请求、固定导航无偏移、键盘/焦点/Reduced Motion通过。主代理复核diff并重跑3组件通过。证据 `.scratch/settings-pricing/implementation/evidence.md` 与同目录五视口图。
- **未闭合真实保存**：当前仓库无组织price-book存储/API，不把本地输入当真实组织配置；Save changes禁用并明确说明。Owner：后端负责人/Codex；影响：编辑刷新丢失，不影响真实报价；解除条件：版本化存储、organization/actor/idempotency、RLS及不可变Quote合同审查，云端操作获正确授权/负责人执行；下一验证：真实保存→刷新读回→历史Quote不变。本轮不扩全Phase6，不建假存储或执行云端migration。


## 2026-11-22 任务 2 预览与尺寸线验证（追加）

- Owner Codex / IN_REVIEW。长页按六图顺序完成独立可操作预览；Build/Edit 两种初始状态、Calculate明细底部弹层、Show range、Escape/关闭及焦点返回均实测。按负责人反馈，宽高线直接绘制头尾短线，剖面depth/height/width直接绘制双向箭头，均使用non-scaling stroke，局部图 `dimension-lines.png` 已目视。正式Proposal/Mockup代码未改。
- 命令 `node .scratch/proposal-builder-preview/verify.mjs` 退出0、5/5视口，overflow/error均0、固定导航无偏移，键盘/焦点/Reduced Motion通过；`verification.json`、五张长页与五张价格明细图在同目录。独立只读审查未发现卡片顺序/语义阻断。
- 解除条件：负责人书面认可本预览（含尺寸线反馈）；下一动作：查看 `.scratch/proposal-builder-preview/index.html` 或局部/长图，确认后在新的实施步骤接真实版本与价格数据。本轮不将示意图、尺寸和价格作为业务能力。


- **2026-11-22 任务 1 本地版本**：`ac3ac50`，仅提交本轮价格UI/测试/证据和本轮任务1记录；既有未提交工作未混入，未push。任务1继续IN_REVIEW，真实保存与集成差异验收待关闭。


## 2026-11-22 任务 2 第二轮尺寸预览反馈（追加）

- Owner Codex / IN_PROGRESS。负责人要求剖面图标注明确“照明：方式”和“安装方式：如何安装”；预览英文对应 `Illumination: Front-lit LED`、`Mounting: Flush`，不把截图Halo改为首版已支持能力。正视图将原宽松三边虚线替换为紧贴招牌文字四边的红色虚线框，并同步宽高测量线端点。
- 下一动作：按浏览器字体真实轮廓测量确定边框，保持线段、两端短线/双箭头，在桌面/手机截图复核；本轮仍只改Task2独立预览。任务1本地版本ac3ac50；任务2前一版ef1b855，均未push。


## 2026-11-22 任务 2 第二轮反馈验证（追加）

- Owner Codex / IN_REVIEW。剖面明确 `Illumination: Front-lit LED` / `Mounting: Flush`；正视图四边红色虚线紧贴真实字体墨迹边界，宽高线和端点同步，不再保留宽松旧框。更新长页和局部 `dimension-lines.png` 已逐图检查。
- 红测准确复现旧标签缺失；修改后 `node .scratch/proposal-builder-preview/verify.mjs` 退出0、5/5，新增明确标签及贴框高度断言；零溢出/console、两场景、弹层/range/键盘/焦点/Reduced Motion继续通过。正式Proposal未改，仍待负责人认可。


## 2026-11-22 任务 3 官方来源地图与研究交付（追加）

- Owner Codex / IN_REVIEW。逐州打开官方交通/立法资料，已整理50州＋DC补充的来源和适用边界；Tennessee只有历史已制定记录成功读取，现行TDOT/SOS正文403，明确未核。canonical报告 `docs/research/us-local-sign-codes-2026-11-22.md`；A/B研究摘记在 `.scratch/local-sign-codes-research/`，均为证据，不是第二任务台账。
- 核心结论：项目Local Sign Codes应按地址/AHJ/zoning/overlay/招牌类型/用途与现行证据确定；州DOT广告许可不等于市县门头规格。NE/PA部分on-premise仍需州证、NY可能登记、OR补偿和cap-and-replace、HI/VT禁令例外等已分别给官方出处。未把截图200sqft/$75–150/25ft写成通用法规。
- 未闭合范围：50州完整建筑/电气当前采纳版本、地方修订、逐市/逐项目具体面积/高度/退界/费用及表内未核条款仍未穷尽。Owner为法规负责人/Codex；影响是不能作为自动许可或firm quote依据；解除条件为完整项目地址与招牌输入、现行官方条款和适用条件核实；下一动作按项目AHJ核具体条例与permit。TN现行403、LA不可读正文及历史PDF单独保留缺口，不绕过访问限制。
- 验证：50行唯一州名/逐行日期/官方链接/标签结构核对，主代理独立打开联邦、ADA、Austin/NYC/DC及NE/PA/OR/VT关键来源复核。格式、相对链接和目标diff检查后提交本地版本；本轮无云端/产品法规UI写入。

## 2026-11-22 本轮本地版本与跟踪（追加）

- 任务1：`ac3ac50`，价格UI实现/测试/证据，状态IN_REVIEW（真实价目表保存未接）。
- 任务2：`ef1b855`为长页预览，`68dffc3`为照明/安装标签与紧贴红虚线框，状态IN_REVIEW（等负责人认可，未改正式Proposal）。
- 任务3：报告与所有本轮追加记录单独提交，保留部分现行条款和地址级核查缺口。各任务继续在本文件追加，不重建清单；既有未提交工作保持原样，所有本地提交未push。


## 2026-11-22 任务 3 真实匹配与精简卡片交汇验证（追加）

- Owner Codex / IN_REVIEW。50州＋DC日期化官方参考已接resolver与真实Project Site读取；已知Sign仅使用唯一Project Site，不猜独立地址。Fontana墙装招牌显示面积1sqft/frontage-ft及100/150条件上限、permit105＋issuance71/额外费用、不得高于eave line；长规则/来源/核查日期默认折叠，未把州DOT当门头规格。
- OBSERVED：18/18 resolver/组件通过；typecheck/scoped lint/格式/diff退出0；主集成8/8E2E含跨州、空地址、API失败清旧州、focus自动刷新、Fontana折叠和多招牌五视口。真实只读Chrome已看到Fontana简短三指标。证据 `.scratch/local-sign-codes-research/implementation-evidence-2026-11-22.md`、`apps/web/src/lib/sign-codes/fontana-reference.md`、`.scratch/proposal-builder-preview/implementation/`。
- OUR DESIGN/边界：基于已核日期参考匹配，不声称Refresh实时核法。Fontana市界、zone/frontage/sign program需项目确认；其它市县未建立数字结论。Owner法规负责人/后端；影响不能自动permit或firm quote；解除条件是该地址适用官方条例与项目事实核对，下一验证按具体Site补市级条件。未操作云端、付费调用或push。

## 2026-11-22 任务 2 正式卡片集成核验（追加）

- Owner Codex / IN_REVIEW。已将 Build/Edit 入口和真实所选 Sign/Photo/已批准 Generation 规格卡片接入当前 Mockup 工作树。多文字/Artwork 逐项尺寸与正视图、紧贴 alpha 边框和端点尺寸线；剖面显示实际照明/安装、可输入厚度与 Return 材料的浏览器草稿。未测量保留 `VISUAL_ONLY`，无真实价格不显示虚构金额，点击 Build 不伪造 Proposal。
- 当前 diff 实测：Web 单测 1661 通过、2 跳过；lint、typecheck 退出 0；定向 E2E 8/8，含五视口零横溢/console/page error、键盘焦点、Reduced Motion、跨 Sign/Photo 草稿隔离和多元素独立测量。证据 `.scratch/proposal-builder-preview/implementation/evidence.md` 与五视口图。
- 已有大量未提交 Mockup 工作。八个共享文件的本任务差异以 `runtime-integration.patch` 和 SHA manifest 独立保存，反向校验通过；新文件可独立提交，不把先前未提交代码误作本任务提交。剩余：真实版本化 Proposal/PriceBook 后端、草稿共享保存、历史多来源 text ID 精准映射；Owner 后端/Codex；下一验证为完整真实持久化及已发版本不可变合同。当前最高 IN_REVIEW。
## 2026-11-23 任务 3 数据库归档接线复核（追加）

- Owner Codex / IN_REVIEW。项目详情和 Mockup 规格页复用授权的 Local Sign Codes 读取 API；结构化地址选择城市已发布快照，缺库时在线检查已知官方来源并保存待核记录，手动 Refresh 强制检查，连续点击一分钟内合并。旧已发布规则不会被未核页面字节覆盖。月度工作流只输出来源变动报告，审查后的摘要必须另行导入。
- OBSERVED：归档 SQL 合同及离线工具 12/12、定向 Web 68/68、typecheck 6/6、定向 ESLint 和 Prettier 退出 0。证据 `.scratch/local-sign-codes-research/archive-integration-evidence-2026-11-23.md`。云端 schema/首批快照尚未部署；当前不声称真实数据库回填或按月自动发布完成。
- Owner Product Owner / 数据库操作员及法规审查员；影响是线上缺城市快照仍无具体可用限值。解除条件：逐条核来源 hash 与适用条件、remote dry-run 清单无历史漂移、手动执行已审查前滚迁移和版本导入、授权项目实测地址切换与 Refresh；下一动作交付上述审查包。保持 IN_REVIEW。
## 2026-11-23 任务 4 缩略图原 Mockup 跳转复核（追加）

- Owner Codex / IN_REVIEW。每张有图的 Mockup 卡片已成为焦点可达链接，带对应 Sign 和 Photo ID 打开原 `/mockups/new` 页面；没有自动展开或新建 Proposal。五个共享文件的本轮差异由独立 patch 与 SHA manifest 隔离，不暂存既有用户修改。
- OBSERVED：链接合同 1/1、Project Overview 模型 49/49、定向 Web 合计 68/68、typecheck/ESLint/Prettier 退出 0；五视口 Mockup 集成 fixture 已通过。证据 `.scratch/project-mockup-links/evidence-2026-11-23.md`。下一验证：合入隔离 patch 后用真实授权项目点击各图，确认照片选择及返回路径；未进行生产写入。
## 2026-11-23 本轮本地提交记录（追加）

- 任务 3：`8dea78c`，归档 schema、授权读取/来源检查、月度审查工具、隔离集成补丁和证据；IN_REVIEW，未迁移云端或发布规则。
- 任务 4：`e8bae64`，逐图原 Mockup 路由与 Photo 选择的隔离补丁、合同测试和证据；IN_REVIEW。定向旧 Mockup 菜单导航 Playwright 1/1 通过；缩略图在真实授权项目上的逐图点击仍待验收。
- 两提交均未 push。共享文件中原有未提交改动未被覆盖或混入提交；本轮对应的工作树改动保留，补丁与 SHA manifest 可供隔离复核。
