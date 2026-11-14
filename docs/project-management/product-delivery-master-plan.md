# SignFlow SaaS 研发项目总计划与进度台账

**台账版本：** Baseline 1.2  
**基准日期：** 2026-08-31  
**计划周期：** 24 周（试点反馈可触发受控变更）  
**管理对象：** 当前 SignFlow SaaS 的调研、设计、研发、测试和上线，不是产品内部的招牌 Project。

## 1. 项目目标

### 2026-10-03 当前 UI 修正补充 — IN_REVIEW

- Site survey status：Product Owner 确认每个项目默认三项 Check facade type / Power Source / Width，勾选需保存并可刷新恢复。[书面设计](../superpowers/specs/2026-10-03-survey-status-checklist-design.md)和[实施计划](../superpowers/plans/2026-10-03-survey-status-checklist-implementation.md)已形成；截至 2026-10-04 本地清单模型、UI、正式 GET/PATCH 路由、SQL 事实源和迁移已生成，定向测试 28/28、生产构建通过，状态仍为 IN_REVIEW。用户曾报告 `SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE`，随后报告迁移执行无报错；部署目标和 API schema cache 当前状态尚未只读核验。Owner：Product Owner 回传目录布尔核验与真实保存/刷新证据；研发据此复测。不得把本地测试或“迁移无报错”当作云端行为完成，不以本次范围确认替代 G4 验收或新阶段启动批准。

- 新发现的生产上传阻断（`PROJECT_ASSET_RECORD_FAILED`）：只读目录核验确认 authenticated 能调用 API wrapper，却不能执行其 private runtime。已生成仅补精确函数 EXECUTE 的前滚迁移 `20261003083000_mockup_command_execution_grant.sql`；云端执行 owner 为 Product Owner，未执行前不得声称真实照片上传修复。详见 `.scratch/project-asset-record-failure/README.md`，解除条件为手工执行后权限复核 + 用户真实上传/刷新验收。

- Continue Survey：按 Product Owner 提供的 `stitch_ui_interface_replication (3)/code.html` 转换 React 主工作区，保留共享 SignFlow 壳层；连接既有 Sign 照片上传/回读/标定，不增加数据库迁移。详细合同、证据、未接后端动作与 owner：`.scratch/project-survey-reference/README.md`。
- 招牌编号：双击左侧图标在原蓝框区域显示 44×44 行内编辑，移除额外宽输入框；New/Edit 共用逻辑。
- 当前 diff 本地回归：32/32 Playwright 通过（exit 0，18.4s），Web Vitest 370 通过/2 云端测试按配置跳过，五视口零横向溢出及零 console/page error。所有浏览器写入均为本地拦截 fixture，不是生产持久化或跨租户阶段门证据。
- Owner：当前实现负责人；视觉验收 Owner：Product Owner。解除条件：负责人确认实际页与提供 HTML 的主内容一致；未配置 checklist/field note/defer/unable 后端能力继续登记为未完成，不以 UI 代替业务。未启动新阶段，未执行云端 mutation。

在 24 周内交付可供 3–5 家美国独立招牌公司试点的 MVP，验证两个核心假设：

1. 本地商业信号可以带来可行动且可追溯的招牌机会。
2. 从 Project/Survey 到可量尺 Mockup、报价、Proposal 和双方电子签署的一体化流程能显著缩短售前周期。

## 2. 项目成功标准

- 至少 3 家试点组织完成真实业务流程，每家至少 5 个项目。
- Projects 可直接创建，也可从 Opportunity 转换；两条路径能力一致且转换幂等。
- P0 线索源连续运行 7 天，重复率 < 2%，来源证据可追溯率 100%。
- 自动实体合并 precision >= 98%；Hot/Review 桶人工抽样 precision >= 70%。
- 受支持招牌类型的尺寸误差在受控测试集内 <= 2%；无参考尺寸时系统明确降级为 `VISUAL_ONLY`。
- 报价计算和 PDF snapshot 可复现；关键金额自动化测试 100% 通过。
- 每份执行 Proposal 同时存在 Seller 与 Client 两个有效签名，与冻结版本/价格/条款 hash 一致率 100%。
- Workflow Core 反向依赖招牌场景包为 0；招牌与匹克球场 fixture 共用工作流契约通过率 100%。
- 零已知跨租户越权；关键权限、公开链接和审计场景全部通过。
- AI 调用 100% 进入成本账本，能按组织/任务/模型汇总。
- 试点期间核心流程任务成功率 >= 95%，P1 数据丢失事故为 0。

## 3. 研发状态与进度规则

研发任务状态仅使用：`NOT_STARTED`、`IN_PROGRESS`、`BLOCKED`、`IN_REVIEW`、`DONE`、`DEFERRED`。

- `DONE`：交付物存在、验收标准通过、证据链接已登记、审批角色接受。
- `% Complete`：0/25/50/75/100；只有 `DONE` 可为 100%。阶段进度按任务权重计算，不按任务数量平均。
- Green：进度偏差 <= 10%，无关键路径阻塞；Amber：偏差 10–20% 或关键依赖有风险；Red：偏差 > 20%、阶段门失败或有安全/数据完整性阻塞。
- 任一任务 `BLOCKED` 超过 2 个工作日，必须登记 Issue/Risk、负责人和解除日期。
- 本表中的 `Project` 指研发项目时使用“研发项目”；不带限定词的产品实体统一写作“招牌项目/Sign Project”。

## 4. 里程碑

| Milestone                      | 目标周 | 交付结果                                        | 阶段门 |
| ------------------------------ | -----: | ----------------------------------------------- | ------ |
| M0 需求基线冻结                |     W2 | PRD、证据矩阵、技术设计、数据源和成本基线       | G0     |
| M1 Opportunity Discovery Alpha |     W6 | 批准来源、Map/List/Detail、证据、评分和人工审核 | G1     |
| M2 双入口项目 Alpha            |     W8 | 手工创建与 Opportunity 转换统一服务             | G2     |
| M3 Opportunity Quality Beta    |    W10 | 质量评测、商业计费、恢复与平台加固              | G3     |
| M4 Survey Alpha                |    W13 | 移动勘测、照片、参考尺寸和完整性门              | G4     |
| M5 Mockup Alpha                |    W17 | cleanup、校准、scene graph、日/夜和 QA          | G5     |
| M6 Proposal Beta               |    W20 | 可解释报价、Web/PDF、版本和双方电子签署         | G6     |
| M7 端到端 RC                   |    W22 | Handoff、安全、性能、迁移和运维手册             | G7     |
| M8 试点上线                    |    W24 | 3–5 家试点、指标仪表盘和回滚能力                | G8     |

### 4.1 G0 → Phase 1 启动时的历史基线

| 指标           |  当前值 | 说明                                                                                                                                         |
| -------------- | ------: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Overall RAG    |   GREEN | G0 已签核并启动 Phase 1；CR-004 固定单一云端 Supabase；CR-005 固定 Vuely-first UI；CR-006 固定 UI 先审后接功能                               |
| 计划阶段       | Phase 1 | Opportunity Discovery Alpha 与必要基础                                                                                                       |
| 里程碑完成     |     1/9 | M0/G0 已完成；M1 尚未开始验收                                                                                                                |
| 文档/竞品证据  |    100% | 视频、模块、模板、PRD、Supabase 技术规范、定价/成本基线和 G0 审计均已完成并签核                                                              |
| 整体加权完成率 |     26% | Phase 0 权重 8% 已完成；Phase 1 按十项等权当前完成率 89.0% 折算 17.8 个百分点                                                                |
| 工程实现完成率 |   95.9% | Phase 1 十项等权暂算：1.1=85%、1.2=92%、1.3=100%、1.4=100%、1.5=94%、1.6=100%、1.7=98%、1.8=100%、1.9=96%、1.10=94%；与下方 WBS 明细逐项一致 |

**2026-11-14 当前核对：**G0 已签核；G1、G2 仍为 `IN_REVIEW` / `NO_GO`。Survey 局部实现有记录，G4 未签核；Mockup 在 `IN_REVIEW`，G5 未通过。Phase 3、6–8 沿用原 WBS 状态。下列编号需求的更新不是新阶段签核，未据此重算整体加权进度。按本表 WBS 状态清点：84 项，14 `DONE`、9 `IN_PROGRESS`、17 `IN_REVIEW`、44 `NOT_STARTED`。

