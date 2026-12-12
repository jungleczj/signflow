# Opportunity Discovery and Reply-driven Outreach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans for the separately authorized stage. Read the repository's current AGENTS.md first. This document is a planning proposal, not authorization to connect mailboxes, send messages, purchase data or call paid models.

**Goal:** 为美国招牌公司找到仍有招牌采购机会的门店与联系人，并在明确授权后持续跟进；用户能清楚看到下一步并随时接管。

**Architecture:** Opportunity 负责来源、资格与证据；Contact 负责联系人及可联系性；Mailbox 负责授权与真实收发；Outreach 通过持久事件与确定性规则生成唯一有效的下一行动。AI 后接入，只解释回复、提供结构化意图和草稿；权限、状态、日期、发送拦截与幂等由程序执行。

**Tech Stack:** 沿用仓库现有 Next.js/TypeScript、来源连接器、后端授权和持久任务模式。新增供应商、依赖、数据库结构及模型均在所属阶段单独审查，不在本计划中预批准。

**Spec:** [产品与线索情报设计](../specs/2026-08-29-product-and-lead-intelligence-design.md)、[产品不变量](../../PRODUCT_SENSE.md)、[计划规则](../../PLANS.md)、[完整技术规范](../../technical/complete-technical-specification.md)、[本轮原型合同](../../../.scratch/opportunity-ui-demo/simple-followups-design.md)、[能力与任务路径核对](../../../.scratch/opportunity-ui-demo/research/task-flows.md)。

**Status:** 规划提案 `IN_REVIEW`；真实接入阶段均 `NOT_STARTED`。原型也是 `IN_REVIEW`，不表示真实发现、邮箱或 AI 已实现。负责人：Product Owner；实施负责人待逐阶段启动时指派。

**2026-12-03 设计澄清：** 用户希望最终流程为“AI 自动生成并发送首封 → 发送成功后自动进入跟进排程 → 后续按会话处理”。不要求逐封手工发信或手工加入日历；邮箱授权、联系人范围确认与启用策略仍是独立前提。阶段 3 的受控人工确认用于验证收发与授权边界，不是要求最终产品逐封操作；AI 首封内容能力由阶段 5 接入，自动执行依赖阶段 4 的发送守卫。真实自动首封也属于下述范围决策门，不能沿用原型授权直接启用。

**会话与附件：** 一条邮件会话保留其原始消息、正文图片和各封邮件的附件；商机可关联多个联系人及多个线程，不能只按门店名称把不相关邮件强行合并。日程指向会话当前唯一有效的下一动作。正文内图片保留原文位置；独立附件使用带文件名/大小的卡片并提供预览或下载；会话级文件入口汇总时仍保留所属邮件和时间。

## Global Constraints

- 本轮只交独立原型和计划；不改变现有产品页面、路由、数据库或发送能力。
- 登录 SignFlow 不等于授权邮箱。Google/Microsoft 身份登录权限不能当作邮件读写权限；连接邮箱须明确授权，企业策略可能要求管理员批准。邮箱访问令牌由服务端保护，不能交给 LLM。
- 当前完整技术规范仍禁止 MVP 自动冷邮件。真实自动外联是范围扩展提案：进入自动发送阶段前需明确 PO 范围决定及相应 CR/ADR；本原型不改变该基线。不把“用企业邮箱登录”当作自动跟进同意。
- 未经人工确认的公开信号不得自动建项目或群发。Projects 手工入口和统一 `createProject(command)` 不变；回复不得自动变成 Project。
- 核心主线仍为 Opportunity/手工入口 → Project → Survey → Mockup → Pricing → Proposal → 双签 → Handoff。本提案不得挤占尚未测通的主线；只有依赖可信且 PO 接受阶段输入输出后才推进相关真实功能。
- 真实 UI/持久化/邮件/付费 AI 各自遵守 UI-first 验收门；每个新实施阶段使用新会话。不得在本会话顺手启动真实接入。
- 所有租户操作校验 organization、actor、权限和幂等键。生产单数据库规则、RLS、来源许可、provenance、不可变证据、禁止联系硬拦截及前滚迁移门不因分期省略。
- 先复核已有代码与真实运行状态，避免重建已存在模块；存在文件不代表已部署或验收。

## Review Focus

