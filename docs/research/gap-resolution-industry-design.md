# Vuely 未公开环节：行业成熟方案补全

**版本：** 1.0  
**日期：** 2026-08-28  
**目标：** 对视频/UI 没有公开的内部实现，不猜供应商和源码；用成熟标准、公开算法与可验收合同补成能开发、能替换、能审计的方案。

## 0. 决策原则

每个未知点按同一模式处理：

1. **保持观察边界：** 不声称 Vuely 使用某模型/公式。
2. **采用稳定原语：** 几何、版本、规则、模板、事件优先；AI 是可替换组件。
3. **明确输入/输出合同：** 同一接口可以换模型或供应商。
4. **设置人工质量门：** 客户可见/可报价前必须接受。
5. **保存证据：** input hash、参数、输出、actor、时间、差异和失败原因。

## 1. 缺口总表

| 未观察点 | 不应做什么 | 成熟补全方案 | MVP 验收 |
|---|---|---|---|
| 实际 Proposal PDF 原文件 | 猜像素、复制品牌 | 受控页模板 + normalized fields + HTML/CSS print | 10 页模板无裁切，金额文本可提取 |
| Custom Template 解析 | 尝试理解任意 PDF 设计语义 | PDF 只做 background；人工放 semantic fields | 导入、预览、定位、重复渲染一致 |
| Client Page 双方签署 | 把客户“点按钮”当成完整合同证据 | 不可变版本 + Seller/Client intent + audit + retainable executed PDF | 双签前不得 EXECUTED；任一执行版可重放并验证 hash |
| Cleanup mask/model | 让生成模型重画整栋建筑 | point/box segmentation + keep/remove mask + inpainting | mask 外结构变化低于阈值，人工接受 |
| Refine composition lock | 仅靠 prompt 说“不要改变” | scene graph/几何冻结 + 局部 mask + 输出差异 gate | W/H、logo hash、placement 不变 |
| 报价公式顺序 | 硬编码猜测 Vuely | versioned pricing policy + Basis of Estimate | golden fixtures 全通过，历史价不漂移 |
| 透视和尺度 | 单张图自动猜真实尺寸 | planar homography + reference measurement + error model | 双参考尺寸误差达标才 Firm |
| PWA 弱网/上传 | 只依赖 Background Sync | IndexedDB outbox + foreground retry + resumable parts | 断网/杀进程后可恢复且不重复 |
| Raster→SVG | AI 重画 logo | color segmentation + tracing + human acceptance | logo/path 与确认版本 hash 一致 |
| 长任务/版本 | 覆盖“最新版” | immutable snapshots + idempotent workflow + DAG | 重试不重复，发布结果可重建 |

## 2. Proposal PDF 与 Custom Template

### 2.1 为什么采用受控模板

Vuely 当前登录态 UI 已直接显示“page background + semantic fields”。这比“解析任意 PDF 的设计意图”可靠。我们的 MVP 复制这一对象模型：

```text
TemplatePage = background + orientation + fields[]
Field = semantic_type + token + normalized_rect + style + overflow_policy
```

