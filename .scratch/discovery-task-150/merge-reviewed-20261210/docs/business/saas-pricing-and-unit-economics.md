# SignFlow SaaS 定价与单位经济模型

**版本：** 1.1  
**价格核验/预算日期：** 2026-08-31  
**目标市场：** 美国 1–3 个 Shop Locations、5–75 人的招牌公司

## 1. 最终建议

| Plan | 月付 | 年付折算/月 | Shop Locations | Seats | New Projects/月 | AI Image Credits/月 | Raw Signals/月 | Places Enrichments/月 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Starter | $249 | $225 | 1 | 3 | 10 | 50 | 2,000 | 200 |
| Growth | $649 | $585 | 1 | 10 | 40 | 200 | 10,000 | 1,000 |
| Scale | $1,499 | $1,350 | 3 | 25 | 120 | 600 | 50,000 | 3,000 |
| Enterprise | Custom | Custom | Custom | Custom | Custom | Custom | Custom | Custom |

年付按 12 个月预付，折扣约 10%。试点期不建议推出“无限 AI”；可以提供确定性导出、PDF、历史版本和日/夜渲染不限量。

### Add-ons

| Add-on | 售价 | 内含 | 100% 使用时直接成本上限 | 最低贡献毛利 |
|---|---:|---:|---:|---:|
| AI image pack | $49 | 50 credits | $12 | 75.5% |
| Places pack | $49 | 500 enrichments | $12.50 | 74.5% |
| Signal pack | $29 | 10,000 raw signals | $10 | 65.5% |
| Extra seat | $29/月 | 1 internal user | 约 $3 | 89.7% |
| Extra shop location | $149/月 | 1 business branch | 约 $30 | 79.9% |

Growth onboarding $499；Scale onboarding $1,500 起。商业联系人数据不包含在基础订阅中，采用客户 BYOK 或按采购成本的 2.5–3 倍转售。

## 2. 额度的精确定义

- **Seat**：一个可登录 SignFlow 后台的内部员工。客户、公开 Client Page 访问者、外部勘测链接和 service account 不计。
- **Shop Location**：订阅招牌公司自身的营业分店/网点，不是客户门店、Project Site 或 Sign Location。UI 必须写全 `Shop location`。**[已观察]** Vuely 当前 Pricing FAQ 明确说 Basic/Pro 覆盖一个 location、Business 覆盖三个，且 location 与 seat 分开，这里的 location 即 shop footprint。
- **New Project**：周期内成功创建的新 Sign Project。手工、Opportunity 转换、CRM 导入同等计数；失败、幂等重放、更新、查看和归档不计。
- **AI Image Credit**：一个成功保存并可交付的生成式图片结果。供应商失败、内部重试、系统 QA 拒绝不扣；用户明确要求的第二个成功变体再扣 1。
- **Raw Signal**：进入不可变 Bronze 层的一个唯一来源记录；重复抓取、同一 source record 的未变化快照不重复计。
- **Places Enrichment**：一次新增的付费字段结果。IDs-only、缓存命中、失败和不含付费字段的查询不计。

客户已有数据和历史交付物永不因当月额度用尽而锁定；达到额度后只阻止新增计费动作，并提供升级/加购。

## 3. 与 Vuely 的差异

