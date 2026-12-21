# 美国招牌公司 Lead-to-Install OS：Vuely 对标研究与 MVP PRD

**版本：** 1.2  
**日期：** 2026-08-31  
**目标市场：** 美国、1–3 个网点、约 5–75 人的中小型招牌设计/制作/安装公司  
**工作名称：** SignFlow（占位名，不作为最终品牌决定）

## 0. 结论先行

Vuely 的核心价值不是“AI 画招牌”，而是把现场勘测、带真实尺寸的视觉效果图、定价和 Proposal 串成一条更快的售前生产线。它解决的是招牌公司从现场照片到客户能看懂并愿意批准的方案之间，跨手机照片、Adobe、表格和 PDF 的碎片化工作。

我们的定位不应是另一个 Vuely 克隆，而应是：

> **面向美国独立招牌公司的 Lead-to-Install Sales OS：先发现正在开店、装修、搬迁或换牌的商户，再把公开线索、现场证据、带尺寸效果图、报价、Proposal 和成交结果连接起来。**

差异化飞轮：

```mermaid
flowchart LR
  A["公开商业信号"] --> B["机会评分与人工确认"]
  B --> C["地址/门店/品牌资料包"]
  C --> D["带尺寸概念效果图"]
  D --> E["报价与 Proposal"]
  E --> F["客户查看/批注/双方签署"]
  F --> G["项目、勘测与生产交接"]
  G --> H["实际成本与输赢原因"]
  H --> B
  H --> E
```

产品承诺应强调“更早发现、当天出方案、更快成交”，而不是“生成漂亮图片”。

## 1. 证据边界与研究覆盖率

本文使用三个标签：

- **[已观察]**：在登录态 Vuely 页面、帮助页、更新日志或教学视频中直接看到。
- **[实现推断]**：根据交互、关键帧和输出反推的实现机制，未经 Vuely 源码验证。
- **[我们的设计]**：为美国中小型招牌公司提出的可复制 MVP 方案，不声称 Vuely 这样实现。

### 1.1 页面和模块覆盖

已覆盖：Dashboard、Projects、项目工作区、Artwork Library、Site Survey、Mockup、Pricing、Quick Proposal、Proposal Templates、Organization、Preferences、Site Survey Settings、Sign Code Defaults、Diagrams、Billing、Account、Changelog/Release Notes。路径、菜单、子流程、写操作边界见 [Module & Route Inventory](./research/vuely-module-route-inventory.md)。

### 1.2 Video Library 覆盖

Video Library 共识别到 19 个视频，现已完成 **19/19** 核验。18 个视频使用完整 transcript/captions 与关键帧交叉检查；Mobile App 的 Loom 明确显示转录失败，因此以覆盖 20/20 媒体分段的画面序列核验。逐条证据、实现影响与未知边界见 [19/19 Video Evidence Matrix](./research/vuely-video-evidence-matrix.md)。

登录态还逐项核验了 Pricing Settings 全部分类和默认值、Proposal Templates 的 Brand Templates/Client Pages、页面方向/背景/字段类型、Organization 与其他 Settings。未公开的源码级实现（模型、prompt、精确报价顺序、任意 PDF 解析、完整 client approval）不伪装成 Vuely 事实；已经用行业标准和可验收技术合同补全，见 [Industry Gap Resolution](./research/gap-resolution-industry-design.md)。

|   # | Video                     | Loom ID                            | 核验状态                        |
| --: | ------------------------- | ---------------------------------- | ------------------------------- |
|   1 | How to Navigate Vuely     | `11be260be8354368aef2fbb4588b73f9` | 深度完成                        |
|   2 | How to Install Mobile App | `f3c630bf13224448825c1e7c817e8a7e` | 完成；无字幕，20/20 分段画面    |
|   3 | Navigating Projects       | `954dd62d4d0641e4abdd2acdf0e04d99` | 深度完成                        |
|   4 | Starting First Project    | `76adf575f9b14d29a5892f119688b5ff` | 完成；4:25 完整 transcript/画面 |
|   5 | Artwork Library           | `c4f1702a798f449d929b4594966a5fa3` | 深度完成                        |
|   6 | Site Survey               | `426e3032df24436da3b0200175651c36` | 深度完成                        |
|   7 | Cleanup                   | `56e7f08a2e5a41888b63f99d19442e41` | 深度完成                        |
|   8 | Full Walkthrough          | `c50f5d6c768c424c9208a361ba043ccf` | 深度完成                        |
|   9 | Change Measurements       | `44aaab2eb5da43c1bf8a1c15e3f8bc17` | 深度完成                        |
|  10 | Channel Letter            | `aa3482bbab6e42ff8ab37c37177c1e8f` | 深度完成                        |
|  11 | Text + Raceway            | `80b33604d31d4c8db73af9fa889708f0` | 深度完成                        |
|  12 | Cabinet                   | `2fe41fb853784fd7935604f79ca1f434` | 深度完成                        |
|  13 | Dimensional               | `aceffb3823024ba3af9f9623ae8b887f` | 深度完成                        |
|  14 | Vinyl                     | `6b99b87d202c453a91143eb54e9f4923` | 深度完成                        |
|  15 | Channel Shape             | `339314edc5c9485ba44fe4c1c990040b` | 深度完成                        |
|  16 | Edit Mockup               | `91a1f07713814bfcb42b203d7b6cd1eb` | 深度完成                        |
|  17 | Pricing                   | `8c4aa4ef6c574863a3a50267fb0a6e22` | 深度完成                        |
|  18 | Quick Proposal            | `de77eb256dd145ef9f69cfc1c437d714` | 深度完成                        |
|  19 | Feedback Ticket           | `4326f909b1104ee9885a0ceddd47b25f` | 深度完成                        |

### 1.3 已保存关键帧