模板 payload 用 JSON Schema Draft 2020-12 校验；官方规范将 Core 与 Validation 分开，适合对 schema 版本、字段类型和 required/conditional rule 做机器验证。[JSON Schema 2020-12](https://json-schema.org/specification)

### 2.2 Custom PDF 导入流程

1. 上传 PDF；限制 MIME、页数、单页尺寸、总大小、加密状态。
2. 使用 PDF renderer 把每页渲染成预览背景；保留原 PDF blob/hash。
3. 用户为每页选择 Cover/Detail/Terms/Client Page。
4. 在背景上拖入 Company Logo、Client Name 等 semantic fields。
5. Field rect 保存为 0–1；字体/颜色/对齐为受控 style。
6. Preview 用真实最长值和缺失值跑 overflow test。
7. 发布 TemplateVersion；以后编辑创建新版本。

**不做：** 识别 PDF 中所有文字并自动变成动态字段；这在首版高风险、收益低。

### 2.3 PDF 输出

- 使用 US Letter portrait/landscape 的受控 HTML 页面。
- CSS Paged Media 的 `@page` 可指定 page size、orientation、margins 和 page counters；W3C 也明确 paged media 是有限 page box，而不是无限网页。[W3C CSS Paged Media](https://www.w3.org/TR/css-page-3/)
- Chromium/Playwright `page.pdf()` 按 print CSS 生成；官方文档同时提醒 exact colors 需处理 print color adjustment。[Playwright PDF](https://playwright.dev/docs/next/api/class-page#page-pdf)
- 等待 fonts/images decode；PDF 保存 engine version、HTML hash、PDF hash。

完整 10 页布局见 [Proposal PDF Page Spec](../templates/proposal-pdf-page-spec.md)。

### 2.4 PDF QA

- Structural：页数、必填 token、所有图片加载、无 overflow error。
- Text：用 PDF text extractor 检查 proposal number、client、总价、terms hash。
- Visual：Cover/Day/Dimensions/Pricing golden images；像素差只在动态区域忽略。
- Business：client render context 不含 unit cost、markup、gross margin。

## 3. Client Page 与双方电子签名证据

美国联邦 E-SIGN 的基本规则是：不能仅因电子形式或电子签名而否定法律效力；在要求书面记录时，还强调记录要能被保留并准确再现供以后查阅。[15 U.S.C. §7001](https://uscode.house.gov/view.xhtml?req=%28title%3A15+section%3A7001%28c%29+edition%3Aprelim%29) UETA 提供州层面的统一电子交易框架，但具体适用、消费者披露和例外仍应由律师审阅。[Uniform Law Commission UETA](https://www.uniformlaws.org/viewdocument/final-act-21?CommunityKey=2c04b76c-2b7d-4399-977e-d5876ba7e034)

### MVP bilateral signature ceremony

1. 发布时冻结 ProposalVersion、QuoteVersion、ConceptVersions、total/deposit、selected option、terms/consent/content hash。
2. 授权 Seller 签署人勾选意愿/同意文案，输入 name/email/title 并先签；画签名不是唯一证据。
3. Seller 签署成功后才生成不可猜测、可撤销、可过期的 Client Page token。
4. Client 在签署前看到同一冻结内容，勾选意愿/同意文案并输入 name/email/title。
5. 服务端以幂等命令写 append-only SignatureEvent，并验证 expected ceremony version 和全部 hash。
6. 双方都签署后才创建 ExecutedAgreement 和 executed PDF；保存双方 hash、IP/UA hash、timestamp、intent/consent version。
7. 邮件发送双方可下载的 immutable record。价格、条款或 Concept 变化时新建 ProposalVersion/Ceremony 并重签。

```text
SignatureCeremony {
  proposal_version_id, quote_version_id, concept_version_ids,
  content_hash, accepted_terms_hash, price_snapshot_hash, consent_version,
  seller_party, client_party, status, executed_pdf_hash
}
SignatureParty {
  role, signer_name, signer_email, signer_title, intent_text,
  signed_at, ip_address_hash, user_agent_hash, signature_asset_hash
}
```

**风险边界：** 产品记录证据，不宣称自动满足所有州、消费者、政府采购、贷款或需公证场景；条款由客户律师审核。

## 4. Cleanup：Mask 与 Inpainting

### 4.1 成熟组合

- 用户用 box/points/brush 指定旧招牌；promptable segmentation 生成候选 mask。Meta 的 Segment Anything 系列就是为 point/box 等提示输出 object masks 设计的，可作为候选组件，不绑定具体供应商。[SAM 官方仓库](https://github.com/facebookresearch/segment-anything)
- mask 做 morphology close、hole fill、feather；用户可 add/subtract。
- 独立 keep-mask 保护窗框、砖缝、檐口、门、相邻招牌。
- inpainting 在 remove mask 内执行。LaMa 的论文专门针对 large masks、复杂/周期结构和较高分辨率泛化，适合做本地/自托管基线。[WACV 2022 LaMa](https://openaccess.thecvf.com/content/WACV2022/html/Suvorov_Resolution-Robust_Large_Mask_Inpainting_With_Fourier_Convolutions_WACV_2022_paper.html)
- 对大面积重复 façade，可增加 patch-based repair 作为 fallback；但用户必须选择结果。

### 4.2 Contract

```text
CleanupJobInput {
  photo_version_id,
  remove_mask_asset_id,
  keep_mask_asset_id,
  prompt?, model_profile, seed?, idempotency_key
}
CleanupJobOutput {
  clean_asset_id, difference_asset_id,
  changed_outside_mask_ratio, edge_break_score,
  model/version/params, status
}
```

### 4.3 QA gate

- mask 外绝对差异只允许压缩/颜色管理容差；超阈值拒绝。
- 保护线段的 edge continuity 下降超阈值拒绝。
- 输出差异热图叠加给用户；只有 `ACCEPTED` 才成为新的 PhotoVersion。
- 多轮 cleanup 形成 parent chain，不覆盖原图。

## 5. Mockup、测量与 Refine Lock

### 5.1 Planar geometry

招牌通常贴在近似平面 façade 上。OpenCV 官方文档把 homography 用于平面之间的 perspective correction，并提供 `findHomography`/perspective transform 的标准路径。[OpenCV Homography](https://docs.opencv.org/4.13.0/d9/dab/tutorial_homography.html)

1. 用户点四角得到 façade quad。
2. `H_image_to_plane = getPerspectiveTransform(src,dst)`。
3. 用户在同一平面画 reference line 并输入真实长度。
4. 在 rectified plane 计算 pixels-per-inch。
5. SVG/文字按物理英寸渲染，再经 `H_plane_to_image` 投回。

### 5.2 什么时候不能用单一 homography

- 两个不同朝向墙面：拆成两个 planes。
- monument/弧面/突出结构：使用单独局部 plane 或只标 Visual Only。
- reference measurement 不在 sign plane：拒绝作为 calibration。
- 镜头畸变明显：先做 lens correction；无相机参数时提示重拍，不能伪精确。

### 5.3 Confidence

```text
reprojection_error_px
reference_round_trip_error_pct
second_reference_error_pct
quad_condition_score
manual_adjusted
```

- 一条 reference：`ESTIMATED`。
- 两条独立 reference 且误差 ≤2%：可 `FIELD_CALIBRATED`。
- >2% 警告；>5% 阻止 Firm quote。
- 阈值是我们的 MVP QA policy，需用现场样本校准，不声称行业法规。

### 5.4 Composition lock

不要把“保持 Logo/位置不变”只写进 prompt。

- Scene graph 保存 artwork path hash、SignSpecVersion、placement polygon。
- Edit 只能通过结构化字段改变这些对象，产生新 concept version。
- Refine 接收 frozen geometry 和 allowed effect mask，只能调 exposure、shadow、bloom、material texture。
- 输出后重新检查 projected polygon、logo alpha/path、W/H 和 outside-mask difference。
- 任何几何差异使 job 进入 `NEEDS_REVIEW`，不自动替换 accepted asset。

### 5.5 Day/Night

- Day：SVG face/return/trim + deterministic shadow/material，背景不生成。
- Night：背景 exposure/tone curve；LED mask 叠加多尺度 Gaussian bloom；front-lit 与 halo 分开参数。
- 每次 refine 保存 effect parameters，使同样输入能重新渲染。

详细算法见 [Mockup Pipeline Spec](../templates/mockup-pipeline-spec.md)。

## 6. Artwork Vectorization

Potrace 是成熟的 bitmap tracing 工具，可把二值位图变为平滑可缩放路径，并支持 SVG 输出。[Potrace](https://potrace.sourceforge.net/)

MVP pipeline：

1. 原始 raster 永久保留。
2. 去背景/颜色聚类；每个颜色区域生成 binary mask。
3. 对每层 tracing，去除小岛、简化曲线、恢复 fill/stroke。
4. 组合为 SVG parts tree；每 part 可改色并绑定 fabrication type。
5. 用户比对 raster overlay，接受后产生 ArtworkVersion。

文本优先找原字体/上传矢量；OCR 只做提示，绝不自动替换商标字形。

## 7. Pricing Engine 与不确定性

### 7.1 不复刻未知公式

登录态已取得 Vuely 的全部默认参数，但 UI 没有公开：markup/税/minimum/rush/rounding 的精确组合顺序。因此采用显式 policy：

```text
PricingPolicy {
  markup_scope, minimum_charge_stage, rush_stage,
  tax_stage, rounding_scope, rounding_increment,
  advanced_component_mode: ADD|REPLACE|FALLBACK
}
```

每次计算输出逐步 trace；历史 QuoteVersion 引用不可变 PricingBookVersion。

### 7.2 Budgetary vs Firm

AACE 的成熟原则是按 scope definition maturity 分类估价，并记录 Basis of Estimate；其文档也明确 estimate accuracy 不只由成熟度决定，还受风险等变量影响。[AACE estimate classification guide](https://library.aacei.org/pgd01/pgd01.shtml)

我们不直接照搬 EPC 的 Class 1–5 名称，而使用适合招牌公司的状态：

| 状态 | 最低输入 | 输出 |
|---|---|---|
| ROM | 地址、type、近似尺寸 | 宽 range |
| BUDGETARY | 照片、至少一条 reference、基础 spec | range + confidence + assumptions |
| FIRM | survey gate、材料/安装/电气/访问条件、estimator review | single total + allowances |

每个 QuoteVersion 附 Basis of Estimate：inputs、scope、assumptions、exclusions、source prices、effective dates、risk/contingency、estimator。

### 7.3 Verification

- 为每 sign type 建 10–20 个 golden cases，手算期望 component/total。
- property tests：单位换算、quantity 单调性、double-side multiplier、minimum/rush/discount 顺序。
- shadow run：并行计算但不发给客户，和人工 Excel 报价比较。
- 首 50 个真实项目只推荐价格，Estimator 必须确认；保存 override 原因和 actual cost。

完整默认值见 [Pricing Settings Reference](./vuely-pricing-settings-reference.md)。

## 8. Mobile PWA 与现场弱网

W3C Web App Manifest 定义 name、icons、start URL、scope 和 display modes；`standalone` 可让应用以类似独立应用的外观启动。[Web App Manifest](https://www.w3.org/TR/appmanifest/)

但 Background Sync 在主要浏览器中并非全面可用，MDN 明确标注为 Limited availability；因此它只能是优化，不能是唯一可靠路径。[Background Sync](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)

### 稳健方案

1. Survey form 每次编辑写 IndexedDB draft/outbox。
2. 图片保存 local object metadata + checksum；UI 显示 queued/uploading/verified/failed。
3. 在线时前台 worker 重试；支持手动 Retry All。
4. 支持时注册 Background Sync；不支持时仍靠重新打开页面恢复。
5. 大文件使用分片/resumable upload；S3 multipart 的成熟特性是只重试失败 part，并可用 checksum 让服务端校验完整性。[AWS S3 Multipart](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)
6. Complete Survey 只在 server 已验证所有 required answers/assets 后成功。

幂等键：`survey_id + local_asset_uuid + sha256`。服务端重复 finalize 返回同一 asset，不产生副本。

## 9. Workflow、版本与可重建性

```text
Input snapshot -> idempotent job steps -> immutable assets -> human acceptance
```

- Job 的 idempotency key 来自 canonical input hash。
- 每步先查已有成功产物；失败只重试当前 step。
- RenderAsset 内容寻址：sha256、mime、size、dimensions、engine version。
- ConceptVersion 是 DAG；ProposalVersion 冻结所有 leaf IDs。
- 模型/规则升级不会改旧输出；需要升级时执行 explicit migrate/regenerate。

## 10. Phase 0 验证实验

### E1 — Geometry

- 20 张现场 façade、每张两个独立实测长度。
- 指标：median/95p size error、reprojection error、重做率。
- Gate：median ≤2%；95p ≤5%；超出样本能被 confidence gate 拦截。

### E2 — Cleanup

- 30 张含砖、金属板、窗、旧 cabinet/channel letters 的照片。
- 三种 mask 难度；比较 baseline inpaint 与人工修补。
- Gate：mask 外结构变化通过自动检查；80% 样本人工修正 ≤3 分钟。

### E3 — Quote

- 用合作店历史 30 份 Excel/quote 建 golden fixtures。
- Gate：明确相同 assumptions 时 component totals 一致；所有差异都有 policy/rounding 解释。

### E4 — Proposal

- 10 个项目 × portrait/landscape × 最长客户名/地址/条款。
- Gate：无裁切、无缺图、金额/terms 可提取；相同 version PDF hash 稳定或有可解释 renderer metadata 差异。

### E5 — Weak network

- iOS Safari、Android Chrome；离线、2G、杀进程、重复提交。
- Gate：草稿不丢、图片不重复、required assets 全部 server-verified 后才完成。

### E6 — Bilateral signature evidence

- superseded version、token revoke/expiry、Seller/Client 双击 Sign、签署顺序、邮件重放、PDF retention。
- Gate：每个 party 一次且仅一次有效签署；双签前不得 EXECUTED；任何记录可由 snapshot/hash 复核。

## 11. 采用与延后

### MVP 采用

- 手工四角/参考尺寸、确定性 scene graph。
- point/box segmentation + 可编辑 masks + inpainting adapter。
- 一个 sign type：front-lit channel letters，可选 raceway。
- versioned pricing policy、Budgetary/Firm gate。
- 受控 Proposal template、Web Client Page、immutable PDF/Seller+Client 双方签署。
- PWA IndexedDB outbox + foreground retry；Background Sync 仅增强。

### 延后

- 从单张无参考照片自动猜尺寸。
- 任意 PDF 自动语义解析。
- 无人工接受的全自动 cleanup/mockup。
- 全 sign type 通用 prompt。
- 自动认定 code compliance 或法律有效性。
