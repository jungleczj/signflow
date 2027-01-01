# Mockup 图片生成与尺寸逻辑规格

本规格把视频中已观察到的 Cleanup、Measurements、6 类 sign、Day/Night、Edit/Refine 行为，落实为我们自己的确定性实现。Vuely 未公开的模型/内部算法不做猜测；所用行业原理、来源和验证实验见 [Industry Gap Resolution](../research/gap-resolution-industry-design.md)。

## 1. 设计原则

1. **几何确定性优先。** Logo、字形、尺寸和安装位置不能由生成模型自由重画。
2. **真实尺度是独立数据。** 图片像素、真实英寸和 Proposal 标注必须来自同一 calibration。
3. **AI 只处理适合 AI 的像素问题。** Cleanup、mask 建议、材质修补可以 AI-assisted；尺寸、SVG、价格不能靠图像模型猜。
4. **每个输出可追溯。** RenderAsset 指向 PhotoVersion、Rectification、Measurement、ArtworkVersion、SignSpecVersion 和 RenderJob。

## 2. 输入对象

### PhotoVersion

- original blob、EXIF orientation、width/height、mime、hash。
- enhancement params：exposure、contrast、white balance、denoise、sharpen。
- optional cleanup mask/version。

### Rectification

- facade quadrilateral：图像坐标四点，顺序 TL/TR/BR/BL。
- rectified width/height pixels。
- `H_image_to_plane` 与 `H_plane_to_image` 3×3 homography。
- confidence、created_by、manual_adjusted。

OpenCV：`getPerspectiveTransform(srcQuad, dstQuad)`；对点使用 homogeneous coordinate 后除以第三分量。

对任意点 `p=[x,y,1]^T`：

```text
q = H × p
x' = q0 / q2
y' = q1 / q2
```

若有多于四个可靠对应点，使用 RANSAC `findHomography` 并保存 inlier mask/reprojection error；不同朝向墙面必须拆成不同 plane。

### Measurement

- real length decimal。
- unit：INCH/FOOT/MM/CM/M。
- image endpoints P1/P2。
- rectified endpoints `H × P1/P2`。
- `pixels_per_inch = rectified_distance_px / real_length_inch`。
- confidence、label、is_core。

若参考线不在 façade plane 或被错误透视，标记 low confidence 并要求第二尺寸校验。

### SignSpecVersion

- type：CHANNEL_LETTER_FRONT_LIT（MVP）。
- physical width/height/depth。
- artwork_version_id、SVG viewBox。
- face/return/trim material + color。
- illumination：NONE/FRONT_LIT；LED color。
- mounting：FLUSH/RACEWAY；standoff/depth。
- raceway width/height/depth/color。
- install elevation 和 rotation。

### Placement

- anchor x/y in rectified plane。
- physical width/height 或 scale locked to one dimension。
- rotation、z-order、occlusion mask。
- derived rectified bounds 和 projected image polygon。

## 3. Pipeline

### Step 1 — Normalize

- 自动应用 EXIF orientation。
- 保留 original；处理副本转 sRGB。
- 最大工作边 4096 px；所有坐标同时保存 normalized 0–1，避免缩放丢失。

### Step 2 — Rectify

- 用户拖四点形成 façade plane；自动线段检测只做建议。
- 输出正视工作画布和 homography。
- QA：四边形面积至少占原图 10%；无自交；matrix condition number 不超过设定阈值。

### Step 3 — Calibrate

- 用户在线段两端打点并输入真实长度。
- 将两点映射到正视画布后计算 pixels_per_inch。
- 若有第二参考尺寸，计算 predicted vs actual error；>2% 提醒重新校准，>5% 禁止 firm dimension。

### Step 4 — Cleanup（可选）

- 用户以 points/box/brush 粗画 remove mask；promptable segmentation 只生成候选边界，用户可 add/subtract；独立 keep mask 保护窗框、砖缝、檐口、门和相邻招牌。
- mask 做 close/open、hole fill、small-island removal、feather；保存原始与处理后 mask。
- inpainting 只作用 remove mask，并用 keep mask 锁定窗、门、砖缝、檐口。
- 输出 clean plate 和差异热图；用户接受后才成为 PhotoVersion。
- 失败回退：手动 clone/patch 或保留 before 并继续概念层，不阻塞整个项目。

```text
CleanupJobInput: photoVersionId, removeMaskId, keepMaskId,
                 prompt?, modelProfile, seed?, idempotencyKey
CleanupJobOutput: cleanAssetId, differenceAssetId,
                  changedOutsideMaskRatio, edgeBreakScore,
                  modelVersion, params, status
```

### Step 5 — Build deterministic sign layers

- SVG 按 physical width 换算到 rectified pixels。
- Channel letters 生成：face mask、return extrusion hint、trim stroke、shadow、raceway、LED mask。
- 文字先转 path 再渲染，避免服务器字体差异。
- 所有 color 同时保存 supplier/color code 和 display sRGB approximation。

### Step 6 — Day render

- face：base color + 轻微环境亮度/材质纹理。
- return：依据假定光向量和 depth 生成可控暗面。
- contact shadow：mask offset + blur，强度与 façade luminance 关联。
- projection：先在 rectified canvas compositing，再用 `H_plane_to_image` warp 到原照片。
- occlusion mask 最后应用，使雨棚/柱子可遮挡招牌。

