# Vuely Video Library：19/19 证据矩阵

**核验日期：** 2026-08-28  
**目的：** 区分直接观察、实现推断与我们的设计，避免把猜测写成 Vuely 事实。

## 核验口径

- 有 transcript/captions 的视频逐句读取，并和关键帧交叉验证。
- 没有字幕的 Mobile App 视频，Loom 明确显示转录失败；已检查其 20/20 媒体分段画面，而不是只看封面。
- 19/19 视频均已达到“完整提取产品信息”的核验标准。
- 登录态补充检查了 Video Library、Pricing Settings 和 Proposal Templates 当前 UI。
- `OBSERVED` = 直接看到；`INFERRED` = 根据交互反推；`OUR DESIGN` = 我们建议的可复制实现。

## 覆盖总表

| # | 视频 | 主要证据 | 核心结论 | 状态 |
|---:|---|---|---|---|
| 1 | How to Navigate Vuely | 完整字幕/画面 | Dashboard、导航、Quick Actions、反馈入口 | 完成 |
| 2 | How to Install Mobile App | 1:58、20/20 分段画面 | 响应式 Web/PWA、Add to Home Screen | 完成 |
| 3 | Navigating Projects | 完整字幕/画面 | 项目列表和工作区 | 完成 |
| 4 | Starting First Project | 4:25 完整 transcript/画面 | 字段、卫星图、Sign pins、联系人、Surveyor | 完成 |
| 5 | Artwork Library | 完整字幕/画面 | 原图、矢量化、标签、项目、尺寸 | 完成 |
| 6 | Site Survey | 完整字幕/画面 | 手机勘测、Square-up、核心/额外尺寸 | 完成 |
| 7 | Cleanup | 完整 VTT + 关键帧 | 自动/文本/多轮清理、取消 | 完成 |
| 8 | Full Walkthrough | 完整字幕/画面 | Project→Survey→Mockup→Price→Proposal | 完成 |
| 9 | Change Measurements | 完整 VTT + 关键帧 | 宽高面积联动和覆盖 | 完成 |
| 10 | Channel Letter | 完整 VTT + 关键帧 | 材料、照明、安装、日夜、尺寸、定价 | 完成 |
| 11 | Text + Raceway | 完整 VTT + 关键帧 | 多行文字、Logo 混排、独立 raceway | 完成 |
| 12 | Cabinet | 完整 VTT + 关键帧 | cabinet/artwork 双层、body/trim、night refine | 完成 |
| 13 | Dimensional | 完整 VTT + 关键帧 | material、painted、mounting、color override | 完成 |
| 14 | Vinyl | 完整 VTT + 关键帧 | artwork/text、vinyl type、W/H/sqft | 完成 |
| 15 | Channel Shape | 完整 VTT + 关键帧 | contour lightbox、lighting、mounting、materials | 完成 |
| 16 | Edit Mockup | 完整 VTT + 关键帧 | Edit 改结构、Refine 改视觉、版本保留 | 完成 |
| 17 | Pricing | 完整字幕/画面 + 登录态 UI | Calculate、range、detail、override、组织价表 | 完成 |
| 18 | Quick Proposal | 完整字幕/画面 + 登录态 UI | Quick/Custom、地图、图纸、价格、PDF | 完成 |
| 19 | Feedback | 完整 VTT + 关键帧 | ticket 字段、附件、通知 | 完成 |

## 逐视频提取

### 1. How to Navigate Vuely

**OBSERVED**

- Dashboard KPI：Total Projects、Mockups Generated、Revenue Generated、Win Rate。
- Quick Actions：New Project、Start Survey、Generate Mockup。
- 还有 Recent Projects、Pipeline、Recent Activity、Needs Attention。
- 主对象围绕 Projects、Artwork Library、Proposal Templates、Settings；Feedback 全局常驻。

**可复制：** Dashboard 由事件聚合，不保存重复真值；Needs Attention 必须带机器可读原因码和下一动作。

### 2. How to Install Vuely's Mobile App

**OBSERVED**

- 手机浏览器直接访问 `vuely.app`，无 App Store/Play Store。
- 登录支持 Google/email；演示 Pro 组织和 Free Preview 两种状态。
- Safari/Chrome 菜单选择 `Add to Home Screen`。
- 移动导航为 Home、Projects、Settings；Home 有 New Project、Start Survey、Generate Mockup。

**INFERRED：** 这是响应式 Web/PWA 安装路径。视频没有证明离线、push 或原生插件。

**OUR DESIGN：** Next.js PWA + manifest + safe-area + camera capture + 弱网草稿/断点上传；现场 Survey 可用性比“是否原生”更重要。

