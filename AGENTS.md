# AGENTS.md

本文件是所有 SignFlow 人工与自动化研发代理的入口地图，只保留必须注入上下文的最高优先级规则。完整细则位于版本化 `docs/` 记录系统；任务说明与硬约束冲突时先停止并请求 Product Owner / Tech Lead 决定，不得静默改变不变量。

## 必读地图

1. `AGENTS.md` 与根目录 `CONTEXT.md`。
2. `docs/PRODUCT_SENSE.md` 与根目录 `ARCHITECTURE.md`。
3. 当前任务对应的 `docs/FRONTEND.md`、`docs/SECURITY.md`、`docs/RELIABILITY.md`、`docs/QUALITY_SCORE.md`。
4. `docs/product-specs/index.md` 与 `docs/design-docs/index.md` 指向的相关 PRD/spec/ADR。
5. `docs/PLANS.md`、`docs/exec-plans/index.md`、研发主台账和当前阶段计划。
6. 与任务直接相关的 `docs/ui-evidence/`、`docs/templates/`、`docs/research/` 与 `.scratch/<feature>/`。

只按任务相关性渐进加载深层文档，不递归吞入整个 `docs/`。证据标签必须保持含义：`OBSERVED/已观察`、`INFERRED/实现推断`、`OUR DESIGN/我们的设计`；不得把推断写成 Vuely 已观察事实。

## 最高优先级产品不变量

