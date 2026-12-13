# 2D 原始形状锁定与允许3D厚度

2026-12-13，Owner Mockup/Codex，用户未编号规则补充。

OUR DESIGN：所有3D生成DAY/NIGHT及文字/Logo组合请求必须保持冻结2DArtwork正面形状，包括圆角半径、曲线、比例、开孔、镂空与透明角部；圆角矩形不能替换成直角矩形。允许沿安装面法线增加厚度/侧壁、材质、光照、接触阴影及投影，并按同一墙面透视投影，不要求结果与2D屏幕轮廓逐像素重合。不能用默认箱体、边框或背板覆盖原有圆角/透明角。

OBSERVED：已有模板要求ARTWORK拓扑、字形与墙面透视一致，但没有明确禁止圆角变直角或默认框覆盖角部。只补提示词，不改Cleanup模板、不新增模型调用/拒收门/可见UI。

验收：普通及组合DAY/NIGHT四入口均包含形状约束和允许3D说明，原有透视及材质规则保持；定向prompt/HTTP合同、类型和生产构建通过。实图是否始终保形仍需授权图像验证，不用字符串断言冒充模型输出验收。

英文原文：

```text
ORIGINAL 2D FRONT-FACE SHAPE LOCK: Preserve the ARTWORK face contour, corner radii, proportions, holes and cutouts through wall-plane projection. Rounded rectangles must keep their rounded corners. Add 3D depth, returns and shadows behind the intact face; never square corners or cover them with a default cabinet, frame or backer. PLACEMENT_REFERENCE locks the confirmed front-face width, height, position and proportions; never scale it up or down for depth, shadows or composition.
```

中文：每个冻结的2D图形，其正面外轮廓、圆角半径、曲线、宽高比、孔洞、镂空和留白都必须在同一墙面透视投影下保留。圆角矩形必须保留圆角，不能替换成直角矩形，也不能用默认箱体、边框或背板遮盖透明角。可以按所选构造在完整正面之后增加立体厚度、侧壁、材质明暗、接触阴影和投影；立体化不授权改变圆角、简化曲线或改写外轮廓。DAY和NIGHT保持同一原始正面形状。

OUR DESIGN：初版追加形状长段使5个组合prompt触发现有12000字符上限，未放宽限制；将新增形状及此前日光段去重精简后重测，保留核心约束，避免新要求造成无法发起生成。此前日光段语义保持，现行英文以源码为准。

用户继续明确：确认后的正面宽高、位置及比例不得在3D中随意放大/缩小。模板绑定PLACEMENT_REFERENCE和冻结placement；侧壁/厚度/阴影不计入正面尺寸，也不授权缩放正面。规格卡须继续读取确认尺寸，不从生成位图估算。组合旧REGISTRATION段去重并改“approximate”成已确认尺寸，不放宽12000字符上限。

OBSERVED：shape锁定四入口测试旧源码先红；早期追加稿5项因组合prompt实际12095字符被现有12000门拒绝，未上线，也未放宽上限。去重REGISTRATION说明和精简新增段后，`pnpm --dir packages/vertical-signage exec vitest run src/mockup-prompt.test.ts --no-cache` 为70/70、退出0；package tsc、两文件ESLint和diff检查退出0。普通/组合DAY/NIGHT均锁定原始轮廓及确认正面宽高；常见组合仍在12000字符内，超大组合仍明确失败。隔离生产构建退出0且两文件SHA逐项一致；没有混入取消/图层草稿。证据 `/private/tmp/signflow-latency.C9oYhp/shape-{lock-red,lock-length,size-green,size-types,size-lint,size-build}13.log`（文件名按实存）；新增其他UI工作仍在开发，不以此prompt构建声称完整生成链路或实图验收。
