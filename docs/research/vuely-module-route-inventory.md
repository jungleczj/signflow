# Vuely 模块、路径与菜单清单

**日期：** 2026-08-28  
**说明：** `EXACT` 是登录态地址栏直接确认；`DYNAMIC` 是确认存在但 ID 不固定；`FLOW` 是产品内工作流，不保证有独立公开 URL。未创建新客户/模板/反馈，研究保持只读。

## 1. Global shell

| 菜单/入口 | 路径类型 | 主要功能 | 已核验状态 |
|---|---|---|---|
| Home / Dashboard | `https://vuely.app/` EXACT | KPI、Quick Actions、Recent Projects、Pipeline、Activity、Needs Attention | UI + Navigation video |
| Projects | app 主导航 | 项目列表、打开项目、继续状态 | Projects video + Full Walkthrough |
| Artwork Library | app 主导航 | 上传、去背景、矢量化、tags、project、尺寸、parts | Artwork video |
| Proposal Templates | `/proposal-templates` EXACT | Brand Templates、Client Pages | 登录态 UI + Proposal video |
| Video Library | `/videos` EXACT | 19 个教程 modal/Loom | 19/19 全核验 |
| Settings | `/settings?...` EXACT pattern | Organization、Preferences、Survey、Codes、Diagrams、Pricing、Billing、Account | 登录态逐 tab |
| Feedback | 全局右下角 FLOW | Bug/Feature/Improvement ticket | Feedback video + UI |

## 2. Dashboard

### KPI cards

- Total Projects。
- Mockups Generated。
- Revenue Generated。
- Win Rate。

### Quick actions

- New Project。
- Start Survey。
- Generate Mockup。

### Operational panels

- Recent Projects。
- Pipeline。
- Recent Activity。
- Needs Attention。

**实现影响：** Dashboard 需要 project/concept/proposal/close-deal 事件聚合，不是静态统计卡。

## 3. Projects

### Project list

- 打开已有项目。
- New Project。
- 按项目继续 survey/mockup/pricing/proposal。

### New Project FLOW

1. Project/Client Name。
2. Address 输入或商户/地点搜索。
3. 自动卫星图。
4. 落多个 Sign pins。
5. 每个 Sign：name、label、color、shape、border。
6. Add Map：上传其他地图并放置已有 Signs。
7. Primary Contact：name/email/phone；Add Contact。
8. Add Surveyor：组织成员 + 通知/任务说明。
9. Project Notes。
10. Create；以后可回改。

### Project workspace FLOW

| 区域 | 功能 |
|---|---|
| Details | 客户、地址、联系人、地图、Signs、Notes |
| Sign Codes | 地址/类型相关 code question/report |
| Survey | general/sign-specific evidence、照片、measurement、Square-up |
| Concepts / Mockups | cleanup、artwork/text、sign spec、placement、generate、iterations |
| Pricing | Calculate、range/detail/override |
| Proposal | Quick Builder/Custom、选 assets、map、drawings、price、PDF |
| Deal state | Close Deal / outcome，驱动 revenue/win rate |

**结果页操作：** Download、Close Deal、Share、Edit Proposal、Edit、Refine、New Mockup；继续显示 Sign Specifications。

## 4. Artwork Library

### Add/import

- PNG/JPEG/vector。
- Optional background removal。
- Name、tags、project association。

### Asset detail

- Original + vector/SVG。
- Download、reuse。
- Physical size preset。
- SVG part tree：move/scale/rotate/recolor/copy/delete/fabrication type（更新功能）。

**实现影响：** Artwork 是版本化资产库，不是 Project 的单次 upload。

## 5. Survey

### Mobile form

- Checklist progress/score。
- General photos。
- Sign-specific evidence。
- Camera/upload、enhancement。
- Core measurement + optional measurements。
- Imperial/Metric。

### Square-up editor

- 四角 perspective correction。
- rotate。
- horizontal/vertical pitch。
- grid。

### Assignment

- 内部 organization member 作为 Surveyor。
- 安全外链限制到指定 survey。

## 6. Mockup

### Common pipeline

