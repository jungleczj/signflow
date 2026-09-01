# AGENTS.md

本文件约束所有在 SignFlow 仓库中工作的人工和自动化研发代理。若任务说明与本文件冲突，先停止并请求产品/技术负责人明确决定；不得静默改变产品不变量。

## 必读顺序

1. `AGENTS.md`
2. `CONTEXT.md`
3. `docs/vuely-benchmark-mvp-prd.md`
4. `docs/superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md`
5. `docs/project-management/product-delivery-master-plan.md`
6. 与当前任务直接相关的 `docs/templates/`、`docs/research/` 和 `docs/adr/`

证据标签必须保持含义：`OBSERVED/已观察`、`INFERRED/实现推断`、`OUR DESIGN/我们的设计`。不得把推断写成 Vuely 已观察事实。

## 产品不变量

- 招牌项目必须支持手工创建、Opportunity 转换和 CRM 导入。
- Projects 页面必须保留独立的 `New Project` 入口；线索不是强制前置条件。
- 所有入口必须调用统一 `createProject(command)`；来源只做归因，不影响项目能力。
- `origin_opportunity_id` 可空；手工项目以后可以关联 Opportunity。
- Opportunity 转 Project 必须幂等，重复请求不得静默产生多个项目。
- 未经人工确认的公开信号不得自动建项目、自动群发、自动短信或自动拨号。
- 没有参考尺寸和参考线时，Mockup 必须标记 `VISUAL_ONLY`，不得显示为精确尺寸或 firm quote。
- 发送后的 Quote/Proposal/Signature Ceremony/Executed Agreement/Production Handoff 使用不可变版本；修改产生新版本。
- SaaS 订阅、税务、收据、退款和交易事实源使用 Paddle；Supabase 只保存经验证 webhook 派生的 entitlement、usage 和对账投影，不保存卡数据。
- 客户可接受的 Proposal 必须由招牌公司授权签署人和客户签署人双方电子签名；价格、条款、Concept 或内容 hash 变化后原签名失效并必须新建版本。
- `Shop Location` 表示订阅招牌公司自身的营业分店/网点，不是客户门店、项目地址或招牌安装点。
- 通用工作流内核不得依赖招牌专用模块。招牌类型、测量表、场景参数、渲染器、计价规则和 Proposal 片段必须放在 `vertical-signage` 场景包；用匹克球场场景包契约测试证明内核可移植。

## 领域分离