### 3. Navigating Projects

**OBSERVED**

- Project 是客户、地址、survey、signs、mockups、pricing、proposals 的聚合容器。
- 项目可从列表重新打开并继续不同阶段，不是一次性向导。

**可复制：** 列表至少显示 client/project、address、owner、stage、updated time、attention reason；阶段变化追加 `ProjectStageEvent`。

### 4. Setting Up Your First Project

完整 transcript 覆盖 0:01–4:17。

**OBSERVED：字段与地图**

- Project/Client name。
- Project address：可直接输入，也可按地点/商户名搜索；选中后加载卫星图。
- 在卫星图上任意放多个 sign pins；创建时配置或以后回来补。
- 每个 Sign 可改 name、color、pin shape、border、pin label；示例将 `S3` 改为 `Monument 1`。
- Add Map 可上传另一张室内/平面图，再把已有 Signs 放到新地图。
- Primary contact：name/email/phone；可 Add Contact。
- Add Surveyor 从组织成员选择并通知现场任务；另有 Project Notes。

**可复制模型**

```text
Project { client_name, project_name, address_id, notes }
ProjectMap { type: SATELLITE|UPLOADED, asset_id, bounds }
Sign { name, label, color, pin_shape, pin_border, sort_order }
SignPlacement { sign_id, project_map_id, x_normalized, y_normalized }
ProjectContact { name, email, phone, role, is_primary }
SurveyAssignment { assignee_membership_id, instructions, notified_at }
```

地图坐标保存 0–1 normalized，而不是屏幕像素。

### 5. Artwork Library

**OBSERVED**

- 支持 PNG/JPEG/vector；可去背景、name、tags、project association。
- 自动 vectorize；保留 original + vector/SVG；可下载、复用。
- 可预设物理尺寸。
- 更新功能含 SVG parts editor：移动、缩放、旋转、改色、复制、删除、分配 fabrication type。

**可复制：** 原图、去背景图、SVG、parts tree 各自版本/hash；自动向量化必须 preview/accept。

### 6. Site Survey

**OBSERVED**

- 手机完成 general photos、sign-specific evidence 和检查表进度/评分。
- 拍照/上传、照片增强。
- Square-up 包括四角透视、旋转、horizontal/vertical pitch、网格。
- 一个 core measurement + 可选额外尺寸箭头；Imperial/Metric。
- 可通过安全 surveyor link 完成，不必给内部项目权限。

**可复制：** measurement 保存 PhotoVersion、两端点、真实值、unit、是否 core；缺 core measurement 时只能 `VISUAL_ONLY`。

### 7. Cleanup

**OBSERVED**

- 默认 Cleanup 自动寻找现有 wording/signage。
- 可输入自由文本；结果不完整时连续多轮指定残留。
- 执行中可 cancel。

**未知：** 视频未证明是否有手工 mask、具体模型或 prompt。

**OUR DESIGN：** 粗 mask + 分割贴边 + inpainting，另存 keep-mask 和差异热图，避免砖缝/窗框漂移。

### 8. Full Walkthrough

**OBSERVED**

- Project/photo → cleanup → artwork/text → sign type/spec → placement/measurements → day/night/dimensions → Calculate → Proposal。
- 每个 Project 有多个 Signs；每个 Sign 可有多个 concepts/iterations。
- 可从结果回到 Edit、Refine、Pricing、Proposal。

**关键推断：** 核心业务单元是 `SignConceptVersion`，不是最后一张 JPG。

### 9. Change Measurements

**OBSERVED**

- 实时显示 Height、Width、Total Square Footage。
- 点击 width/height 可覆盖并保存；受锁定比例影响联动。
- Artwork Library 可预设物理尺寸。

**可复制：** 保存 `locked_dimension`、aspect ratio、physical W/H；改变尺寸创建新 SignSpecVersion，已发布 Quote 不自动改价。

### 10. Channel Letter

**OBSERVED**

- artwork vectorize、crop white space、placement、W/H/sqft。
- lighting、mounting、materials、face/LED colors，示例含 halo 类效果。
- 生成 day/night/dimensions，再进入 pricing/proposal。

```text
SignSpec: letter_count, W/H, return_depth, face/return/trim,
illumination, led_color, mounting, raceway, standoff,
artwork_version_id, placement_id
```

### 11. Text + Raceway

**OBSERVED**

- 不上传 artwork 也可新增多行文字；每行可独立配置，甚至不同 sign type。
- Logo artwork 可与文字混排。
- Raceway 是独立可缩放/定位元素，可调宽、厚、颜色。

