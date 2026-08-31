# Proposal PDF：页级对标模板与渲染合同

**目标：** 给设计和工程一份能直接实现的 PDF 规格。Vuely 直接观察到的能力用 `OBSERVED`；页级栅格、token、溢出规则和示例是 `OUR DESIGN`，不冒充 Vuely 原文件。

## 1. Vuely 已观察模板能力

### Quick Builder

- 选择 Project 内的 Signs、mockup concepts 和 iterations。
- Branding/company/prepared-for。
- Client logo 或文字标题。
- Notes、terms、brand colors。
- 可选 aerial project map 和 sign placements。
- 可包含 day/night、measurement diagram、cross-section、per-element dimensions、sign elements/options。
- Pricing 可 include、exclude、override。
- Portrait/landscape PDF；同项目可保留多个 Proposal。

### Brand Template Editor

- Library 有 `Brand Templates` 与 `Client Pages`。
- 模板按 page 编辑；默认模板含 Cover、Detail。
- 每页支持 background、orientation、fields、zoom/highlight。
- 默认 Cover 有 Company Logo，Detail 无 field。
- Add Field 的精确类型：
  - Company Logo
  - Client Logo
  - Company Name
  - Client Name
  - Project Address
  - Date
  - Page Title
  - Page Number
  - Page Count
  - Sign Label
- Client Pages 按 client 分组，是可复用单页 detail templates；可搜索 pages/tags/sign type，并按 brand template 过滤。

### 证据边界

当前账号没有现成 Client Page，也没有取得 Vuely 实际导出的 PDF 原文件。因此下面给的是基于观察能力可直接复制的模板，而不是 Vuely 像素级盗版。

## 2. 输出尺寸与栅格

### Portrait

- US Letter 8.5 × 11 in；PDF point 612 × 792。
- Bleed 0；safe margin 36 pt（0.5 in）。
- Content area 540 × 720 pt。
- 12-column grid；gutter 12 pt；baseline 6 pt。

### Landscape

- US Letter 11 × 8.5 in；792 × 612 pt。
- safe margin 36 pt；content 720 × 540 pt。
- 12-column grid；gutter 12 pt。

### Shared typography

```text
Display: 30/34 pt, 700
H1: 22/26 pt, 700
H2: 15/20 pt, 700
Body: 10/15 pt, 400
Caption: 8/11 pt, 400
Price total: 24/28 pt, 700
```

- 字体嵌入 PDF；fallback 固定，不能依赖运行机器。
- 主色来自 `organization.brand.primary_color`；正文最低对比 4.5:1。
- 图片使用 `object-fit: contain`，禁止裁掉标牌；原始场景图可 cover，但必须存 crop metadata。

## 3. 标准 10 页模板

### P01 Cover

```text
┌──────────────────────────────────────────────┐
│ Company Logo                     Proposal #  │
│                                              │
│            PROJECT / CLIENT NAME             │
│            Project Address                   │
│                                              │
│            Hero day mockup                   │
│                                              │
│ Prepared for       Prepared by      Date     │
└──────────────────────────────────────────────┘
```

Tokens：`company.logo`、`proposal.number`、`client.logo|client.name`、`project.name`、`project.address`、`hero.day_asset`、`prepared_for`、`prepared_by`、`issued_at`。

规则：Client logo 缺失时显示 Client Name；Hero 不得使用未 `ACCEPTED` 的 render；Cover 不显示价格。

### P02 Project Overview / Existing Conditions

- 左 7 栏：before photo。
- 右 5 栏：Project summary、site notes、scope objective。
- 底部：地址/卫星图，可叠加 Sign pins。

Tokens：`survey.primary_photo`、`project.summary`、`survey.site_notes`、`project.map_asset`、`signs[].map_pin`。

### P03 Sign Location Plan

- 70% 页面为 aerial/uploaded map。
- Pins 用 `Sign.label`，颜色/形状与项目创建页一致。
- 右侧 legend：Sign label、name、type、status。
- 地图必须显示 north/scale attribution（如果供应商要求）。

### P04 Proposed Concept — Day

- Header：Sign label + concept name + version。
- 主图占内容区 70–75%。
- 下方规格摘要：Type、Overall W×H、Area、Illumination、Mounting。
- 右下角显示 `FIELD_CALIBRATED`、`VISUAL_ONLY` 或 `ESTIMATED` badge。

### P05 Proposed Concept — Night

- 只在 illuminated sign 时生成。
- 主图与 P04 使用相同 crop/placement。
- 下方列：illumination type、LED color、face/halo setting。
- 如果无 night asset，整页省略而不是留空。

### P06 Dimensions & Placement

- 左侧 8 栏：dimension drawing。
- 右侧 4 栏：overall W/H、install elevation、core reference measurement、calibration confidence。
- 可选 per-element table：label、W、H、qty。
- 图纸由 SignSpec/Measurement 生成，不从 mockup OCR。

### P07 Construction Detail

- 左侧：cross-section SVG。
- 右侧：face、return、trim、depth、mounting、raceway/standoff、electrical、finish/color codes。
- 底部 disclaimer：conceptual vs permit/fabrication drawing。

### P08 Options Comparison

- 2–3 列 Good/Better/Best 或 Concept A/B/C。
- 每列固定：thumbnail、3–5 差异点、price/range、recommended badge。
- 选择 option 只生成 ProposalEvent；不修改发布的 QuoteVersion。

### P09 Investment

- 标题区显示 quote type：Budgetary / Firm。
- 可配置 `TOTAL_ONLY`、`VISIBLE_LINES`、`GOOD_BETTER_BEST`、`HIDDEN`。
- visible line table：description、qty/unit（可选）、amount。
- 合计：subtotal、discount、tax、total、deposit due、balance。
- Budgetary 显示 range 和 confidence reason。
- Internal cost、markup、gross margin 永不进入 client render context。