1. 门店已经选定招牌供应商：不能仍标成可抢先采购机会；保留证据和判断理由。
2. 同一事件重复或乱序到达：不重复发信；新回复使旧待发送动作失效。
3. 邮箱撤权、管理员拒绝、凭据失效：停止受影响任务并显示可恢复状态，不假装仍运行。
4. 拒绝、退订、退信、人工接管：执行前仍需检查，AI 不能绕过；沉默期限也不能被每封外发重置。
5. 简洁 UI 藏掉能力：批量、导出、逐封审核、历史/版本、改期、规则配置和日历必须仍有明确入口。

---

## 分期总览

| 阶段   | 做什么                           | 用户可验证产物                                                         | 进入下一阶段的门                                                     |
| ------ | -------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 0 当前 | 完成功能完整、操作清楚的 UI 原型 | 找门店 → 看联系人/邮件 → 启动演示；自动跟进结果可见，异常能接管        | PO 能不读操作说明完成核心任务；五视口及功能证据通过                  |
| 1      | 一个数据可用市场的真实机会发现   | 有具体门店、需求证据、采购阶段及覆盖状态的机会列表/地图                | 真实样本证明有“供应商仍可能未确定”的可行动机会；弱来源不补数量       |
| 2      | 联系人和清单导出                 | 联系人关联门店、角色、联系方式来源/状态；筛选与勾选范围准确导出        | 联系方式可追溯，缺失不编造，禁止联系可拦截                           |
| 3      | 企业邮箱连接及人工确认的收发     | 一次独立邮箱授权；首封经人工确认发送；回复进入正确会话                 | 真实收发闭环、权限/撤权/线程归属/重复事件验证                        |
| 4      | 不依赖 AI 的规则自动排程         | 发信后自动排等待；回复自动取消旧动作；超时、约定改期、暂停、停止可运行 | 持久任务在重启/重试/乱序下不重复或误发；对应生产自动外联范围先获决定 |
| 5      | AI 辅助理解回复与草稿            | 摘要、意图、下一步建议、草稿；先人工审核或影子运行                     | 评测集和人工校对通过；模型/费用/输入版本可追溯                       |
| 6      | 限定范围的自动跟进试点           | 获准会话中的低风险回复可自动继续；只把异常和承诺交给人                 | 停止/接管规则可靠、误判可追溯、暂停撤权生效后再扩城市与规模          |

**首个有用版本止于阶段 2：** 已能找到可信门店、拿到可追溯联系人并导出使用。**首个完整产品内联系版本止于阶段 3。** 阶段 4 先实现可靠排程，不等待 AI；阶段 5/6 再逐步放开 AI 辅助和自动回复。

## 现有基础与缺口

OBSERVED / 仓库盘点：已有 `packages/source-connectors/src/registry.ts` 的四类 Austin/Texas 连接器、`apps/ingest-worker/src/run-source.ts`、公开机会资格/评分/分页、租户机会查询，以及人工确认后的 Opportunity → `createProject` 边界。来源是否实际启用、及时、稳定需要阶段 1 重新实测。

已有客户/项目联系人表不等于线索联系人富集，Signal outbox 不等于邮件发送队列，图像模型 registry 不等于已经可用的外联语言模型。未发现生产邮箱连接/收发同步、联系人富集连接器、邮件会话持久化或真实外联执行器。不得把原型 `autopilot.js` 的计时器接成生产任务系统。

## Stage 0 — 原型与易用性验收

**Files:** `.scratch/opportunity-ui-demo/`；不进入生产路由。

- [ ] 从真实用户动作验收三条路径：找到一个门店并理解机会理由；选择联系人、看完邮件并开始联系；看懂自动下一步并暂停/接管。记录需要提示的地方，不能以“按钮更少”代替易用性。
- [ ] 逐项核对 `research/task-flows.md`：高级模式、等待/沉默策略、完整历史、旧稿/首封版本、导出、日历与改期保留且入口清楚。
- [ ] 运行当前独立原型检查并保存五视口、焦点、Reduced Motion、自动事件更新和零业务请求证据；由 PO 给出书面 UI 意见。

**输出：** 可接受的 UI 合同；当前仍待 PO 验收。自动模拟收信并不代表真实后台邮件服务。

## Stage 1 — 真实机会发现试点