- 招牌项目必须支持手工创建、Opportunity 转换和 CRM 导入；Projects 页面保留独立 `New Project`，线索不是前置条件。
- 所有入口调用统一 `createProject(command)`；`origin_opportunity_id` 可空，来源只做归因，手工项目以后可关联 Opportunity。
- Opportunity 转 Project 必须幂等；未经人工确认的公开信号不得自动建项目、群发、短信或拨号。
- 无参考尺寸和参考线的 Mockup 必须标记 `VISUAL_ONLY`，不得显示为精确尺寸或 firm quote。
- 发送后的 Quote/Proposal/Signature Ceremony/Executed Agreement/Production Handoff 不可变；修改产生新版本。
- SaaS 订阅、税务、收据、退款和交易事实源使用 Paddle；Supabase 只保存已验证 webhook 的派生投影，不保存卡数据。
- 客户可接受的 Proposal 必须有 Seller 与 Client 两个授权签名；价格、条款、Concept 或内容 hash 改变后原签名失效并新建版本。
- `Shop Location` 只表示订阅招牌公司的营业分店/网点，不是客户门店、Project Site 或 Sign Location。
- Workflow Core 不得依赖招牌专用模块；招牌能力属于 `vertical-signage`，并以匹克球场 fixture 的同一契约证明可移植。
- 研发任务与 Sign Project 彻底分离；研发状态只用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`，不得写入产品业务模型。

完整产品与领域约束见 `docs/PRODUCT_SENSE.md`，依赖边界见 `ARCHITECTURE.md`。

## Vuely-first UI 与人工阶段门

- 登录态产品以 Vuely 登录态应用为第一视觉/交互基准；Linear/Stripe 只能补充未展示的可用性和无障碍细节，不得改变可见风格。
- 实现 UI 前必须读对应 `docs/ui-evidence/` 并回看引用证据；Opportunity Discovery 是 `OUR DESIGN`，但必须复用 Vuely-first 应用壳层和组件语言。
- `/` 必须显示已验收的 SignFlow 落地页；`/opportunities` 是公开机会入口。内部 Demo 页面不得以独立登录页/弹窗阻塞浏览，免登录不授权真实租户数据、同步、持久写、通知、计费或付费 AI。
- 已由 Product Owner 验收的落地页终稿必须冻结复用，不得在后续阶段重新设计、重排、改写或另做替代版本；只允许把同一终稿接入真实应用服务器并修复入口、品牌、安全、兼容性或无障碍问题。commit `94f92da` 中的 Phase 0 可见构图是恢复基线，只保留 Product Owner 后续确认的 canonical A-06 Logo；登录只能复用原页脚既有 `Sign in`，不得新增顶栏入口、改写 hero CTA 或增加 closing CTA。任何视觉或内容变更必须先获得 Product Owner 新的书面确认。当前唯一运行时事实源为 `prototypes/signflow-landing-page/index.html`。
- UI 严格执行 `证据补齐 → UI 合同/预览 → 自动验证 → Product Owner 书面验收 → 真实数据/写命令/副作用 → 阶段门`；未验收最高为 `IN_REVIEW`。
- 每个 UI 阶段必须有五视口、零横向溢出、零 console error、键盘/焦点/Reduced Motion 证据；不得复制 Vuely 的品牌、素材、文案、模板或源码。唯一经 Product Owner 于 2026-09-20 明确批准的例外是：登录页可以直接引用 Vuely `/sign-in` 当前使用的两张云层背景资源及其渐变、定位和裁切方式；该例外不扩展到 Vuely Logo、品牌名称、文案、模板、源码或其他素材。

完整规则、canonical Logo 与响应式要求见 `docs/FRONTEND.md` 和 `docs/QUALITY_SCORE.md`。

## 数据、安全与云端权限

- 负责人于 2026-11-23 明确授权：后续由研发代理直接执行任务所需、已审查且限定范围的云端 Supabase SQL/DML、数据修正和前滚 migration，不再要求负责人代执行。每次云端写入前必须核对唯一生产项目 ref、精确影响范围、organization/actor/idempotency、现有数据与回读方案；migration 还须先完成 remote dry-run，确认待推送清单仅含已审查迁移且无历史漂移。不得以此授权执行无条件批量写入、破坏性操作或未获任务授权的 Auth 写操作；失败使用新的前滚修复。
- 唯一云端 Supabase 项目是同时承载验证、演示、真实用户和真实数据的普通生产数据库；不得新增测试租户/运行登记/副作用开关、dev/staging、Branching 或任何 reset 路径。
- 永久禁止数据库 reset、drop、truncate、无条件批量 delete/update、破坏性 rollback、伪造 migration history、修改已部署 migration 或手工生产 schema 修改。
- `supabase/schemas/` 是事实源；migration 从其机械生成、审查、remote dry-run；通过上述门后由代理执行已审查的前滚迁移并验证读回。失败使用新 migration 前滚。
- 所有租户表含 `organization_id`；Data API 使用显式 GRANT，暴露表强制 RLS 与 active membership，且有跨租户拒绝测试。
- 线索事实保留 source key/record id/URL/observed time/raw hash/许可；原始快照不可变，人工修正不得覆盖证据。
- 不绕过登录、robots、验证码、速率限制、付费墙或技术控制；联系方式保留 provenance/permission/suppression，组织级禁止联系为硬拦截。
- secret、token、PII 不进入源码、fixture、日志或 prompt；云端只读检查也不得输出这些内容。

完整 RLS、Storage、Edge/worker 和单项目生产即测试规则见 `docs/SECURITY.md`。

## 架构、AI 与可靠性

- 金额使用整数 cents；持久化时间使用 UTC；文件保存内容 hash。
- 计价、税费、尺寸、几何、评分求和、权限、签名有效性和状态机由确定性代码实现，不交给 LLM。
- 模型 ID、费率、prompt/schema/token 限制只进 Model Registry；AI 输出经结构化 schema，并保存输入 hash、模型、usage、费用、延迟和人工覆盖。
- 未通过固定评测集的模型不得成为 primary/fallback；有限重试后只切已评测 fallback，再失败进入人工队列，禁止无限重试或假成功。
- 图像生成不得改变受保护建筑线、门窗、Logo 几何或测量基准；同门店变体必须来自冻结 hash 母版，结构漂移结果拒收。
- AI Image Credit 仅在结果保存且通过系统 QA 后扣减；模型比较使用含重试、worker 和失败率的 `cost_per_accepted_result`。
- 通用模块只依赖公开契约；跨模块写操作只用公开应用服务/事件，不直接改其他模块的表。
- 任一阶段的真实产物、归属或有效性发生变化时，必须沿公开契约重算所有受影响的上游摘要与下游可用状态（包括 Project Details、Survey、Mockup 的计数、进度和阻断原因）；不得只更新当前页面、把照片数误作 Sign location 数，或追改已发布的不可变 Proposal/Handoff。

完整架构见 `ARCHITECTURE.md`，AI/失败/观测规则见 `docs/RELIABILITY.md`。

## 交付与 harness

- **所有交付必须先对标、后实现、再逐条验收。** 开始任务前读取与当前范围直接相关的 `docs/product-specs/`、`docs/design-docs/`、`docs/ui-evidence/`、`docs/research/` 和阶段计划；交付前必须完成 `Vuely 对标证据 → 仓库既有验收条目 → 当前 diff 实测证据` 三方核对。每项结论保持 `OBSERVED/INFERRED/OUR DESIGN` 标签；未满足项必须记录 owner、影响、解除条件和下一验证动作。不得脱离仓库事实源自行补需求，也不得用页面、文案、单个状态字段或 mock 冒充核心业务能力完成。
- **最高执行目标：先纵向测通完整核心业务流程。** 主执行流必须持续推动 `Opportunity（或手工入口）→ Project → Survey → Mockup → Pricing → Proposal → Seller + Client Signatures → Handoff` 的最薄真实闭环；该闭环尚未可运行、可验证前，不得把主要时间转向局部深度完善。
- **所有任务与阶段都要短平快，先交付核心功能，禁止过度工程化。** 每轮先明确该任务或阶段最核心的用户动作、真实输入和可验证输出；优先用最薄、最短的可运行实现把它做出来并验证，再处理外围优化。对边界明确的简单功能，只实现核心验收必需的代码、数据和测试；不得用额外抽象、配置、治理、文档或反复讨论代替用户可见结果，也不得让非阻断的周边完善拖慢实际交付。必要的权限、租户隔离、预算、数据保护与可恢复性不因简化而取消。
- **一条路径反复失败时主动换方案，不得死磕。** 同一核心链路连续两次真实验证失败，或修复只把失败推到下一环节、仍没有用户可见结果时，先定位失败边界，再比较可用的成熟方案，优先切换到更短且可验证的路径；不得无界微调、重复付费重试或用周边工程拖延核心交付。简要记录旧路径停止原因、新路径的成本、风险和验收条件；预算、权限、租户隔离和数据保护仍是硬约束。
- 每个阶段优先打通服务于上述全流程的真实、可运行、可验证核心纵向切片；外围工作不得争用、阻塞或替代核心实现与核心验收。
- 上一阶段核心输入、转换和下游可消费输出已在当前 diff 上验证，且 Product Owner 书面确认后，即使该阶段仍为 `IN_REVIEW/NO_GO`，也可启动下一阶段；阶段重叠不等于上一阶段 `DONE/GO/PASS`，未闭合项必须保留 owner、影响、解除条件和下一验证动作。
- 会使下游依赖不可信或触及跨租户、权限、金额、幂等、不可变版本、数据丢失等 P0 完整性/安全问题时，受影响的下游真实功能不得启动；不依赖该阻断的证据研究、UI 合同和无副作用预览可继续。UI-first、云端 Supabase 写入审查门和各阶段独立量化门不因重叠而放宽。
- 非阻断视觉微调、文档润色、migration history 整理、扩展性预留、后台治理增强、低优先级边界场景和其他优化统一进入后续待办；只能在不影响核心关键路径时并行，或在完整核心流程测通后逐步优化。
- 每个新阶段必须在新的 Codex 会话中执行；当前阶段达到量化验收门后立即停止并通知 Product Owner 验收，不得在同一会话提前启动下一阶段。
- **每轮并行预检（任务启动钩子）**：收到每轮新任务后、开始实现前，先把工作拆成核心关键路径与独立任务包，检查依赖、共享文件/状态、云端副作用、文件所有权和汇合门；这一步每轮必做，不等用户重复提醒。
- **编号需求必须归档到唯一任务台账**：Cleanup/Mockup 编号任务唯一管理文件为 `.scratch/mockup-editor/current-task-status-2026-11-01.md`。收到新编号需求后立即在该文件末尾追加编号、owner、状态、验收条件和下一动作；取得进展、周期复核和阶段收尾时继续追加带日期的记录。禁止重建/覆盖既有任务表和历史记录，也禁止在第二个文件复制维护同一批编号任务状态；其它文档仅作为阶段计划、实现合同或证据材料，不作为平行任务台账。
- **每完成一个任务，提交一个本地版本**：完成定向验证、diff 审查和待办/台账状态回写后，必须立即为该任务创建一次独立、可回退的本地 Git commit，并记录提交 hash；一个任务一个提交，不等多个任务完成后再合并提交，也不自动 push。只提交本任务已验证的变更，不混入用户或其他任务未完成的改动。若当前变更与已有未提交内容交织，先辨明归属并分离暂存，不能为凑提交覆盖或丢弃现有修改。
- **只有带序号的用户消息才算任务，并写入既有任务台账按任务提交**：仅当用户消息含明确序号（如 `1.`/`2.`、`任务 N`、`#N`、`90 号及以上` 等编号项）时才计为任务；未带序号的消息（规则追加、普通问答、范围澄清等）不是任务，不新建台账条目，也不套用一任务一提交。对带序号消息，先按仓库既有的唯一任务台账（Cleanup/Mockup 为 `.scratch/mockup-editor/current-task-status-2026-11-01.md`）为每个编号项追加或更新条目，记录编号、内容、owner、状态、验收条件和下一动作；每次推进、周期复核和收尾都同步更新该台账，不得另建平行任务列表、不得在工具任务清单中重复建档，也不得只在聊天中口头跟踪。每完成其中一个编号任务，立即按上一条规则创建一次独立的本地 Git commit；未写入台账、未完成定向验证和状态回写的编号项不得开工或提交。
- **UI 改动严格限于用户明示范围**：用户没有明确提及的页面、布局、样式、组件内容和交互不得增删改。若完成任务确实需要调整未明示的可见 UI，先提出具体问题、拟改范围与原因，取得 Product Owner 明确答复后再改；后台实现不得成为顺手改动其他 UI 的理由。
- **可并行就必须并行**：任务包无依赖且写入范围不冲突时，尽量启用多个子智能体同时推进；主智能体也同步推进独立关键路径，不被动等待。每轮对话派发的任务同样适用；不得把本可并行的工作无故排队串行。
- **并行任务立即启动**：完成每轮并行预检后，同一轮内可独立开展的任务包立即分派并同时开工，不得等某一包收尾才启动另一包；明确每包文件所有权、共享状态和汇合验收点。若并行执行资源不可用，记录受限事实，主智能体继续推进可做的核心工作，不把未开工伪装成并行完成。
- **任务内部也要并行**：并行拆分不局限于不同任务。同一任务内的提示词、前端、服务端、数据合同、测试与验收证据，只要依赖已明确、文件所有权不冲突、无共享副作用，也应拆成独立任务包同时推进；到约定汇合点再集成验证。共享数据库、付费模型调用和同一文件的修改仍须协调或串行。
- 有共享文件、状态、数据库、付费调用或其他副作用的任务必须先协调所有权或按依赖串行；并行不得绕过核心验收、预算、安全门或覆盖其他代理/用户改动。汇合后由主智能体统一做集成与回归检查。
- 实现前建立任务合同；执行 `当前状态 → failing check → 最小实现 → 定向验证 → diff 审查 → 风险门 → 文档/台账回写`。
- 重复审查意见、缺陷模式和边界优先编码为 constraint/contract/test/lint/verifier；错误必须含规则、位置和修复方向。
- 所有写操作携带 organization、actor 和 idempotency key；migration forward 可测并有 roll-forward 策略。
- 不新增依赖/供应商，除非记录动机、许可、安全、成本、替代方案和 ADR。
- 不执行 destructive git/file 操作，不覆盖用户未提交修改，不 push、发布或迁移生产，除非用户明确授权；数据库云端操作遵守上文授权范围与阶段门。
- 计划、决策、进度和验证必须进入仓库；聊天、个人笔记和代理记忆不是事实源。

