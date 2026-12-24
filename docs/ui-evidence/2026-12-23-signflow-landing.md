# SignFlow 首页与机会地图呈现复核

2026-12-23 · IN_REVIEW · 当前分支 · 负责人为前端与 Product Owner

## 范围与对标

本轮沿用用户对当前项目直接优化的书面要求。先对照首页、业务组件与仓库约束，再用同一份公开目录核对地图，最后检查明暗模式和小屏。任务未编号，未另开台账。地图样式与入口由同一人集成，测试边界和可访问性并行只读复核。保留独立新建项目、登录、试用、订阅入口、权限、地图操作与原有数据契约。没有发布、外联、结账或数据库写入。

| 观察与来源 | SignFlow 约束 | 当前实现与验证 |
| --- | --- | --- |
| OBSERVED [Vuely 官网](https://vuely.co/) 首屏后的分段交互演示、提案纸张层次、方案对照与分栏 FAQ | 首页仅参考营销站。保留 SignFlow 建筑首屏、品牌、机会发现入口与独立创建项目路径 | OUR DESIGN 在七个招牌步骤前加入机会地图。滚动画廊、测量与前后对比、提案三页、示例流程、价格与 FAQ 使用同一对明暗主题。指南三个空链接指向已有演示。流程与业绩数字均为页面示意 |
| OBSERVED [Release Notes](https://vuely.app/release-notes) 演示中的紧凑工具条、圆角按钮、选中反馈与图像上的浮层 | [机会发现验收](phase-1-opportunity-discovery.md) 和 [地图约束](2026-12-03-discovery-contacts-rollout.md) 要求地图、列表和详情联动 | OUR DESIGN 复用已有业务地图与应用壳层。更新分数、聚合、选中双圈与卡片配色，保留原有 54/40/28 像素分级、可点击面积、收藏、详情和键盘操作。登录页无文件改动，主题变量排除登录容器 |
| INFERRED 建筑照片的天色与背光可以连接营销页和工作区 | 机会发现属于 SignFlow，未将其归为 Vuely 功能 | OUR DESIGN 暖白、暮蓝和铜色标记跨页面共享。修复侧栏计数与背景同色、小屏浮卡覆盖选中点和城市名与标记重叠 |

## 首页地图

OUR DESIGN 仅首页三处地图启用自绘矢量概览。公开目录使用既有 Austin 区域和 catalog 范围，无登录凭据。地图点来自带坐标及来源的查询结果。加载或来源延迟时显示底图和状态，不填入演示商家。门户不可用时仍保留原入口。

本地静态资源 `apps/web/public/landing/assets/austin.svg` 使用奥斯汀市 [街道中心线](https://maps.austintexas.gov/ArcGIS/rest/services/Shared/Property/MapServer/1) 和 [水域](https://maps.austintexas.gov/ArcGIS/rest/services/Shared/Environmental_1/MapServer/6) 的公开几何，按[市开放数据条款](https://datahub.austintexas.gov/stories/s/ranj-cccq) 标注来源。只保留简化线和水面，不引入新的运行时地图服务或依赖。街道使用全域主路、城区集散路和中心区支路，简化后的示意图不供导航或测量使用。

图幅中心为 30.27、−97.74，Web Mercator 第 13 级的 4096 像素正方形。第 9 至 13 级按现有地图的投影函数定位，保留 OpenStreetMap 道路细节及署名。放大至街道尺度或离开图幅后沿用已有底图。业务地图不添加该插画。调色不作用于文字、署名或按钮。

## 验证记录

本机证据目录为 `~/.codex/visualizations/2026/12/22/01a29b73-a232-7f70-bbb1-c77be85479fe/evidence/`。基线快照为 `d6408ee`。独立临时构建目录使用本轮源码和同一 public 目录，没有建立 Git 工作树。

| 检查 | 退出码与结果 | 证据 |
| --- | --- | --- |
| 改前缺少提案分页，320 宽选点后中心命中测试失败 | 1，已重现 | `lower-red.log`、`pin-red.log` |
| `next build`、`tsc --noEmit --incremental false`、本轮 TS/TSX 的 ESLint | 均为 0，根目录 ESLint 有 Next pages 路径提示 | `release-build.log`、`release-tsc.log`、`release-lint.log` |
| 在 apps/web 执行 `vitest run app src/lib/billing src/lib/auth src/lib/projects src/lib/sources/public-opportunity-http.test.ts --no-cache --maxWorkers=3 --minWorkers=1` | 0，2571 通过，2 跳过 | `release-web.log` |
| 传入临时构建目录执行 `npx playwright test tests/e2e/landing-visual.spec.ts` | 0，1440、1280、820、768、390、360、320 共 7 个视口。地图点中心可点击、选择跨主题保持、重置、跑马灯、键盘和减少动态效果、对比、翻页、价格、收益和 FAQ 通过。无横向溢出或控制台错误 | `lower-ui.log`、`lower-ui/` |
| `node opp-preview.cjs`、`node states.cjs`、`node placement-check.cjs` | 均为 0，7 视口的地图和列表、选中、收藏、详情、焦点、主题持久化，2 组加载及延迟状态，63 种定位组合 | `release-cards.log`、`release-states.log`、`city-pin.log` |
| `node austin.cjs discover gallery proof` 和 `node film.cjs` | 0，实际首页响应 200，保留三个结账按钮和状态节点。公开目录只读响应 200，截屏只展示汇总点位 | `release-home.log`、`release-movie.log`、`austin-1440-dark-discover.png`、`signflow-map-review.mp4` |
| `git diff --check` 限本轮文件及 `cmp prototypes/signflow-landing-page/index.html apps/web/public/landing/index.html` | 均为 0，首页源码与运行副本一致 | 运行副本 SHA-256 为 `d0b0c6cb8e32a0a3fe110ccb8ac73e842360d81a6f78a7347bb16b076a209119` |

## 未闭合项

- OBSERVED 自动浏览器使用本地纯色瓦片，交互用例使用合成商机。录屏与首页截图使用公开目录和自绘图层。前端负责人需在普通浏览器核对真实 OSM 街道层的对比度与可用性。没有以截图代替真实租户、登录或付款验收。
- OBSERVED `node --test prototypes/signflow-landing-page/landing-app-integration.test.mjs` 退出 1，6 通过、2 失败。基线 `pre-landing.log` 中三项失败，已消除副本不一致。剩余为首页冻结摘要与当前稿不同、既有 `apps/web/app/icon.svg` 缺失。Product Owner 确认新稿后才能更新摘要。前端负责人需核实 favicon 约定后复跑，见 `city-frozen.log`。未改动冻结测试。
- OBSERVED `node --test scripts/db/*.test.mjs scripts/g1/*.test.mjs scripts/verify-workspace.test.mjs` 退出 1，442 通过、5 失败。与 `baseline-db.log` 同名的五项迁移一致性检查仍失败，见 `city-db.log`。数据库负责人需核对声明源和已部署历史，单独处理后复跑。本轮未改数据库，未修改失败断言。
