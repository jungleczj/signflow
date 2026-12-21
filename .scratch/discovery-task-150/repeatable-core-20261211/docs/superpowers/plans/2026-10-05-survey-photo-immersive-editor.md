# Survey 照片沉浸式编辑与增强还原

状态：IN_REVIEW。Product Owner 本轮书面要求实施；本计划记录本地实现与证据，不代表生产持久化或视觉验收通过。

## 任务合同与证据

- OBSERVED：现有照片详情使用 `SurveyPhotoDialog`；Square Up、Measurement、Enhance 被作为该 `<dialog>` 内部模式渲染，导致编辑画布被面板遮挡。
- OBSERVED：参考截图要求 Square Up 四工具紧凑底栏、测量连续蓝线与端点放大镜、释放后两个小操作按钮、图五尺寸表单；当前三张问题截图仅定位缺陷，不是新设计稿。
- OUR DESIGN：`/projects/:projectId/survey-photos/:rootPhotoId/edit?mode=square|measure|enhance` 为可刷新、可返回的沉浸式编辑路由。照片详情仍是应用内弹窗。
- OUR DESIGN：增强前后对比只使用服务端真实版本；Restore 以当前 ENHANCE 的直接源版本为目标，保留此前 Square Up/Crop 与不可变历史。

## 关键路径与文件所有权

1. 后端代理：照片版本/还原数据库契约、schema 59 和前滚迁移、HTTP/client contract tests。生产迁移只由负责人手动执行。
2. UI 代理：仅 `survey-photo-editor.tsx/.module.css/.test.ts`，独立压缩工具层与真实增强对比。
3. 主线：照片详情导航、整页路由、返回链路、E2E、集成验收与本计划。
4. 摘要代理：独立审查 Project Details/Survey/Mockup 摘要更新，不与以上文件共享写面。

## 验收门

- 类型检查、组件/契约测试、SQL contract、整页 E2E；刷新和返回保持当前照片与模式。
- 五视口 1440×900、1280×720、768×1024、390×844、360×800：照片无遮挡、无横向溢出、无 console error、键盘/触屏交互可用、Reduced Motion。
- 增强后前后真实图叠层可比较，Restore 仅撤销当前增强；冲突/跨租户拒绝、幂等重放、有效测量和 Survey/Project Details 摘要被覆盖。
- `Vuely 对标证据 → 仓库验收条目 → 当前 diff 实测` 三方核对；未验证项保留 owner、影响、解除条件和下一动作。

## 进度与决策日志

- 2026-10-09：Product Owner 追加 Projects 最外层列表徽标：当前 Site Survey 完成时显示截图中的蓝色 `Survey Complete`，条件失效后可回退。列表不再仅凭旧 milestone 判断；新增动态读字段 `projects_page.survey_status`（`NEEDS_SURVEY` / `SURVEY_IN_PROGRESS` / `SURVEY_COMPLETE`），前端徽标与筛选消费同一字段。新 schema 61 与前滚迁移 `supabase/migrations/20261009120000_projects_page_survey_status.sql` 仅生成，尚未在云端执行。列表单测 9/9、浏览器 E2E 2/2；SQL 静态合同 3/3 与迁移校验通过。本机 Docker 不可用且 Supabase CLI 受既有配置阻断，不能声称 SQL 本地执行通过。
- 2026-10-09：补测未发布 `concept_selected` / `pricing_frozen` 遇到当前 Survey 失效时的列表状态回退；先观察列表单测 1 项按预期失败，修复后 10/10 通过。Projects 列表在窗口重新聚焦时重取当前状态；浏览器用例先因旧数据未刷新而失败，修复后 1/1 通过。已发布 Proposal、已赢单和 Handoff 仍保持更高阶段显示。`./node_modules/.bin/vitest run apps/web` 当前 diff 退出 0：503 通过、2 个云端门跳过；`./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` 退出 0。自动化浏览器与本地服务器需沙箱提权，已在本机运行；没有生产 SQL 执行证据。
- 2026-10-09：只读服务端审计发现旧 `SELECT_CONCEPT` 只保存名称，`PUBLISH_PROPOSAL` 未按当前照片/测量或真实 Concept ID 重验；UI gate 不等于服务端拒绝。无条件限制 `CREATE_CONCEPT` 会错误禁用合法 `VISUAL_ONLY` Mockup，因此暂停此项 SQL 改动，先确定旧 name-only 路径如何迁移到真实 Concept ID。没有生成半成品迁移，也未触碰已发布事件。
- 2026-10-09：Projects 列表整份 Playwright 用例 2/2 通过；SQL 60/61 静态合同 5/5、migration validator、定向 ESLint/Prettier、`git diff --check` 均退出 0。根级 `node --test` 182 项中 181 通过、1 失败：`scripts/db/project-migration-composition.test.mjs` 的既有 Project dual-entry migration 与当前 schema 组合不一致；这不是本次列表状态变更的通过项，owner 为 Project migration 维护者，下一动作是单独审查组成差异并以前滚策略处理，不修改已部署 migration。
- 2026-10-09：未发布 Proposal 的可用性追加当前 Survey 完成和当前 FIELD_CALIBRATED 可定价概念双重 gate；已发布 Proposal/Handoff 保留冻结状态。定向模型测试 38/38、项目详情与导航 E2E 4/4 通过。生产端对旧 workflow 写命令的防护仍需另行以真实数据库权限/状态合同验证，不把 UI 禁用当作服务端拒绝。