### 4.2 阶段 RACI

| Phase                          | Accountable   | Responsible                  | Consulted                         | Informed        |
| ------------------------------ | ------------- | ---------------------------- | --------------------------------- | --------------- |
| 0 Evidence                     | Product Owner | Product Manager / Tech Lead  | Sign-domain expert, Data Lead, UX | Delivery team   |
| 1 Opportunity Discovery        | Product Owner | Full-stack / Data / UX       | Security, Legal, Sales, Tech Lead | Pilot customers |
| 2 Project dual entry           | Product Owner | Full-stack / UX              | Sales users, QA                   | Delivery team   |
| 3 Quality/Commercial Hardening | Tech Lead     | Platform / Data / Full-stack | Product, Security, Finance        | Product Owner   |
| 4 Survey                       | Product Owner | Mobile/Full-stack            | Surveyor, Designer, QA            | Pilot customers |
| 5 Mockup                       | Tech Lead     | Imaging/Frontend             | Sign designer, Estimator, QA      | Product Owner   |
| 6 Pricing/Proposal/Signature   | Product Owner | Full-stack                   | Estimator, Legal, Sales, UX       | Pilot customers |
| 7 Hardening                    | Tech Lead     | Platform/Security/QA         | Support, Product                  | Stakeholders    |
| 8 Pilot                        | Product Owner | Product/Customer Success     | Entire delivery team              | Stakeholders    |

具体人员尚未指派时使用角色名，但阶段启动前必须将 Responsible/Accountable 映射到唯一人员；不得以“团队共同负责”替代 owner。

## 5. 分阶段目标、任务和完成标准

阶段目标、全部 WBS、统一指标定义、逐阶段量化门槛和证据格式见 [MVP Phase Delivery Implementation Plan](../superpowers/plans/2026-08-30-signflow-mvp-phase-delivery-plan.md)。本文件继续作为状态、百分比、里程碑和 RAID 的唯一事实源；配套计划不得单独修改进度状态。原基线未量化的新增门槛登记在 [CR-001](./change-requests/CR-001-quantified-stage-gates.md)；机会优先顺序登记在已批准的 [CR-003](./change-requests/CR-003-opportunity-first-delivery-sequence.md)。

### Phase 0：证据、范围与可行性基线（W1–W2，权重 8%）

**目标：** 冻结 Opportunity-first MVP 边界，确认 Vuely 观察事实与我们的设计边界，排除不稳定数据源和不可持续单位经济；图像/弱网/报价实验移至所属阶段。

| WBS  | 具体任务                                                     | 交付物                                              | 完成标准/证据                                                                                                                                                                                               | 依赖    | 状态 |   % |
| ---- | ------------------------------------------------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---- | --: |
| 0.1  | 完成 Vuely 全模块、19 个视频、字幕和关键帧证据矩阵           | evidence matrix                                     | 19/19；每条含观察/推断/未知标签                                                                                                                                                                             | —       | DONE | 100 |
| 0.2  | 完成模板、字段、路由、价格默认值和页面布局规格               | inventory + template specs                          | PRD 中每个复刻需求可追溯到证据或 OUR DESIGN                                                                                                                                                                 | 0.1     | DONE | 100 |
| 0.3  | 冻结 MVP/out-of-scope 和差异化定位                           | PRD v1 baseline                                     | Owner/Product/Tech 三角色签核；无未分类 P0 需求；2026-08-31 完成                                                                                                                                            | 0.1     | DONE | 100 |
| 0.4  | 验证 P0 数据源可访问性、schema、分页和许可                   | source health report                                | 4 个 Public Domain P0 源各冻结 20 条去敏真实样本；schema/fixture SHA-256、稳定分页、terms 已通过自动测试；TABC 因 license unspecified 隔离，Google Places 待凭据；CR-003 G0 基线签核已记录；2026-08-31 完成 | —       | DONE | 100 |
| 0.5  | 建立线索评测候选集和成本基线                                 | eval candidates + cost sheet                        | 两个线索任务各 100 条、实体审阅 300 对、fixture hash 自动测试通过；候选全部待人工确认且冒充人工标签数 0；人工标注/模型实测移至 G3；Tech 已接受；2026-08-31 完成                                             | —       | DONE | 100 |
| 0.6  | 冻结技术风险所属阶段和合成图一致性合同                       | risk-routing record + synthetic manifest            | Image/Weak Network/Quote/Proposal/Signature 分别进入 G4/G5/G6；同门店母版约束已写入 AGENTS；合成图不计真实现场证据；Product/Tech 已接受；2026-08-31 完成                                                    | 0.2     | DONE | 100 |
| 0.7  | 建立研发 RAID、决策和变更流程                                | 本台账 + ADR 模板                                   | 所有开放阻塞均有 owner/date/next action                                                                                                                                                                     | —       | DONE | 100 |
| 0.8  | 冻结 Supabase 技术基线、模型路由与 SaaS 单位经济             | 技术规范 + DB 规格 + 成本/定价模型 + ADR            | 架构、额度定义、满额 COGS、模型 fallback 和验收门可复核；实际 2026-08-30 开始/完成                                                                                                                          | 0.3,0.5 | DONE | 100 |
| 0.9  | 冻结 Vuely 方向 UI Design System、页面骨架和动效规范         | UI/interaction design spec + landing page prototype | 五个指定视口 overflow 0、console error 0、键盘与 Reduced Motion 通过；最终演示已改为 Seller→Client→Executed；Product Owner 已验收；2026-08-31 完成                                                          | 0.2,0.3 | DONE | 100 |
| 0.10 | 冻结 Paddle、双方签署和 Workflow Core/Vertical Pack 架构合同 | ADR-0003/0004 + CR-002 + portability contract       | Signage/Pickleball 参考契约、签署顺序/hash 失效、Paddle 100 次重放/乱序收敛测试通过；Tech Lead 已签核；2026-08-31 完成                                                                                      | 0.3,0.8 | DONE | 100 |

**G0 完成门：** `OPPORTUNITY_BASELINE_READY` 与 `DELIVERY_BASELINE_READY` 两个复合门的 P0 子检查全部通过并签核；禁止用复合平均隐藏失败。真实现场图、历史报价和弱网设备证据归 G4/G5/G6，不再阻塞 G0。

**2026-09-26 Vuely 逐帧证据刷新（`IN_REVIEW`，不重开 G0）：** 已对 19/19 段录屏逐帧处理 `81,810` 帧，覆盖率 `99.94%`，形成 `1,085` 个聚类复核状态与显式录屏伪影排除合同；证据见 [Vuely 视频逐帧 UI Evidence Baseline](../ui-evidence/vuely-video-frame-baseline.md)。该刷新只为后续登录态 UI 重构提供证据，不授权修改冻结落地页、真实命令、数据库或云端副作用。共享壳层与核心纵向骨架须在 Product Owner 书面接受证据后由新 Codex 会话启动。视频中观察到的 Cabinet、Dimensional、Vinyl、Channel Shape 不改变 `DEC-003`；纳入 MVP 必须另行批准 Change Request。

### Phase 1：Opportunity Discovery Alpha 与必要基础（W3–W6，权重 20%）

**目标：** 首先交付可使用、可追溯、需人工确认的机会发现纵向切片；仅实现该切片必需的多租户、安全、数据与可观测基础。

施工级红—绿—重构步骤见 [Phase 1 Opportunity Discovery Implementation Plan](../superpowers/plans/2026-08-31-phase-1-opportunity-discovery-implementation.md)，视觉证据与有意差异见 [Phase 1 UI Evidence Map](../ui-evidence/phase-1-opportunity-discovery.md)。G0 未 `GO` 前两份文件只用于准备，不代表 Phase 1 已启动。

**[我们的设计 / OUR DESIGN] 四源资格基线：** raw source records 不等于 Opportunity。Sign/Banner permit 是直接主信号；commercial construction permit 仅在明确相关于门店新建/装修/立面/用途变化时为主信号；目标行业新增/重启 sales-tax location 是条件主信号；Certificate of Occupancy 只能佐证。UI 只展示 qualified Opportunity，同店证据按高置信地址/实体键聚合且逐条保留；歧义实体自动治理 merge 保持 `0`。