- “研发任务”属于当前 SaaS 建设台账；“招牌项目/Sign Project”属于产品业务领域。
- 研发状态只使用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`。
- 招牌项目状态不得用于研发进度，研发完成率也不得写入产品数据模型。
- 命名不明确时写全称：`DeliveryTaskStatus` 与 `SignProjectStatus`，禁止笼统的 `ProjectStatus`。

## 数据与合规

- 每条线索事实必须保留 source key、source record id、URL、observed time、raw hash 和许可/条款信息。
- 原始快照不可变；标准化和人工修正不得覆盖原始证据。
- 不绕过登录、robots、验证码、速率限制、付费墙或技术访问控制。
- Google Places 使用 field mask，并遵守缓存、attribution 和再分发限制。
- 联系方式保留 provenance、permission 和 suppression；组织级退订/禁止联系是硬拦截。
- 所有租户数据表必须含 `organization_id`，并有跨租户拒绝测试。
- 金额使用整数 cents；持久化时间使用 UTC；文件保存内容 hash。
- secrets、token、PII 不写入源码、fixture、日志或 prompt；只使用批准的 secret store。

## AI 与算法

- 计价、税费、尺寸、几何、评分求和、权限和状态机必须用确定性代码实现，不得交给 LLM。
- 模型 ID、费率、prompt version、schema 和 token 限制只在 Model Registry 配置，禁止散落在业务代码。
- AI 输出必须通过结构化 schema；保存输入 hash、模型、usage、费用、延迟和人工覆盖结果。
- 未通过固定评测集的模型不得进入生产候选或 fallback。
- 成本优化必须同时报告质量变化；不得为了降价绕过质量门。
- API 失败按“有限重试→已评测 fallback→人工队列”降级，禁止无限重试。
- 图像生成不得修改受保护的建筑线、门窗、Logo 几何或测量基准；几何和尺寸由 scene graph 决定。
- 同一门店的测试、演示和评测图片必须使用带内容 hash 的冻结母版派生；白天/夜晚、左右视角、遮挡和画质变体必须保持建筑体量、屋顶线、招牌基准面、门窗数量与相对位置、立面材料、路缘及可见周边环境一致。任何无法证明同源或出现结构漂移的生成结果必须拒收，不得进入评测集或作为产品能力证据。
- 用户不得选择或看到具体模型/API；UI 只表达业务动作，后台只能在已通过任务评测和区域/许可门的候选中路由。
- AI Image Credit 仅在成功结果保存且通过系统 QA 后扣减；供应商失败、内部重试和 QA 拒绝不得扣用户额度。
- 模型比较使用 `cost_per_accepted_result`，必须包含输入、重试、worker 和失败率，不能只比较供应商标价。

## Supabase 后台

- 后台基线为 Supabase Auth、PostgreSQL 17/PostGIS、private Storage、Realtime、Cron 和 Queues/`pgmq`；生产不得使用会休眠的 Free project。
- `supabase/schemas/` 是数据库事实源；migration 必须由事实源机械生成并审查。默认可用 `supabase db diff`；本项目明确禁止 Docker，因此首个 bootstrap migration 可按固定文件顺序组合 schema 文件，不得另行手写一份不同逻辑。禁止在 Studio/生产 SQL Editor 手工改表作为正式变更。
- Data API 只暴露批准的 schema/table，并使用显式 `GRANT`；RLS 不能替代 grant，grant 也不能替代 RLS。
- 所有暴露租户表启用 RLS；策略必须 `TO authenticated` 并校验 active membership + `organization_id`。UPDATE 同时定义 SELECT、USING 和 WITH CHECK。
- 授权不得读取可由用户修改的 `user_metadata`。`service_role`/secret key 只存在服务端 secret store，永不进入浏览器或 `NEXT_PUBLIC_*`。
- View 使用 `security_invoker=true`。确需 `security definer` 的函数只能放非暴露 schema，固定安全 `search_path`、显式校验 `auth.uid()` 并撤销 `PUBLIC` 执行权。
- Supabase Edge Functions 只用于 webhook 和短 I/O；OpenCV、libvips、PDF 和图像模型编排必须在独立 worker。队列消息只传 organization/job/trace ID。
- Storage 默认 private；对象路径不得含客户 PII，使用内容 hash 新版本。公开 Survey/Proposal 由可撤销应用 token 授权，再签发短时 asset URL。
- 依赖版本固定并提交 lockfile；Node.js 最低 24 LTS。不得修改 Supabase 管理的 `auth`、`storage`、`realtime` 内部 schema。
- 唯一云端 Supabase 项目按普通生产数据库使用，可同时承载功能验证、演示、真实用户和真实数据；不得为环境区分新增系统测试租户、测试运行登记、测试专用副作用开关、dev/staging 或 Branching。

## 开发流程

- 新功能和缺陷遵循 failing test → minimal implementation → passing test → refactor。
- 先写/更新领域合同和验收场景，再改实现。
- 每个模块保持单一职责；跨模块只能使用公开应用服务或事件，不直接修改其他模块的表。
- 通用包只能依赖通用契约；垂直场景包可依赖内核并注册 adapter，内核反向 import 任何场景包为 CI 硬失败。
- 新增工作流能力必须同时通过 `SIGNAGE` 与匹克球场 fixture 的架构契约测试；匹克球场 fixture 只用于可移植性验收，不扩大 SignFlow MVP 面向客户的范围。
- 所有写操作携带 organization、actor 和 idempotency key。
- migration 必须 forward 可测、rollback/roll-forward 策略明确；禁止手工改生产数据作为正式修复。
- 禁止占位实现、假成功、吞异常和无界重试。错误必须可操作并含 trace id。
- 不新增依赖或外部供应商，除非记录动机、许可、安全、成本、替代方案和 ADR。
- 不执行 destructive git/file 操作，不覆盖用户未提交修改，不 push/发布/迁移生产，除非用户明确授权。

## 测试与完成门

- 单元测试覆盖纯领域规则；integration 覆盖 DB/queue/storage；contract 覆盖连接器；E2E 覆盖关键用户路径；视觉功能有 golden/visual regression。
- 权限、金额、幂等、版本和租户隔离是 P0 测试，不得通过 mock 掩盖。
- `DONE` 必须同时具备：实现、相关测试通过、验收标准通过、证据链接、文档/台账更新。
- 不得声称“完成/通过/修复”而没有在当前变更上运行验证命令并记录结果。
- 发现与任务无关的失败时保留现场，登记 issue；不得删除或改写测试来制造通过。

## 当前研发项目进度管理

- 主台账：`docs/project-management/product-delivery-master-plan.md`。
- 开始任务时更新实际开始时间和状态；结束时更新实际完成、完成率、证据、成本和下一步。
- 阻塞超过 2 个工作日必须登记 RAID/issue、owner、解除条件和预计日期。
- 需求、架构、模型、数据源、阶段门或工期变化必须写 Change Request 或 ADR 后才能执行。
- 阶段进度按权重计算；没有证据不得设为 100%。
- 软件台账不进入客户可见的招牌项目 UI，也不与招牌项目业务状态共用表。

## Agent skills

### Issue tracker

当前使用本地 Markdown：细粒度 issue 放在 `.scratch/<feature>/`，完成状态和证据回写研发主台账。见 `docs/agents/issue-tracker.md`。

### Triage labels

使用五个规范状态标签：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`。见 `docs/agents/triage-labels.md`。

### Domain docs

仓库采用 single-context：根目录 `CONTEXT.md` 和 `docs/adr/`。见 `docs/agents/domain.md`。