- 2026-10-08：Product Owner 明确把 Survey Ready 规则从仅 `Width + Core` 改为当前照片上有效的 `Width 或 Height + Core`。新绘制线段的 Core 默认不勾选；已保存线段可选中、拖动任一端点，再保存为替代版本。照片缩略图、Sign 卡片、Ready Signs、Project Details Site Survey、阶段导航与未发布下游可用性改用当前照片证据；旧 Width-only 任务记录已标注被本决策取代。
- 2026-10-08：已生成 `supabase/schemas/60_survey_photo_square_up_restore.sql` 与前滚迁移 `supabase/migrations/20261007113000_survey_photo_square_up_restore.sql`，供负责人手动执行。当前 `SQUARE_UP` 可回到直接源版本，保留历史；编辑器 Reset 在无本地待应用调整时调用该还原命令。
- 2026-10-08：本地 Web Vitest 91 文件、498 测试通过、2 个云端门跳过；TypeScript 退出 0。Survey E2E 28/28（规则更改前的聚焦运行）通过；更改后的独立 `Height + Core` E2E、Project Details/阶段导航 Width 与 Height 2/2、已保存端点拖动保存、已应用 Crop Reset 均通过。真实生产照片、迁移部署和 Product Owner 视觉验收仍未验证。
- 2026-10-08：在用户使用的本地 3020 端口启动当前源码，并单独运行 `Height + Core` 的 Survey E2E，1/1 通过。更大范围的 Project Details E2E 曾在非本任务的地图/编辑器用例出现 401 资源错误与等待超时，运行被中止；受影响范围不归入本功能通过结论，owner 为 Project Details 维护者，下一动作是隔离复现这些用例并核对其鉴权 fixture/地图资源。独立 Survey/Project Details 状态同步 E2E 已通过。

- 2026-10-05：建立独立整页路由与弹窗导航边界；先在 E2E 中添加新路由预期。首次 E2E 运行被本机 Chromium Mach port 权限阻断，尚非产品断言结果。
- 2026-10-05：隔离 Next 构建目录 `.next-survey-qa` 的本地 3022 服务验证整页路由。原 3018 服务命中旧 webpack 运行时缓存；隔离构建下 14 条 Survey E2E 全部通过，包含返回/刷新、裁剪、五视口测量线及增强真实双图/还原模拟链路。
- 2026-10-05：`./node_modules/.bin/vitest run apps/web` 退出 0：87 文件、467 测试通过，2 个既有云端门测试跳过。`./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` 退出 0。`node --test scripts/db/survey-photo-enhancement-restore-contract.test.mjs scripts/db/survey-photo-schema-contract.test.mjs scripts/db/survey-photo-measurement-projection-contract.test.mjs` 退出 0：8 测试通过。
- 2026-10-05：`NEXT_DIST_DIR=.next-survey-build node node_modules/next/dist/bin/next build` 退出 0 且页面编译成功，但环境缺失 `eslint-plugin-react-hooks`，Next 内置 ESLint 步骤报错；不可把本次构建称作完整 lint 通过。`git diff --check` 退出 0。
- 2026-10-05：五视口截图见 `.scratch/survey-photo-dialog/square-up-crop-*`、`measurement-line-*`、`enhance-compare-*`；E2E 检查横向溢出、关键图层与键盘控制。截图使用 1px 测试图片，仅用于布局与覆盖检查，不等于真实照片的 Product Owner 视觉验收。