| WBS  | 具体任务                                                              | 交付物                | 完成标准/证据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 依赖    | 状态        |   % |
| ---- | --------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ----------- | --: |
| 1.1  | 初始化 pnpm/Turborepo、Next.js、单项目云端 Supabase 验证与 CI         | runnable repo         | 七个无 secret 根门 7/7 退出 0；Docker/local/reset 运行依赖 0；云端合同 61/61；远程 migration history 和正式部署工作流仍待对齐；实际 2026-08-31 开始，2026-09-01 按 CR-004 恢复                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | G0      | IN_PROGRESS |  85 |
| 1.2  | 实现 Auth、Organization/Membership/Role、PostGIS、grant 与 RLS        | tenant foundation     | 云端必需扩展/表/API 函数缺失均为 0；`private.opportunity_score_policies` RLS 增量修复后 `bad_rls_tables=[]`；已有普通 Auth 用户、Organization 与 active Membership；落地页 Google OAuth + Email Magic Link 无密码 UI、PKCE callback、内部跳转白名单及新用户 onboarding 路由已实现，领域合同 `9/9`、认证 E2E `4/4`、密码字段 `0`；Google Provider、URL allow list、邮件模板和真实收件人工门待 Product Owner 按手动清单配置；数据库静态合同 53/53；双真实租户运行门和 migration history 对齐仍待手动执行                                                                                                                                                                                           | 1.1     | IN_REVIEW   |  92 |
| 1.3  | 实现 Source Registry 与四个批准 Public Domain 连接器                  | source adapters       | 四 adapter、4×20 fixture、真实地址/业务名/坐标字段、Austin filter、精确 keyset、180 天 bootstrap cursor、20 秒有限超时、drift quarantine 与在线字段检查通过；34/34。四源每批并行、单源按持久化 cursor 顺序推进；HTTP 每次只提交每源 1 页，未穷尽返回 `202 + hasMoreSources` 并由前端续跑，全部 terminal 后才刷新。2026-09-08 已人工取证首次同步与冻结 cursor 重放 4/4；旧回执中累计 749 条 materialized Opportunity/证据是资格规则引入前的历史投影，不得作为当前 qualified Opportunity 数量或质量验收证据。                                                                                                                                                                                      | 1.2,0.4 | DONE        | 100 |
| 1.4  | 实现 immutable raw snapshot、provenance/hash、normalize 与 geo fields | signal pipeline       | 100 轮故障注入、worker 113/113；raw overwrite 0；云端 ingestion/materialization/sync-state 合同 26/26；provenance/geo/毒记录隔离和重放通过；可续跑分页在 cursor/abort 提交前保护并维持每页唯一 idempotency/trace，任一批失败不得标记全量完成；证据 `.scratch/phase-1-opportunity-discovery/1.4-ingestion-pipeline.md`。这些为本地/浏览器合同证据，不替代登录态云端认证实测。                                                                                                                                                                                                                                                                                                                     | 1.3     | DONE        | 100 |
| 1.5  | 实现 manual-first 实体候选与 review queue                             | entity review         | 歧义实体自动治理 merge `0`。已以 master permit/project ID、suite/unit 与强业务标识替代 address-only 聚合；不同 master、泛化招牌名与无稳定关系的同址记录保守拆分。2026-09-17 进一步收紧资格：普通施工需明确实体门店变化语义，排除 office/warehouse/multifamily 等非店面施工、`454110`/`711510` 与 APT/PMB/TRLR/长号邮箱登记；TDD `9` 个红灯转绿，Vertical `57/57`、Web `127/127`、typecheck 通过。旧 `4,380` Opportunity、`38` 个多源组与人工样本已因规则变化失效，等待真实四源全量重跑、重新抽样及人工 merge precision `>=98%`；完成前保持 `IN_REVIEW`。证据 `.scratch/phase-1-opportunity-discovery/1.5-address-only-merge-defect.md` 与 `1.5b-qualification-precision-audit.md`                | 1.4     | IN_REVIEW   |  94 |
| 1.6  | 实现确定性 score、version、breakdown 与 timeline                      | scoring service       | 同输入重算一致 100%；LLM 最终求和 0；Core 43/43、云端 review/scoring 28/28；证据 `.scratch/phase-1-opportunity-discovery/1.5-1.6-entity-review-and-scoring.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 1.4     | DONE        | 100 |
| 1.7  | 实现 Signal Inbox、Map/List、Opportunity Detail 与原始证据            | opportunity UI        | Vuely 同构 Map/List/Detail、URL 状态、证据对话框、直接 `/opportunities` 入口与透明底 A-06 canonical Logo 完成；Google Maps Embed API 使用真实 Opportunity 坐标；左侧列表为唯一选择入口，Detail 在选中行下方展开且不重复标题；单一 `selected` 状态驱动 Detail/Map/URL。Source Evidence 主链接进入人类可读 Data 页并按具体 record ID 搜索，同时保留原始 API URL；2026-09-14 独立抽样并实际打开四源各 `20` 条 Data 页面，`80/80` 可达、broken `0`。真实公开全量 UI 只由 PRIMARY 生成，CO-only、非相关 construction-only、非目标 tax-only=`0`；登录态云端 qualified UI 回归仍待执行。分页 migration 已由 Product Owner 执行并以匿名拒绝探针确认函数存在且 fail-closed；五视口 overflow/console `0`。 | 1.5,1.6 | IN_REVIEW   |  98 |
| 1.8  | 实现唯一 `Create project` 预览 UI 合同；保留后台治理能力              | conversion UI preview | 冻结演示与认证读取路径均已实测：详情可见转换操作 `1`，创建前字段 `0`，点击 `1` 即人工确认；无 modal、未点击自动建项目 `0`，预览成功后同一位置显示 `Open project`，同源 mutation 请求 `0`。功能 E2E `7/7`、五视口成功态 overflow/console `0/5`；Product Owner 于 2026-09-09 书面回复“单按钮 UI 验收通过”，已允许更新 golden。真实转换仍须在 G1 完成后才可调用统一 `createProject(command)`                                                                                                                                                                                                                                                                                                        | 1.7     | DONE        | 100 |
| 1.9  | 实现 audit/idempotency/outbox、最小队列、trace 与 source health       | operations foundation | review/ingestion 幂等、不可变审计、Outbox 最小 payload、trace、source health、有限重试、持久化 cursor 与四源同步编排已实现；HTTP 采用每源 1 页的可续跑批次，`202` 明确表示尚未穷尽，cursor/abort 提交前保护且每页唯一 idempotency/trace；G1-07B 验证两批 `202→200` 后才刷新。上游失败的 `DEGRADED` 投影已完成 actor/tenant/owner-admin、错误码、失败次数及 cursor-safe 合同，migration `20260914103000_source_sync_failure.sql` 待负责人手动应用。Opportunity workspace 的 set-based RPC、`created_at/id` keyset、客户端全量聚合及游标前进合同已完成；749 条两页合同通过。待登录态全量 API、真实 Alpha/Beta 与 100 次认证性能门                                                                  | 1.2–1.8 | IN_REVIEW   |  96 |
| 1.10 | Phase 1 E2E、security、performance、visual/a11y 与 Product Owner 验收 | G1 evidence pack      | 四源真实首次同步与冻结 cursor 重放已取证，非云端 UI/浏览器门已通过；但 2026-09-17 资格规则再次收紧，旧 `4,380`/`38`/`80` 统计与抽样均只保留为历史证据，不能证明当前规则。必须重跑真实四源全量 E2E、重新验证 CO-only=`0`/Evidence 重复率 `<2%`/四源各 20 条可读 Evidence，并重新完成资格与 merge 人工判断。登录后置、真实 Alpha/Beta、100 次 p95 `<800ms`、G1-12、migration drift 与整页视觉书面签核也仍未闭合；G1 保持 `IN_REVIEW/NO_GO`                                                                                                                                                                                                                                                         | 1.1–1.9 | IN_REVIEW   |  92 |

**G1 完成门：** G1 保持 `IN_REVIEW`；用户可从批准来源在 Map/List/Detail 发现 qualified Opportunity，并在详情预览唯一 `Create project` 主操作。除 G1-03 已验收的单按钮 UI 合同外，必须直接证明：四源资格 `80/80`、UI 非 qualified=`0`、CO-only=`0`、source-realistic 四源夹具=`2` 个强意图组/`4` Evidence/丢失 `0` 且仅地址折叠为 `1` 必须失败、精确实体重复率 `<2%`（不同 Opportunity 重复消费同一 `sourceKey + recordId`）、高置信聚合 precision `>=98%`、分层抽样 qualified precision `>=70%`/误报率 `<=30%`。同址同泛化显示名但稳定意图不同只记 display collision，不得据此合并。100 次认证 p95、双真实租户隔离（Beta 读取/命令均拒绝、Alpha 记录不变、成功写入 `0`）、migration drift、来源/租户/评分及其他未闭合 G1 门全部通过前，G1 不得写成 `GO/PASS/DONE`，也不得接真实转换。按 [CR-007](./change-requests/CR-007-core-slice-phase-overlap.md)，Product Owner 可在核心切片已验证后批准 Phase 2 的独立证据、UI 合同与无副作用预览先行；该重叠不把 UI 预览或 raw record 数量写成真实 Project 创建或 qualified Opportunity 完成。

### Phase 2：招牌项目双入口与核心工作台（W7–W8，权重 10%）

**目标：** 让用户无需线索即可工作，同时为线索转换建立不分叉的统一领域服务。

| WBS | 具体任务                                                                           | 交付物              | 完成标准/证据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 依赖    | 状态      |   % |
| --- | ---------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | --------- | --: |
| 2.1 | 定义 Client、Contact、ClientLocation、ProjectSite、Project、ProjectOpportunityLink | schema + domain API | 本地 schema/migration/RLS/grant 合同通过；Product Owner 报告基础 migration 已手工执行，但尚缺远端 history/catalog 回传；workflow 与 map-asset migrations/private bucket 仍待人工执行和证据                                                                                                                                                                                                                                                                                                                                                             | G1      | IN_REVIEW |  80 |
| 2.2 | 实现统一 `createProject(command)`                                                  | application service | 三种 origin 本地合同通过，命令/审计边界完成；真实云端原子 RPC 仍待人工门                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 2.1     | IN_REVIEW |  75 |
| 2.3 | 实现 Projects 列表、筛选、空态和 `New Project`                                     | web UI              | list/grid、search/stage/sort、loading/empty/filter-empty/error 与独立 New Project 已通过本地 E2E                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 2.2     | IN_REVIEW |  75 |
| 2.4 | 实现手工项目表单、地址选择、地图和联系人                                           | project wizard      | 2026-10-01 New/Edit 共用 Places Autocomplete (New) 候选、session token、结构化 US address/lat/lng；旧候选竞态、初始值额度浪费与手工降级已覆盖。所有已保存 Sign placement 按真实坐标显示并可拖动/键盘移动；hover 不位移、未越过 4px 不写入、释放自动保存、陈旧回读不回跳、刷新恢复。历史无坐标 Sign 可在地图显式落点并重开。Project Detail E2E `19/19`、聚焦单测 `15/15`、Web `341`、typecheck/lint exit `0`。本轮无需 migration；live probe 明确 Google 403 因 Places API (New) 未启用，外部 enablement/预算与 authenticated live selection 仍待人工门 | 2.3     | IN_REVIEW |  94 |
| 2.5 | 实现 Opportunity 单按钮转换预填与幂等                                              | conversion flow     | 统一入口、稳定 key 与 Open project 本地 E2E 通过；真实 `20→1` 与 provenance `100%` 待负责人云端核验                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 2.2     | IN_REVIEW |  75 |
| 2.6 | 实现手工项目后关联/解除 Opportunity                                                | link service + UI   | Project id 不变与审计 envelope 本地合同通过；真实云端 link/unlink 待人工门                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 2.5     | IN_REVIEW |  75 |
| 2.7 | 实现项目工作台横向阶段导航、活动流和完成条件                                       | project workspace   | 共享上下文、blocker、真实 RPC/持久事件投影、4+1 动态导航与内联 Recent changes 已通过本地 E2E；不使用 localStorage 假成功；远端 workflow migration/reopen 证据待人工门                                                                                                                                                                                                                                                                                                                                                                                  | 2.4     | IN_REVIEW |  75 |
| 2.8 | 双入口端到端与跨租户测试                                                           | E2E suite           | 2026-09-30 Project 合并非云端回归 `28/28` 通过，覆盖 list/grid、New Project、Project Details PATCH/reopen、组织 Surveyor roster、五视口、地图多 Sign/拖动，以及 Survey→Mockups→Pricing/Proposal 持久串接与 premature Handoff 拒绝；Web `325`、Vertical `82`、DB static `39` 同步通过。真实双租户、真实 private map asset、云端 migration/pgTAP、20 次并发与 100 次 p95 门仍未执行，G2 保持 `NO_GO`                                                                                                                                                     | 2.3–2.7 | IN_REVIEW |  88 |

**G2 完成门：** 两条入口同等可用；Opportunity 单按钮转换经统一服务幂等（20 次重放=`1` Project/`1` link，provenance `100%`）；没有来源时不影响任何后续能力；基础、workflow、map-asset migrations 与 private bucket 的远端 history/catalog 全部可证，最薄阶段产物与真实附加地图经刷新/重开仍可恢复，跨租户资产读取成功=`0`；E2E 全绿。当前量化判定仍为 `IN_REVIEW / NO_GO`。

2026-10-03 最新增量：`OBSERVED` Product Owner 已执行 placement repair，回传 `SIGN_PLACEMENT_REPAIR_APPLIED`、`legacy=false / runtime_fix=true`，并明确确认地图保存正常；代理后续只读目录检查一致，旧 runtime 的 503 故障关闭，下面 10-02 待执行记录只保留历史。`OUR DESIGN / 用户请求` 的 Project 标题右侧操作、实时 Sign 数量、Survey 状态动作/备注、Client Name 统一显示、共享 Sign 外观与编号编辑已通过本地定向验证，视觉保持 `IN_REVIEW`；无云端 mutation、新 migration 或独立数据逻辑。当前 app 单测 370 passed/2 cloud-only skipped，合并浏览器回归 26/26 passed（本地拦截 API，含跨阶段切换和重复保存回归），类型/lint/diff 检查 exit 0；证据与剩余签核见 [任务证据](../../.scratch/phase-2-project-dual-entry/sign-appearance-sync.md)。Owner：Product Owner / 当前 UI 实现；下一步：视觉验收及既有 G2 独立量化门，不能用本地 fixture 替代生产证据。

2026-10-02 Sign placement 定向修复仍属 2.4/2.8 的 `IN_REVIEW`：同一已持久化 Sign 拖动释放后发送同一 `signId` 的 PATCH，数据库唯一键冲突分支更新原 pin 行而非创建第二行；服务端写后重读同一 Workspace，只有新坐标得到确认才返回成功。本地浏览器 mock 回归 `6/6`、Project Vitest `93/93`、schema/composition 合同 `5/5`。PGTAP 加入 pin 行 ID 不变断言，尚未在云端运行。本机仓库未 link Supabase Project，`supabase db query --linked` 退出 `1`，未查询云端。负责人需手工执行 [只读 runtime fix 检查](../../.scratch/phase-2-project-dual-entry/sign-placement-readonly-check.sql)，并在真实项目核验拖动、刷新与重新登录；远端证据未回传前不得把“本地通过”升格为云端完成。Owner：Product Owner / Tech Lead；影响：真实位置保存和重开可信度；解除条件：runtime fix 存在且真实同一 pin 坐标更新；下一步：回传去敏布尔检查及人工行为结果。

2026-10-02 后续 `OBSERVED（Product Owner 云目录回传）`：线上 `legacy_ambiguous_conflict_present=true` 且 `placement_runtime_fix_present=false`，其余 RPC、约束、授权检查均为 `true`；`PATCH /placement 503` 的阻断定位为仍在运行旧函数。新增 [forward-only runtime reapply](../../supabase/migrations/20261002161321_project_sign_placement_runtime_reapply.sql) 供负责人审查和手工执行；代理未操作云端。前端 503 现在保留未保存坐标并提供重试，HTTP 附安全 SQLSTATE；本地 Project Vitest `142/142`、Web typecheck/定向 ESLint 退出 `0`，模拟 API E2E 不作为云端通过。Owner：Product Owner / Tech Lead；影响：真实招牌位置不可持久保存；解除条件：人工迁移后只读检查 `legacy=false / runtime_fix=true`，并在授权真实项目上证明同一 pin ID、刷新/重新登录保持最新坐标；下一步：按 [人工 runbook](../../.scratch/phase-2-project-dual-entry/cloud-migration-runbook.md) 做 history/catalog 对照、remote dry-run、手工 forward apply，再回传去敏实测。状态 `IN_REVIEW / NO_GO`。

### Phase 3：Opportunity Quality、商业与平台加固（W9–W10，权重 7%）

**目标：** 在可用 Opportunity Alpha 与统一 Project 服务上证明线索质量、生产恢复、Paddle 计费和跨场景架构。

| WBS  | 具体任务                                                             | 交付物             | 完成标准/证据                                   | 依赖       | 状态        |   % |
| ---- | -------------------------------------------------------------------- | ------------------ | ----------------------------------------------- | ---------- | ----------- | --: |
| 3.1  | 实现 7 天连续采集、schema drift、rate limit、dead letter 与恢复      | source hardening   | cursor 恢复成功 100%；重复率 <2%                | G2,1.3–1.4 | NOT_STARTED |   0 |
| 3.2  | 在批准后实现 Places field mask、attribution、缓存与删除              | places adapter     | 未批准请求 0；批准字段违规 0                    | 3.1        | NOT_STARTED |   0 |
| 3.3  | 冻结 300 对实体和 200 条 Hot/Review 人工评测集                       | labeled eval       | hash/rubric/一致率/隔离完整                     | 1.5        | NOT_STARTED |   0 |
| 3.4  | 完成自动 merge precision 与阈值路由                                  | entity resolution  | precision >=98%；灰区 100% 人审                 | 3.3        | NOT_STARTED |   0 |
| 3.5  | 完成 Hot/Review precision、Top-10 recall 与成本验收                  | quality report     | precision >=70%；recall >=80%；成本在预算       | 3.1–3.4    | NOT_STARTED |   0 |
| 3.6  | 实现 Storage、pgmq worker、恢复、重试和全链路 trace                  | platform hardening | worker 恢复 100%；重复结果/扣费 0               | G1         | NOT_STARTED |   0 |
| 3.7  | 实现 Model Registry、结构化输出、评测 fallback 与 cost ledger        | AI platform        | 用户模型选择 0；attempt 账本完整 100%           | 3.6        | NOT_STARTED |   0 |
| 3.8  | 实现 Paddle checkout/portal、验签、对账、entitlement 与 usage ledger | billing            | 非法验签接受 0；100 次重放结果 1；乱序收敛 100% | 3.6        | NOT_STARTED |   0 |
| 3.9  | 实现 Workflow Core/Vertical Pack registry 与双 fixture CI            | portable core      | Core→vertical edge 0；双 fixture 100%           | G2,0.10    | NOT_STARTED |   0 |
| 3.10 | 完成 security/cost/performance 和 Opportunity→Project 回归           | G3 evidence pack   | P0/P1 0；转换统一服务 100%                      | 3.1–3.9    | NOT_STARTED |   0 |

**G3 完成门：** 数据源、质量、合规、成本、Paddle、恢复和可移植性全部通过；Opportunity 仍只能人工确认后转换。通过后停止并通知 Product Owner 验收。

### Phase 4：Site Survey 与现场证据（W11–W13，权重 10%）

**目标：** 移动端可靠采集后续 Mockup 和 firm quote 所需证据，缺失时显式阻塞或降级。

| WBS | 具体任务                                                        | 交付物                           | 完成标准/证据                                                                                                 | 依赖         | 状态        |   % |
| --- | --------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------ | ----------- | --: |
| 4.1 | 定义 SurveyTemplate/Item/Response/Measurement schema            | survey domain                    | 模板版本化；历史 response 不随模板变化                                                                        | G2           | NOT_STARTED |   0 |
| 4.2 | 实现五类首批勘测模板和条件显示                                  | template seeds                   | required/photo/measurement 条件测试通过                                                                       | 4.1          | NOT_STARTED |   0 |
| 4.3 | 实现安全外链、过期、撤销和最小访问                              | survey link                      | 无账号完成指定 survey；不能浏览其他项目                                                                       | 4.1          | NOT_STARTED |   0 |
| 4.4 | 实现移动 PWA、离线草稿、断点上传和进度                          | mobile survey                    | 弱网/刷新/重复上传不丢数据                                                                                    | 4.3          | NOT_STARTED |   0 |
| 4.5 | 实现照片拍摄、EXIF 处理、增强和证据 hash                        | photo pipeline                   | 2026-09-21 已有真实上传、不可变原图版本、SHA-256 与私有路径合同；EXIF/方向/增强和云端真实重开未闭合           | 4.4          | IN_PROGRESS |  45 |
| 4.6 | 实现透视 square-up、参考线和真实长度输入                        | calibration UI                   | 2026-09-21 已有二维参考线端点、真实长度、像素尺寸和可重建 ppi；完整 homography/square-up 与实拍精度门未闭合   | 4.5          | IN_PROGRESS |  50 |
| 4.7 | 实现完整性评分和 `VISUAL_ONLY/FIRM_READY` 门                    | survey gate                      | 2026-09-21 本地域/SQL/UI 已阻止无尺寸或误差大于 5% 的 firm quote；完整 Survey checklist 评分与云端 E2E 未闭合 | 4.2–4.6      | IN_REVIEW   |  60 |
| 4.8 | 完成 10 台/浏览器设备矩阵和现场试采                             | QA report                        | P0 浏览器全部通过；失败有可恢复提示                                                                           | 4.4–4.7      | NOT_STARTED |   0 |
| 4.9 | 将招牌 Survey schema/checklist 放入垂直包并回放匹克球场 fixture | survey adapters + contract suite | 两 fixture 上传/离线/完整性/版本契约 100% 通过                                                                | 1.10,4.1–4.8 | NOT_STARTED |   0 |

**G4 完成门：** 真实现场试采完成；数据不丢；权限、弱网和完整性门全部通过。

### Phase 5：Artwork、Cleanup 与可量尺 Mockup（W14–W17，权重 18%）

**目标：** 对 front-lit channel letters + optional raceway 生成可编辑、可量尺、可追溯的日/夜概念图，不让生成模型破坏建筑和 Logo 几何。

| WBS  | 具体任务                                                                           | 交付物                | 完成标准/证据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 依赖          | 状态        |   % |
| ---- | ---------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------- | --: |
| 5.1  | 实现 Artwork 上传、tags、ownership、original/SVG 版本                              | artwork library       | 2026-09-21 已有 PNG/JPEG/WebP/SVG 校验、内容 hash、不可变版本与租户路径；tags/library 管理和云端隔离实测未闭合                                                                                                                                                                                                                                                                                                                                                                                                                        | G1            | IN_PROGRESS |  55 |
| 5.2  | 实现向量化预览、part tree 和人工确认                                               | SVG workflow          | 不静默覆盖；失败可回退原图                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 5.1           | NOT_STARTED |   0 |
| 5.3  | 实现 Cleanup 自动识别、擦除、迭代覆盖与 Original                                   | cleanup pipeline      | **2026-10-27 复核：** Project 11 / Sign 5 / Photo 20 的 job 71 `GENERATE` 和 job 72 `REFINE` 成功，active version 12；After 持久化后刷新仍显示正确结果。质量报告的纹理能量比为 `null`（不可判定），单张照片也不能证明跨环境无缝；后台任务离开/切回和 After 加载竞态已有单测覆盖。Product Owner 已授权现存照片间只读 ABA；真实 ABA/冷读尚未验证（Work 浏览器权限关闭、当前服务有 webpack 运行时错误），migration 80 云端后检也未提供。详见 [Cleanup 与 Create Mockup 任务清单 1–16](../../.scratch/cleanup-sign-removal/tasks-1-16.md) | G4,1.8        | IN_REVIEW   |  55 |
| 5.12 | 按 ZIP HTML 复刻 Mockup 的 Composition/Fabrication 等后续卡片，保留 SignFlow 品牌并接入当前 Mockup | Mockup editor UI      | 逐卡 Artwork/Text 生成、文字转路径与提交、保存结果不被本地草稿覆盖、五款实际字体已在当前工作区通过定向与隔离浏览器验证。真实账号付费出图和新界面验收仍开放。逐项状态见 [Cleanup / Mockup 唯一编号台账](../../.scratch/mockup-editor/current-task-status-2026-11-01.md)。 | 5.3, 5.9      | IN_REVIEW   |  50 |
| 5.4  | 实现 calibration/homography 和 pixels-per-inch                                     | geometry kernel       | 2026-09-21 已有非方形图像正确 ppi 计算与误差分类；homography 和实拍 <=2% 尚未完成                                                                                                                                                                                                                                                                                                                                                                                                                                                     | G4            | IN_PROGRESS |  35 |
| 5.5  | 实现 scene graph、SVG/text、channel letter/raceway 参数                            | concept editor        | 2026-09-21 已有 front-lit、raceway、颜色、anchor/ratio/width/rotation 不可变版本；text/parts 与 sqft 联动未闭合                                                                                                                                                                                                                                                                                                                                                                                                                       | 5.2,5.4       | IN_PROGRESS |  55 |
| 5.6  | 实现透视投影、遮挡、阴影和材质确定性渲染                                           | day renderer          | 2026-09-21 基础 canvas DAY 可确定性重渲染；透视、遮挡与生产级材质未闭合                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 5.5           | IN_PROGRESS |  35 |
| 5.7  | 实现夜景曝光、front-lit mask、bloom/glow                                           | night renderer        | 2026-09-21 NIGHT 与 DAY 共享同一 concept geometry；曝光/区域保护 golden 尚未闭合                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 5.6           | IN_PROGRESS |  40 |
| 5.8  | 实现 measurement/cross-section/before-after 输出                                   | drawing outputs       | 2026-09-21 校准概念生成 DIMENSIONS 且 visual-only 不生成；cross-section/before-after 完整输出未闭合                                                                                                                                                                                                                                                                                                                                                                                                                                   | 5.5–5.7       | IN_PROGRESS |  40 |
| 5.9  | 实现 Edit/Refine/branch、iteration 和 composition lock                             | iterations            | 2026-09-21 Refine 新建版本并冻结 artwork hash、尺寸与 placement；比较/回滚 UI 未闭合                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 5.3–5.8       | IN_REVIEW   |  55 |
| 5.10 | 建立 100 图视觉回归、漂移检测和人工 rubric                                         | mockup eval           | 几何/Logo/保护线 P0 违规率为 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 5.3–5.9       | NOT_STARTED |   0 |
| 5.11 | 实现 Concept/Renderer/PricingInput vertical adapters 与匹克球场 stub               | rendering portability | Core 招牌专用类型 0；两 renderer 共用 job/version/QA 契约 100% 通过                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 1.10,5.4–5.10 | NOT_STARTED |   0 |

用户编号需求 #1–24 的逐项状态、证据与下一动作记录在 [研发主台账与任务清单](../../.scratch/cleanup-sign-removal/tasks-1-16.md)；Mockup 复刻任务合同见 [Task 19](../../.scratch/mockup-editor/19-mockups-composition-append.md)，真实立体招牌实施中见 [Task 22](../superpowers/plans/2026-10-29-realistic-3d-sign-mockup.md)，图片区卡片与对比条调整实施中见 [Task 23](../../.scratch/mockup-editor/23-photo-card-comparison.md)，Day/Night 灯光切换见 [Task 24](../../.scratch/mockup-editor/24-day-night-lighting.md)。#15 的本地预取与 A→B→A fixture 只证明本地交互合同；真实冷加载 ≤1.5s 仍未达标，不以其他 Sign 的时延替代目标照片证据。此条不改变 Phase 5 总体 `IN_REVIEW` 状态或 G5 完成门。

**Task 32（IN_REVIEW）：** 这是适用于当前授权组织下所有 Projects 的通用同步，不是 Project 11 专属逻辑。上游审计与同步已实现：Project Details / Survey 卡的 mockup 计数、Sign 卡当前图/任务状态、proposal-ready 计数口径、项目列表最近活动与 keyset 游标、成功后的跨标签页失效通知均已接入；Survey 完成度、Project milestone/version、概念接受和报价资格继续由原契约决定。Projects 列表按授权组织一次性汇总所有项目的当前 mockup 活动，避免逐项目重复查找。78 项定向 Vitest、5 项 DB 合同、`pnpm db:validate`、Web typecheck、targeted ESLint 与任务范围格式检查通过。Product Owner 报告迁移 `supabase/migrations/20261101100000_mockup_project_upstream_sync.sql` 已执行；真实页面现显示 Project 11 有 3 个 saved mockups（Survey 与 Sign 4/5/6 均可读），Proposal readiness 仍为 0，符合原有接受/标定规则。五个真实视口均无横向溢出。Playwright 因 macOS 拒绝启动 Chromium（测试体未执行）而未验证；手动真实浏览器确认部署后的投影读取成功。详见 `.scratch/mockup-editor/32-upstream-mockup-rollup-sync.md`。

**2026-11-14 Phase 5 核对：**#44 的 Composition 云端读回已取得结构后检及真实页面 8/8 证据，迁移历史仍未对齐。#46 已有无 Cleanup 的真实生成、保存和切换刷新证据。文字与逐卡生成、3D 预览、五款字体的本地结果见[验证记录](../../.scratch/mockup-editor/evaluation/card-generation-2026-11-13/verification.md)。真实文字模型出图、产品验收和 100 图回归仍开放；5.12 保持 `IN_REVIEW / 50%`，不改变 G5 或开启 Phase 6。

**G5 完成门：** 尺寸、几何保护、版本化、失败回退和 100 图回归全部通过。

### Phase 6：Pricing、Proposal 与双方电子签署（W18–W20，权重 15%）

**目标：** 把概念转成可解释、可复现、可版本化的商业提案，并用 Seller 先签、Client 后签的顺序双方电子签署形成执行文档。

| WBS  | 具体任务                                                                    | 交付物                | 完成标准/证据                                                                                        | 依赖    | 状态        |   % |
| ---- | --------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------- | ------- | ----------- | --: |
| 6.1  | 实现 PricingPolicy、规则版本和 sign type 配置                               | pricing settings      | 默认规则 fixtures 与参考文档一致                                                                     | G2      | NOT_STARTED |   0 |
| 6.2  | 实现整数 cents 价格引擎和 calculation trace                                 | pricing engine        | golden tests 覆盖 markup/min/rush/tax/override/rounding                                              | 6.1     | NOT_STARTED |   0 |
| 6.3  | 实现 budget range 与 firm quote 门                                          | quote workflow        | Survey 未达门只能 budget；override 有原因和审计                                                      | G4,6.2  | NOT_STARTED |   0 |
| 6.4  | 实现 QuoteVersion snapshot、line visibility 和比较                          | quote editor          | 改规则不改变历史 quote；版本 diff 可读                                                               | 6.2     | NOT_STARTED |   0 |
| 6.5  | 实现 Brand Template、Client Pages 和 semantic fields                        | template editor       | 字段、方向、背景、overflow 测试通过                                                                  | 6.4     | NOT_STARTED |   0 |
| 6.6  | 实现 Proposal builder 和 immutable version                                  | proposal builder      | 发送后修改创建新版本；内容 hash 固定                                                                 | 6.5,G5  | NOT_STARTED |   0 |
| 6.7  | 实现 Web Client Page、查看、选择和批注事件                                  | public proposal       | token 可撤销；重复事件幂等；移动可用                                                                 | 6.6     | NOT_STARTED |   0 |
| 6.8  | 实现 PDF Letter portrait/landscape 渲染和 visual diff                       | PDF renderer          | 10 页模板、分页、字体、打印回归通过                                                                  | 6.6     | NOT_STARTED |   0 |
| 6.9  | 实现 Signature Ceremony、Seller/Client 双签、拒绝/撤销/过期、证据和执行 PDF | bilateral e-signature | 未双签进入 EXECUTED 为 0；两方证据完整率 100%；冻结 hash 变更后旧签名失效 100%                       | 6.7–6.8 | NOT_STARTED |   0 |
| 6.10 | 完成报价审计、双签 E2E 与场景可移植回放                                     | E2E report            | Signage 与 Pickleball fixture 的 Survey→Concept→Quote→Proposal→Seller Sign→Client Sign→Executed 全绿 | 6.1–6.9 | NOT_STARTED |   0 |

**G6 完成门：** 金额、版本、公开链接、PDF、双方签署、执行文档和可移植性七项门全部通过。

### Phase 7：生产交接、运营与发布候选（W21–W22，权重 7%）

**目标：** 将双方签署后的执行版本可靠交付制作/安装，并使系统具备生产运维、恢复和安全能力。

| WBS | 具体任务                                                    | 交付物                    | 完成标准/证据                                                                 | 依赖         | 状态        |   % |
| --- | ----------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------- | ------------ | ----------- | --: |
| 7.1 | 定义并生成 Production Handoff manifest                      | handoff package           | 引用 executed agreement、proposal/quote/concept 与双方签名 hash；不可静默变更 | G6           | NOT_STARTED |   0 |
| 7.2 | 实现下载包、权限、release 和 supersede 流程                 | handoff UI/API            | 被替代版本仍可审计；下载有事件                                                | 7.1          | NOT_STARTED |   0 |
| 7.3 | 实现 actual cost、工时和 won/lost 原因采集                  | learning fields           | 字段可选但来源/版本关联完整                                                   | 7.1          | NOT_STARTED |   0 |
| 7.4 | 完成威胁建模、依赖/secret 扫描和权限复测                    | security report           | 无开放 P0/P1 安全项                                                           | G1–G6        | NOT_STARTED |   0 |
| 7.5 | 完成负载、容量、成本和降级演练                              | performance report        | 达到 NFR；AI/Places/worker 故障可降级                                         | G3–G6        | NOT_STARTED |   0 |
| 7.6 | 完成备份恢复、migration rollback 和灾难演练                 | DR evidence               | 在目标 RPO/RTO 内恢复并验证 hash                                              | 7.5          | NOT_STARTED |   0 |
| 7.7 | 编写 runbook、support、privacy、retention 和 incident 流程  | ops handbook              | on-call 演练能从告警定位到 runbook                                            | 7.4–7.6      | NOT_STARTED |   0 |
| 7.8 | 实现 vertical handoff adapter 并生成匹克球场 fixture 交付包 | portability manifest test | 两 fixture executed→handoff 契约 100% 通过；Core 招牌字段 0                   | 1.10,7.1–7.2 | NOT_STARTED |   0 |

**G7 完成门：** RC 无 P0/P1 缺陷；安全、性能、成本、恢复和运维文档签核。

### Phase 8：试点、指标验证与正式决策（W23–W24，权重 5%）

**目标：** 用真实客户验证价值、质量和成本，形成上线/继续投资/调整范围的证据决策。

| WBS | 具体任务                                                                        | 交付物                      | 完成标准/证据                                                            | 依赖    | 状态        |   % |
| --- | ------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------ | ------- | ----------- | --: |
| 8.1 | 招募并配置 3–5 家美国 SMB 试点                                                  | pilot roster                | 签署试点范围、数据责任和成功指标                                         | G7      | NOT_STARTED |   0 |
| 8.2 | 导入配置、培训、基线测量和支持通道                                              | onboarding records          | 每家完成首次 direct project 和 lead conversion                           | 8.1     | NOT_STARTED |   0 |
| 8.3 | 运行两周试点和每日 P0/P1 triage                                                 | pilot log                   | 无未处理 P0；P1 有 owner/ETA/workaround                                  | 8.2     | NOT_STARTED |   0 |
| 8.4 | 分析 activation、cycle time、lead precision、proposal/executed agreement 和成本 | KPI report                  | 所有成功标准有实际值、样本量和限制说明                                   | 8.3     | NOT_STARTED |   0 |
| 8.5 | 完成用户访谈、输赢原因和优先级复盘                                              | research synthesis          | 每个主题有证据频次，不凭单个反馈定路线                                   | 8.3     | NOT_STARTED |   0 |
| 8.6 | 召开 Go/Conditional/No-Go 阶段评审                                              | decision record             | 决策、理由、风险接受人和下一基线签字                                     | 8.4–8.5 | NOT_STARTED |   0 |
| 8.7 | 运行全量架构回归并审查招牌逻辑泄漏                                              | architecture release report | Core→vertical edge 0；两 fixture 全链路 100% 通过；临时 signage branch 0 | 8.3,7.8 | NOT_STARTED |   0 |

**G8 完成门：** 试点证据完整；决策记录通过；若 Conditional/No-Go，必须先更新范围和台账再继续。

## 6. 横向工作流

| Workstream | 每阶段必做                                             | 完成标准                                                                                                                       |
| ---------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Product    | acceptance scenarios、copy、empty/error/loading states | 每个 P0 story 有验收用例和设计证据                                                                                             |
| UX         | desktop/mobile/accessibility + `UI Evidence Map`       | 每个阶段涉及的 UI 100% 关联 Vuely 视频/关键帧/路由证据；未说明偏离 0；WCAG 2.2 AA 关键路径无阻断，Product Owner 视觉验收有记录 |
| Security   | threat model、tenant test、secret/dependency scan      | 无开放 P0/P1                                                                                                                   |
| Data       | migration、provenance、retention、backfill             | 可回滚、可追溯、可重放                                                                                                         |
| AI         | eval、cost、fallback、human override                   | 达质量门且 100% 记账                                                                                                           |
| QA         | unit/integration/contract/E2E/visual                   | 阶段门测试全绿                                                                                                                 |
| Docs/Ops   | ADR、runbook、release notes                            | 非作者按文档可操作                                                                                                             |

## 7. RAID 台账

| ID   | 类型       | 描述                                                                           | 概率/影响 | Owner role      | 缓解/下一步                                                                    | 状态 |
| ---- | ---------- | ------------------------------------------------------------------------------ | --------- | --------------- | ------------------------------------------------------------------------------ | ---- |
| R-01 | Risk       | Austin 某些 dataset view 不稳定或下线                                          | H/H       | Data Lead       | W1 health check；通用 adapter + quarantine；准备替代源                         | OPEN |
| R-02 | Risk       | 公开信号出现太晚，无法形成获客优势                                             | M/H       | Product         | 混合 TABC/Sales Tax/TI/Places；按 signal→contact 转化评估                      | OPEN |
| R-03 | Risk       | 自动实体合并误伤不同门店                                                       | M/H       | Data/ML         | 高 precision 阈值；中间区人工 review；保留 undo                                | OPEN |
| R-04 | Risk       | Cleanup 生成破坏建筑或 Logo                                                    | H/H       | Imaging         | mask/protected lines；确定性 overlay；100 图视觉回归                           | OPEN |
| R-05 | Risk       | 报价被客户误认为 firm price                                                    | M/H       | Product/Legal   | budget badge、有效期、assumption、Survey gate                                  | OPEN |
| R-06 | Risk       | 第三方 API 成本或价格变化                                                      | M/M       | Tech Lead       | Gateway、registry、预算阈值、evaluated fallback                                | OPEN |
| R-07 | Risk       | 研发范围因追求完整 Vuely 复刻而膨胀                                            | H/H       | Product Owner   | 一种 sign type；阶段门；change request                                         | OPEN |
| R-08 | Risk       | 中国图像模型虽便宜但区域/DPA/英文 storefront 质量不满足美国客户                | M/H       | Tech/Legal      | 仅万相美国区先入评测；其余通过区域、许可和 100 图门后才能 production           | OPEN |
| R-09 | Risk       | Scale 满额图像/线索与人工支持使毛利低于 SaaS 目标                              | M/M       | Product/Finance | 100% 配额毛利安全线 60%；p90 COGS 连续 30 天触发路由/额度/价格复核             | OPEN |
| R-10 | Risk       | Paddle webhook 乱序/延迟使 entitlement 与真实订阅不一致                        | M/H       | Platform        | 验签、event ID 幂等、occurred_at 比较、主动对账和每日 drift 告警               | OPEN |
| R-11 | Risk       | 过度抽象延误 SignFlow，或招牌逻辑泄漏进 Core 导致后期无法移植                  | M/H       | Tech Lead       | 只抽取两场景都需要的稳定合同；依赖 CI + Pickleball fixture；不发布第二垂直产品 | OPEN |
| A-01 | Assumption | 3–5 家试点愿意提供真实现场照片与价格反馈                                       | M/H       | Founder         | W2 前获得意向确认                                                              | OPEN |
| D-01 | Dependency | 地图/Places 账户、额度和条款审查                                               | M/H       | Tech/Legal      | G1 前完成账户与预算                                                            | OPEN |
| D-02 | Dependency | 设计/估价领域专家校准参数和报价规则                                            | M/H       | Product         | W12 前完成两轮评审                                                             | OPEN |
| D-03 | Dependency | G4/G5/G6 分别需要真实现场照片/设备弱网、历史报价和 Proposal/双签证据           | H/H       | Product Owner   | 在各所属阶段前提供/授权试点参与者与去敏资产；合成图只作 spike                  | OPEN |
| D-04 | Dependency | G3 的 300 对实体人工标注、200 条机会质量集和付费候选实测缺少获批人力/凭据/预算 | H/H       | AI/Data Lead    | G3 前冻结 rubric 与人工标签；批准测试凭据和成本上限；禁止合成标签冒充          | OPEN |

## 8. 决策与变更日志

| ID       | 日期       | 决策/变更                                                                                                          | 原因                                                   | 影响                                                                                                            | 批准角色                  |
| -------- | ---------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------- |
| DEC-001  | 2026-08-29 | 招牌项目支持手工创建和 Opportunity 转换                                                                            | 线索是差异化但不能成为强制入口                         | Project schema/API/UI 必须统一                                                                                  | Product Owner             |
| DEC-002  | 2026-08-29 | 研发管理与产品招牌项目领域完全分离                                                                                 | 避免状态和进度混淆                                     | 独立台账/枚举/文档                                                                                              | Product Owner             |
| DEC-003  | 2026-08-29 | MVP 只支持 front-lit channel letters + optional raceway                                                            | 控制范围并验证核心闭环                                 | 其他类型 Deferred                                                                                               | Product/Tech              |
| DEC-004  | 2026-08-29 | AI 只作为受控辅助层                                                                                                | 金额、尺寸、权限必须可复现                             | 增加 registry/eval/cost ledger                                                                                  | Tech Lead                 |
| DEC-005  | 2026-08-30 | 后台统一采用 Supabase，重型图像/PDF 使用独立 worker                                                                | 减少身份/数据/文件/队列边界，同时避开 Edge 资源限制    | 替换 Clerk/Neon/Blob/Redis/Workflow 基线；见 ADR-0001                                                           | Product/Tech              |
| DEC-006  | 2026-08-30 | 用户不选择模型/API，后台按评测、区域、健康和 accepted-result 成本路由                                              | 降低认知负担并稳定质量/毛利                            | Model Registry、质量门、credit ledger；见 ADR-0002                                                              | Product/Tech              |
| DEC-007  | 2026-08-30 | SaaS 月付采用 $249/$649/$1,499，AI 不承诺无限                                                                      | 对标 Vuely 且保证满额使用不亏损                        | Starter/Growth/Scale 配额、add-on、shadow billing                                                               | Product Owner             |
| DEC-008  | 2026-08-31 | SaaS 订阅、交易、退款与税务边界统一使用 Paddle                                                                     | 用户指定 Paddle，并将商业计费与 Supabase 应用数据分离  | 替换 Stripe；新增验签、幂等、对账与 adjustment 处理；见 ADR-0003/CR-002                                         | Product Owner             |
| DEC-009  | 2026-08-31 | Phase 6 要求 Seller + Client 顺序双方电子签署                                                                      | 单方 approval 不足以形成双方执行证据                   | 新增 ceremony/party/event 模型、执行 PDF 与状态机门；见 CR-002                                                  | Product Owner             |
| DEC-010  | 2026-08-31 | 采用 Workflow Core + Vertical Pack，用匹克球场 fixture 做移植契约                                                  | 保证后续可移植到匹克球场等同类设计流程                 | 全阶段增加依赖方向和双 fixture gate；见 ADR-0004/CR-002                                                         | Product/Tech              |
| DEC-011  | 2026-08-31 | Phase 1 改为 Opportunity Discovery Alpha；平台基础只按纵向切片建设                                                 | 先验证 SignFlow 的线索发现差异化                       | 原 Phase 3 功能前移；质量/商业/平台加固进入 Phase 3；见 CR-003                                                  | Product Owner             |
| GATE-000 | 2026-08-31 | Baseline 1.2 的 `OPPORTUNITY_BASELINE_READY` 与 `DELIVERY_BASELINE_READY` 均通过，G0=`GO`                          | 20/20 自动测试、两套浏览器合同和责任人签核完成         | M0 完成；允许启动 Phase 1，G1 验收前不得进入 Phase 2                                                            | Product Owner / Tech Lead |
| DEC-012  | 2026-09-01 | 单一 Supabase 云项目 `cqgahycxekkmjgowwldo` 按普通生产数据库使用，可承载验证、演示、真实用户和真实数据；禁止 reset | Product Owner/Tech Lead 选择最小环境复杂度             | Docker/local/staging/Branching 与系统测试隔离模块均为 0；保留正常 migration、RLS 和租户边界；见 ADR-0005/CR-004 | Product Owner / Tech Lead |
| DEC-013  | 2026-09-04 | 登录态产品 UI 以 Vuely 为第一视觉基准；Opportunity 入口直接展示工作台，登录按需                                    | 保持竞品心智一致并突出机会发现差异化                   | Linear/Stripe 仅补未覆盖细节；五视口和 Product Owner 视觉签核为阶段门；见 CR-005                                | Product Owner / Tech Lead |
| DEC-014  | 2026-09-07 | 每个含 UI 的阶段先提交可操作 UI 预览，经 Product Owner 书面验收后再接真实功能；跨阶段保持同一 Vuely-first 系统     | 在昂贵集成前固定交互，并消除各阶段视觉漂移             | UI 未验收时真实同步/写命令/外部副作用保持关闭；阶段原 G 门不变；见 CR-006                                       | Product Owner / Tech Lead |
| DEC-015  | 2026-09-17 | 核心纵向切片在当前 diff 上验证后，可由 Product Owner 书面批准下一阶段先行，即使上一阶段仍未闭合                    | 保持核心端到端主链持续前进，避免非阻断收尾占用关键路径 | 上一阶段状态与原 G 门不变；P0 依赖阻断仍禁止受影响的下游真实功能；见 CR-007                                     | Product Owner             |

变更请求必须记录：`CR ID、提出人、日期、需求、商业价值、范围/工期/成本/风险影响、替代方案、决策、批准人、基线版本`。未批准的变更不得进入 Sprint。

## 9. 周报模板

```markdown
# Weekly Status — YYYY-MM-DD

