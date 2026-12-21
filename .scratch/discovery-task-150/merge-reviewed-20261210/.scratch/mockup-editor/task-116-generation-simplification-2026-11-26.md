# #116 Generate Mockup 分支简化分析

日期：2026-11-26。`OBSERVED` 为当前仓库代码、设计文档和 job 76 的只读实测；`OUR DESIGN` 为待 Product Owner 审阅的方案。本项只分析，不改生成路径。

## 结论

`OBSERVED`：同一 HTTP 入口后，由内容类型、编辑意图、源照片 DAY/NIGHT、批准 DAY 底图、请求 DAY/NIGHT、局部/整图策略、颜色/灯光质检和 AI 复核适用性共同决定执行路径。多数是正交的业务维度，当前被交织在 `apps/web/src/lib/projects/mockup-generation-worker.ts:299–1740` 的单个 worker 中；一次任务难以从数据库状态看出走了哪条路径。生产只保存最终状态，阶段日志在 console。Sign 5 job 76 在 46 秒内生成 DAY/NIGHT 候选，因 NIGHT 原片强制视觉复核且生产复核契约缺失而停在 `MANUAL_REVIEW`，可见现有状态无法区分“图未生成”和“图已生成但未发布”。

## 必须保留的差异

| 业务事实 | 原因 |
| --- | --- |
| 文字、Artwork、多个元素 | 各元素的冻结字形、颜色、规格与位置必须独立；不能合成一个未经标记的整体。 |
| 原照片 DAY/NIGHT | 夜转日需要关掉原灯光，日转夜需要重建环境照度；源场景不能靠生成时重新猜。 |
| DAY/NIGHT 输出 | 两张图必须共用招牌几何和受保护建筑母版。 |
| 新建与修改已有图 | 修改必须验证当前正式版本并沿用已保存图的归属，防止覆盖并发更新。 |
| Cleanup/受保护区域 | 只能改目标招牌及允许的场景光照；门窗、建筑线、标尺和其他招牌必须通过确定性 QA。 |
| 失败/不确定 | 不能把候选自动当成正式图，不能重复提交可能已收费的模型请求。 |

## 可合并的实现分支

1. `OUR DESIGN`：把 Artwork、文字、组合、单卡修改全部规范化为一份冻结 `RenderPlan`：`elements[]`（每元素独立 artwork hash、spec、placement）+ `baseVersion?` + `views[]` + `sourceScene` + `allowedRegion`。入口可保留不同 UI，但 worker 只消费一个合同。当前 `cardUpdate` 使用另一启动 RPC、组合拥有另一套 QA/提示词入口；前提是保证版本并发比较和元素级 hash 不丢失。
2. `OUR DESIGN`：将“场景准备”和“安装招牌”拆为明确阶段，并把 NIGHT 原图的几何参照列为显式输入。当前 NIGHT 特殊路径先生成 NIGHT 招牌参照（worker:925–988），再做 NIGHT→DAY 场景转换（:1083–1140），再走独立的 DAY/NIGHT 局部渲染与 QA（:1419–1618）；普通 `generateOnce` 在 :1163–1405 又有一套渲染、合成和 QA。Sign 5 的 NIGHT 原图且请求 DAY+NIGHT，正常最少三次模型调用（NIGHT 招牌参照、DAY 场景、DAY 招牌）；不能简单删除 NIGHT 参照或把场景转换与招牌安装并成一次模型请求。先统一阶段合同与局部渲染函数，再用真实夜景集验证原灯具、DAY 关灯和建筑结构。
3. `OUR DESIGN`：将局部裁切作为统一的招牌编辑策略；整图调用只负责确有必要的全场景昼夜照度转换。局部结果合成回原图后继续做越界、结构、Logo、颜色和灯光 QA。不能通过扩大允许区域来规避 `MOCKUP_SIGN_PATCH_SPILLOVER`。
4. `OUR DESIGN`：所有候选进入同一个“确定性 QA → 已评测 AI 视觉复核 → 原子发布”出口。复核模型的输入含每元素标签、原始/清理底图、DAY/NIGHT 候选。当前 AI 路径排除 composition/cardUpdate，且生产契约未部署；这两类不能被简单改成无复核的 `SUCCEEDED`。
5. `OUR DESIGN`：使用持久队列和独立 worker 替代 Next `after()` 作为唯一执行触发，持久记录 `VALIDATING / PREPARING_SCENE / RENDERING_DAY / RENDERING_NIGHT / QA / PUBLISHING` 及每阶段输入 hash、尝试次数、耗时和错误码。前端仍查询同一 job，短暂读失败不结束等待。架构基线已有 Supabase Queues/pgmq 与独立图像 worker（`ARCHITECTURE.md:36`）；当前实现未用它承载这条生成链路。