- `/private/tmp/vuely-mockup-parameters.png`：Mockup 参数编辑器，证据质量较高。
- `/private/tmp/vuely-pricing-estimation.png`：日/夜效果和估价结果，证据质量中等。
- Proposal Builder 与 Site Survey Square-up 的部分抓帧出现黑屏/白屏，不作为精确视觉尺寸依据。
- `/private/tmp/vuely-keyframes/{cleanup,measurements,channel_letter,text_raceway,cabinet,dimensional,vinyl,channel_shape,edit_mockup,feedback}-sheet.jpg`：每个视频 6 个等距采样关键帧的联系表；已逐张查看并与字幕交叉验证。
- `/private/tmp/vuely-mobile-keyframes/all-0.jpg` 至 `all-19.jpg`：Mobile App 全 20 个媒体分段画面；确认浏览器访问、Google/email 登录、Free Preview/Pro、Safari/Chrome Add to Home Screen 和移动底部导航。

## 2. Vuely 到底解决什么问题

### 2.1 用户原本的工作

典型招牌公司销售/设计流程：销售发现需求 → 现场拍照和手写尺寸 → 设计师清理旧牌并做 Photoshop/Illustrator 效果图 → 估价员查 Excel/经验价 → 销售整理 PDF → 客户来回改 → 成交后再把信息交给制作/安装。

问题包括：

1. 现场照片、尺寸和备注不完整，设计师反复追问。
2. 概念图好看但尺寸不可信，或尺寸准确但客户看不懂。
3. 每次清旧牌、透视贴图、日夜效果都依赖熟练设计师。
4. 定价规则散落在个人经验和表格里，销售无法现场快速报价。
5. Proposal 每次手工拼版，品牌、术语、地图和图纸不一致。
6. 销售、设计、勘测、估价没有共同的项目状态和版本链路。

### 2.2 Vuely 的价值链

**[已观察]** Vuely 将以下步骤放进同一个项目：

1. 客户、联系人、地址、勘测员、项目备注。
2. 地址地图与本地 sign code 报告。
3. 手机现场勘测、检查表、照片增强、透视校正、核心尺寸。
4. 清除现有招牌。
5. 从 Artwork Library 或文字创建新招牌，选择类型、照明、安装和材料颜色。
6. 生成日/夜效果、前后对比、尺寸图、截面图和定价估算。
7. 选择概念和版本，生成品牌化 Proposal PDF。

其真正产品单元是“可从勘测证据追溯到 Proposal 的 Sign Concept”，不是单张 AI 图片。

## 3. 产品定位与差异化

### 3.1 建议定位

**品类：** AI-assisted lead-to-install sales operating system for sign shops。  
**核心用户：** Owner、Sales Rep、Estimator/Project Manager；Designer 和 Surveyor 是协同用户。  
**首要 Job-to-be-done：** “每天告诉我哪些本地商户最可能需要招牌，并让我在第一次沟通前后快速做出可信的视觉提案和价格区间。”

### 3.2 为什么不是简单抄 Vuely

| 维度       | Vuely 的已观察重心             | 我们的差异化                                    |
| ---------- | ------------------------------ | ----------------------------------------------- |
| 工作流起点 | 已存在的 Project               | 尚未联系的 Opportunity                          |
| 获客       | 未观察到主动线索发现           | 城市许可、新店/装修/迁址、Places 等公开信号     |
| 价值证明   | 项目数、Mockup、收入、Win Rate | Signal→Contact→Proposal→Won 的来源归因          |
| Mockup     | 视觉+尺寸+类型参数             | 保留可制造几何层；AI 只做清理/材质辅助          |
| 报价       | 组织价格设置→Calculate         | 地区、材料、安装条件、置信度和实际成本反馈      |
| Proposal   | PDF 为主                       | Web client page + PDF + 查看/选择/批注/批准事件 |
| 学习闭环   | 未观察到来源/价格学习          | 输赢原因、实际工时/成本反哺机会与报价模型       |

### 3.3 防御性

长期壁垒不是模型，而是每家招牌公司的私有数据：区域信号源映射、历史报价、材料价格、实际工时、招牌类型偏好、赢单理由和客户行为。MVP 从第一天就要保留这些字段，即使暂不自动学习。

## 4. 用户与权限

1. **Owner/Admin**：组织、品牌、定价规则、席位、数据源、合规设置。
2. **Sales Rep**：线索、联系人、项目、概念、报价、Proposal、跟进。
3. **Estimator/PM**：勘测审核、成本/售价、范围、生产交接。
4. **Designer**：Artwork、Cleanup、Mockup、版本和图纸。
5. **Surveyor**：仅通过安全外链完成指定勘测，不进入内部项目。
6. **Client**：无账号打开安全 Client Page，查看、选择、批注，并在 Seller 已签后完成 Client 签署或拒绝。

## 5. 端到端信息架构

主导航建议：Home、Opportunities、Projects、Artwork、Templates、Settings。

- Home：Pipeline、今日需处理、近期活动、来源表现、Proposal 互动。
- Opportunities：Map/List、Signal Inbox、评分、去重、分配、转换项目。
- Projects：项目状态、勘测、Sign Concepts、Quote、Proposal、Bilateral Signatures、Handoff。
- Artwork：原图、SVG、标签、客户/项目关联、部件与制造类型。
- Templates：Survey、Pricing、Proposal、Cross-section、Sign Code Question Sets。
- Settings：Organization、Team/Roles、Territory、Sources、Pricing、Materials、Compliance、Billing。

项目状态机建议：

`OPPORTUNITY → QUALIFIED → SURVEY_PENDING → DESIGNING → PRICING → PROPOSAL_DRAFT → SELLER_SIGNED → CLIENT_SIGNED/EXECUTED → PRODUCTION_HANDOFF → WON/LOST`

状态变化必须写入事件流，不能只覆盖一个 status 字段。

## 6. 功能需求

### 6.1 Home / Dashboard

**[已观察]** Vuely 有 Total Projects、Mockups Generated、Revenue Generated、Win Rate；Quick Actions 包含 New Project、Start Survey、Generate Mockup；还有 Recent Projects、Pipeline、Recent Activity、Needs Attention。

**[我们的设计]** MVP 增加：

- New high-score opportunities；
- Proposals viewed but not replied；
- Proposals awaiting Seller or Client signature；
- Signal source conversion；
- “Next Best Action”只做规则推荐，不做自治外联。

### 6.2 Opportunities / 线索发现

#### 6.2.1 线索信号

按“出现时机”分层：