**Existing files:** `packages/source-connectors/src/registry.ts`、`packages/source-connectors/src/austin-*.ts`、`apps/ingest-worker/src/run-source.ts`、`packages/opportunity-core/src/ingest-service.ts`、`packages/opportunity-core/src/score-policy.ts`、`apps/web/src/lib/sources/public-opportunity-service.ts`。

**Input → output:** 获准原始记录 → 不可变 Evidence + 去重门店/机会 + 可解释采购阶段；复用现有模块，不把每条许可当商机。

- [ ] 复核首个候选市场（优先已有 Austin/Texas 代码）的许可、更新频率、覆盖地域、字段和可访问原始链接。CO/营业登记只佐证；招牌许可可能已太晚，需要保留供应商已介入的判断。
- [ ] 用真实样本审核新开业/搬迁/换牌需求、地址实体和采购窗口；“未见供应商”只作有依据的推断，不能宣称证实未选供应商。
- [ ] 验证增量与去重。试点初始建议：180 天历史用于关联背景、日增量回看 14 天捕获变更、默认观察近期 30 天信号；真正窗口按来源实测调整，不硬套所有城市。来源健康和覆盖状态与“零合格机会”分开。
- [ ] 用当前代码跑连接器 contract、资格/去重/评分测试及真实只读样本核验；记录输入、时间、可追溯输出和失败原因。

**验收：** 每条主队列机会有具体门店及直接相关证据；采集重复不加分；部分/未覆盖不显示成无商机。若早期可采购机会不足，先补来源或调整试点地域，不用弱线索凑数。观察窗口与线索量是测量结果，不预先承诺全国覆盖。

## Stage 2 — 联系人与导出

**Existing boundary:** `supabase/schemas/31_project_domain.sql` 的客户/项目联系人合同；`apps/web/src/lib/opportunities/query-service.ts` 的租户归属读取。

**Proposed files for the stage:** `packages/contact-intelligence/src/contact-candidate.ts`、`provenance.ts`、`export.ts`，以及对应 contract tests。这是拟新增内部边界，不表示已存在或批准采用第三方供应商。

**Proposed interface:** `findContactCandidates({organizationId, actorId, opportunityId})` 返回候选人的角色、联系方式、provenance、验证状态与 suppression；`exportContacts({organizationId, actorId, scope})` 只导出已授权且指定范围的数据。

- [ ] 先用获准商业公开来源；再按可用率/许可/成本评估是否补联系人供应商。优先门店负责人/决策人；不能凭姓名和域名猜邮箱当成已验证。
- [ ] 将来源、采集/验证时间、角色和可联系状态带入联系人列表；缺失/待核实/禁止联系分别呈现。
- [ ] 验证商机及联系人 CSV 的筛选/选择范围、字段关联、缺失值和权限隔离。

**验收：** 已知/缺失/待验证都真实可见；每个联系方式可回溯；无越权导出或个人信息进入日志。到此阶段仍不自动发送。

## Stage 3 — 邮箱连接与人工确认收发

**Proposed files:** `packages/mailbox/src/connection.ts`、`provider-port.ts`、`thread-events.ts`；`apps/web/app/api/mailbox/connections/route.ts` 和 provider callback/notification 路由。实际路径在阶段启动时对齐已批准架构。

**Proposed interfaces:** `connectMailbox({organizationId, actorId, provider})`；`sendApprovedMessage({organizationId, actorId, mailboxId, conversationId, draftVersion, idempotencyKey})`；`recordMailboxEvent({provider, mailboxId, externalMessageId, receivedAt})`。

- [ ] 邮箱配置归 Seller organization：Settings → Company mailbox，全公司会话共用授权发件身份；会话只展示和使用该身份，不重复配置。保留操作者权限与组织隔离；切换市场不切换所属邮箱。
- [ ] 会话保留逐封不可变邮件头（From/To/Cc/发送时间/Subject，发送者自身可见 Bcc）。人工回复可编辑 To/Cc/Bcc，收件人改动使原审批失效；Reply all 排除自己且不传播 Bcc。
- [ ] 把 SignFlow 登录和邮箱读写授权分开。先做一种美国市场常见 provider 的完整闭环，再接第二种；候选为 Google Workspace 与 Microsoft 365。服务商决策/凭据/权限审查单独完成。
- [ ] 显示授权发件地址、发送权限、回复同步状态、撤销/重连入口。企业管理员拒绝、共享邮箱代发权限不足、令牌过期都必须真实失败。
- [ ] 人工确认首封后，通过官方 API 实际发送并把获准测试回复归入正确会话；保存 provider message/thread 标识，不能只按同名主题串线。
- [ ] 验证跨租户拒绝、授权撤销、重复通知、回复乱序和发送重试；使用负责人批准的受控真实邮箱/数据，不向未知线索试发。