### P10 Scope, Schedule, Terms & Bilateral Signatures

- Included scope。
- Exclusions/allowances。
- Milestone schedule：approval、permit、fabrication、install。
- Payment milestones、change order、hidden conditions、warranty、artwork ownership。
- Web 签署使用独立交互页；草稿 PDF 显示 Seller/Client 两个签名/日期占位，执行 PDF 显示两方已签快照、UTC 时间与 ceremony manifest hash。

长条款超过本页时自动追加 Terms Continued，不缩小到低于 8 pt。

## 4. 多 Sign / 多 Concept 分页规则

- P02/P03 项目级页面只出现一次。
- 每个 selected sign 生成 P04–P07 page group。
- 非 illuminated sign 跳过 Night。
- Options page 仅在同一 sign 选中 ≥2 concepts 时出现。
- Investment 可项目级汇总，也可按 sign 分组；由 `pricing.presentation.group_by_sign` 决定。
- Page Number/Page Count 在渲染所有条件页后第二遍填入。

## 5. Template schema

```ts
type ProposalTemplate = {
  id: string;
  organizationId: string;
  name: string;
  version: number;
  defaultOrientation: 'PORTRAIT' | 'LANDSCAPE';
  theme: {
    primaryColor: string;
    secondaryColor: string;
    textColor: string;
    fontFamily: string;
  };
  pages: ProposalPageTemplate[];
};

type ProposalPageTemplate = {
  id: string;
  kind: 'COVER'|'OVERVIEW'|'MAP'|'DAY'|'NIGHT'|'DIMENSIONS'|
        'CONSTRUCTION'|'OPTIONS'|'PRICING'|'TERMS'|'CLIENT_PAGE';
  orientation?: 'PORTRAIT'|'LANDSCAPE';
  backgroundAssetId?: string;
  condition?: string;
  repeat?: 'ONCE'|'PER_SIGN'|'PER_CONCEPT';
  fields: TemplateField[];
};

type TemplateField = {
  id: string;
  type: 'COMPANY_LOGO'|'CLIENT_LOGO'|'COMPANY_NAME'|'CLIENT_NAME'|
        'PROJECT_ADDRESS'|'DATE'|'PAGE_TITLE'|'PAGE_NUMBER'|
        'PAGE_COUNT'|'SIGN_LABEL'|'TEXT'|'IMAGE'|'TABLE';
  token: string;
  rect: { x: number; y: number; w: number; h: number }; // 0..1
  style: Record<string, string|number>;
  overflow: 'WRAP'|'CLAMP'|'CONTINUE_PAGE'|'ERROR';
};
```

Vuely 直接观察的字段类型是上面前 10 项；`TEXT/IMAGE/TABLE` 是我们的受控扩展。

## 6. Render context

```text
organization.name/logo/address/phone/email/website/brand
client.name/logo/primary_contact
project.name/address/summary/maps[]
proposal.number/version/issued_at/valid_until/orientation
signs[].label/name/type/map_placements[]
concepts[].version/day/night/before/dimensions/cross_section/specs/status
quote.type/presentation/visible_lines/subtotal/discount/tax/total/deposit/range
scope.inclusions/exclusions/allowances/schedule
terms.body/hash
signature_ceremony.status/manifest_hash/executed_at
signature_parties.seller.name/email/title/signed_at/signature
signature_parties.client.name/email/title/signed_at/signature
```

Render context 必须从冻结的 `ProposalVersion` 构造，不能在打印时读取“当前最新版” Quote 或 Concept。

## 7. Builder 表单字段

### Metadata

- proposal title、number、version。
- prepared by、prepared for。
- client logo / typed client name。
- issue date、valid through、locale、portrait/landscape。

### Asset selection

- Signs、多选 concepts、每个 concept 的 iteration。
- before/day/night/dimensions/cross-section toggles。
- aerial/uploaded map 和 map placements。
- client pages、多选并排序。

### Content

- executive summary、notes、terms。
- sections 显示/隐藏、排序。
- colors、template/background。

### Pricing

- quote version。
- include/exclude pricing。
- presentation mode。
- visible line items。
- total override + required reason。

### Publish gate

- 所有 selected assets 已 `ACCEPTED`。
- QuoteVersion 已冻结；Firm quote 需 field calibration 或 estimator exception。
- 无缺失 token、图片加载错误和 overflow error。
- 生成 HTML preview → PDF → render screenshot visual check → publish。

## 8. HTML/PDF 技术方案

- React Server Component 生成受控 HTML；CSS `@page` 固定 Letter portrait/landscape。
- Playwright/Chromium `printBackground: true` 输出 PDF。
- 图片在打印前转为同域签名 URL或 data URL，等待 `document.fonts.ready` 与所有 image decode。
- PDF/A 不作为 MVP gate；但必须嵌入字体、保存 SHA-256、page count、render engine version。
- 发布对象不可变：`proposal_version_id + html_hash + pdf_hash + quote_version_id + concept_version_ids`。
- 对 Cover、Day、Dimensions、Pricing 做 visual golden tests；价格表做 text extraction test，防止金额被裁切。

## 9. Client Page 与 PDF 的职责

- PDF：不可变快照、下载/打印、合同证据。
- Client Page：opened、section viewed、option selected、commented、seller-signed、client-signed、executed/declined。
- 修改任何价格、条款或 concept 都创建新 ProposalVersion，旧链接显示 superseded，不静默更新。
- Signature Ceremony 分别保存 Seller/Client 的 name/email/title/role、IP/UA hash、consent version、terms/price/content hash 与 signed_at；双签后才生成 executed PDF。