Vuely 当前公开月付：Basic $249（1 location、2 seats、5 projects、20 mockups），Pro $699（5 seats、25 projects、100 mockups），Business $1,499（3 locations、unlimited seats、100 projects、unlimited mockups）。年付折算分别约 $225、$625、$1,350。来源：[Vuely pricing](https://vuely.co/pricing)。

| 维度 | Vuely | SignFlow 建议 | 原因 |
|---|---|---|---|
| Starter | 2 seats / 5 projects / 20 mockups | 3 / 10 / 50 | 让小团队完成真实闭环并形成试点数据 |
| Growth | 5 / 25 / 100 | 10 / 40 / 200 | 把销售、估价和设计协作纳入同一账户 |
| Scale | unlimited seats / 100 / unlimited mockups | 25 / 120 / 600 | 不以不可控生成成本承诺“无限”；超额透明加购 |
| 线索额度 | 未观察到 | signals + Places | 是 SignFlow 的差异化成本与价值单元 |
| PDF/导出 | Pro 标注 unlimited exports | 不限确定性导出 | 导出边际成本低，不应人为制造摩擦 |

SignFlow 不需要比 Vuely 更便宜。Starter 锚定同价，Growth 略低且能力更完整，Scale 同价但用更清楚的成本边界换取线索情报。

## 4. 满额使用成本测算

### 4.1 保守成本单价

| 成本项 | 预算单价 | 说明 |
|---|---:|---|
| AI Image Credit provider | $0.22/成功图 | 足以覆盖 GPT Image 2 high 的常见输出、输入图、有限重试或低价模型多次尝试 |
| Image worker/storage/egress | $0.02/成功图 | OpenCV/libvips worker、派生文件与传输预留 |
| Raw signal | $0.001/条 | 拉取、解析、存储、文本抽取和运行分摊 |
| Places enrichment | $0.025/次 | 用 field mask 后的混合 SKU 保守预留；不把共享免费档算进毛利 |
| 支付费率预留 | 收入 3.2% | 预算参数，不是对支付供应商费率的永久声明 |
| Supabase/监控/基础设施分摊 | $12 / $25 / $60 | Starter/Growth/Scale 满额组织预算 |
| Support/CS 分摊 | $20 / $60 / $150 | 与套餐复杂度匹配的人工交付预留 |

### 4.2 100% 用尽额度的月度 COGS

公式：

`COGS = image × 0.24 + signal × 0.001 + places × 0.025 + infra + support + price × 3.2%`

| Plan | Images | Signals | Places | Infra + Support + Payment | 总 COGS 上限 | 贡献毛利 | 毛利率 |
|---|---:|---:|---:|---:|---:|---:|
| Starter | $12 | $2 | $5 | $39.97 | **$58.97** | $190.03 | **76.3%** |
| Growth | $48 | $10 | $25 | $105.77 | **$188.77** | $460.23 | **70.9%** |
| Scale | $144 | $50 | $75 | $257.97 | **$526.97** | $972.03 | **64.8%** |

这是“每个客户每项额度都打满”的压力场景，仍不亏损。正常利用率若为 45%–60%，预计混合毛利率约 75%–82%。Scale 的高人工服务和高额度使满额毛利较低，因此超出部分不得免费。

### 4.3 价格安全线

- 任何套餐 100% 配额使用后的贡献毛利率不得低于 60%。
- 新模型进入 production 前，以失败重试后的 `cost_per_accepted_image` 重算，而不是只看供应商标价。
- 若连续 30 天某套餐 p90 COGS 超过收入 35%，先调整路由/缓存/field mask，再调整新签客户额度或价格；不追溯削减已付费周期。
- 供应商费率上涨超过 15%、美元/人民币预算汇率变化超过 10% 或平均每张成功图尝试数超过 1.35，触发定价复核。

## 5. 计量与账本

每个额度使用写 append-only usage event：`organization_id, plan_id, metric_key, quantity, idempotency_key, source_object_id, occurred_at, provider_cost_cents, billing_period_id`。每日生成 rollup，但账单争议以事件账本为准。

Paddle 是订阅、交易、退款/调整和 SaaS 税务/收据事实源。SignFlow 使用原始 body 验证 `Paddle-Signature`，以 provider event ID 幂等生成本地 entitlement 投影，并每日对账。Paddle 计费成本不应写死在价格公式；单位经济从实际 transaction/adjustment 记录归集 payment COGS，任一套餐满额毛利仍必须 `>=60%`。

扣减顺序：订阅额度 → 同类 add-on → 阻止新动作并提示购买。禁止产生负额度后静默继续调用高成本模型。

## 6. 上线验证

前 3–5 家试点使用 shadow billing：UI 显示额度但不自动收费，后台记录真实 usage/COGS。累计至少 500 个成功图片操作和 30 个 Proposal 后，按 accepted-image 成本、p50/p90 利用率、支持工时和成交价值复核正式 GA 定价。
