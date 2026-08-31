# Quote & Proposal 可复制规格

本文中的字段均为 **我们的 MVP 设计**；仅在明确标注时才代表 Vuely 已观察字段。Vuely 登录态的全部默认参数已逐项抄录到 [Pricing Settings Reference](../research/vuely-pricing-settings-reference.md)；未公开的公式顺序按 [Industry Gap Resolution §7](../research/gap-resolution-industry-design.md#7-pricing-engine-与不确定性) 的显式 policy 处理。

## 1. Pricing Book

### 1.1 General

已在 Vuely 观察到：currency、material markup multiplier、travel rate per mile、minimum job charge、rush order multiplier；并已核验 Labor、Mounting 和全部 10 个 sign-type tabs 的默认值。

建议字段：

| 字段 | 类型 | 示例 | 规则 |
|---|---|---:|---|
| currency | ISO 4217 | USD | 组织级 |
| rounding_mode | enum | NEAREST_DOLLAR | NONE/1/5/10/100 |
| default_material_markup | decimal | 1.75 | ≥1 |
| shop_overhead_pct | decimal | 0.12 | 成本百分比 |
| travel_rate_per_mile | money | 2.00 | 可按 location override |
| minimum_job_charge | money | 500 | 税前 |
| rush_multiplier | decimal | 1.50 | 指定日期触发或人工选择 |
| default_contingency_pct | decimal | 0.05 | budget quote 使用 |
| budget_range_low_pct | decimal | -0.10 | 仅 range |
| budget_range_high_pct | decimal | 0.15 | 仅 range |
| tax_mode | enum | EXCLUSIVE | EXEMPT/INCLUSIVE/EXCLUSIVE |
| default_deposit_pct | decimal | 0.50 | Proposal |
| quote_valid_days | integer | 30 | 发布日开始 |

### 1.2 Labor Rates

字段：code、name、cost/hour、sell/hour、minimum hours、overtime multiplier、customer-visible default。首批 code：DESIGN、SURVEY、FABRICATION、VINYL、ELECTRICAL_SHOP、INSTALL_1PERSON、INSTALL_2PERSON、PROJECT_MANAGEMENT。

### 1.3 Equipment / Travel / External

- Equipment：bucket truck hourly/daily、crane、lift、scaffold、delivery truck。
- Travel：round-trip miles、crew count、travel hours、parking/toll。
- External：permit fee、engineering、electrical subcontract、traffic control、shipping。

### 1.4 Channel Letter Rule

输入：letter count、total linear inches、average height、total face area、return depth、face material、return/trim material、illumination、LED module estimate、power supply count、raceway length、mounting、install height、crew/hours/equipment。

首版公式采用 price component，不用黑箱回归：

1. Face material = face area × waste factor × unit cost。
2. Return/trim = perimeter × depth/material rule × unit cost。
3. LED = estimated modules × module cost + power supplies。
4. Fabrication labor = setup hours + per-letter/per-foot hours。
5. Raceway = linear feet × material/fabrication rate。
6. Install = crew rate × hours + equipment + travel。
7. Direct cost 汇总后应用 markup/overhead/contingency/rush/minimum。

所有公式参数保存 `pricing_rule_version_id`。组织可改默认值，但历史 QuoteVersion 只读。

### 1.5 Pricing Policy（解决 Vuely 未公开的运算顺序）

```text
markup_scope: MATERIAL_ONLY | DIRECT_COST | PER_COMPONENT
minimum_charge_stage: BEFORE_RUSH | AFTER_RUSH | BEFORE_TAX | AFTER_TAX
rush_stage: PRE_MARKUP | POST_MARKUP
tax_stage: PRE_DISCOUNT | POST_DISCOUNT
rounding_scope: LINE | SUBTOTAL | TOTAL
rounding_increment: 0.01 | 1 | 5 | 10 | 100
advanced_component_mode: ADD | REPLACE_BASE | FALLBACK
```

每次计算必须输出 `CalculationTrace`：原始 inputs、命中的 rules、每一步未舍入/舍入值、policy version、override。没有这个 trace 的报价不能发布。

## 2. Quote Form

### 2.1 Header

- Quote number、project/client/address、estimator、status。
- `BUDGETARY` 或 `FIRM`；confidence 0–100 与原因。
- issue date、valid through、currency、tax jurisdiction。

### 2.2 Scope

- Sign concept/version。
- Quantity、sign type、width、height、area、install height。
- Fabrication options：face、return、trim、illumination、mounting、raceway、paint/film color、power。
- Included：design、survey、permit、engineering、fabrication、delivery、install、electrical、removal/disposal。
- Excluded/allowance：unknown wall condition、after-hours、traffic control、landlord review 等。

### 2.3 Quote Line

```text
id, category, code, description, quantity, unit,
unit_cost, extended_cost, markup_type, markup_value,
sell_amount, taxable, customer_visible,
source_rule_id, source_inputs, confidence, override_reason
```

Category：MATERIAL、LABOR、EQUIPMENT、TRAVEL、PERMIT、ENGINEERING、SUBCONTRACT、SHIPPING、DISCOUNT、TAX、CONTINGENCY。

### 2.4 Totals

- internal direct cost、gross profit、gross margin。
- customer subtotal、discount、tax、total。
- deposit due、balance schedule。
- Budget range low/high（如果是 BUDGETARY）。

### 2.5 Guardrails

- 未完成 reference measurement：只能 BUDGETARY。
- 未完成 electrical/access/wall condition：可 firm，但必须有 allowance/exception，且 estimator 确认。
- override total 必填 reason；显示 override 前后数值。
- client 不看 internal unit cost、markup、gross margin。

### 2.6 Quote Editor 布局

Desktop（≥1280px）采用三栏：

```text
┌──────────────────────────────────────────────────────────────────┐
│ Quote # / Status / Budgetary-Firm / Issue / Valid / Save / Publish│
├───────────────┬─────────────────────────────────┬────────────────┤
│ Signs         │ Scope + Calculation Lines       │ Summary        │
│ S1 Front      │ [Inputs] [Materials] [Labor]    │ Confidence     │
│ S2 Monument   │ [Install] [External] [Adjust]   │ Assumptions    │
│               │                                 │ Direct Cost    │
│ + Add sign    │ line table                      │ Margin         │
│               │                                 │ Client Total   │
│               │                                 │ Range/Deposit  │
│               │                                 │ Recalculate    │
└───────────────┴─────────────────────────────────┴────────────────┘
```

- 左栏选择 Sign；中栏编辑当前 sign 的 structured inputs 和 lines；右栏始终显示计算 trace 摘要。
- `Recalculate` 创建 QuoteDraft calculation revision；`Publish` 冻结 QuoteVersion。
- 任何输入变化后显示 `STALE`，但不静默改 total；用户必须显式 Recalculate。
- Mobile 只允许查看摘要/assumptions 和轻量 override，不在现场展示复杂 20 列表格。

### 2.7 字段类型与验证

| 字段 | UI | 验证 |
|---|---|---|
| sign/concept version | locked picker | 必须 ACCEPTED 或 estimator exception |
| quantity | integer stepper | ≥1 |
| width/height/install height | decimal + unit | >0；保存 canonical inch |
| area | derived | read-only，来自 W×H/shape geometry |
| material/mounting/illumination | schema select | 由 sign type 决定 |
| crew size | integer | 1–20 |
| hours | decimal | ≥0；允许 0.25 step |
| miles | decimal | ≥0；round-trip 明示 |
| unit cost/sell | money | integer cents，不能 binary float |
| markup/multiplier | decimal | 显示 1.75x 与 75% 双语义 |
| taxable/customer visible | switch | 默认来自 rule，可 override |
| allowance | money + text | text 必填 |
| override total | money | reason + actor + permission 必填 |
| confidence | derived + reason | 人工可降级，不能无理由升级 |

### 2.8 Calculation API

```ts
type CalculateQuoteRequest = {
  quoteDraftId: string;
  expectedRevision: number;
  pricingBookVersionId: string;
  pricingPolicyVersionId: string;
  signInputs: Array<{
    signId: string;
    conceptVersionId: string;
    specVersionId: string;
    quantity: number;
    structuredInputs: Record<string, unknown>;
  }>;
  adjustments: Array<Record<string, unknown>>;
  idempotencyKey: string;
};

type CalculateQuoteResult = {
  calculationRevision: number;
  lines: QuoteLine[];
  totals: QuoteTotals;
  trace: CalculationTrace;
  estimateClass: 'ROM'|'BUDGETARY'|'FIRM';
  confidence: { score: number; reasons: string[] };
  warnings: string[];
};
```

服务端验证 `expectedRevision`，防止两位 estimator 同时编辑造成 last-write-wins。

## 3. Proposal Builder Form

### 3.1 Metadata

- Proposal title、proposal number、version、prepared by、prepared for。
- client logo 或 typed client name。
- issue date、valid through、locale、portrait/landscape。

### 3.2 Selected Assets

- Concepts：每个必须锁定 concept version。
- Quote：锁定 quote version。
- Before/after、day/night、dimension drawing、cross-section。
- Aerial/site map 和 placement pins。

### 3.3 Section Toggles

- Executive Summary。
- Existing Conditions。
- Proposed Concept。
- Night View。
- Dimensions & Placement。
- Construction Details。
- Options Comparison。
- Pricing。
- Schedule。
- Scope/Exclusions。
- Terms/Acceptance。

每个 section 支持排序、隐藏、短说明，但不允许随意 HTML/JS。

### 3.4 Pricing Presentation

- `TOTAL_ONLY`、`VISIBLE_LINES`、`GOOD_BETTER_BEST`、`HIDDEN`。
- 是否显示 range、tax、deposit、validity。
- 客户可选择 option 时，选择会创建 proposal event，不会直接修改已发布 QuoteVersion。

### 3.5 Terms

- Deposit/payment milestones。
- Change order rule。
- Permit/engineering responsibility。
- Hidden conditions and access。
- Color/rendering disclaimer。
- Schedule dependency。
- Warranty。
- Cancellation/ownership of artwork。
- E-sign acceptance language。

法律条款必须由客户自己的法律顾问审阅；系统提供模板但不宣称法律建议。

## 4. PDF/Page Layout Tokens

- `organization.logo_url`
- `organization.name/address/phone/email/website`
- `brand.primary_color`
- `client.name/logo_url/contact`
- `project.name/address/map`
- `proposal.number/version/issued_at/valid_until`
- `concepts[].day/night/before/dimensions/cross_section/specs`
- `quote.presentation/visible_lines/subtotal/tax/total/deposit/range`
- `scope.inclusions/exclusions/schedule`
- `terms.body/hash`

不开放任意模板代码。首版支持“PDF page 作为 background + 人工放置 semantic fields”；不做任意 PDF 语义解析。受控字段、布局和导入流程见 [Proposal PDF Page Spec](./proposal-pdf-page-spec.md)。

## 5. Bilateral Signature Ceremony

```text
ceremony_id, proposal_version_id, quote_version_id, concept_version_ids,
selected_option_id, content_hash, accepted_terms_hash, price_snapshot_hash,
consent_version, status, expires_at, revoked_at, executed_at,
seller{name,email,title,intent,signed_at,ip_hash,ua_hash,signature_asset_hash},
client{name,email,title,intent,signed_at,ip_hash,ua_hash,signature_asset_hash},
executed_pdf_hash, verification_method
```

默认顺序为招牌公司授权 `SELLER` 先签、`CLIENT` 后签。两方签署后才生成只读 executed PDF 并允许 Production Handoff。任何价格、条款、规格、Concept 或 content hash 改动都创建新 ProposalVersion/SignatureCeremony 并重新双签。
