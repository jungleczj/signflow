# Product Sense and Domain Invariants

本文件是 SignFlow 产品不变量与领域分离的专题事实源。PRD 定义范围与价值，本文提炼所有实现不可静默改变的边界；任何改变必须先由 Product Owner / Tech Lead 通过 Change Request 或 ADR 明确批准。

## 产品不变量

- 招牌项目必须支持手工创建、Opportunity 转换和 CRM 导入。
- Projects 页面必须保留独立的 `New Project` 入口；线索不是强制前置条件。
- 所有入口必须调用统一 `createProject(command)`；来源只做归因，不影响项目能力。
- `origin_opportunity_id` 可空；手工项目以后可以关联 Opportunity。
- Opportunity 转 Project 必须幂等，重复请求不得静默产生多个项目。
- 未经人工确认的公开信号不得自动建项目、自动群发、自动短信或自动拨号。
- Authentication 与 Workspace onboarding 相互独立：用户可以完成登录而不立即创建组织；无 active membership 的已登录用户仍可访问公开产品面。只有租户数据读取和持久化写动作要求其选择或创建工作空间，登录回调不得强制跳转 `/onboarding`。
- 所有用户可见的业务记录、地图、图片、评分依据、状态和交互结果必须来自当前真实输入、已验证公开来源或已授权持久化数据。运行时 UI 禁止样例业务数据、伪坐标、假地图、占位业务图片、预设成功状态或看似成功的本地假写入；源数据缺失时必须明确显示未提供，请求失败时显示真实错误或空状态。测试 fixture 只能位于测试路径，不得进入用户可见运行路径。
- Opportunity 主队列只包含近期、有效、可行动且有直接购买意图的信号；营业登记、Certificate of Occupancy 等弱信号只作佐证，终结状态和弱相关记录不得制造独立销售机会。默认视图只返回按确定性价值排序的有限候选集，不得把完整原始采集集合直接倾倒给用户。
- Evidence 数量、来源数和 corroboration 分只能基于去重后的真实事实。不同数据集镜像返回同一 `source_record_id + raw_hash` 时只算一条 Evidence、一个来源贡献和一次评分输入；UI 的 Evidence 数字与展开详情必须来自同一去重集合，不能把镜像页或重复抓取伪装成独立佐证。
- 没有参考尺寸和参考线时，Mockup 必须标记 `VISUAL_ONLY`，不得显示为精确尺寸或 firm quote。
- 发送后的 Quote/Proposal/Signature Ceremony/Executed Agreement/Production Handoff 使用不可变版本；修改产生新版本。
- SaaS 订阅、税务、收据、退款和交易事实源使用 Paddle；Supabase 只保存经验证 webhook 派生的 entitlement、usage 和对账投影，不保存卡数据。
- 客户可接受的 Proposal 必须由招牌公司授权签署人和客户签署人双方电子签名；价格、条款、Concept 或内容 hash 变化后原签名失效并必须新建版本。
- `Shop Location` 表示订阅招牌公司自身的营业分店/网点，不是客户门店、项目地址或招牌安装点。
- 通用工作流内核不得依赖招牌专用模块。招牌类型、测量表、场景参数、渲染器、计价规则和 Proposal 片段必须放在 `vertical-signage` 场景包；用匹克球场场景包契约测试证明内核可移植。

对应正式决策见 [`ADR-0002`](./adr/0002-server-managed-ai-routing-and-credits.md)、[`ADR-0003`](./adr/0003-adopt-paddle-billing.md) 和 [`ADR-0004`](./adr/0004-portable-workflow-core-and-vertical-packs.md)。

## 领域分离

- “研发任务”属于当前 SaaS 建设台账；“招牌项目/Sign Project”属于产品业务领域。
- 研发状态只使用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`。
- 招牌项目状态不得用于研发进度，研发完成率也不得写入产品数据模型。
- 命名不明确时写全称：`DeliveryTaskStatus` 与 `SignProjectStatus`，禁止笼统的 `ProjectStatus`。

稳定术语见根目录 [`CONTEXT.md`](../CONTEXT.md)，详细产品范围见 [`vuely-benchmark-mvp-prd.md`](./vuely-benchmark-mvp-prd.md)，双入口与领域合同见 [`2026-08-29-product-and-lead-intelligence-design.md`](./superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md)。

## 证据边界

- `OBSERVED/已观察`：登录态 UI、视频字幕或关键帧直接证明的 Vuely 行为。
- `INFERRED/实现推断`：由行为反推的实现，不得伪装成 Vuely 源码事实。
- `OUR DESIGN/我们的设计`：SignFlow 为补齐范围作出的设计决定。

证据不足时先补证据或请求决定，不得用实现便利改写产品不变量。
