# #115 Generate Mockup 链路实测与提示词地图

日期：2026-11-26。证据类型：`OBSERVED` 为代码/只读数据库实测；建议标为 `OUR DESIGN`。本文件只记录现状与诊断，不改变生成、存图或收费逻辑。

## 受控实测

- 本机未登录 POST `/api/projects/11/mockup/generation` 返回 401 `AUTHENTICATION_REQUIRED`，未创建任务。
- 用户在北京时间 10:36 于已登录 Sign 5 点击 Generate；项目 11、sign_id 39 创建 job 76，trace `def58005-0bb0-4acd-ad81-0daa9d6f58ce`。UTC 02:36:37 创建、02:36:38 开始、02:37:24 结束；终态 `MANUAL_REVIEW`，错误码 `MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED`。DAY/NIGHT 候选元数据存在，正式 current 指针为空；既有正式图未被替换。
- 该任务为原片 `NIGHT`、请求 DAY+NIGHT、无 cardUpdate、无 composition。`mockup-generation-worker.ts` 中 `sourceWasNight && !parent` 强制进入视觉复核；生产环境未部署 `private.mockup_ai_review_profile` 和视觉复核相关表，故不能自动提升为 `SUCCEEDED`。这次不是排队、上传、按钮、Build Proposal 阶段锁或 2.5 秒轮询导致的失败。
- 阶段日志由应用 `console` 输出，数据库没有可供此次任务回查的持久 stage/event 表；以上不能证明模型内部每个子调用的时间或拒绝细节。

## 入口与分支

```mermaid
flowchart TD
  A[Generate Mockup] --> B{内容}
  B -->|单张上传 Artwork| C[现有素材 + placement]
  B -->|文字或文字加 Artwork| D[冻结组合稿并保存为 Artwork]
  C --> E{单卡修改?}
  D --> E
  E -->|是| F[读取当前 SUCCEEDED 图作 cardBase；card RPC]
  E -->|否| G[普通 generation RPC]
  F --> H[数据库 QUEUED]
  G --> H
  H --> I[HTTP 202 返回 jobId/traceId]
  H --> J[Next after 回调领取 worker]
  J --> K[校验组织、素材 hash、底图、placement、预算]
  K --> L{原片场景}
  L -->|DAY 或未明确| M[DAY 原图/已有批准底图]
  L -->|NIGHT| N{有批准 DAY 或 cardBase?}
  N -->|有| M
  N -->|无| O[独立 NIGHT 局部招牌 + NIGHT 转 DAY 场景]
  O --> M
  M --> P{局部模式?}
  P -->|是| Q[裁切区域生成；与受保护背景合成]
  P -->|否| R[整图生成]
  Q --> S[DAY 确定性质检]
  R --> S
  S --> T{请求 NIGHT?}
  T -->|是| U[以 DAY 锁定几何生成 NIGHT；NIGHT 质检]
  T -->|否| V[汇总质量门]
  U --> V
  V --> W{需要视觉复核?}
  W -->|否| X[SUCCEEDED 正式保存]
  W -->|是且非组合/非单卡| Y[尝试 AI 复核]
  W -->|组合或单卡| Z[MANUAL_REVIEW]
  Y -->|PASS| X
  Y -->|非 PASS/路由不可用| Z
  S -->|不可恢复错误/有限重试耗尽| AA[FAILED 或 MANUAL_REVIEW]
  X --> AB[前端轮询读取终态]
  Z --> AB
  AA --> AB
```

入口：`apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:3426`；API：`apps/web/src/lib/projects/mockup-generation-http.ts:173`；启动 RPC 分流：`apps/web/src/lib/projects/mockup-generation-server.ts:116`；`after()`：同文件 331；worker：`apps/web/src/lib/projects/mockup-generation-worker.ts:299`；原 NIGHT 分支：同文件 1419；AI 条件：同文件 1631。单 worker 截止 270 秒，API 最大 300 秒。模型、质检有有限重试和预算限制。

## 前端等待语义