## 与仓库设计的偏差

`OBSERVED`：`docs/templates/mockup-pipeline-spec.md:103–150` 设计的是确定性 sign layers、透视投影、同一几何 DAY/NIGHT 和 AI 只处理像素问题；当前主生成大多把完整招牌和背景交由图像模型处理，再用多重质检尝试证明它未改变几何。此偏差是复杂度来源之一。完全切回确定性渲染是中期架构工作，需要实测透视、真实材质、Halo 和多种 sign type；不能把它作为修复当前 Sign 5 的前置条件。

## 建议顺序与验收

1. **恢复现有链路可用性**：核对生产 schema/迁移历史，部署并评测 AI 复核契约，补 existing-job 复核调度；以 Sign 5 NIGHT 源图及组合/单卡样本验证正式图保存和刷新读回。保留原 QA，不新增无界付费重试。
2. **可靠调度与可观察性**：持久队列、阶段记录、同一 job 可恢复跟踪。验收包括请求结束、worker 退出、网络读失败、页面刷新、重复点击和租户隔离。
3. **合并 RenderPlan 和阶段**：先保留现有图像策略作为执行器，在合同和结果门统一后逐一去掉重复路径。用固定 DAY/NIGHT、单/多元素、原图/修改场景回归集比较正式成功率、结构漂移、成本和耗时。
4. **确定性几何逐步替换**：从有矢量路径的 Channel Letters 开始，将字形/位置/深度锚定在 scene graph；模型只补材质与光照。每一步必须证明质量不下降。

不建议把 POST 改成一个几分钟的同步 HTTP 请求。应让用户界面连续显示同一持久任务的状态，服务端任务独立于浏览器连接。

## 优化后的完整目标流程（OUR DESIGN，尚未实现）

```mermaid
flowchart TD
  A[用户点击 Generate Mockup] --> B[鉴权、租户、额度和输入校验]
  B -->|不通过| F[明确失败；不动已保存图片]
  B -->|通过| C{新建或修改现有卡片?}
  C -->|新建| D[冻结照片、素材、位置与规格]
  C -->|修改| E[校验当前正式版本；冻结父图与目标卡片]
  D --> G[将文字、Artwork 或组合统一为 elements 数组]
  E --> G
  G --> H[冻结 RenderPlan 和输入 hash；持久任务入队]
  H --> I[返回 job ID；前端持续查询同一任务]
  H --> J[持久 worker 领取任务并记录阶段]
  J --> K{源照片场景?}
  K -->|DAY| N[使用冻结 DAY 场景]
  K -->|NIGHT 且已有批准 DAY 或父卡母版| N
  K -->|NIGHT 且没有可用 DAY 母版| L[取得原 NIGHT 招牌几何参照]
  L --> M[将 NIGHT 场景转为 DAY；关闭原灯光]
  M --> N
  N --> O[按每个 element 的冻结几何渲染 DAY 招牌]
  O --> P[把招牌局部合成进受保护 DAY 母版]
  P --> Q{DAY 确定性 QA 通过?}
  Q -->|否，仍有预算和次数| O
  Q -->|否，已耗尽| F
  Q -->|是| R{要求 NIGHT 版本?}
  R -->|否| U[整理最终候选和证据]
  R -->|是| S[基于已验收 DAY 几何生成 NIGHT 光照]
  S --> T{NIGHT 合成及确定性 QA 通过?}
  T -->|否，仍有预算和次数| S
  T -->|否，已耗尽| F
  T -->|是| U
  U --> V{已评测 AI 视觉复核通过?}
  V -->|不通过| F
  V -->|模型故障且有已评测 fallback| W[有限次调用 fallback]
  W --> V
  V -->|模型故障且无可用 fallback| F
  V -->|通过| X[原子发布 DAY 及可选 NIGHT；更新正式指针]
  X --> Y[保存成功；计费并刷新页面正式图]
  I --> Z{查询任务状态}
  Z -->|QUEUED 或 RUNNING| Z
  Z -->|短暂网络错误| Z
  Z -->|SUCCEEDED| Y
  Z -->|FAILED| F
```

此图是统一阶段、保留必要决策的目标状态，不代表目前已经运行。文字、Artwork 和组合共用 `elements[]` 合同；单卡修改只多一个父版本并发校验。原 NIGHT 且无 DAY 母版时，几何参照和场景转换仍是两个必要动作。每张候选先经确定性保护检查，再经 AI 视觉复核；模型调用、质量重试都有上限。失败只拒收候选，不改变已保存图。前端持续查询同一 job，不保持数分钟 HTTP 长连接。当前代码仍用 Next `after()`，且组合/单卡未进入统一 AI 复核；这些是待实施差异。