- Overall RAG: GREEN | AMBER | RED
- 本周完成：WBS + 证据链接
- 下周目标：WBS + 可验证结果
- 里程碑偏差：计划 vs 实际、原因、恢复动作
- Blockers：ID、owner、since、需要的决定、deadline
- RAID 变化：新增/关闭/升级
- 质量：测试、缺陷、安全、数据质量、AI eval
- 成本：infra/API/AI actual vs budget
- Scope changes：CR/ADR 链接
```

## 10. 任务明细台账字段

实际执行时每个任务/issue 必须记录：

```text
WBS, Epic, Title, Goal, Deliverable, Owner, Approver, Priority, Weight,
PlannedStart, PlannedFinish, ActualStart, ActualFinish, Status, Percent,
Dependencies, AcceptanceCriteria, EvidenceLinks, TestCommand,
RiskOrIssueIds, Budget, ActualCost, Variance, NextAction, UpdatedAt
```

本文件是里程碑和阶段基线；细粒度执行 issue 使用 `.scratch/<feature>/`，完成后把状态与证据回写本台账。

## 11. 台账维护节奏

- Daily：任务 owner 更新状态、阻塞和 next action；只有发生变化才修改主台账。
- Weekly：项目经理发布周报、重算加权进度、审查成本与 RAID。
- Stage Gate：Accountable 审查全部验收证据并签署 Go/Conditional/No-Go。
- Baseline change：批准的 CR 才能修改里程碑日期、权重或 MVP 范围；保留旧基线版本。
- Release：发布前从台账生成 release checklist；上线后 48 小时内登记实际结果和事故。
