# Sign 5：残留投影阴影与生成色调偏移分析

日期：2026-11-01  
范围：只读分析 Sign 5 / Photo 20 已保存的 Cleanup version 14（job 74 REFINE）；未改源代码、未请求浏览器或云端、未调用 Gemini、未修改图片。

## 已观察（OBSERVED）

- `.scratch/cleanup-sign-removal/sign5-version14-wall-tone-analysis-2026-10-28.json` 记录了原图与 version 14 的 447×447 sRGB 图像像素测量。整图 After−Before 平均亮度为 `-9.54`，但该值被原招牌和发光光晕的移除严重混淆，不能单独证明 After 整体被压暗。
- 同一记录中，上方墙带变化为 `-5.19`，下方墙带为 `-7.52`；After 下方墙带比上方墙带亮 `1.87`。下方 12% 像素中有 `83.3%` 的 RGB 变化落在 4–12 级，说明存在广泛的低幅变化，但这个统计本身不识别变化来自残影、去除招牌照明还是模型重建。
- 版本 14 的纹理检查为 `INCONCLUSIVE`（`textureEnergyRatio=null`，原因 `REFERENCE_ENERGY_BELOW_FLOOR`）。`accepted=true`、`seamJump=0.56` 和 `toneStep=0.24` 不能替代纹理或阴影真值验收。
- version 14 记录为 direct full-frame model edit。当前 worker 的对应分支把整张图和无 mask 请求交给模型，并把 `qaReport.mode` 标为 `FULL_FRAME_MODEL_EDIT`、`outsideChangedPixels=null`（`apps/web/src/lib/projects/cleanup-session-worker.ts:544-605`）。相比之下，同一 worker 的 masked 分支会限制合成到授权区域；这两种模式的 QA 含义不同。
- 提示词要求移除招牌的完整投影阴影及灯光影响，并重建同材质、同平面的墙面；但提示词不是模型实际识别边界的证据。全图分支没有保存可单独检查的语义阴影轮廓。参见 `supabase/schemas/80_cleanup_illuminated_sign_prompt.sql:7-8`。
- 本地对比图 `.scratch/cleanup-sign-removal/sign5-wall-tone-comparison-2026-10-28.png` 可观察到招牌和明显光晕已去除；图上没有明显可辨的招牌轮廓阴影。该图是对比展示产物，不能据此判定低对比阴影是否残留。

## 判断（INFERRED）

现有证据**不能确定**墙面低幅变化究竟是原招牌投影阴影残留、原招牌发光造成的亮度被正确移除，还是模型在全图重绘时产生的色调/曝光漂移。当前图像也没有明确的招牌形状阴影可见证据；“下方更暗”不能由全图均值推出，因为 After 的下方墙带反而比上方亮 `1.87`。

需要区分两种检查：质量分数是在生成后的图像变化上算出来的；它不是模型识别/去除范围。由于 version 14 是无 mask 的全图编辑，无法通过版本 QA 回答模型是否漏识别了阴影。

## 最小只读判别动作

复用 Sign 5 Photo 20 原图和 version 14 的**原始像素资产**（只读获取，不触发任务），人工标出原图中招牌/光晕、疑似投影阴影足迹，以及同一墙面上相邻的未受光控制小块；排除文字、发光笔画和高光。对候选区与控制区按同高度、相同材质配对，比较 After 的低频亮度/色度偏差和候选阴影边缘轮廓：

- 若 After 中仍有与原图阴影边缘空间对齐、且明显强于相邻控制区的局部暗带，支持“投影阴影残留”。
- 若候选区与控制区呈相近的宽范围偏移，且没有与原图阴影轮廓对齐的局部暗边，支持“全图生成的色调变化”或光照移除带来的整体变化。

这只能给出证据强弱，无法在没有同场景、同曝光的无招牌干净底图或人工标注真值时做到确定归因。测量前先确认 exact source/after 版本 hash 对应 Photo 20/version 14；不要使用缩放截图替代原始资产。若只允许现有离线文件、无法再读取原始资产，则当前对比 PNG/JSON 已是证据上限，不能进一步判定。

## 复核依据

- `.scratch/cleanup-sign-removal/tasks-1-16.md`：#1/#10 当前状态及 Sign 5 真实验收边界。
- `.scratch/cleanup-sign-removal/sign5-version14-wall-tone-analysis-2026-10-28.json`：version 14 像素与质量测量。
- `apps/web/src/lib/projects/cleanup-session-worker.ts:544-605`：无 mask 全图编辑结果的验证/QA 分支。
- `supabase/schemas/80_cleanup_illuminated_sign_prompt.sql:7-8`：发光招牌和投影阴影提示词要求。