1. **早期意向**：tenant improvement/remodel/building permit、business license、certificate of occupancy、商业地产/品牌开店公告。
2. **地点确认**：Google Places 的 `businessStatus=FUTURE_OPENING`、新 Place ID、网站/电话/营业状态变化。
3. **招牌确定性**：sign permit、variance、illumination、installation/removal date。
4. **关系信号**：现有客户新地点、相同 franchise/owner、历史物业经理。

Austin 官方 Issued Sign/Banner Permits 数据集证明可获取的具体字段包括：`permit_id`、`permit_number`、`permit_description`、`permit_in_date`、`permit_status`、`permit_sub_type`、`permit_work_type`、`installation_date`、`removal_date`、`engineering_req`、`illumination_type`、`sign_variance_req`、`total_sign_face_area`、地址城市州邮编、经纬度、`applicant_name` 和 `applicant_organization`。但它是“issued”数据，常属于较晚阶段，不能等同于最早新客线索。[City of Austin dataset](https://catalog.data.gov/dataset/issued-sign-banner-permits)

Socrata SODA3 支持用 SoQL 对城市开放数据集做字段筛选、过滤、排序和分页，MVP 可做每个城市一个 source adapter。[Socrata query docs](https://dev.socrata.com/docs/queries/index.html)

Google Places 可返回 `displayName`、地址、经纬度、`businessStatus`、电话和 `websiteUri`；生产请求必须使用 field mask 控制字段和成本。[Places API reference](https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places) [Place Details fields/SKUs](https://developers.google.com/maps/documentation/places/web-service/place-details)

#### 6.2.2 来源资格与同店聚合

**[我们的设计 / OUR DESIGN]** `Raw source record → immutable snapshot → Signal` 是事实摄取链；`Signal → qualified Opportunity` 是独立的招牌场景判定。原始来源记录不等于 Opportunity，Map/List 只展示通过资格规则的结果，未通过记录仍保留 provenance 与原始证据供审计和规则重算。

- Austin Sign/Banner permit 是直接主信号；有效记录可形成候选 Opportunity，晚期/竞争申请人用 penalty 降级。
- Austin commercial construction permit 只有明确涉及 tenant improvement、finish-out、remodel、new commercial、storefront/façade、change of use 或目标门店行业开店/改造时才是主信号；纯住宅和单项维护不得单独成机会。
- Austin Certificate of Occupancy 仅是佐证信号，必须附着到同地点/实体的主信号；CO-only Opportunity 必须为 `0`。
- Texas Sales Tax Austin location 仅在新增/重启地点属于版本化目标行业 allowlist 时是主信号；初始覆盖零售、餐饮/住宿、临街医疗、健身/娱乐、汽车服务和个人服务。

同一门店的多源事实按 Place ID/稳定实体 ID，或“含 suite/unit 的规范化地址 + 兼容 DBA/法定名/品牌”聚合为一个 Opportunity；无名称 CO 可附着但不能促成不同租户合并。精确高置信键可确定性折叠；歧义匹配只生成实体候选，自动治理 merge 保持 `0`。聚合不得丢失任何来源 Evidence。

#### 6.2.3 统一 Opportunity 字段

- Identity：`opportunity_id`、business name、DBA、address、lat/lng、website、phone。
- Signal：source、source_record_id、signal_type、observed_at、effective_at、raw_url、raw_payload_hash。
- Evidence：description、permit/license number、work type、status、applicant、project value、sign-specific attributes。
- Match：Google Place ID、normalized address、entity/brand ID、duplicate cluster ID。
- Opportunity ownership：territory、stage。Assign、next action 与 due date 属于 Project 域，不出现在 MVP Opportunity UI。
- Compliance：source license, contact provenance, suppression status, lawful channel flags。

#### 6.2.4 评分规则（0–100）

`score = intent(0–40) + timing(0–20) + fit(0–20) + reachability(0–10) + uniqueness(0–10) − penalties`

- Intent：明确 sign permit +40；tenant improvement +25；future opening +25；普通新企业登记 +12。
- Timing：未来 7–45 天 +20；46–90 天 +12；已过 90 天 +2。
- Fit：零售/餐饮/医疗/健身/汽车等门店 +12；多地点/franchise +8；在服务半径内 +5，上限 20。
- Reachability：官网+电话 +6；公开业务邮箱 +4。
- Uniqueness：跨两个独立来源确认 +10；单来源 +4。
- Penalties：`applicant_organization` 已是招牌公司 −30；已 final/installed −20；永久关闭 −50；重复 −100。

阈值：75+ Hot、55–74 Review、35–54 Nurture、<35 Archive。分数必须显示可解释 breakdown。

#### 6.2.5 合规

- 系统只生成联系人建议和草稿；MVP 不自动群发、不自动短信、不自动拨号。
- 商业邮件也适用 CAN-SPAM；需真实发件信息、非欺骗主题、广告识别、实体地址、退订入口，并在 10 个工作日内处理退订。[FTC CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)
- 自动拨号/预录音/自动营销短信涉及 TCPA 同意要求。MVP 禁止自动短信和自动拨号；如未来增加，必须单独法务评审和同意账本。[FCC TCPA consumer guide](https://docs.fcc.gov/public/attachments/DOC-408396A1.pdf)
- 每个 contact 保存 `source_url`、`discovered_at`、`channel_permission`、`suppressed_at`、`suppression_reason`。
- Google Places 的内容展示、缓存和 attribution 必须按其条款实现；不能把 Places 数据当成永久自有数据库随意再分发。

### 6.3 Project 创建与工作区

**[已观察]** New Project 字段：Project/Client Name、Project Address（可直接输入或按商户/地点搜索）；选中地址后自动加载卫星图。可在图上落多个 Sign pins，每个 Sign 可配置 name、label、color、pin shape、border；可 Add Map 上传另一张室内/平面图并复用已建 Signs。Primary Contact 包括 Name/Email/Phone，可 Add Contact；Surveyors 从组织成员选择并通知；另有 Project Notes。字段与数据模型见 [Video Evidence #4](./research/vuely-video-evidence-matrix.md#4-setting-up-your-first-project)。

**[我们的设计]** Project 有两个平等入口，线索不是强制前置条件：

1. Projects 页面直接 `New Project`，用户手工填写客户、地址、联系人和备注。
2. Opportunity 详情页显示唯一主操作 `Create project`。机会数据预填 Project；点击本身即为人工确认，不弹 modal、也不要求填写字段。本轮仅交付该交互的 UI 预览；Product Owner 书面验收后才接入真实创建。

两条路径最终调用同一个 `createProject(command)` 应用服务。真实 Opportunity 转换使用 `origin=OPPORTUNITY_CONVERSION`、`originOpportunityId` 和稳定 idempotency key；`origin_opportunity_id` 可空，来源只用于归因，不影响 Project 后续能力。手工项目以后可以关联 Opportunity；20 次同键重放必须只得到 1 个 Project 和 1 条 Opportunity link，成功后原按钮位置显示 `Open project`。这些是后续真实接入门，不能由本轮 UI 预览证明。详细合同见 [Product & Lead Intelligence Design](./superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md)。

工作区顶部 Stepper：Details → Codes → Survey → Concepts → Pricing → Proposal → Bilateral Signatures/Handoff；每步有完成条件和阻塞原因。

### 6.4 Site Survey

**[已观察]** 移动端 PWA、检查表进度/评分、general photos、sign-specific evidence、拍照/上传、照片增强、Square-up 透视校正、旋转和水平/垂直 pitch、网格辅助；要求一个核心尺寸，可选额外尺寸箭头；Imperial/Metric；核心尺寸驱动立面/招牌缩放。可通过安全 surveyor 外链，无内部项目访问。

**[我们的设计]** 每个 Survey Item 定义：label、instructions、required、answer type、photo minimum、measurement minimum、conditional visibility。首批模板仅覆盖：Facade/Storefront、Wall Sign、Electrical/Power、Access/Install Conditions、Landlord/Permit Evidence。

验收：没有“参考尺寸+参考线端点”时，Mockup 只能标记为 `VISUAL_ONLY`，不能显示精确宽高或进入 firm quote。

### 6.5 Artwork Library

**[已观察]** 支持 PNG/JPEG/vector、可选去背景、name、tags、project association；自动 vectorize，保存 original + SVG/vector；可下载；可复用；有 size presets。Changelog 显示 SVG parts editor 可移动、缩放、旋转、改色、复制、删除并分配 fabrication type。

**[我们的设计]** 数据模型保留：original asset、normalized SVG、part tree、brand colors、physical default width、source license、client ownership。自动向量化必须提供原图预览和人工确认，禁止静默覆盖。

### 6.6 Cleanup 与 Mockup

**[已观察]** 可移除原招牌；上传 artwork 或创建文字；编辑 typography/font/weight/outline/spacing；选择 sign type、lighting、mounting、face/return/LED/material colors、day/night；在图片上定位缩放并显示实时尺寸；异步生成；输出日/夜、前后对比、尺寸、截面、vector、pricing estimate；支持 edit/refine、版本/分支。第一次 refine 保持 composition，refinement 不消耗 quota（来自 changelog）。

进一步逐帧确认：

- **Cleanup：** 首次必须先清旧牌；可点默认 Cleanup 自动寻找现有文字/招牌，也可输入具体清理指令。结果不完整时可继续多轮，例如再指定清掉残留空白 cabinet；运行时可取消。
- **Measurements：** Artwork 放置框旁实时显示 height、width 和 total square footage；点击宽/高数值可手工覆盖并保存；也可在 Artwork Library 预设 artwork 的具体尺寸。
- **Channel Letter：** 上传 artwork 后选 Channel Letter、lighting、mounting 和 material；可裁掉上传图四周空白，避免 bounding box 扭曲平方英尺；向量化后随缩放实时更新宽高/平方英尺；face 与 LED 颜色可独立开关/设色。示例使用 halo-lit、flush mount；生成后如 returns 沿用 logo 黑色，可进 Edit 单独改。
- **Text + Raceway：** 不需要 artwork，可新增一行或多行文字；每行可分别配置，甚至使用不同 sign type；可把单独 logo artwork 与文字混排。Raceway 是独立可缩放元素，可调宽/厚和颜色以匹配墙面。
- **Cabinet：** Artwork 和 cabinet body 是两个独立元素，先缩放 cabinet 贴合安装区域，再缩放 artwork 放入 cabinet；body/trim 可设色；生成日/夜后可用 Refine 把偏黄/过亮照明改为更干净的白光。
- **Dimensional Letters：** 上传 artwork 后选 material、painted 与 mounting；若不启用颜色覆盖则沿用 artwork 原色；生成后同样有尺寸、前后对比并可加入 Proposal。
- **Vinyl：** 上传 artwork 或文字、选 Vinyl、在墙面放置；使用同一宽高/平方英尺计算，不需要日夜照明参数。
- **Channel Shape：** 上传 artwork 后选 Channel Shape（也称 contour sign/shaped light box）、lighting、mounting 和 materials，再生成。
- **Edit vs Refine：** Edit 用于重做尺寸、位置、颜色、类型等“heavy lifting”并重新生成；Refine 先选 Day/Night，用 quick adjustments 或自由文本调整亮度、阴影、3D 感、halo/front-lit 强度和冷暖色。每次 Edit/Regenerate 保存为独立 mockup iteration，便于给客户比较多个版本。

生成结果页逐帧可见的主要动作包括 Download、Close Deal、Share、Edit Proposal、Edit、Refine、New Mockup；下方继续显示 Sign Specifications。

**[实现推断]** 推荐的可复制实现不是让生成模型重画整张店面，而是把问题拆成确定性几何层和可选生成式像素层：

1. 人工/分割模型产生旧招牌 mask，inpainting 只用于 cleanup background。
2. 用参考线两端和真实长度计算 rectified plane 上的 `pixels_per_inch`。
3. SVG/文字招牌以真实英寸为主坐标，产生 face、return、trim、raceway、mounting、light masks。
4. 通过 homography 将平面渲染投回原照片；尺寸变化只改几何，不重新生成整个场景。
5. 日景用材质、环境阴影和轻微反射；夜景保留背景，降低环境曝光，并对 light mask 做 bloom/glow。
6. AI 仅用于 mask 建议、cleanup、低风险材质修补；生成后检查立面线、窗框、砖缝和 logo 几何漂移。

详细接口见 [Mockup Pipeline Spec](./templates/mockup-pipeline-spec.md)。

MVP 只支持一个主类型：**front-lit channel letters，可选 raceway**。Cabinet、dimensional letters、vinyl、channel shape 后续逐类增加，避免一个通用 prompt 假装支持所有制造方式。

### 6.7 Pricing / Quote

**[已观察]** Mockup 中点击 Calculate；使用组织 Pricing Settings；可手工 override total；可显示 price range；可 show/hide line-item detail。已逐项核验 General、Labor、Mounting、Channel Letters、Channel Shape、Cabinet、Monument、Applied Graphics、Dimensional、Pylon、Wayfinding & ADA、LED Reader Board/Digital、Other、Custom Materials 的全部登录态默认值。精确数字见 [Vuely Pricing Settings Reference](./research/vuely-pricing-settings-reference.md)。UI 未公开 markup/minimum/rush/tax/rounding 的最终组合顺序，因此该部分按我们的显式 PricingPolicy 实现，不冒充 Vuely 源码。

**[我们的设计]** 价格引擎必须可解释、可版本化、可覆盖：

`direct_cost = material + fabrication_labor + install_labor + equipment + travel + permit + subcontract + shipping`

`sell_before_adjustments = direct_cost × material_or_shop_markup`

`sell = max(min_job, sell_before_adjustments × rush_multiplier + tax + contingency)`

报价保存 snapshot，不因以后改组织价格表而改变。每项有 quantity、unit、unit cost、markup、sell amount、customer visibility、source rule、confidence。Firm quote 需要勘测完成；否则只能是 budget range。

详细报价字段与计算 trace 见 [Quote & Proposal Spec](./templates/quote-and-proposal-spec.md) 和 [Pricing Settings Reference](./research/vuely-pricing-settings-reference.md)。

### 6.8 Proposal 与 Client Page

**[已观察]** 两种工作流：Vuely Quick Builder 或上传 Custom Template 并填数据；选择 mockup concepts/iterations/signs；branding、company info、prepared-for；客户 logo 或文字标题；notes/terms；brand colors；可选 aerial project map 和 sign placement；day/night、measurement diagram、cross-section、per-element dimensions、sign elements/options；价格可 include/exclude/override；导出 portrait/landscape PDF；一个项目可有多个 Proposal；模板页面有 Brand Templates 和 Client Pages。

**[已观察，模板编辑器]** Brand Template 以 page 为单位设置 background、orientation 和 semantic fields；默认 Cover 有 Company Logo，Detail 无字段。Add Field 的精确类型为 Company Logo、Client Logo、Company Name、Client Name、Project Address、Date、Page Title、Page Number、Page Count、Sign Label。Client Pages 按 client 分组、按 brand template 过滤，可搜索 page/tags/sign type。

**[我们的设计]** MVP 以 Web Client Page 为主、PDF 为快照。Proposal 由不可变 version 组成；发送后修改必须创建新版本。记录 opened、page/section viewed、concept selected、commented、seller-signed、client-signed、executed、declined。发布后先由招牌公司授权 Seller 签署，再由 Client 签署；双方完成后才形成执行 PDF。两方证据必须绑定姓名、email/title、时间、IP/UA hash、proposal/quote/concept version、price/terms/content hash 和 consent version。

页级栅格、10 页模板、token、条件分页、overflow 和打印合同见 [Proposal PDF Page Spec](./templates/proposal-pdf-page-spec.md)。未观察到的 PDF/approval 技术用行业方案补全见 [Industry Gap Resolution](./research/gap-resolution-industry-design.md)。

### 6.9 Settings

**[已观察]** Organization 字段：Company Name、Organization Email（用于 proposal/report，非登录邮箱）、Phone、Address、Website、Logo、Brand Color；Team Members/roles/invites。Preferences：Light/Dark/System、English/Spanish、newsletter。Site Survey：Imperial/Metric、命名检查表模板。Sign Code 默认题组按招牌类型区分。Diagrams 可上传 PNG/JPEG/WebP/SVG、最大 10MB，替换系统 cross-section。Pricing 如上。

**[我们的设计]** 增加 Territory（zip/county/radius）、Source Connectors、Compliance、Proposal events、Actual Cost Categories 和 Win/Loss Reasons。

### 6.10 Feedback / Support

**[已观察]** 右下角 Feedback 在所有页面常驻。表单包含 Type（Bug、Feature、新改进）、Priority、Subject、Description、Attachments 文件上传、`Email me when this ships` 开关、Cancel 和 Submit Feedback；提交后直接进入 Vuely 团队的 ticket 流程。

**[我们的设计]** MVP 复用错误追踪上下文：提交时附上当前 route、organization/project ID、app version、最近 workflow/render job ID 和浏览器信息，但上传前让用户预览并移除敏感内容。

## 7. 可复制 Proposal 内容结构

标准 Proposal PDF/Web Page：

1. Cover：项目名、地址、客户、公司品牌、版本、日期。
2. Executive Summary：客户目标、推荐方案、范围边界。
3. Existing Conditions：before photo、site notes、地址地图。
4. Proposed Concept：主日景，编号标注。
5. Night View：如 illuminated。
6. Dimensions & Placement：参考尺寸、招牌 W×H、安装高度。
7. Construction Detail：类型、face/return/trim、illumination、mounting、raceway、截面图。
8. Options：Concept/Good-Better-Best 对比。
9. Investment：visible line items、subtotal、tax、total/range、deposit、valid through。
10. Scope & Exclusions：permit、engineering、电气、墙体修复、起重设备、营业时间等责任边界。
11. Schedule：design approval、permit、fabrication、installation 的区间与依赖。
12. Terms & Acceptance：付款、变更、现场条件、保修、批准签名。

Proposal 必须显示 `Conceptual rendering — final colors and dimensions subject to field verification`，除非 survey 已完成且估价员确认 firm。

## 8. 数据模型（核心实体）

- Organization, Location, User, Membership, Role。
- Territory, SourceConnector, SourceCursor, SignalRecord。
- Business, PlaceIdentity, Contact, SuppressionEntry。
- Opportunity, OpportunitySignal, ScoreSnapshot, Activity。
- Project（含 `origin` 与可空来源）、ProjectContact、ProjectOpportunityLink、ProjectStageEvent。
- Survey, SurveyTemplate, SurveyItem, Photo, Measurement, Rectification。
- Artwork, ArtworkVersion, SvgPart。
- SignConcept, SignSpec, ConceptPlacement, RenderJob, RenderAsset, ConceptVersion。
- PricingBook, PricingRule, Material, LaborRate, Quote, QuoteVersion, QuoteLine。
- ProposalTemplate, Proposal, ProposalVersion, ProposalSection, ProposalEvent, SignatureCeremony, SignatureParty, SignatureEvent, ExecutedAgreement。
- ProductionHandoff, ActualCost, WinLossReview。

所有业务表包含 `organization_id`；用户可访问性由 membership + organization boundary 决定。所有可发送对象使用不可猜测的 share token，并可撤销/过期。

## 9. 关键 API / 事件合同

- `POST /api/opportunities/ingest/:source`：接收/拉取 source records，幂等键 `source + source_record_id + version_hash`。
- `POST /api/projects`：统一创建合同；支持 manual/opportunity/import origin 和 request idempotency key。Opportunity UI 的 `Create project` 在 Product Owner UI 书面验收后才可调用它。
- `POST /api/projects/:id/opportunity-links`：为已有手工项目关联 Opportunity，不重建 Project。
- `POST /api/surveys/:id/measurements`：保存真实长度和图像端点；返回 calibration confidence。
- `POST /api/concepts`：创建 sign spec + placement 草稿。
- `POST /api/render-jobs`：启动 cleanup/day/night/drawing pipeline；返回 run ID。
- `POST /api/quotes/:id/calculate`：按 pricing book version 生成 snapshot。
- `POST /api/proposals/:id/publish`：冻结 proposal/quote/concept versions，生成 Web/PDF。
- `POST /api/signature-ceremonies`：绑定冻结版本/hash，创建 Seller→Client 顺序签署。
- `POST /api/signature-ceremonies/:id/sign`：按 role、expected version 和 idempotency key 写入签署证据。
- `POST /api/client/:token/events`：opened/selected/commented/client-signed/declined。

领域事件：`signal.ingested`、`opportunity.scored`、`opportunity.qualified`、`survey.completed`、`concept.rendered`、`quote.calculated`、`proposal.published`、`proposal.viewed`、`signature.seller_signed`、`signature.client_signed`、`agreement.executed`、`project.won/lost`。

## 10. 技术架构决定

### 10.1 推荐栈

- Web/PWA：Next.js App Router + TypeScript，Node.js 24 LTS。
- UI：React、Tailwind、shadcn/ui；地图用 Google Maps 或 MapLibre，取决于最终许可/成本。
- 后台：Supabase Auth、PostgreSQL 17 + PostGIS、private Storage、Realtime、Cron、Queues/`pgmq`；声明式 schema + versioned migrations。
- 计费：Paddle 为 SaaS 订阅、交易、退款和税务事实源；Supabase 仅保存验签投影、entitlement 和 usage ledger。
- 架构：通用 Workflow Core + `vertical-signage` adapter；用匹克球场 test fixture 证明 create→survey→concept→quote→proposal→bilateral-sign→handoff 可移植，但不将匹克球场产品纳入 MVP。
- 多租户：所有暴露表显式 grant + RLS；membership 与 `organization_id` 双重校验，`service_role` 永不进入客户端。
- 长任务：Supabase durable queue 投递 ID；独立 Python 3.13 worker 用 OpenCV、Pillow/NumPy/libvips 处理采集、图片和 PDF。Edge Functions 只做 webhook/短 I/O，不承担重型计算。
- AI：服务端 provider adapter + Model Registry；用户不选择模型/API。当前任务路由、中国/国际模型和价格基线见 [Model API Cost Routing](./research/model-api-cost-routing.md)。
- PDF：HTML/CSS 模板 + Chromium print；PDF 是已发布 Proposal version 的确定性输出。
- 邮件：选择通过 DPA/域名认证评审的事务邮件供应商，只发送人工批准或业务关系内的事务邮件。
- 数据采集：每城市 source adapter；Socrata 优先，Browserbase/Firecrawl 仅用于无稳定 API 且条款允许的页面。不得绕过登录、验证码或 robots/ToS。

生产至少使用 Supabase Pro，Free 只用于个人实验。完整架构、表设计和脚手架分别见 [技术规范书](./technical/complete-technical-specification.md)、[数据库规范](./technical/supabase-database-schema-spec.md) 和 [脚手架规范](./technical/supabase-repository-scaffold-spec.md)。

### 10.2 Render Workflow

`validate inputs → rectify facade → calibrate scale → optional cleanup → build deterministic sign layers → day render → optional night render → dimension drawing → cross-section → QA checks → persist assets`

每步幂等；输入 hash 相同可复用。状态：QUEUED/RUNNING/NEEDS_INPUT/SUCCEEDED/FAILED/CANCELED。失败时保留已成功资产和错误分类。

### 10.3 安全与多租户

- Storage object path 不包含敏感客户名称；DB 存 logical metadata 和内容 hash。
- 每个查询必须带 organization scope；后台 job 输入含 org ID 并再次授权。
- Client Page token hash 入库，原 token 只在 URL；支持 expiry/revoke。
- 审计：价格覆盖、Proposal 发布/批准、成员权限、source connector 都记录 actor/time/before/after。
- 原始 source payload 有保留期限；联系人 suppression 永久优先于重新发现。

### 10.4 SaaS 套餐与额度

月付建议为 Starter $249、Growth $649、Scale $1,499；年付折算 $225/$585/$1,350。`Seat` 只计算可登录的内部员工；`Shop Location` 是购买方招牌公司的营业分店/网点，不是客门店、Project Site 或 Sign Location。**[已观察]** Vuely 当前 Pricing FAQ 同样将 location 与 seat 分开，并用“shop runs”“footprint”描述自身经营网点。用户不选择任何 AI 模型/API。

AI 额度按“成功保存且通过系统 QA 的生成式图片结果”扣减；供应商失败、内部重试、系统拒绝和确定性 SVG/OpenCV/PDF 输出不扣。完整 Vuely 额度对比、套餐、add-on 和满额 COGS/毛利公式见 [SaaS Pricing & Unit Economics](./business/saas-pricing-and-unit-economics.md)。

## 11. MVP 范围与阶段

### Phase 0 — 证据/设计冻结（1 周）

- 19/19 视频、Pricing Settings 和 Proposal Template UI 核验已完成；冻结 Evidence Matrix 与观察/推断边界。
- 冻结 Opportunity-first 范围、四个批准来源、候选评测集、单位经济、Supabase/Paddle/双方签署/可移植架构合同。
- Geometry、Cleanup、Quote、Proposal、Weak Network 与生产 Bilateral Signature 实验移动到 G4/G5/G6，不阻塞线索发现。
- 选择首个城市（建议 Austin，因有结构化 sign permit 数据）和首个招牌类型。
- 成功标准：`OPPORTUNITY_BASELINE_READY` 与 `DELIVERY_BASELINE_READY` 两个复合门的 P0 子检查全部通过；不要求知道 Vuely 私有源码。

### Phase 1 — Opportunity Discovery Alpha + 必要基础（4 周）

- 只建设机会发现必需的 repo/CI、Auth/RLS、审计、来源采集、不可变证据、标准化、人工实体审核、确定性评分和可观测能力。
- 四源所有合法原始记录进入不可变事实链，但 UI 只展示 qualified Opportunity：sign permit 直接、相关 construction permit 和目标行业 sales-tax location 可作主信号，CO 只能佐证；同店多源证据聚合到一个 Opportunity。
- 首先交付 Signal Inbox、Map/List、Opportunity Detail、证据与唯一 `Create project` 主操作的可操作 UI 预览。详情可见转换操作数必须为 `1`，创建前必填字段数为 `0`，一次点击即代表人工确认；本轮真实 Project 创建为 `0`。
- Assign/Next action 归 Project 域；Reject/Merge/Suppress 不出现在 MVP Opportunity UI。其底层数据治理/合规能力保留给未来后台，不作为此阶段可见操作。
- 歧义实体的自动治理合并保持关闭；精确高置信键只做同店 Evidence 读取投影聚合。未经人工确认不得自动建项目或自动外联。
- 成功标准：四个批准来源可用、provenance 完整率 `100%`、角色/资格冻结合同 `80/80`、UI 非 qualified 记录 `0`、CO-only Opportunity `0`；source-realistic 同址四源夹具保守形成 `2` 个强意图组（Construction+CO、Sign+Tax）并保留 `4` Evidence/丢失 `0`，仅地址折叠为 `1` 必须失败；精确实体重复率 `<2%`（不同 Opportunity 重复消费相同 Evidence）、高置信聚合 precision `>=98%`，display collision 只记录不触发合并；人工分层抽样 `min(100, 全部展示数)` 的 qualified precision `>=70%`、误报率 `<=30%`。此外评分可复现率 `100%`、跨租户成功数 `0`、可见转换操作 `1`、创建前字段 `0`、未点击自动建项目 `0`，并有五视口/Vuely UI 预览与 Product Owner 书面验收。Phase 1/G1 保持 `IN_REVIEW`，直到全部运行门闭合并由 Product Owner / Tech Lead 签核。

### Phase 2 — Project 双入口与工作台（2 周）

- 在 Product Owner 接受 Phase 1 单按钮 UI 后实现统一 `createProject(command)`，支持独立 `New Project`、单击 `Create project` 的 Opportunity 转换、CRM 导入和事后关联/解除。
- `origin_opportunity_id` 可空，线索不影响 Survey/Mockup/Quote/Proposal 能力；转换必须幂等。
- 成功标准：三种 origin 合同 `100%` 通过；同一 Opportunity 以稳定 idempotency key 重放 `20` 次后 Project 数恒为 `1`、Opportunity link 数恒为 `1`、provenance 继承率 `100%`，并在成功后显示 `Open project`；两条主要入口能力一致。

### Phase 3 — Opportunity Quality、商业与平台加固（2 周）

- 运行七天生产式来源采集；冻结 300 对人工实体标签和 200 条 Hot/Review 集；验证 precision、recall、重复率和成本。
- 加入批准后的 Places、Storage/Queue 恢复、Model Registry/cost ledger、Paddle entitlement 和 Workflow Core/Vertical Pack 双 fixture。
- 成功标准：自动 merge precision ≥98%、Hot/Review precision ≥70%、Top-10 recall ≥80%、Paddle 重放/乱序收敛与平台恢复全部通过。

### Phase 4 — Project Workspace + Mobile Survey（3 周）

- 项目工作区、联系人、PWA 勘测外链、照片、检查表、一个核心尺寸、Square-up。
- 使用真实手机/现场图片完成弱网与数据完整性验证；合成图片不能替代真实采集证据。
- 成功标准：手机从打开链接到完成 ≤10 分钟；缺尺寸不能进入 firm quote；数据丢失和重复响应为 0。

### Phase 5 — Channel Letter Mockup（4 周）

- Artwork/SVG、manual cleanup mask、front-lit channel letters、raceway、日/夜、尺寸图、版本。
- 同一门店日/夜/左右角度必须保持建筑、门窗、招牌基准面和周边环境一致；结构漂移结果拒收。
- 成功标准：已校准立面中显示宽度误差 ≤ 2%；品牌/logo 几何不漂移；失败可回退人工编辑。

### Phase 6 — Pricing + Proposal + Bilateral E-signature（3 周）

- 版本化 Pricing Book、line items、range/override、Web Client Page、PDF、查看/选择/批注/Seller+Client 双签、邮件。
- 成功标准：从已完成勘测到发送 Proposal 的中位时间 < 15 分钟；重新打开已发布版本金额不变；双签前进入 EXECUTED 的记录为 0。

### Phase 7 — Production Handoff + Learning + Hardening（2 周）

- executed agreement snapshot、BOM/规格包、actual cost、win/loss、source conversion、margin variance。
- 成功标准：双签执行版本可追溯到 concept/quote/proposal 和两方签署 hash；实际成本能回填并比较估算。

### Phase 8 — Pilot、上线与 Parity 扩展（2 周起）

- Cabinet、dimensional、vinyl、channel shape；sign code research；自定义 Proposal import；SVG parts editor；多地点/Spanish；更广城市 connector。
- 首轮先由 3–5 家美国 SMB 完成 direct Project 与 Opportunity conversion 两条真实路径，再决定扩展项。

## 12. 成功指标

North Star：每组织每月 `Qualified opportunities that reach an executed bilateral agreement`。

- Opportunity precision@20、重复率、source freshness。
- First signal → first human action。
- Qualified → proposal、proposal → won 转化率。
- Survey → proposal 中位时长。
- Mockup 每概念人工修正分钟数、测量误差、失败率。
- Estimate vs actual gross margin variance。
- Proposal viewed/selected/seller-signed/client-signed/executed 事件率。
- 每来源 CAC proxy 与 won revenue attribution。

## 13. User Stories

1. As an owner, I want to define service territory, so that irrelevant leads are excluded.
2. As a sales rep, I want new local business signals ranked daily, so that I know whom to contact first.
3. As a sales rep, I want every score explained, so that I can trust or correct it.
4. As a future back-office admin, I want duplicate signals merged, so that reps do not contact the same business twice without exposing merge controls in the MVP Opportunity UI.
5. As a sales rep, I want a source link and evidence, so that I can verify a lead before outreach.
6. As a future back-office admin, I want suppression rules, so that opted-out contacts never re-enter outreach without exposing suppression controls in the MVP Opportunity UI.
7. As a sales rep, I want one `Create project` action to create a prefilled project without a form, so that I do not retype data.
8. As a sales rep, I want to create a project directly without a lead, so that referrals and existing customers are never blocked by lead ingestion.
9. As a PM, I want a visible project stepper, so that I know what blocks a Proposal.
10. As a surveyor, I want a secure mobile link without an account, so that I can complete only my assigned survey.
11. As a surveyor, I want required photo and measurement prompts, so that I do not miss critical evidence.
12. As a designer, I want to rectify facade perspective, so that placement and scale are credible.
13. As an estimator, I want visual-only concepts flagged, so that they are not mistaken for field-verified dimensions.
14. As a designer, I want reusable original and SVG artwork versions, so that client assets remain traceable.
15. As a designer, I want to remove existing signage without changing architecture, so that the before/after is trustworthy.
16. As a sales rep, I want a front-lit channel-letter concept with raceway options, so that I can present a common solution quickly.
17. As a client, I want day and night views, so that I understand appearance and illumination.
18. As an estimator, I want deterministic dimensions and construction details, so that visuals agree with the quote.
19. As an owner, I want versioned pricing rules, so that historical quotes do not change.
20. As an estimator, I want labor, material, equipment, travel, permit, subcontract and contingency lines, so that margin is visible.
21. As a sales rep, I want budget ranges before survey and firm prices after verification, so that confidence is communicated.
22. As an owner, I want price overrides audited with a reason, so that discount leakage is measurable.
23. As a sales rep, I want to choose which line items the client sees, so that internal costs stay private.
24. As a sales rep, I want to assemble a branded Proposal from approved concept versions, so that it is fast and consistent.
25. As a client, I want a secure web page and PDF, so that I can review in my preferred format.
26. As a client, I want to select, comment, sign or decline after the seller signs, so that feedback and execution intent are unambiguous.
27. As a sales rep, I want alerts when a Proposal is viewed, so that I can follow up at the right time.
28. As a PM, I want the bilaterally executed version frozen, so that production receives exactly what both parties signed.
29. As an owner, I want actual cost and win/loss reasons, so that pricing and lead scoring improve.
30. As an admin, I want organization isolation and audit logs, so that customer and pricing data stay secure.
31. As a bilingual team, I want English-first data structures ready for Spanish labels, so that expansion does not require a schema rewrite.

## 14. 测试决定与验收层级

- 优先测试外部行为和跨模块 seams，不断言内部实现细节。
- Contract tests：每个 source adapter 以保存的官方样本验证 normalize/idempotency。
- Domain tests：score breakdown、pricing snapshot、range/firm gate、state transition。
- Property tests：homography round-trip、单位换算、价格合计、重复 source record。
- Visual golden tests：channel-letter 日/夜、尺寸图和 Proposal PDF；允许明确像素阈值。
- Workflow integration：失败重试、重复启动、断点恢复、Seller/Client signature hook 与 hash invalidation。
- E2E：signal → qualify → survey → concept → quote → publish → seller sign → client sign → handoff。
- Security tests：跨组织访问、过期/revoked token、Storage 授权、suppression precedence。

## 15. Out of Scope（首版）

- 自动群发、自动短信、自动拨号、无人值守销售代理。
- 全美所有城市和所有招牌类型。
- 完整 ERP、会计、库存、采购、排产和安装派工。
- 自动保证 sign code 合规或替代工程师/城市审批。
- 由生成模型直接输出 production-ready fabrication drawing。
- 原样复制 Vuely 品牌、文案、UI assets、专有模板或未公开算法。

## 16. 证据边界与替代决策

已不存在未观看视频或未展开的 Pricing Settings 分类。仍无法从 UI/视频直接知道的是 Vuely 私有实现；我们采用以下明确替代，不把它们留作模糊“待研究”：

1. **Cleanup 手工 mask/模型未知：** 使用可编辑 remove/keep mask、promptable segmentation、inpainting adapter 和 outside-mask QA。
2. **Measurement 是否回写已发布价格未知：** 草稿允许显式 Recalculate；已发布 Quote/Proposal 永不自动变更。
3. **Refine composition lock 未知：** 用 scene graph、frozen geometry、allowed mask、输出差异 gate 实现。
4. **Custom Template 解析未知：** PDF 仅作为 page background，semantic fields 人工放置；首版不解析任意 PDF 语义。
5. **Client Pages approval 深度未知：** 自建 immutable Client Page events、Seller/Client 双方签署与 E-SIGN/UETA 证据记录，法律条款由客户律师审核。
6. **Pricing 源码顺序未知：** 建显式 versioned PricingPolicy，所有中间值和 rounding trace 可审计。

完整决策、来源和验证实验见 [Industry Gap Resolution](./research/gap-resolution-industry-design.md)。