`mockup-editor.tsx:3302–3410`：POST 只等待任务入库，然后每 2.5 秒读取状态。读到 `QUEUED/RUNNING` 继续轮询，成功读取会清零连续失败数。连续 3 次状态读取异常才停止本页 pending、提示刷新；首次读是立即发起，因此通常约首次失败后 5 秒加请求耗时，不是生成最多运行 7.5 秒。终态 `SUCCEEDED` 更新正式图，`FAILED/MANUAL_REVIEW` 保留旧正式图并显示错误。读失败时 sessionStorage 中 job ID 留存，页面刷新可恢复跟踪。

`OUR DESIGN`：不把 POST 改为单条长连接等待。应保持持久 job，并让前端持续跟踪同一 job；短暂读失败显示“连接中断/重试中”，不误报生成终止。调度 `after()` 不是耐久队列，需另行解决；这属于后续修复，尚未实施。

## 实际提示词模板

提示词在运行时组合，并非一份固定字符串。主生成请求把下列文字作为模型 `text`，同时发送 `CLEAN_PLATE`、`ARTWORK`、`PLACEMENT_REFERENCE`、可选 `COMPONENT_COLOR_REFERENCE` 和 `CURRENT_RENDER` 图片；无另设 system instruction。完整逐字模板以源码为准：

| 环节 | 实际模板/构造位置 | 关键动态参数 |
| --- | --- | --- |
| 原始照片 DAY/NIGHT 分类 | `apps/web/src/lib/projects/mockup-scene-prompts.ts:4–13` 的 `PHOTO_SCENE_CLASSIFICATION_PROMPT` | 原始照片 |
| 原 NIGHT 场景转 DAY | 同文件 `:15–26` 的 `NIGHT_TO_DAY_SCENE_PROMPT` | NIGHT 原片 |
| 普通 DAY/NIGHT 招牌 | `packages/vertical-signage/src/mockup-prompt.ts:265–455` 的 `buildMockupPrompt` | sign type、材料、安装、face/return/trim/backer、LED、placement、DAY/NIGHT、用户 refinement |
| 文字加 Artwork 的冻结组合稿 | 同文件 `:191–264` 的 `buildCompositionPrompt` | 每元素 bounds、placement、SPEC、颜色、安装、灯光；冻结 artwork hash |
| 局部区域生成/受控 NIGHT/夜转日 | `apps/web/src/lib/projects/mockup-night-sign-region.ts:181–445` | 原主模板、局部坐标、场景模式、边界 |
| AI 视觉复核 | `supabase/schemas/113_mockup_ai_visual_review.sql:18` 的 Model Registry 模板；运行时 `apps/web/src/lib/projects/mockup-visual-review-provider.ts:241–260` 追加 `TARGET` JSON 与四张标记图片 | sign type、lighting、mounting、颜色、placement、是否要求 NIGHT |
| 预先执行的 Cleanup | `supabase/schemas/80_cleanup_illuminated_sign_prompt.sql:5–6` 的 registry 模板 | Cleanup 输入；不是每次 Generate 自动调用 |

主模板的开头是 `TASK: Create one photorealistic full-frame sign mockup from the supplied images.`；接着按 DAY/NIGHT 加环境转换规则、注入 `SPECIFICATION`、`PLACEMENT`、组件颜色、透视与实体安装、DAY/NIGHT 像素配准、建筑保护和输出约束。组合模板开头是 `TASK: Create one photorealistic full-frame installed-sign composition from the supplied immutable images.`，并对每个元素注入 `ELEMENT`、`SPEC`、`CONSTRUCTION` 三行。局部模板替换主模板中的 placement 为裁切坐标，要求只改局部而返回匹配裁切的图像。

AI 复核模板逐字内容：

> Compare the labeled frozen CLEAN_PLATE, ARTWORK, DAY_CANDIDATE and optional NIGHT_CANDIDATE. Inspect only visible evidence. Check artwork identity and logo geometry, removal of the previous sign, switched-off source lights in DAY, presence and correct lighting of the new sign in NIGHT, unchanged building/doors/windows/measurement references, and the requested Return sidewall appearance. For a missing NIGHT_CANDIDATE, mark nightSignPresent PASS as not applicable. Any uncertainty or failure must not pass; PASS requires confidence at least 0.95. Return only the schema JSON; never infer hidden geometry or waive deterministic checks.

当前生产未部署此 AI 复核契约；本地 SQL 初值为 `PENDING_EVALUATION`。因此此模板已存在于仓库，不代表当前 job 76 实际调用了它。