1. 选择现场 Photo/Sign。
2. Cleanup 旧 signage。
3. 选择 Artwork 或 Text。
4. 选择 sign type。
5. 配置 type-specific spec。
6. 在 façade 放置/缩放；W/H/sqft。
7. Generate day/night/dimensions。
8. Edit 或 Refine；保留 iterations。
9. Calculate / Proposal。

### Sign-type menus seen in videos

| Type | 关键表单 |
|---|---|
| Channel Letters | artwork/vector、lighting、mounting、materials、face/LED colors、W/H/sqft |
| Text + Raceway | multi-line text、per-line type、logo、raceway W/depth/color |
| Cabinet | body + artwork transforms、body/trim colors、lighting |
| Dimensional | material、painted、mounting、color override |
| Vinyl | artwork/text、vinyl type、placement、W/H/sqft |
| Channel Shape | artwork contour、lighting、mounting、materials |

### Edit vs Refine

- Edit：size、position、color、type 等结构参数并 regenerate。
- Refine：Day/Night quick adjustments/free text；brightness、shadow、3D、light color/intensity、halo/front-lit。

## 7. Pricing Settings

路径：`/settings?tab=pricing` EXACT。

- Core：General、Labor Rates、Mounting。
- Sign Types：Channel Letters、Channel Shape、Cabinet、Monument、Applied Graphics、Dimensional、Pylon、Wayfinding & ADA、LED Reader Board/Digital、Other。
- Library：Custom Materials；Face、Return、Backing、Frame、Lighting、Finish。

所有字段/默认值见 [Pricing Settings Reference](./vuely-pricing-settings-reference.md)。

## 8. Proposal Templates

### Library `/proposal-templates` EXACT

- Brand Templates tab。
- Client Pages tab。
- Default `Template 1`。
- Client Pages：New Client、New Client Page（无 client 时 disabled）、search、tags/sign type、brand-template filter。

### Template editor `/proposal-templates/{id}` DYNAMIC

- Template name、Default、Back to Library。
- Pages panel；默认 Cover、Detail。
- Per-page background、orientation、fields、zoom/highlight。
- Add Field：Company Logo、Client Logo、Company Name、Client Name、Project Address、Date、Page Title、Page Number、Page Count、Sign Label。

### Proposal builder FLOW

- Quick Builder 或 Custom Template。
- Signs/concepts/iterations。
- Company/prepared-for/client logo or text。
- Notes/terms/colors。
- Aerial map + placements。
- Day/night/dimensions/cross-section/spec/options。
- Pricing include/exclude/override。
- Portrait/landscape PDF；一个 Project 多个 Proposals。

## 9. Settings

### Organization

- Company Name required。
- Organization Email（proposal/report 用，不等于登录 email）。
- Phone、Address、Website。
- Logo、Brand Color。
- Team Members、roles、invite email/role、pending invitations、leave organization。

### Preferences

- Light/Dark/System。
- English/Spanish。
- Newsletter。

### Site Survey Settings

- Imperial/Metric。
- 命名的 checklist templates。

### Sign Code Defaults

- 按 sign type 的默认 question sets。

### Diagrams

- 自定义 cross-section diagram。
- PNG/JPEG/WebP/SVG，最大 10MB。
- 可替换系统 diagram。

### Pricing

- 见上方完整 tabs/defaults。

### Billing / Account

- 套餐/席位/账户管理入口存在；研究未执行任何购买、取消、离开组织或账户变更。

## 10. Changelog / Release Notes 中确认的扩展能力

- SVG parts editor。
- Refine Studio / mockup iteration improvements。
- Sign code、proposal、diagram 和 survey 相关增强。

Changelog 只能证明产品声称/发布了该能力；本研究仅把与当前 UI/视频可交叉验证的部分纳入 MVP 对标。

## 11. 有意未执行的写操作

- 没有创建/删除 Project、Client Page 或 Template。
- 没有保存 Pricing 变更。
- 没有提交 Feedback。
- 没有邀请成员、离开组织、修改 Billing/Account。

这些不是“遗漏菜单”，而是为了保护用户登录账号的只读研究边界。需要真实保存/导出行为时，应在专用测试组织/沙盒数据上验证。
