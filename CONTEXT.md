# SignFlow Domain Context

SignFlow 是面向美国中小型招牌公司的 Lead-to-Install SaaS。它从本地商业信号形成 Opportunity，也允许用户直接建立招牌项目，然后连接 Survey、Artwork、Mockup、Pricing、Proposal、双方签署和 Production Handoff。产品首个垂直场景是招牌，但通用项目、证据、版本、报价、提案、签署和交付工作流必须与招牌特有的测量、场景、渲染和计价规则分离。

## 核心术语

- **Signal**：某一来源在某一时间观察到的原子商业事实。
- **Opportunity**：人工可审核的潜在招牌销售机会，可由一个或多个 Signal 支持。
- **Sign Project**：客户真实招牌工作容器，可手工创建或由 Opportunity 转换。
- **Workflow Core**：场景无关的项目、证据/资产、版本、报价、Proposal、双方签署、审计和 Handoff 能力。
- **Vertical Pack**：为某个行业注册的模板、字段、参数、校验、渲染、计价和文档片段；MVP 仅交付 `vertical-signage`。
- **Portability Fixture**：不对客户发布的匹克球场测试场景，用于证明 Workflow Core 不依赖招牌语义。
- **Shop Location**：订阅组织自身的营业分店/网点；不是 Client Location、Project Site 或 Sign Location。
- **Signature Ceremony**：绑定冻结 ProposalVersion、QuoteVersion、ConceptVersion、价格与条款 hash 的双方签署过程，包含 `SELLER` 与 `CLIENT` 两个必需签署角色。
- **Survey**：现场照片、检查项和测量证据。
- **Sign Concept**：以真实尺寸 scene graph 表达的招牌方案，不等于单张生成图片。
- **QuoteVersion**：定价规则和输入的不可变快照。
- **ProposalVersion**：发送给客户的不可变 Web/PDF 内容版本。
- **Production Handoff**：引用已批准版本的不可变制作交接包。
- **Delivery Task**：建设 SignFlow 软件的研发任务，不是 Sign Project 的内部任务。

## 领域不变量

完整约束见 `AGENTS.md`；最关键的是 Project 双入口、来源可空、转换幂等、AI 不负责金额/尺寸/权限，以及研发进度与产品业务状态彻底分离。
