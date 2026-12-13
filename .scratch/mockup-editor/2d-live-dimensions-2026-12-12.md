# 2D Logo 实时尺寸与 Cleanup 复核

范围为 Mockup 当前照片的 2D Artwork 和 Sign Specifications。Owner 为 Codex。此记录是本轮排查与验证证据，不维护编号任务状态。

- OBSERVED 线上当前照片显示 1ft grid，Composition 为空，生成读取 job 为 null。Cleanup 读取返回 200、AI_CREDENTIAL_MISSING、sourceCurrent 和 writesApproved 均为 true。已授权仅补生产开关并重新部署现有线上版本。
- INFERRED 规格卡缺失 2D 摆放信息时，统一的参考测量提示不能说明标尺确实缺失。
- OUR DESIGN 依据 [画布尺寸](35-survey-core-measurements.md)、[可见边界](45-tight-2d-artwork-bounds.md) 与 [测量规范](../../docs/templates/mockup-pipeline-spec.md)，首次上传、缩放或切换照片后从原图、可见内容和当前照片的 Core 标尺更新宽高、面积与正视图。未标定不输出实测值，不伪造生成、报价或 CAD。保存结果优先。无新增 Vuely 行为主张。
- 验证先复现规格卡空值，再检查真实组件的上传、尺寸编辑、照片隔离、透明边界、缺标尺和保存结果。部署与本地代码隔离，不触发付费生成。其他生产变量仅按名字与用途清点。

## 2026-12-12 生产核对

- OBSERVED 上海时间 11:44:40 的旧版本早于 11:49:26 添加的 Gemini 凭据，Production 当时缺少 `CLEANUP_WORKER_ENABLED`。按用户授权，执行 `vercel env add CLEANUP_WORKER_ENABLED production` 开启后，执行 `vercel redeploy dpl_4RvYcuSYL8v9qzTa2mBrvKnkFG7c --target production --scope signflow2`，均退出 0。只复用线上源码，无本地上传、变更其他开关或数据库操作。
- OBSERVED `vercel inspect signflow.cn --json` 和 `vercel env ls production --project signflow --scope signflow2` 退出 0。11:55:54 创建的 `dpl_C1t2YrUZKoqvDTPLPj5yDfco9Zrt` 为 READY，生产域名已指向该版本。登录态现有页面可见 Cleanup 主操作可用，菜单可展开。未发起付费检测或生成，未验证模型产出和账单。
- OBSERVED 按变量名核对，生产具备 Gemini、Cleanup worker、Google Places、Supabase 客户端和服务端、Paddle Sandbox 所需名称。没有读取或记录具体凭据，未验证实际付费或生产收款。
- INFERRED 浏览器地图可选的 `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` 和 `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY` 在生产未设。[地图构造逻辑](../../apps/web/app/projects/project-map-model.ts) 在缺少浏览器 key 时使用 Google Maps 的 `output=embed` 路径，已在生产观察到地图可显示。地址搜索另用服务端 `GOOGLE_PLACES_API_KEY`。
- INFERRED 其余差异不阻塞本次操作。旧 Flux 路径依赖 `BFL_API_KEY` 和 BFL 评测、执行、QA 开关。当前 Cleanup 会话使用 Google。`CLEANUP_EVALUATION_*` 是限定范围的评测参数，`SIGNFLOW_CONTACT_EXTENSION_DIR`、`SIGNFLOW_CONTACT_PYTHON` 是本机路径。内部分发与复核路由依赖 `CRON_SECRET`，生产未设置且 `apps/web/vercel.json` 无定时任务。本次未启用旧提供商、评测或定时调度。未核验其他功能的凭据有效性。

## 2D 规格卡验收

- OBSERVED 本地 Chrome 复现首张带透明留白的 Logo 上传后有画布数据，规格卡仍无尺寸。旧逻辑仅读取已成功生成版本的 placement，未收到可编辑的 2D 尺寸。红测输出位于 `/private/tmp/signflow-2d-check.CHB3kFiG/red`，退出 1。对两个已保存 Logo 再追加一个的独立测试原先只得到两张卡，退出 1。
- OUR DESIGN 同一照片下按素材版本 ID 区分保存层和新草稿。宽高各取相应 Core 标尺，只有一条有效参考时等比换算。按原图像素、当前摆放和解码后的可见内容重算。草稿标明 2D estimate，未校准保持 VISUAL_ONLY。新增 Logo 各有独立卡片、正视图和元素行，切换照片、编辑、删除和刷新重读，不修改已保存的价格或导出数据。没有可归属的历史摆放时不补造尺寸。不变更付费 3D 生成流程。仅本地修改。
- OBSERVED 以本地 Next 服务、独立 Chrome 与隔离的测试接口验证，未对生产写入测试数据。单图初始 14.88 × 2.48 in，修改后 12 × 2 in。已保存图 12 × 4.8 in，追加两图分别为 7.44 × 2.48 in 和 8.27 × 3.31 in。缩放第二张至 6 in、刷新和移除后，其余尺寸保持。追加前后导出的 DXF 内容相同。五视口无页面横向溢出，新增多图场景无控制台和页面错误，包括焦点、方向键及 Reduced Motion。证据见 [1440](evaluation/2d-live-20261212/specifications-1440.png)、[1280](evaluation/2d-live-20261212/specifications-1280.png)、[768](evaluation/2d-live-20261212/specifications-768.png)、[390](evaluation/2d-live-20261212/specifications-390.png)、[360](evaluation/2d-live-20261212/specifications-360.png)。截图来自整段规格区域，固定导航条可能出现在长截图中。
- OBSERVED `apps/web` 下 `vitest run proposal-details proposal-cad-export proposal-price-client proposal-budget-persistence mockup-artwork-overlay-removal cleanup-controls mockup-dimensions survey-status-model cleanup-ui-model mockup-editor.test.tsx server-project-dependencies.cleanup.test.ts cleanup-session-http.test.ts --no-cache` 为 179/179，`vitest run project-map-model google-opportunity-map cleanup-session-runtime cleanup-session-provider --no-cache` 为 100/100，均退出 0。`tsc --noEmit --pretty false`、针对本轮变更文件的 ESLint、`git diff --check` 均退出 0。ESLint 提示项目根目录没有 Pages 目录，Next 提示未来版本的图片查询参数配置。
- OBSERVED `playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --workers=1 --timeout=60000` 退出 1，共 16 项通过、2 项失败。两个新增用例均通过，上传测试按真实字节 hash 提供图片后，裁剪去背景五个视口也全部通过。原始运行产物位于 `/private/tmp/signflow-2d-check.CHB3kFiG/final-browser`。与当前 diff 核对了七个运行时文件和浏览器用例的内容一致性。

### 既有回归问题

在独立目录重建基线 `99657c1`，执行同一文件的 `-g "Task 35 edits and removes|Task 41 keeps all"` 退出 1，两项失败相同，证据位于 `/private/tmp/signflow-2d-check.CHB3kFiG/check`。未修改这两处断言或对应 UI。

- CM 单位按钮中心点未命中。Owner 为 Mockup 前端，影响单位切换的自动验收。下一步在对应视口核对滚动位置及遮挡元素，解除条件为原点击断言通过。
- Mockup actions 实有 7 个按钮，用例预期 8 个。Owner 为 Mockup 前端与产品负责人，影响工具栏合同验收。下一步核实已验收操作清单，按确认的清单修复后重跑。规格卡本轮仅本地 IN_REVIEW，待产品验收和单独发布授权。