完整任务合同、并行汇合与自动门规则见 `docs/agents/harness-engineering.md`；计划与状态规则见 `docs/PLANS.md`。

## 测试与完成

- 单元覆盖领域规则，integration 覆盖 DB/queue/storage，contract 覆盖连接器，E2E 覆盖关键旅程，视觉功能使用 golden/visual regression。
- 权限、金额、幂等、版本和租户隔离是 P0，不得以 mock 掩盖。
- `DONE` 必须同时具备实现、相关测试通过、验收通过、证据链接和文档/台账更新。
- 未在当前 diff 上运行并记录命令/退出状态/产物路径，不得声称完成、通过或修复；无权限运行只能标记未验证/阻塞。
- 无关失败保留现场并登记 issue，不得删除、跳过或放宽测试制造通过。

风险匹配的验证矩阵见 `docs/QUALITY_SCORE.md`。

## Agent 文档入口

- 文档地图：`docs/README.md`；设计：`docs/DESIGN.md`；计划：`docs/exec-plans/index.md`。
- Issue：`docs/agents/issue-tracker.md`；triage：`docs/agents/triage-labels.md`；领域：`docs/agents/domain.md`。
- 约束迁移审计：`docs/agents/constraint-migration-map.md`；生成文档规则：`docs/generated/README.md`。