建议参数全部结构化保存：`light_direction`、`ambient_intensity`、`return_shade`、`contact_shadow_offset_px`、`shadow_blur_px`、`shadow_opacity`、`material_texture_id`。同样输入必须可重建，不把视觉结果只留在 prompt。

### Step 7 — Night render

- **标准灯箱例外（2026-12-31 负责人批准）**　DAY 与 NIGHT 的箱面均从同一份冻结图稿和 Placement 直接渲染。只计算一次源照片坐标中的四边，压边、开口、文字与图形共用该坐标。仅箱体后侧、支架、接触阴影与受光可以延伸到面板之外。模型提供环境与光照参考，不以其生成的箱面作为几何依据，不缩放、拉伸或挪动候选灯箱。内照只从开口透出，保留油墨与压边，关灯时不生成自发光。最终像素在登记候选前检查，建筑、原图、历史版本、独立复核与计费约束不变。此例外不适用于换面或其他招牌类型。
- 其余招牌的 NIGHT 以原始整张场景照片、冻结 Artwork、Placement 和已接受的 DAY 招牌几何为同一次图像模型请求的输入；模型在一张完整结果中统一完成全场景夜间曝光、立体招牌、全部大小字发光、墙面反射与接触阴影。不得预先用程序单独压暗背景、裁切夜景招牌区域后拼接，也不得在生成后补画光晕。
- **场景一致性硬约束：** DAY/NIGHT 必须沿用同一 clean plate 的相机、构图、建筑细节、可见物件数量、轮廓、位置、比例与遮挡关系。NIGHT 只允许改变曝光、色温、反射、已选招牌灯光和受光衰减；不得删除、添加、替换或移动窗、门、植物、车辆、墙缝、屋檐等非目标内容。
- 灯光需求在结构化 SignSpec/Prompt 中给出，全部可见大小字由同一次模型生成；Face 保留 Logo/path 轮廓。除上述标准灯箱外，程序仅对完整候选做结构、背板、光照和 AI 视觉 QA，不修改候选像素。
- 不把建筑窗户自动全部点亮，除非用户选择。

Refine 保留冻结 Artwork path、Placement 与场景来源；生成完整新候选并验收，不把局部夜景贴回旧图。标准灯箱重做的视图同样从冻结图稿渲染。

### Step 8 — Drawings

- Dimension drawing 从同一 SignSpec/Placement 生成，不从图片 OCR。
- 标注：overall W/H、baseline/install height、reference dimension、quantity。
- Cross-section 用按 sign type 的 SVG template，绑定 face/return/trim/depth/mounting/raceway 字段。

### Step 9 — QA

- SVG path hash 与 ArtworkVersion 相同。
- 输出宽高与 SignSpec 误差 <0.1%。
- 参考尺寸 round-trip 误差 ≤2% 才标 `FIELD_CALIBRATED`。
- 检查 projected polygon 在图内、alpha 边缘、异常透视、建筑差异区域。
- DAY/NIGHT 与 clean plate 比较非招牌区域的边缘结构及局部覆盖；发现环境轮廓新增、缺失或位移时拒绝结果。Night 曝光变化允许通过，不要求亮度逐像素相等。若原图墙面几乎无可比较边缘，单招牌 NIGHT 必须交给独立 AI 复核场景一致性；没有复核能力时不能发布。
- Cleanup 输出由累计 remove mask 限制可变像素；mask 外逐 RGBA 通道与原始基线完全相同。目标识别/遮罩不得吞并邻近环境物件。
- Cleanup/Refine 的 outside-allowed-mask difference 超阈值时进入 `NEEDS_REVIEW`。
- 非 Visual Only 的 concept 保存 reprojection error、reference round-trip error、第二参考尺寸 error；>2% 警告，>5% 阻止 Firm quote。
- 人工 `ACCEPT/REVISE` 是客户可见前的必经状态。

## 4. Version 与 Refine

版本是 DAG：每个 ConceptVersion 有 `parent_version_id`、inputs hash、change summary。

- 几何编辑：修改 SignSpec/Placement，重新 deterministic render。
- Cleanup refine：从指定 PhotoVersion 分支，不改 SignSpec。
- Visual refine：只允许阴影、曝光、材质；禁止改变 logo path、position、dimensions。
- “composition lock”通过固定 PhotoVersion、Rectification、Placement polygon、ArtworkVersion hash 实现，不靠 prompt 承诺。
- Refine 后重新验证 artwork path hash、projected polygon、W/H 和 outside-mask difference；失败时保留候选输出但不得替换 accepted version。

## 5. Job Contract

```text
RenderJobInput {
  organizationId, projectId, photoVersionId,
  rectificationId, measurementSetId,
  signSpecVersionId, placementId,
  requestedAssets: [DAY, NIGHT, DIMENSION, CROSS_SECTION],
  idempotencyKey
}
```

每步输出 blob ID + sha256 + metadata。Workflow 可重试，数据库写入使用 idempotency key/upsert。进度事件：VALIDATING、RECTIFYING、CLEANING、COMPOSITING_DAY、COMPOSITING_NIGHT、DRAWING、QA、DONE。

## 6. MVP 不做

- 从一张无参考尺寸照片自动猜真实尺寸。
- 生成模型重画 logo/字形。
- 从渲染图反推 BOM。
- 一次支持所有 sign types。
- 宣称效果图等同 permit/fabrication drawing。