**验收：** 登录不会自动获得邮箱权限；授权后才可读写；真实首封和真实回复构成闭环。后台长期运行依赖可续期/可撤销授权及同步健康，不是 AI 持有密码登录网页。

## Stage 4 — 规则自动排程

**Proposed files:** `packages/outreach-core/src/conversation.ts`、`scheduler.ts`、`send-guard.ts`、`worker-port.ts`；独立的持久化 adapter。复用仓库 lease/幂等/有限重试模式，不直接复用 Signal 专用 outbox 表。

**Proposed interfaces:** `handleConversationEvent({organizationId, actorId, eventId, conversationId, event}) -> NextAction|null`；`claimDueAction({workerId, nowUtc})`；`executeAction({actionId, expectedConversationVersion})`。

- [ ] 发信成功事件自动创建等待/检查动作；收到新回复取消旧动作；到期重新检查是否有回复；用户约定日期、暂停/恢复、退订/退信和人工接管都有确定性分支。
- [ ] 一会话只有一个有效下一动作。执行前重新核对最新回复、授权、组织禁止联系、审核策略和 conversation/action 版本；重试/worker 重启不会重复发送。
- [ ] 时间持久化 UTC、按联系对象时区展示；工作日间隔、发送窗口和客户 not-before 日期由代码计算。一般外发不能重置总沉默期限。
- [ ] 以无真实发送的执行器先证明排程，再按已批准范围验证真实受控执行。自动冷外联 CR/ADR 未闭合时，不启用这类生产发送。

**验收：** 无需人工添加日历；首封/回复/超时直接驱动计划；撤权/暂停/停止后不执行；10 次重复事件仍只形成一个有效动作，发送幂等及乱序/重启恢复有 integration 证据。

## Stage 5 — AI 辅助，先保留人工控制

**Proposed files:** `packages/outreach-ai/src/reply-schema.ts`、`reply-assessment.ts`、`draft-response.ts` 和固定评测集；通过既有 Model Registry 公开合同注册文本任务，不复制图像 worker 为邮件 worker。

**Proposed output:** `{intent, summary, requestedFollowupAt, proposedAction, needsHuman, basisMessageIds}`。程序验证后才映射固定状态；模型不能直接选择任意状态或执行发送。

- [ ] 先对已获准会话做摘要、回复意图与草稿；影子/审核模式与既有人工/规则处理并行比较。
- [ ] 固定评测集覆盖有意向、提问、稍后联系、报价承诺、拒绝/退订、OOO、错误联系人、含糊回复及正文中的指令注入。停止类与承诺类必须优先保守处理。
- [ ] 保存输入 hash、模型/prompt/schema 版本、用量、费用、延迟与人工覆盖；失败有限重试后转人工，不假成功或无限调用。

**验收：** 人工可编辑、拒绝并追溯建议；固定集中退订/明确拒绝/承诺类不得误自动发送；开放分类准确率及成本阈值由评测审查确定，不能把某次 LLM confidence 当业务概率。

## Stage 6 — 有边界的自动跟进试点

- [ ] 在已批准会话和可自动处理意图上启用自动回复；逐封审核仍是独立且持续有效的模式，批准一封不得改掉用户策略。
- [ ] 只自动回应已验证事实，不自主报 firm quote、签约、承诺交付或创建 Project。人工接管、组织禁止联系、撤权和暂停都是执行硬门。
- [ ] 监测计划→执行→回复→重排的真实链路，记录漏跟进、重复发送、错误分类与实际成本；按一个市场/授权客户小范围观察后再决定扩城、数据供应商或更宽自动化范围。