**可复制：** 使用 scene graph：`TextElement[] + ArtworkElement[] + RacewayElement[]`；文字发布前转 path。

### 12. Cabinet

**OBSERVED**

- Cabinet body 与 face artwork 是独立元素，分别缩放/定位。
- body/trim color、day/night。
- Refine 可把偏黄/过亮夜景改成较干净白光。

**可复制：** 保存 outer body、face inset、retainer/trim、artwork transform，不能扁平化成一个图片字段。

### 13. Dimensional Letters

**OBSERVED：** material、painted/not、mounting；未开启覆盖时沿用 artwork 原色；同样输出尺寸、前后对比并入 Proposal。

**可复制：** `painted`、`color_override`、artwork original color 分开存。

### 14. Vinyl

**OBSERVED：** 来源为 artwork 或 text；选择 vinyl type、placement、W/H/sqft；无照明参数。

**可复制：** 用类型 schema 决定字段，避免所有 sign type 共用一张巨型表单。

### 15. Channel Shape

**OBSERVED：** contour/shaped lightbox；artwork、lighting、mounting、materials。

**可复制：** 几何来自 artwork outer contour/offset path；报价维度按 sqft，不复用 channel letter 的 vertical-inch 规则。

### 16. Edit Mockup

**OBSERVED**

- Edit 改尺寸、位置、颜色、类型并 regenerate。
- Refine 选择 Day/Night 后，用 quick adjustments/自由文本调亮度、阴影、3D、光色/强度、halo/front-lit。
- 每次迭代保留供客户比较。

**可复制：** Edit 创建 deterministic spec/placement version；Refine 创建 render branch，禁止改变尺寸/logo path；版本用 `parent_version_id + change_set + input_hash`。

### 17. Pricing

**OBSERVED**

- 从 mockup 点击 Calculate；使用 Organization Pricing Settings。
- 显示 price range、show/hide line detail、override total。
- 登录态已逐项检查 General、Labor、Mounting、10 个 sign-type tabs 和 Custom Materials。

全部数字见 [Pricing Settings Reference](./vuely-pricing-settings-reference.md)。

### 18. Quick Proposal

**OBSERVED**

- Vuely Quick Builder 或 Custom Template。
- 选择 mockup concepts/iterations/signs；branding、company、prepared-for、client logo/文字、notes/terms、brand colors。
- 可选 aerial map 与 sign placement。
- day/night、measurement diagram、cross-section、per-element dimensions、sign elements/options。
- Pricing include/exclude/override；portrait/landscape PDF；同项目多个 Proposal。
- 登录态模板有 Brand Templates、Client Pages；页面支持 background、orientation、semantic fields。
- Add Field 精确类型：Company Logo、Client Logo、Company Name、Client Name、Project Address、Date、Page Title、Page Number、Page Count、Sign Label。
- Client Pages 按 client 分组、按 brand template 过滤，可搜索 page/tags/sign type。

页级布局与 token 见 [Proposal PDF Page Spec](../templates/proposal-pdf-page-spec.md)。

### 19. Feedback Ticket

**OBSERVED：** Type（Bug/Feature/Improvement）、Priority、Subject、Description、attachment、`Email me when this ships`、Cancel、Submit。

**可复制：** 自动附 route、app version、org/project、最近 workflow/render job、浏览器；提交前允许用户移除敏感信息。

## 跨视频反推的对象关系

```mermaid
flowchart LR
  P["Project"] --> M["ProjectMap"]
  P --> S["Sign"]
  P --> C["Contacts / Surveyor"]
  S --> SV["Survey Evidence"]
  S --> CV["SignConceptVersion"]
  CV --> A["Artwork/Text Scene Graph"]
  CV --> SS["SignSpecVersion"]
  CV --> PL["Placement + Scale"]
  CV --> R["Day/Night/Dimension Assets"]
  CV --> Q["QuoteVersion"]
  Q --> PV["ProposalVersion"]
```

## 不能冒充已知的内部实现

- Vuely 的模型、prompt、mask 算法、队列和供应商。
- Cleanup 未演示的手工 mask。
- 新版 Refine Studio 内部 composition lock。
- Pricing 的运算顺序、rounding、tax、markup 应用层级；UI 默认值已知，不代表源码公式已知。
- Custom Template 上传限制/占位符解析。
- Client Pages 是否包含完整批准/e-sign；当前只证明页面库和筛选。

这些缺口应通过我们自己的显式合同实现，而不是伪造“Vuely 原样算法”。