## 未闭合项

- Owner：Product Owner / Tech Lead。影响：Projects 列表在真实数据库上尚无新的动态 `survey_status` 字段，旧列表仍可能显示 `Needs Survey`。解除条件：审查并手动执行 `supabase/migrations/20261009120000_projects_page_survey_status.sql`；在授权项目完成/移除 Core Width 或 Height 后读回列表，验证徽标和筛选正反双向变化。代理不得代为云端执行。
- Owner：Workflow Core 维护者。影响：本轮未把动态 Survey/定价证据校验纳入旧 `PUBLISH_PROPOSAL` 服务端命令；客户端已阻止未发布错误状态，但不能把 UI gate 当成权限/完整性边界。解除条件：服务端命令按当前证据拒绝失效测量与过时概念的发布请求，并有跨租户/幂等回归；下一动作：在核心纵向切片中补该命令合同，未通过前不开放真实 Proposal 发布。
- Owner：Product Owner / Workflow Core 维护者。影响：旧 `SELECT_CONCEPT` 的 name-only 命令无法绑定当前已接受 Concept；直接对发布命令加严格来源校验会中断现有 G2 路径，放行旧路径则保留过期证据发布风险。解除条件：确认旧路径仅保留为视觉/预算草稿，或把选择及发布接口迁到真实 `conceptVersionId`，并在同一数据库事务中校验当前 Survey/定价证据、序列化证据变更与发布；下一动作：先批准接口迁移合同，再生成前滚迁移和跨阶段 SQL 回归。`VISUAL_ONLY` Mockup 创建不得被此门禁禁止。
- Owner：Project/组织上下文维护者。影响：多组织用户的 HTTP 会话与 `api.projects_page` 可能选择不同 active membership，列表读模型会拒绝跨组织结果；当前列表也只取前 100 个项目。解除条件：统一显式组织选择并完成跨租户/分页测试；下一动作：拆分独立任务，不以当前单组织列表 E2E 冒充覆盖。

- Owner：Product Owner / Tech Lead。影响：已应用 Crop/Square Up 的服务端还原需要 schema 60 RPC；未执行前 Reset 仅能清除本地待应用调整。解除条件：审查并手动执行 `supabase/migrations/20261007113000_survey_photo_square_up_restore.sql`，返回执行结果。下一动作：在授权项目验证 Apply Crop → 刷新 → Reset → 再刷新及幂等/权限拒绝。

- Owner：Product Owner / Tech Lead。影响：增强后的对比读取与 Restore 真实持久化依赖 schema 59；未执行前不得部署依赖该 RPC 的新 UI。解除条件：审查并由负责人手动执行 `supabase/migrations/20261005103000_survey_photo_enhancement_restore.sql`，返回执行结果。下一动作：执行后在真实授权项目验证增强→刷新→还原→刷新/重新登录及跨租户拒绝。
- Owner：Product Owner。影响：实际照片上的截图逐项对标尚未书面验收；五视口 E2E 使用本地合成图片。解除条件：在真实照片上核对 Square Up/Measurement/Enhance 与既有参考图，并确认布局。下一动作：按截图与现有 `.scratch` 证据逐项复核。
- Owner：环境维护。影响：生产构建内置 ESLint 未完成。解除条件：恢复仓库已声明的 `eslint-plugin-react-hooks` 安装，不新增依赖/供应商；下一动作：重新运行 lint/build 并保留输出。