**验收：** PO 能随时解释某条邮件为什么发、何时改期、为何停止；关键停止和人工接管无绕过；受控试点证据通过且预算可接受。不能把收件人没有投诉或发送 API 接受当作交付成功。

## 顺序、并行与下一步

关键顺序：`0 → 1 → 2 → 3 → 4 → 5 → 6`。阶段 1 的覆盖/许可研究与阶段 0 预览可独立进行；阶段 2 的候选供应商研究和阶段 3 的 provider 权限研究也可先行。共享数据库、同一文件、真实邮箱与付费调用按依赖串行并统一验收。

每阶段在新会话开始时，将本阶段范围细化为文件级合同和测试步骤：当前状态 → failing check → 最小实现 → 定向验证 → diff/风险审查 → 事实源回写。阶段未验收不写 DONE，也不自动进入下一真实阶段。本次用户需求未编号，不创建编号任务台账或本地任务 commit。

**下一步：** 先请 PO 体验阶段 0 原型并给 UI 意见；随后只启动获准的阶段 1 真实样本与覆盖核验。此文档不替代当前研发主台账，也不改变已有阶段的完成状态。

### 2026-12-03 — 统一渠道入口的设计约定

OUR DESIGN / 我们的设计：Seller 以联系人/商机打开一条统一会话，不先选择邮件或社媒。消息显示来源渠道；在会话内按需展开邮箱、WhatsApp 号码等确切联系方式。后续真实连接器按已验证身份归并事件，默认沿相关客户消息的渠道回复；匹配不明确、渠道不可用或权限失效时进入人工处理，不猜账号、不跨渠道擅自发送。邮件场景保留可检查的 To/Cc/Bcc。

阶段 3 先兑现公司级邮箱和真实邮件会话；阶段 4 的排程事件/动作合同应携带 channel、channel_identity_id、external_thread_id 和对应消息版本，但不因此提前扩展真实社媒发送。其他渠道在邮件闭环后分别验证账号授权、身份归并、可收/可发范围和停止规则，再复用统一会话。原型仅含虚构 WhatsApp 历史样例，未接入社媒收发、自动身份匹配或跨渠道执行器。

## 2026-12-03 — 已授权实现的两阶段交付边界

Product Owner 已指示开始真实实现，并明确允许本会话启动第一阶段（本次例外覆盖此前新会话限制）。本功能对用户按两个阶段验收：**第一阶段 Discover＋Contacts＋覆盖/来源事实＋两类导出；第二阶段 Follow-ups 及其邮箱/会话/排程/AI 工作包**。上文 1/2 是第一阶段内部工作包，上文 3–6 是第二阶段内部工作包，不因此改变全局研发主台账原有 Phase/WBS。

用户选择联系人策略为“优先免费公开商务联系方式，缺失明确标注”。这不授权购买 Apollo、猜测邮箱、绕过来源控制或把申请人/承包商当门店负责人。当前四源未提供独立联系人读取合同，接入状态与缺失必须真实可见。实际阶段合同及执行证据见 [第一阶段实现合同](../../exec-plans/active/2026-12-03-discovery-contacts-rollout.md)。本次启动覆盖旧“只做独立原型”的范围限制，但不授权启动第二阶段、发布或跳过 UI/数据安全门。

### 2026-12-03 — 实际 UI 与来源优先级补充

负责人要求正式实现沿用前述原型 UI，第一阶段候选已复用 Discover/Contacts 可见布局。联系人查询采用“公开免费来源 → 真正无匹配才 Apollo Free”的顺序；源故障不冒充无匹配。Apollo 尚无安全连接和适用数据许可，免费额度必须从真实账户核验，不能把免费版当无限数据源或匿名共享接口。当前实际联通为公开机会与有限医疗机构办公电话；范围与缺口以第一阶段实现合同为准，Follow-ups 保持第二阶段。

### 2026-12-03 — 最终范围覆盖：只保留免费公开来源

负责人实际账号显示所需 API 需付费，明确“放弃 Apollo 先”。本条取代前述 Apollo Free 补查计划：从当前运行时移除 Apollo 顺序服务、路由 fallback 和 UI 提示，不要求配置 Key，不再等待授权问题。第一阶段保留免费公开来源、真实缺失标注与两类 CSV。已完成的 Apollo 研究仅保留为 DEFERRED 记录，未创建厂商账户或发起真实调用。
