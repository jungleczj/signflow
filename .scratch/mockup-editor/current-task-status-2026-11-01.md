# Cleanup / Mockup 编号任务进度（更新于 2026-11-09）

本台账覆盖编号 1–49。状态只表示当前证据支持的进度；本地夹具测试不等于真实 Gemini 图片验收，负责人报告迁移已执行也不等于只读后检通过。下方主表是 2026-11-09 状态快照；此后有日期的追加记录更新相应编号状态，不能用旧快照覆盖较新的验收结论。

**总计：15 项 DONE、18 项 IN_REVIEW、9 项 IN_PROGRESS、1 项已取消、6 个编号没有独立任务记录。**

- DONE：实现、相关验证和既有验收条件已记录。
- IN_REVIEW：已有实现或分析，仍需产品视觉验收、真实结果核对或云端后检。
- IN_PROGRESS：关键实现或定向验收仍在进行。
- 16 已取消；22、25、33、34、36、37 没有独立任务记录。46 是“Sign 1 未擦除时生成 3D Mockup”，按现有证据继续推进。

## 逐项状态

| 编号 | 任务                                            | 状态            | 当前证据与下一步                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---: | ----------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|    1 | 发光招牌和光照范围擦除                          | IN_REVIEW       | Sign 5 保存的版本 14 已去除招牌和明显光晕；弱阴影、色调与纹理仍不能判定，需要质量验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
|    2 | 切换照片保持同一个后台任务                      | DONE            | 延迟任务的 A→B→A 夹具验证同一 job、无取消或重复提交；切回读取同一任务。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
|    3 | 状态刷新错误处理                                | DONE            | 503 后恢复的夹具与登录页只读检查通过；恢复时不重新提交 Cleanup。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|    4 | Cleanup 下拉对话框提交                          | DONE            | 可见按钮和键盘提交已通过页面与夹具检查。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|    5 | 离开照片时后台继续运行                          | DONE            | 切换照片只停止页面观察，不取消后台 job；A→B→A 夹具通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|    6 | 任务完成后切回撤销遮罩                          | DONE            | 切回时重新读取任务，完成则显示已保存 After；夹具通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
|    7 | Original 恢复进度英文文案                       | DONE            | 延迟恢复时显示 Restoring the original photo…，夹具通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|    8 | 拖动对比条时 Before 不黑屏                      | DONE            | 原图延迟或失败时 After 保持可见；真实 Sign 5 对比两端曾通过只读检查。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
|    9 | Before/After 冷加载 ≤1.5 秒                     | IN_PROGRESS     | Before 基线复用与当前照片/版本匹配的直接签名 Storage URL，避免重复 assets 代理。真实禁缓存样本 8.52→6.35 秒；工作区 API 约 2.0–2.8 秒，其中签名 URL 0.86–1.09 秒，显示图下载/解码约 1.1–2.0 秒。只读代码追踪发现工作区先完成 auth/member、workspace 读取，再等待全部签名 URL 返回，只优化浏览器解码无法达到 1.5 秒。预热/解码 3 项 fixture E2E 历史通过；需在登录浏览器做 3 次冷读并用 Server-Timing+CDP 分离签名、传输和解码后再确定下一步。本轮无新真实计时。                                                                                                                                 |
|   10 | 墙面颜色、曝光与纹理无缝融合                    | IN_REVIEW       | Sign 5 的纹理检查为 INCONCLUSIVE；仍需可判定的同墙面对照和产品质量验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   11 | Original 快速显示                               | DONE            | 页面立即显示基线图，持久恢复在后台执行；夹具验证通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
|   12 | 新照片切换后 Cleanup 可立即点击                 | DONE            | 未处理照片不等待旧任务状态才能启用；相关状态测试通过。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
|   13 | Cleanup could not finish 频繁报错               | DONE            | 对模型请求、worker、保存、刷新链路的失败处理已有定向测试；观察到新的真实失败时需重新立项。                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
|   14 | Cleanup 通用失败提示复发                        | DONE            | 失败保留当前图并提供可关闭提示；成功不显示后台内部状态。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   15 | 切图时 Loading latest image… 过久               | IN_PROGRESS     | 已保存 After 与匹配的 Before 基线使用直接签名地址，缩略图用授权 128×96 变体；A→B→A 夹具通过。新增按 project/sign/photo/job/cleanup 版本键控的授权 GET+解码 promise 缓存 helper（本地提交 1452c0f，helper 测试 7/7）；编辑器缩略图预热和已选照片复用尚在集成。真实 Sign 5→4→5 历史计时约 8.9 秒 / 3.1 秒，目标 250ms / 1.5 秒未达；本轮没有新的分段耗时。 |
|   16 | 原 Stitch 独立页面                              | 已取消          | 用户取消独立页面；有关长页面内容转入 19。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
|   17 | Sign 5 墙面色差与弱阴影分析                     | IN_REVIEW       | 按要求仅完成只读分析，没有改图或代码；现有像素不能证明弱阴影是否残留。见下方分析链接。                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
|   18 | 提交可回退的本地版本                            | DONE            | 本地检查点提交 11bb226；未推送。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|   19 | Mockup 长页面复刻与上传入口                     | IN_REVIEW       | Composition 等区块与上传已接入；五视口夹具通过，仍待 Project 11 的产品视觉验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|   20 | 旧 mockups 链接转到 details#mockups             | IN_REVIEW       | 3000 端口登录态 Chrome 已落到目标地址并看到 Mockups；仍待产品验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
|   21 | 下拉、开关、色卡交互                            | IN_REVIEW       | 本地交互测试通过；视觉一致性待产品验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   22 | 按所选属性重建 3D 招牌                          | IN_REVIEW（P0） | DAY/NIGHT 请求沿当前照片、Artwork、属性和位置传递；NIGHT 使用同任务已验收 DAY 图作 CURRENT_RENDER，提示词补强跨组件色彩隔离、DAY/NIGHT 几何一致及原图/擦除底图环境一致。提示词 45/45、生成 HTTP/provider/worker/input 46/46、DB 静态合同 5/5、typecheck/lint/Prettier/diff-check 通过；本轮未调用 Gemini。自动 QA 不验证招牌内逐像素位置/颜色，真实图片仍待人工验收。                                                                                                                                                                                            |
|   23 | 黑色图片底板、角落控件与对比条                  | IN_REVIEW       | 五视口夹具及 20 项定向测试通过；真实页面视觉验收待办。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
|   24 | Day/Night 切换与夜景质量                        | IN_REVIEW       | Composition 的“额外生成夜景”现在只控制后续生成；图片区工具栏只切换当前照片已保存的 DAY/NIGHT 图。显式关闭后不会因旧 nightUrl 再次提交夜景；照片默认预览读取该照片保存的生成选择，不读项目级偏好。2026-11-05 最新定向 5 文件 48/48；与任务44合并的 7 文件生成/读回回归 72/72，typecheck/ESLint/Prettier 通过。真实 oblique 生成视觉验收待完成。                                                                                                                                                              |
|   25 | 无任务记录                                      | —               | 没有独立需求或验收合同。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   26 | 修改属性后重新生成                              | IN_PROGRESS     | 本地只改 face color 会改变幂等键；HTTP 合同证明颜色、提示词和命令 hash 均进入新 job 输入，相关 24 项无付费测试通过。现存真实失败任务仍缺安全 `error_code/trace_id` 与首失败阶段；属性是否被图片模型实际遵循也未被自动 QA 检查。继续用现存任务日志和已保存图片定位，不重复付费调用。                                                                                                                                                                                                                                                                              |
|   27 | 点击照片放大看细节                              | IN_REVIEW       | 五视口 Playwright 验证图片点击、悬停按钮、键盘操作与对比条；待产品视觉验收。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
|   28 | 2D 删除与 3D 控件调整                           | IN_PROGRESS     | 2D × 跟随 Logo，3D × 已移除；夹具通过，云端生命周期迁移与恢复后检待办。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
|   29 | 上传 Artwork 只绑定当前照片                     | IN_REVIEW       | 本地照片范围及生成约束已接入；负责人报告运行迁移，仍缺云端后检与真实上传/切换/重载验收。迁移覆盖旧照片投影可能造成缩略图重复，修正见下方。                                                                                                                                                                                                                                                                                                                                                                                                                       |
|   30 | Day/Night 与 Group 同高                         | DONE            | 桌面与手机视口尺寸检查已记录。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
|   31 | 生成后 Adjust 位置和尺寸持久化                  | IN_REVIEW       | 改动时提交一次、未改动时不提交、读回保存位置；云端迁移后检和真实图片效果待办。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
|   32 | 3D 结果同步上游状态                             | IN_REVIEW       | 组织内所有项目共用投影；负责人报告迁移已运行，Project 11 读回 3 个 mockup。新增覆盖“未 Cleanup 直接生成”的列表/详情读模型状态：成功结果可见，排队/运行/失败状态可见，旧原图结果在 Cleanup 版本改变后失效；读模型测试 48/48 通过。产品视觉验收待办。                                                                                                                                                                                                                                                                                                              |
|   33 | 无任务记录                                      | —               | 没有独立需求或验收合同。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   34 | 无任务记录                                      | —               | 没有独立需求或验收合同。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   35 | 2D 移动、删除、尺寸编辑与 Survey 尺寸           | IN_REVIEW       | 透明 PNG/SVG 的选框、删除叉和尺寸标签跟随可见 alpha 边界；首次双击进入蓝色尺寸编辑框。2026-11-05 修复移动模式 pointerdown 未选中 Logo 的缺陷；拖动后 `data-selected=true` 并出现 8 个缩放手柄，独立 3018 fixture E2E 由并行代理执行 1/1、定向 Vitest 34/34、typecheck/Prettier/diff-check 通过。组合用例的 photo2 `Expand` 失败已定位到 Task44 跨照片展开状态并修复组件逻辑，新增状态测试 2/2。390×844 窄屏碰撞现已实现为只挪动 `Overall` 到图片内最近空位，单位切换固定原位；新增函数测试 2/2、相关组件 44/44、typecheck/ESLint/Prettier 通过。更新后的五视口 Playwright 尚未运行断言：macOS 阻止 Chromium 子进程启动并 SIGABRT。跨设备持久化仍是本地草稿，真实页面暂缺可验收透明 2D Logo。 |
|   36 | 无任务记录                                      | —               | 没有独立需求或验收合同。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   37 | 无任务记录                                      | —               | 没有独立需求或验收合同。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
|   38 | Original 状态机分析                             | IN_REVIEW       | 只读分析指出现有行为与“有 3D 时回到擦除底图、无 3D 时回到原图”不一致；按分析任务要求尚未改代码。                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|   39 | Artwork 按照片还是按 Sign 绑定的分析            | IN_REVIEW       | 建议素材源保存一次，新上传默认只分配当前照片，跨照片复用通过素材库显式选择；尚未改 From Library。                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
|   40 | 当前照片独立上传、生成；未擦除也可生成          | IN_PROGRESS     | 前端、服务端、数据库本地实现已汇合；无 Cleanup 时请求传 null 并用当前照片作底图。Web 定向 83 项、提示词 43 项、数据库契约 6 项通过，类型检查及迁移校验通过；云端迁移 88/89 和真实页面验收未完成。见[任务合同](./40-photo-scoped-generation-without-cleanup.md)。                                                                                                                                                                                                                                                                                                 |
|   41 | 缩略图下方动作栏与 Artwork Crop/Delete 图标样式 | DONE            | 八个操作按钮已在 1440×900、1280×720、768×1024、390×844、360×800 浏览器实测；标签完整落在各自按钮内、单行、无页面横溢且全部启用。手机隐藏装饰图标；360px 字距微调 0.15px。五视口截图见 `.scratch/mockup-editor/evaluation/task41-toolbar-*.png`。用户对五视口视觉验收回复“无需修改”，据此关闭。 |
|   42 | 照片级 Artwork、无擦除生成与替换 3D 确认        | IN_PROGRESS     | Schema90 照片事务、旧 3D 确认与普通 Upload/Add another 的预检/取消保护已有本地实现；编辑器定向测试 18/18 通过。新增 schema100：start 拒绝失效照片 assignment，claim 先取照片锁、复核 assignment 后才进入 RUNNING；Task42/既有 DB 合同 14/14、`pnpm db:validate` 与 diff-check 通过。schema100 云端尚未部署/后检，未运行 Gemini 或上传。照片切换与真实云端事务行为仍待完成。执行材料见[Schema 100 rollout](./owner-task42-active-artwork-guard-rollout-2026-11-05.md)和[只读后检](./owner-task42-active-artwork-guard-postcheck-2026-11-05.sql)。|
|   43 | Artwork 裁切与移除背景弹窗                      | IN_REVIEW       | 裁切/保存/Reset/取消/关闭/Escape、五视口与去背景像素处理已有 fixture 覆盖。去背景未移除像素或输出全透明时不上传、不覆盖原 Artwork。2026-11-05 最新复核的 Crop/Save/Overlay Removal 定向 Vitest 3 文件 19/19；Web typecheck、目标 ESLint、Prettier 与 diff-check 通过。未发现弹窗/照片级保存限定文件中的额外本地缺陷。真实 Storage/RPC 持久化、云端回读、真实照片刷新/A→B→A 与活动 3D 替换仍未验证；fixture 不替代云端验收。不触发 Gemini。见[任务合同](./43-artwork-crop-and-background-removal.md)。 |
|   44 | 选中已生成 Mockup 时展开其 Composition          | IN_PROGRESS     | 本地展开状态与字段恢复合同通过。2026-11-05 真实浏览器只读选择 Sign4、Sign6，并在 Sign6 刷新：照片和 After 画面显示，但 Composition 仍为空态，未显示已保存参数；这是当前可复现的 live 差异。此前负责人回传的查询显示 Sign6 有 SUCCEEDED 行和 spec/nightView 快照，但当前指针/read RPC 新鲜后检尚未确认，不能判断是云端 current/readback 还是页面加载原因。Sign4/6 的照片级 assignment/源 Artwork 仍有缺项。未触发 Cleanup、Generate、上传或 Gemini；后续先核对 readback 当前指针/接口，再修真实边界。Text Lines/Add Line 不在原任务范围。见[任务合同](./44-selected-mockup-composition.md)。|
|   45 | 双击 2D Logo 显示尺寸胶囊并贴合可见边界         | IN_REVIEW       | 已定位并修复真实读取根因：Storage 默认 Brotli HEAD 不带 Content-Length/Accept-Ranges，服务端 HEAD 与 Range 改用 `Accept-Encoding: identity`。真实 Sign1 页面可双击显示尺寸胶囊；但该素材 alpha 接近全幅，不能验收用户报告的紧边界。alpha 扫描按可见像素生成紧边界，PNG/SVG 解码用例新增 8/8；低透明杂点阈值与失败保护的既有 49/49 复核仍通过。已检查 repo 与 scratch，没有找到用户报告截图对应的原始 DeepSeek PNG/SVG；真实同图核验仍待完成。见[任务合同](./45-tight-2d-artwork-bounds.md)。 |
|   46 | 无 Cleanup 时也可生成 3D Mockup                | IN_REVIEW      | 无 Cleanup 的当前原图 + 当前 Artwork/属性已在 Sign 1 做真实生成；job18 成功保存 DAY/NIGHT，并在真实页面刷新后按当前 job ID 显示保存的 DAY 图片。定向 Vitest 6 文件 89/89、数据库合同 5/5、typecheck 通过；只读浏览器验收截图与 JSON 见 `evaluation/runs/task46-sign1-no-cleanup/`。仍需分离 interleaved 编辑器改动后提交本任务，并跟进照片级 GET 返回空的问题（已用授权工作区 currentJobId 读回兜底）。
|   47 | 夜间 3D 招牌发光并向外渐暗                   | IN_REVIEW       | 已实现 NIGHT LED 定向加光与局部近/中/远亮度 QA；像素回归覆盖自定义灯光颜色和渐暗，仍需用新生成的真实夜景图由负责人目视验收。旧 job 21 不作为本次修复验收。 |
|   48 | 无法更新 Mockup 的失败诊断与修复             | DONE            | job 19 的 Provider FETCH/CONNECT 失败已与 trace 对应；代理启动修复后，同目标 job 20/21 成功生成并可读回。错误提示按安全错误码细化并显示 Reference ID；新失败须按新 trace 另行诊断。 |
|   49 | 夜间原图自动转换 DAY/NIGHT 并融合新招牌       | IN_PROGRESS     | 自动识别源图昼夜；夜间源图 DAY 提亮全场并关闭全部夜间灯光，NIGHT 保留原环境灯光，仅替换或新增 3D 招牌并使光晕自然衰减。Prompt、Worker QA 与局部光晕已有本地实现及定向测试，真实夜间源图的 DAY/NIGHT 成对视觉验收仍待完成。 |

## 2026-11-05 并行续查

- Task 43：本轮补上全透明去背景结果拦截，避免用空白 PNG 覆盖 Logo；定向 Vitest 3 文件 17/17、Web typecheck、目标 ESLint、Prettier 与 diff-check 通过。Playwright 能列出 4 个用例，但 macOS 浏览器启动失败使断言未执行。真实 Storage/RPC/A→B→A 仍未验收。
- Task 44：本地字段读取与 Composition 恢复链路复核通过；4 个 Vitest 文件 38/38、数据库静态合同 4/4、Web typecheck 通过。没有新鲜云端后检；当前目录未链接 Supabase 项目，且任务仍受云端数据阶段门约束。
- Task 45：三个目标 Vitest 文件 49/49 复核通过。仓库/临时任务目录中没有用户报告 DeepSeek Logo 的透明源 PNG/SVG，Sign 1 全幅 alpha 不能替代该素材的紧边界验收。
- Task 46：可见 Git 历史也未发现独立编号需求；继续保持未定义，不从“优先推进 43–46”推测产品范围。
- Task 46（2026-11-05）：负责人补充确认新店空门面也必须可直接生成，无 Cleanup 不得禁用按钮或要求先擦除。现有真实 job 16 的 `cleanupVersionId=null` 已被 worker 接收，后台夹具逐像素确认模型底图等于选中原图，并验证 3D 结果可保存；固定的 provider 失败原因无法由旧记录还原。定位并修复响应正文流超时器被提前清除；新增脱敏 provider 失败点/类别日志和 no-Cleanup 失败日志用例。发现并修复同一路由切换 Sign 后选中态保留旧 Sign 的问题。验证：定向 Vitest 64/64、无 Cleanup 数据库静态合同 5/5、Task40 fixture Playwright 2/2、Web typecheck、目标 ESLint、代码 Prettier 与 diff-check 通过。Playwright 命令：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/task40-photo-scope.spec.ts --workers=1 --reporter=line`；夹具断言无 Cleanup 的按钮可提交、仅发送当前照片、`cleanupVersionId: null`，且上传只影响当前照片。未触发付费模型调用。本轮本地服务已启动于 `http://127.0.0.1:3000`；Chrome 控制不可用，未执行真实页面 Generate/刷新验收。下一步：在当前登录页面对一个无 Cleanup 的新店照片做一次受控 Generate，核对新日志、3D 保存及刷新读回；若 provider 再失败，用新诊断确定连接边界，不再猜测 Cleanup 状态。

## 2026-11-05 本轮并行复核

- Task 43：全透明/无变化背景移除保护定向 Vitest 3 文件 17/17；Web typecheck、目标 ESLint、Prettier 均通过。3000 页面 HTTP 200。重新运行 Task 43/44 Playwright 6 项时，Chrome 子进程在首个测试断言前以 SIGABRT 退出，六项均未执行。真实 Storage/RPC 持久化仍未验证。
- Task 44：Photo-scoped Night View 写入、A→B→A 偏好隔离与 Composition 恢复定向 Vitest 4 文件 35/35；Schema 92 / postcheck 静态合同 4/4、`pnpm db:validate`、Web typecheck、目标 ESLint、Prettier 均通过。云端 readback 后检和 Sign 4/6 的真实 A→B→A/刷新仍未验证。
- Task 24/44 交叉缺陷已修：Composition 夜景生成开关不再改画布的 DAY/NIGHT 展示模式；图片区模式只依当前照片的预览选择和该照片冻结的生成偏好。旧生成含 nightUrl 时，明确关闭的新生成命令仍保持 `nightView=false`。
- Task 45：代码审查确认尺寸胶囊受 alpha bounds 就绪状态控制，双击选择路径和真实自然宽高已接入；本地没有用户报告 DeepSeek Logo 的透明源 PNG/SVG。现有截图含场景且不能验证源 Logo alpha 紧边界，任务继续 `IN_REVIEW`。
- Task 15：复核使用的真实耗时仍是 11 月 3 日历史样本（冷读约 6.35 秒、Sign 5→4→5 约 8.9/3.1 秒）；本轮没有新的真实计时，暂不据此改动图片授权和读取路径。
- 浏览器阶段：Chrome 标签清单可见 Project 11 路由，但 CUA 报告 Mac 锁定，浏览器读取不可用；只读 HTTP 冒烟 `/projects/11/mockups/new?signId=39` 返回 200 / 0.129 秒。Supabase CLI 仍缺 access token，未执行云端 SQL 或写入。

## 2026-11-05 追加进度

- **Task 15（IN_PROGRESS）：**编辑器已接入按照片/生成/擦除版本键控的预热缓存。缩略图 hover、focus、click 触发授权 GET 与 DAY 图像解码；切换到该照片时复用同一 promise。缓存 helper + 编辑器定向测试 27/27、typecheck、ESLint、Prettier、diff-check 通过；无 POST/Gemini。历史实测仍高于 250ms/1.5s，需重新采集真实热切换与冷加载分段耗时；编辑器含其他未提交改动，未单独提交。
- **Task 42（IN_PROGRESS）：**schema 100 在 start 与 claim 两处验证照片 Artwork assignment；claim 先取与上传相同的照片锁，再复核 assignment，避免旧照片素材进入付费生成。DB 合同 14/14、`pnpm db:validate` 通过；需负责人部署 migration 20261105110000 并回传只读后检。只读审查确认保留无 assignment legacy Artwork 的兼容分支是当前合同；另发现“同内容 legacy Artwork 被照片 B 上传复用版本 ID 后，照片 A 可能失去旧全局素材投影”的独立兼容边界，尚无线上数据证据，需另行分析，不在本次 guard 中擅改。
- **Task 44（IN_PROGRESS）：**只读真实浏览器重现 Sign 6 刷新后 After 图存在但 Composition 为空。当前最可能断点是云端 `read_mockup_generation` 未部署/未返回 `spec/nightView/artworkVersionId`；客户端会保留这些可选字段，UI 在缺少 `spec` 时按设计落入空态。既有负责人查询曾显示该 Sign 6 job 快照有这些字段，但查询中的 readback capability 为 false，需先用现有 capability postcheck 和照片级 GET 确认云端函数与 current pointer。Artwork active assignment 缺失是另一问题；不据此批量回填或改全局可见性。没有调用任何写操作或 Gemini。
- **Sign 1 新报错（并入 Task 40/26 诊断）：**真实反馈为 `Mockup could not be generated. Your saved image is unchanged.`；目前缺少该次已存在 job 的安全 `error_code/trace_id`，不能由通用 UI 文案断言模型拒绝或素材问题。下一步只读检查现有失败记录/服务端阶段日志，不重复点击 Generate、不触发付费请求。
- **Sign 1 诊断进展：**代码确认该句对所有非成功终态统一展示，UI 不足以定位根因；数据库读取 RPC 与 worker 已保留 job `error_code/trace_id`，阶段日志还保存失败环节。已准备[Sign 1 只读诊断 SQL](./owner-sign1-generation-failure-diagnostic-2026-11-05.sql)；云端 SQL 仍按本仓库规则由负责人执行，取得对应 job 和 trace 后才能判断失败阶段。

## 每项验收标准

以下标准定义“何时可以关闭该编号任务”。`IN_REVIEW` 仍需的人工视觉验收、真实数据验收或云端阶段门，以状态表的下一步为准。未找到独立需求的编号不虚构产品范围。

| 编号 | 验收标准                                                                                                                                                                                                                                                                                |
| ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|    1 | Sign 5 擦除后，招牌及其发光、投影影响范围一并消失；墙面颜色、曝光、纹理连续，门窗和其他场景不变；保存结果经原图/后图人工对照验收。                                                                                                                                                      |
|    2 | A→B→A 时原任务 ID 不变、后台继续运行，页面不再次提交 Cleanup；回到 A 后显示同一任务状态或其已保存结果。                                                                                                                                                                                 |
|    3 | 状态读取遇到 503、HTML 错误页或超时后可恢复并可关闭；刷新/重试不重复提交付费任务，失败有安全诊断信息。                                                                                                                                                                                  |
|    4 | 下拉对话框的提交按钮可用；Enter 可提交、重复操作不重复发请求，提交内容带当前照片及对话要求。                                                                                                                                                                                            |
|    5 | 切离照片不取消后台任务；服务端任务继续运行，切回后读取同一任务 ID 和进度。                                                                                                                                                                                                              |
|    6 | 切回时若任务已完成则遮罩消失并展示已保存 After；运行中才继续遮罩，失败显示可关闭的错误。                                                                                                                                                                                                |
|    7 | Original 执行期间显示 `Restoring the original photo…`，不用擦除进度文案；完成后显示规定的原图/底图状态。                                                                                                                                                                                |
|    8 | After 始终有可见底图；Before 延迟或失败不出现黑屏；对比条从左边界到右边界均可拖到头。                                                                                                                                                                                                   |
|    9 | 登录态下冷加载已保存 Before/After，从选择照片到资源下载并解码可见的端到端时间达到 1.5 秒目标；至少记录 3 次冷读的中位数及页面、签名、Storage、解码分段耗时。                                                                                                                            |
|   10 | 招牌与光照移除区域的色彩、曝光和纹理与未受影响墙面连续；建筑结构保持；由同一张原图和保存结果的可复核视觉对照确认。                                                                                                                                                                      |
|   11 | 点击 Original 后基线图片立即可见，不等待云端恢复完成；刷新后仍与该照片当前状态一致。                                                                                                                                                                                                    |
|   12 | 切到尚未处理的照片时，Cleanup 在照片首帧可见时即可操作；仅当前照片确有活动任务或输入缺失时禁用。                                                                                                                                                                                        |
|   13 | 真实 Cleanup 请求成功后保存并回读同一结果；失败保留当前有效图片、返回可追踪错误码/trace，有限重试且不无限等待；不为诊断重复付费。                                                                                                                                                       |
|   14 | 成功时不显示后台提示；只有失败展示可关闭、面向用户的错误；刷新不复现历史错误。                                                                                                                                                                                                          |
|   15 | 已保存 After 在切图 A→B→A 和刷新后直接显示，无原图闪烁；热切换目标不超过 250ms，冷加载沿用 #9 的 1.5 秒和分段计时。                                                                                                                                                                     |
|   16 | 已由用户取消，不再验收或实施独立 Stitch 页面；其页面片段需求归入 #19。                                                                                                                                                                                                                  |
|   17 | 只读分析提供可复核的墙色、弱阴影证据和结论；不改代码、不改图；明确标出无法从现有证据判断的部分。                                                                                                                                                                                        |
|   18 | 有一个可回退的本地 Git commit，包含当时验收过的版本且未 push；不得混入无关未完成改动。                                                                                                                                                                                                  |
|   19 | 所有 Mockups 页面都包含已指定的长页面卡片和可用上传入口；布局与 ZIP/截图对照，五个既定视口无横向溢出并由产品验收。                                                                                                                                                                      |
|   20 | 旧 `?stage=mockups` 地址可进入 `?stage=details#mockups`，保留既有数据和导航；相关下拉选择同步可用。                                                                                                                                                                                     |
|   21 | 指定下拉组件外观统一；每个开关可开关且状态生效；点击色卡能打开并选色，选择值正确保留。                                                                                                                                                                                                  |
|   22 | 使用当前照片、当前 Artwork 和用户属性生成并持久化 DAY/NIGHT；颜色、尺寸、位置和倾斜贴墙符合属性，夜间环境与示例一致；人工核对真实输出。                                                                                                                                                 |
|   23 | 黑色底板与照片等高；角落控件位于顶层，Before/After 位于图片左右外侧；边界半箭头可拖至两端且不重复画直径线、不缩图。                                                                                                                                                                     |
|   24 | Day/Night 开关与 Group 等高；白天不点亮招牌灯，夜间才点亮且背景约为晚 8 点、灯光从光源向外衰减；昼夜招牌几何、位置、尺寸、属性相同。                                                                                                                                                    |
|   25 | 没有独立需求记录，保持“无任务记录”，不自行扩展范围。                                                                                                                                                                                                                                    |
|   26 | 修改有效属性后，新任务的输入/spec/hash 与输出体现该属性并被保存；失败保留旧结果且后台提供错误码/trace；不重复付费调用来猜问题。                                                                                                                                                         |
|   27 | 点击照片可放大整张图，悬停提示符合要求；键盘可操作，五视口不溢出且对比条仍可用。                                                                                                                                                                                                        |
|   28 | 双击选中 2D Artwork 后删除按钮绑定该 Logo 并仅删除当前照片分配；刷新后删除仍有效；3D 区没有删除叉。                                                                                                                                                                                     |
|   29 | 上传 Artwork 只关联当前照片；A→B→A 和刷新后每张照片展示自身 Logo；生成只取所选照片的素材。                                                                                                                                                                                              |
|   30 | Day/Night 控件高度与 Group 控件一致，桌面和移动视口都对齐。                                                                                                                                                                                                                             |
|   31 | 对 3D 招牌执行 Adjust 后，DAY/NIGHT 位置和大小联动一致并持久化；刷新读回相同位置/尺寸；未改动时不发保存请求。                                                                                                                                                                           |
|   32 | 在任何项目生成 3D 后，上游 Project Details、Survey、Mockup 的计数、进度、阻断和可用状态均按公开契约同步；跨项目读回一致，不改变不可变提案。                                                                                                                                             |
|   33 | 没有独立需求记录，保持“无任务记录”，不自行扩展范围。                                                                                                                                                                                                                                    |
|   34 | 没有独立需求记录，保持“无任务记录”，不自行扩展范围。                                                                                                                                                                                                                                    |
|   35 | 2D 招牌双击后显示绑定的蓝框、尺寸和删除叉；可移动、等比例缩放、原位编辑尺寸并同步 IN/FT/CM/M/PX；按照片保存；五视口标签不裁切、不溢出。窄屏发生遮挡时只移动 `Overall` 标签，单位切换位置保持不变。                                                                                                                                                 |
|   36 | 没有独立需求记录，保持“无任务记录”，不自行扩展范围。                                                                                                                                                                                                                                    |
|   37 | 没有独立需求记录，保持“无任务记录”，不自行扩展范围。                                                                                                                                                                                                                                    |
|   38 | 有已生成 3D 时 Original 回到当前照片已擦除底图；没有 3D 时回到原始照片；照片切换和刷新遵守同一状态机。当前任务的交付先以状态机分析结论为准。                                                                                                                                            |
|   39 | 分析明确比较按 Sign/照片绑定的优缺点，并给出与已确认产品行为一致的默认规则；当前阶段只交分析，不提前改变实现。                                                                                                                                                                          |
|   40 | 上传覆盖/追加只影响当前照片；Generate 只提交当前照片和其选中 Artwork；无 Cleanup 时用当前照片生成，有 Cleanup 时用擦除图；A→B→A/刷新可读回；云端后检和真实页面验收通过。                                                                                                                |
|   41 | 所有 Mockup thumbnails 下方出现截图 1 的八个动作按钮并严格保持单行、无滚动条，完整标签可见；Composition 中每个 Artwork 行的 Crop 与删除控件采用截图 2 的图标式布局；不改变未要求的路由、后台流程或其他 UI。                                                                             |
|   42 | A/B 照片互不覆盖；当前照片有无 Cleanup 都可生成；当前照片已有已保存 3D 时上传新 Logo 必须先显示明确确认对话框，取消不改变任何状态，确认后只解除该照片的活动 3D 展示并将新 Logo 分配当前照片；旧 3D 结果不物理删除且可审计/回退。跨照片、刷新和服务端回读一致；不为验收重复调用 Gemini。 |
|   45 | 双击 2D Logo 后出现蓝色尺寸胶囊编辑态与蓝色选中框/缩放手柄；选中框紧贴透明像素边界，且比例取实际图像而非不一致元数据；胶囊数值来自 Core measurement，无测量时不编造；缩放、尺寸、删除叉都绑定当前 Logo；E2E 与当前页面验证通过。                                                        |
|   43 | 点击当前照片 Artwork 的 Crop 后显示截图所示 Edit Artwork 弹窗；裁切框可拖动和缩放；Apply Crop 输出并保存裁切图，Remove Background 使裁切区内与边缘连通的背景透明并保存，Reset Crop 恢复原始裁切范围，Cancel/关闭丢弃未应用修改；不调用 Gemini，不影响其他照片，键盘可用且窄屏不溢出。   |
|   44 | 选中已有 3D Mockup 的照片缩略图后，Composition 自动展开并显示该照片已保存的全部招牌参数；未生成照片保留自己的草稿；A→B→A 与刷新一致；仅切换照片不触发 Generate/Gemini。                                                                                                                 |
|   46 | Sign 1 未擦除时生成 3D Mockup；无 Cleanup 请求已被接收但 provider 失败；本地 Node 代理连通和 3000 服务已恢复，仍待真实图片生成成功及刷新读回验收。                                                                                                                                 |

## 标准来源说明

上述标准以用户编号需求、已批准的界面合同和现有阶段门为依据。#9/#15 的 1.5 秒来自既有性能目标；#15 热切换 250ms 是建议量化口径。其他本地化量化阈值以单项合同为准，不以合成夹具代替真实模型输出或负责人执行的云端后检。

## 当前关键待办

1. **22 / 24 / 31：**对真实 DAY/NIGHT 输出核验用户颜色、灯光、倾斜贴墙、位置与尺寸；提示词和合成图 QA 不能替代实图验收。
2. **26：**读取已有失败任务的安全错误码和 trace，再针对失败环节修复；避免为诊断重复付费生成。
3. **9 / 15：**采集当前图片读取路径的冷启动请求、Storage 传输和解码耗时，核对 1.5 秒目标。
4. **1 / 10 / 17：**Sign 5 的弱阴影、墙色和纹理证据仍不充分。
5. **28 / 29 / 31 / 40：**按顺序完成负责人云端迁移及只读后检，再做真实页面切图、重载与生成验收。
6. **19 / 20 / 21 / 23 / 27 / 32 / 35：**本地 UI 检查已有记录，产品视觉验收仍开放；35 的 390×844 碰撞需按已确认方向闭环：移动 `Overall` 标签、单位切换保持原位。
7. **43：**fixture 已通过，真实 Crop 保存与 A→B→A 尚未验证；需要可恢复的照片级验收，不能覆盖 Sign 5 当前已保存的 3D 结果作测试。

## 2026-11-02 本轮进展与证据边界

- **已观察（代码）：**Task 29 迁移把较新的 Mockup 照片投影换成旧版全照片版本查询；编辑器按工作区照片逐张画缩略图。因此派生版本可能形成重复缩略图。具体五张对应的云端记录尚未读取确认。只前滚修复见 [schema 88](../../supabase/schemas/88_mockup_photo_scoped_workspace_projection.sql) 与 [迁移 20261102100000](../../supabase/migrations/20261102100000_mockup_photo_scoped_workspace_projection.sql)；待负责人 dry-run、推送、后检及真实页面确认。
- **已观察（本地验证）：**缩略图投影修复的数据库契约测试 6/6、迁移校验通过；未执行云端 SQL，未删除照片行。
- **我们的设计（Task 40）：**新上传的 Artwork 归当前照片；Upload Artwork 覆盖该照片当前选择，Add Another 追加；生成只提交当前照片。没有活动 Cleanup 版本时，数据库领取任务返回该照片原始/当前 Survey 图片作为模型底图；有活动 Cleanup 版本时继续返回保存的擦除图。
- **已观察（Task 40 本地验证）：**前端 34 项定向测试、服务端生成 39 项、上传链路 16 项、数据库相关契约 19 项和提示词 43 项通过；无付费 Playwright 夹具 2/2 通过，核对无擦除照片的 2D 展示、A→B→A、当前照片 Generate 请求和覆盖/追加上传模式。Web 类型检查通过。云端 SQL 和真实模型请求没有执行。
- **实现限制：**现有单次生成合同只接收一个 artworkVersionId；同一照片通过 Add Another 放置多个 2D 素材时，现有生成入口要求选择一个素材。完整多素材联合 3D 生成没有被本轮证明。
- **云端阶段门：**新 schema 89 与迁移 20261102110000 依赖 schema 88 的前滚修复；负责人需先审查待推送清单，按顺序应用，再运行只读后检。当前工作树的配置键 config.local_smtp 与本地 Supabase CLI 2.98.2 不兼容，无法用本地数据库运行时验证代替云端后检。
- **第 9 / 15 / 27 项图片读取：**2026-11-03 3018 登录态 Chrome 只执行 GET 和图像放大操作。禁用浏览器缓存测到首次两图就绪从 8.52 秒降至 6.35 秒；原图来源直接签名读取 22.6 KB，擦除图 243.7 KB。缩放弹窗关闭时原先仍加载放大图；现仅在打开弹窗后挂载，真实页面确认关闭时放大图片均不存在，点击后 447×447 前后图均已解码。Sign 5→Sign 4 首次切换约 8.9 秒，回到已读过的 Sign 5 约 3.1 秒。工作区 API 为 2.0–2.8 秒，服务端分段身份/成员约 0.4–0.7、workspace 约 0.4、签名约 0.9–1.1 秒；部分图片响应 1.1–4.8 秒，Sign 4 图像传输最高约 1.8 MB。单次取样，未触发 Cleanup、Generate 或 Gemini；1.5 秒和 250ms 目标均未达到。
- **第 26 项失败边界：**“Mockup could not be generated. Your saved image is unchanged.” 是已落库任务在后台转入 FAILED/MANUAL_REVIEW 后的 UI 提示；它不能指出具体失败阶段。只读 SQL 见 [第 26 项诊断](./owner-task26-failure-diagnostic.sql)，等待负责人回传该次 `error_code/trace_id` 后再修复具体根因。
- **第 35 项窄屏碰撞：**单项五视口测试曾通过；完整 5 项 E2E 在 390×844 实际发现蓝色尺寸标签与底部控件重叠。负责人已明确“不可以，改为移动 Overall 标签”：仅碰撞时移动 `Overall` 标签，单位切换保持原位。该调整的实现和视口回归仍待完成。
- **第 40 项负责人步骤：**依次审查并前滚 schema/migration 88 和 89，再运行只读后检。文件见[云端执行步骤](./owner-task40-photo-scoped-generation-rollout-2026-11-02.md)与[只读后检 SQL](./owner-task40-photo-scoped-generation-postcheck-2026-11-02.sql)。本机没有执行云端 SQL。

## 证据入口

- [Cleanup 1–16 历史清单](../cleanup-sign-removal/tasks-1-16.md)
- [Sign 5 阴影与色调分析](../cleanup-sign-removal/sign5-shadow-vs-tone-analysis-2026-11-01.md)
- [Task 22 的 3D 重建方案](./22-3d-sign-reconstruction-plan.md)
- [Task 29 照片范围合同](./29-photo-scoped-artwork.md)
- [Task 35 尺寸与 2D 编辑](./35-survey-core-measurements.md)
- [Task 38 Original 分析](./38-original-state-machine-analysis.md)
- [Task 39 Artwork 范围分析](./39-artwork-photo-scope-analysis.md)
- [Task 40 实施合同](./40-photo-scoped-generation-without-cleanup.md)

## 2026-11-05 追加记录（仅追加，不覆盖历史）

- **唯一任务台账：**此文件 `.scratch/mockup-editor/current-task-status-2026-11-01.md` 是 Cleanup/Mockup 编号任务唯一管理文件。既有表格与历史记录保留；后续需求和进展均在此追加，不另建第二份编号进度表。
- **Task 43（IN_REVIEW）：**新增 Task43 专属测试，覆盖小数裁切坐标向外取整、上传失败不提交且保留旧 Artwork；定向 Vitest 4 文件 / 23 项通过，ESLint、Prettier 通过。两项浏览器 E2E 今日在 Chrome 启动阶段 SIGABRT/EPERM，断言未执行；真实 Storage/RPC 持久化、刷新/A→B→A 和活动 3D 替换仍未验收。无云端写入或 Gemini 调用。
- **Task 44（IN_PROGRESS）：**现有 postcheck 只证明部署函数定义/权限，live diagnostic 只按 Sign 查 current pointer，均不能证明当前选中照片的 RPC 实际返回 Composition 字段。决定性只读验收是用已登录页面的 `projectId/signId/photoVersionId` 调用现有 generation GET，并仅记录 HTTP 状态、job 状态、cleanup 匹配及三个字段存在性布尔值。未运行 SQL/GET、未改云端。
- **Task 45（IN_REVIEW）：**窄范围查找未找到用户报告的 DeepSeek 原始透明 PNG/SVG。合成素材测试覆盖透明留白、alpha 阈值和双击打开胶囊；本轮定向 Vitest 2 文件 / 14 项通过。alpha 大于 16 的离散噪点仍可能扩张全局边界，须取得原始素材后验收；不以截图或合成素材替代。
- **Task 46（IN_PROGRESS，新需求于 2026-11-05 明确）：**修复 Sign 1 在未执行 Cleanup 时无法生成并保存 3D Mockup。验收标准：只提交当前 Sign1/照片和已选 Artwork；`cleanupVersionId=null` 时以该照片原始 Survey 图片作为模型底图；任务成功后 DAY/NIGHT（按用户选择）保存并可刷新读回；不得要求先 Cleanup，也不得为排错重复付费调用。现有 UI/API/worker 与 schema 89/100 的本地实现均包含 null Cleanup 输入及原始照片底图分支，且已有 HTTP、client、worker 与 DB 合同测试；这只能证明本地路径，不能解释这次真实失败。下一步先读取该照片已有失败 job 的 `cleanup_version_id/error_code/trace_id`，据错误阶段修复并增加回归；不重新触发 Gemini。诊断 SQL 已补充 `cleanup_version_id`，路径见 `owner-sign1-generation-failure-diagnostic-2026-11-05.sql`。云端 SQL 未执行。
- **逐项计数复核：**旧快照开头的分类汇总与逐行状态不一致。按 1–46 逐项重新计数、将本次新定义的 46 计入后，当前为 13 项 DONE、19 项 IN_REVIEW、7 项 IN_PROGRESS、1 项已取消、5 项没有独立需求记录（25、33、34、36、37）。此更正只作为追加记录，旧快照保留。

### 本轮验证（2026-11-05）

- **Task 46 本地无 Cleanup 路径：**`pnpm exec vitest run src/lib/projects/mockup-generation-http.test.ts src/lib/projects/mockup-generation-client.test.ts src/lib/projects/mockup-generation-worker.test.ts app/projects/[projectId]/mockups/new/mockup-generation-input.test.ts`（工作目录 `apps/web`）4 文件 / 54 项通过；`node --test scripts/db/mockup-generation-without-cleanup-contract.test.mjs` 5/5 通过。覆盖 null Cleanup 命令传递、原 Survey 图作为 worker 底图、模型结果保存与照片级读回合同。它不能揭示线上 Sign1 已失败任务的具体错误码。
- **Task 43：**`artwork-save.test.ts`、裁切弹窗、编辑器及 Logo 边界相关 4 文件 / 40 项本轮通过；代理另补小数 bounds 与保存失败保留旧 Artwork 的测试。两项真实浏览器 E2E 在启动 Chrome 时中止，仍不可视为页面验收。
- **验证边界：**`git diff --check` 通过。Prettier 针对混合 SQL/Markdown 清单的整体检查因 SQL 无 parser 且既有清单格式被判不一致而未通过；未自动重排或覆盖台账。云端 SQL、真实 Storage 写入及 Gemini 请求均未执行。
- **Task 46 下一动作：**从既有 Sign1 失败 job 读取 `cleanup_version_id/error_code/trace_id`，据此修复实际失败阶段；诊断查询位于本台账链接的 SQL 文件。不要重发付费生成。

### 计数勘误（2026-11-05）

- 上一条追加记录的“7 项 IN_PROGRESS”少算了新定义的 Task 46。按现有逐项状态核对，当前准确总数为 **13 项 DONE、19 项 IN_REVIEW、8 项 IN_PROGRESS、1 项已取消、5 项无独立任务记录**。保留上一条作为历史记录，以本勘误为当前计数。

## 2026-11-05 负责人回传与 43–46 并行复核（追加）

- **Task 43（IN_REVIEW）：**Task43 E2E 夹具已补充非零 left/top 裁切像素映射断言。子代理报告隔离 Playwright 4/4、Vitest 23/23、ESLint/Prettier 通过，涉及 Crop/Reset/Cancel/Escape、保存失败保留旧 Artwork、已有 3D Keep/Replace、边缘背景 alpha。主代理复跑相同 Playwright 命令时 4 个 Chrome worker 均在启动阶段 SIGABRT/EPERM、断言未运行；Vitest 与 diff-check 通过。故仅保留子代理当轮通过证据，真实 Storage/RPC 保存、回读、照片刷新/A→B→A 和 3D 替换未验收，不能标 DONE。变更涉及 Task43 测试与合同文件，不改生产 UI/实现。
- **Task 44（IN_PROGRESS）：**只读 API 字段链已核实：照片级 GET → `api.read_mockup_generation` → server 字段筛选 → client parse → `savedCompositionForPhoto`。Composition 为空仍可能是数据库未返回字段、客户端过滤或当前 cleanup 指针不匹配。两次绑定现存 Chrome 标签均失败；没有导航、刷新或 GET，因此尚未取得当前 photoVersionId 与真实响应。下一动作仍是以用户当前照片做同源只读 GET，仅提取状态与 spec/nightView/artworkVersionId 是否存在。
- **Task 45（IN_REVIEW）：**复核确认 alpha>16 的孤点会影响全局边界，但像素数据无法区分噪点与真实分离的小图形；现有阈值合同明确纳入 alpha 17。未改过滤逻辑，以免裁掉 logo 点、标记或独立图形。Vitest 14/14、目标 ESLint/Prettier 通过；仍需用户报告的原始透明 PNG/SVG，当前没有。
- **Task 46（IN_PROGRESS）：**负责人回传的 5 条任务均为照片 20、Cleanup 版本 14；job 10 因 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT` 失败，job 13/14 后续成功。此错误发生在 Gemini 返回后的 worker 环境结构 QA 阶段，不是“无 Cleanup”入口拒绝；成功的 13/14 也不能证明无 Cleanup 路径，因为它们仍使用 cleanup 14。回传列表未提供 `cleanup_version_id IS NULL` 的生成任务，也未包含选中照片当前 Cleanup 指针，故尚未定位 Sign1 无 Cleanup 报错。未重发付费请求。
  - 新增两个只读 follow-up 查询到[同一诊断 SQL](./owner-sign1-generation-failure-diagnostic-2026-11-05.sql)：查找该 Sign 已插入的 null-Cleanup 任务，并按照片列出 active cleanup 状态（仅 ID、状态与布尔值）。仓库的 Supabase 执行规则要求负责人手动运行查询；尚未得到结果。
  - 本地主路径复核：生成 HTTP/client/worker/input 4 文件 / 54 项通过；无 Cleanup DB 合同 5/5 通过；3000 路由 HTTP 200。这证明当前本地请求、原 Survey 底图、保存与读回合同，不证明线上当前照片状态。`git diff --check` 通过。

## 2026-11-05 Task 46 根因修复进度（追加）

- **已观察（负责人回传任务记录）：**最近列出的 5 个生成任务全部带 `cleanup_version_id=14`、照片版本 20；没有任何一条记录实际使用 `cleanup_version_id IS NULL`。任务 10 的 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT` 是模型返回后环境结构 QA 拒绝，与“未 Cleanup 的启动路径”是不同失败阶段。任务 13/14 成功也不能证明无 Cleanup 直连路径。
- **已观察（代码 + RED 测试）：**没有 Cleanup session 时，前端 helper 曾从整个 Sign 的历史 Cleanup 列表拿第一张成功图，忽略 Cleanup 归属的 `photo_version_id`。新增两个回归用例先以旧实现运行，分别重现“照片 A 错用照片 B 的 Cleanup”与“有照片 A 自己版本时仍被照片 B 更新版本抢先选中”；修改前 2 项失败，修复后通过。
- **已实现（本地）：**helper 仅在 Cleanup 归属照片等于当前照片时选择 legacy Cleanup；缺少归属字段时回退原照片。读模型已解析 `photo_version_id`，Mockup workspace 与编辑器都显式按当前照片选择。新增 schema 101 `101_mockup_cleanup_photo_scope.sql`，在现有授权 workspace RPC 结果中附带 Cleanup 的照片 ID，并按 organization/project/sign/version ID 限定查询；对应前滚迁移为 `20261105120000_mockup_cleanup_photo_scope.sql`。未改旧迁移、未新增数据表/RLS/直接表 GRANT。
- **本地验证：**`apps/web` 定向 7 个 Vitest 文件 / 89 项通过；Task46 projection/no-Cleanup/artwork DB contract 10/10 通过；`pnpm typecheck`、`pnpm lint`、`pnpm db:validate`、相关 Prettier 检查和 `git diff --check` 均通过。未调用 Gemini、未写云端、未做浏览器真实生成。
- **仍未闭环：**当前回传没有证明 Cleanup 14 是否属于照片 20，也未提供一次 `cleanup_version_id IS NULL` 的任务；这条路径仍需在迁移部署后用 Sign 1 当前照片实际验收并确认 DAY/NIGHT 持久化读回。云端迁移未推送。按根 `AGENTS.md` 的人工阶段门，负责人需先审阅 `20261105120000_mockup_cleanup_photo_scope.sql` 并由负责人手动前滚；远端 dry-run / 推送及真实 Gemini 调用未执行。下一验证动作：部署该迁移后，只对当前无 Cleanup 的 Sign 1 照片点击一次 Generate，核对任务的 cleanup ID 为空、底图取当前 Survey 图，成功后刷新并读回 DAY/NIGHT。

## 2026-11-05 Task 46 证据更正与无 Cleanup 状态修复（追加）

- **证据更正：**负责人随后给出的 5 条任务仍全部是 `photo_version_id=20`、`cleanup_version_id=14`。job 10 的 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT` 是模型返回后的环境结构 QA 失败；job 13/14 成功也都使用 Cleanup 14。它们均不是“未擦除直接生成”的任务证据。
- **实现更正：**前一条记录建议的 schema 101 / migration `20261105120000_mockup_cleanup_photo_scope.sql` 已在本机临时拟稿阶段删除，未交付、未执行云端 SQL、未推送。复核发现照片级投影本来就提供 `cleanupSessionId`；显式 `null` 已足以表示当前照片没有活动 Cleanup，无需数据库迁移。代码现在把显式 `null` 作为权威无 Cleanup 状态；只有旧接口确实未提供该字段时才进行按照片 ID 约束的兼容读取。
- **本地验证：**`apps/web` 定向 7 个 Vitest 文件 / 90 项通过，包含显式 `cleanupSessionId: null` 即使 Sign 历史记录内有成功 Cleanup 也必须选原图的回归用例；`git diff --check` 通过。未调用 Gemini、未写云端。
- **当前结论：**这次回传不能证明云端发生过 `cleanup_version_id IS NULL` 的失败。因此本地空 Cleanup 分支已修复并通过测试，但 Sign 1 真实页面闭环尚未验收，Task 46 继续 `IN_PROGRESS`。下一动作是用当前照片验证页面请求确实发出 `cleanupVersionId: null`；如仍失败，只根据该次既有 job 的错误码/trace 定位，禁止为排错重复付费生成。

## 2026-11-05 Task 46 页面与真实请求复核（追加）

- **负责人回传的 5 条历史任务：**仍全部为 `photo_version_id=20`、`cleanup_version_id=14`；job 10 为 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT`，13/14 成功。它们不是 Sign 1 无 Cleanup 的任务证据。
- **真实页面根因修复：**Sign 1 切换后，尺寸碰撞测量把 `querySelector()` 返回的 `null` 当作 HTMLElement，随后调用 `getBoundingClientRect()`，触发页面运行时异常。过滤条件已同时排除 `null` 与 `undefined`。本地类型检查、目标 ESLint、mockup editor/label collision 定向测试 22/22、`git diff --check` 通过；Chrome 热更新后 Sign 1 可正常呈现，运行时异常面板消失，Generate Mockup 可用。
- **一次真实无 Cleanup 验证：**只点击一次 Generate。POST 返回 202；只读同源状态读取确认 job 16 的 `cleanupVersionId=null`、`status=FAILED`、`errorCode=MOCKUP_PROVIDER_REQUEST_FAILED`、无 DAY/NIGHT 保存结果，trace 为 `b64f7f0e-4019-4f50-a7b5-af81b8fd363a`。没有再次提交。
- **网络证据与边界：**不带 API key、图片或提示词的只读 Gemini 域名连通性检查在受限执行环境报 DNS 解析失败；提升执行权限后仍在 8 秒内连接超时。由此可确认当前执行环境无法建立 Gemini 连接，和任务 16 的 provider transport failure 相符；不能据此断言 Gemini 服务本身故障。CLI `supabase db query --linked` 因工作树未配置 project ref 未运行云端查询。
- **当前结论 / 下一动作：**无 Cleanup 数据路径已真实走通，数据库历史记录与其无关；尚不能交付真实 3D 图片。需在可连 Gemini 的本地服务环境完成一次受控生成并刷新读回；不在当前无法连通的环境重复付费请求。Task 46 保持 `IN_PROGRESS`。

## 2026-11-05 Task 46 代理连通性复核（追加）

- **新观察：**机器已有 Clash HTTP 代理 `127.0.0.1:7897`。使用该代理对 `https://generativelanguage.googleapis.com/` 发送无凭据 HEAD 请求，返回 HTTP 404；这是 API 根路径没有对应资源的响应，证明 TLS/域名连通。Node v25 使用 `NODE_USE_ENV_PROXY=1` 与同一代理执行只读 `fetch` 也返回 HTTP 404。未访问生成端点、未发送图像/提示词/API key。
- **服务状态：**当前 Next 服务监听 3000；带权限的本机只读 GET `/` 返回 HTTP 200。普通受限 shell 无法连接本地端口，故服务验收使用已批准权限执行。
- **状态判断：**之前把 provider failure 归因于“Gemini 域名不可达”证据不足；现在已证明代理可达，但尚未证明本次生成请求已由服务进程经代理成功送达 Gemini。为避免重复付费，没有重试 Generate。下一步需在用户确认的受控尝试中，用 Sign 1 无 Cleanup 照片提交一次，并核对生成保存及刷新读回。Task 46 仍为 `IN_PROGRESS`。

## 2026-11-05 任务 43–46 并行复核与空门面验收澄清（追加）

- **Task 43（IN_REVIEW）：**独立 Playwright 夹具 4/4 通过，覆盖裁切/取消、保存失败后保留旧 Artwork、已生成 3D 替换确认和去背景像素结果；Vitest、typecheck、lint、Prettier 与 diff-check 通过。真实 Storage/RPC 写回、照片刷新与 A→B→A 尚未验收。细节见[任务 43 合同](./43-artwork-crop-and-background-removal.md)。
- **Task 44（IN_PROGRESS）：**本地 RPC→server→HTTP→client→Composition 恢复字段链定向测试 24/24、读回合同 4/4 通过；没有证据支持本地适配器字段丢失。仍缺新鲜云端能力后检与 Sign 4/6 的照片级只读 GET、切换/重载验收。历史诊断还显示 Sign 4 Artwork 未绑定照片、Sign 6 源 Artwork 记录缺失。细节见[任务 44 合同](./44-selected-mockup-composition.md)。
- **Task 45（IN_REVIEW）：**原始透明 DeepSeek PNG/SVG 仍未找到；alpha bounds 测试及 Cleanup/overlay 定向测试 36/36 通过。未根据扁平截图猜测过滤独立 Logo 图形，等待同源透明素材做边界验收。细节见[任务 45 合同](./45-tight-2d-artwork-bounds.md)。
- **Task 46（IN_PROGRESS）：**负责人再次明确，“无 Cleanup”包括完全空白、没有历史招牌的新店门面；该照片必须直接作为模型底图，结合当前照片的 Artwork 和用户属性生成 3D。已有 Cleanup 时才使用对应照片的擦除图；Cleanup 从来不是生成前置条件。当前代码的显式 `cleanupVersionId: null` 分支将所选照片原始 Survey 图传给 worker，worker 像素测试确认底图与原图完全一致。本轮复跑 Web 生成 HTTP/client/worker/input 4 个文件 55/55、数据库无 Cleanup 合同 5/5、相关 `git diff --check` 通过。
- **Task 46 验收边界：**本轮没有重复提交付费生成。此前唯一一次真实无 Cleanup 任务已确认进入 provider，但以 `MOCKUP_PROVIDER_REQUEST_FAILED` 失败；本机代理与代理环境下的 Next 服务已恢复，尚无真实生成成功、持久保存及刷新读回证据，因此不能将任务标记完成。

### Task 46 本轮真实页面跟进

- **需求澄清：**空门面、从未有过招牌的新店也必须直接生成；不得把“从未做过 Cleanup”误判成没有可用底图。无 Cleanup 时模型输入就是当前 Survey 原图和该照片选中的 Artwork/属性；有 Cleanup 时才取对应照片的擦除版本。
- **本地复验：**生成 HTTP/client/worker/input 4 个 Vitest 文件 55/55 通过；无 Cleanup 数据库合同 5/5 通过；相关 `git diff --check` 退出码 0。
- **真实页面观察：**在本地 3000 的 Sign 1（`signId=24`，photo 1）点击一次 Generate 后，页面仍显示 `Mockup could not be generated. Your saved image is unchanged.`；随后对已知照片版本 10 执行同源只读 GET，HTTP 200 但 `job=null`。这没有提供该次 POST 的失败阶段或可读 job id；不再重试，避免重复调用/付费。
- **状态：**无 Cleanup 本地合同已验证，真实 3D 生成及持久回读仍未通过。下一步应从当前应用/后台诊断记录取得该次 POST 的安全错误码与阶段，再只针对该失败边界修复；Task 46 继续 `IN_PROGRESS`。

## 2026-11-06 Task 46 无 Cleanup 要求复核（追加）

- **需求确认：**没有历史招牌、无需 Cleanup 的空门面是正式支持场景。Generate 直接提交当前照片 Survey 原图、该照片的 Artwork 和所选属性；仅当当前照片存在已保存 Cleanup 时才提交其擦除图。Cleanup 不是 3D 生成前置条件。
- **本地验证：**`pnpm --dir apps/web exec vitest run 'src/lib/projects/mockup-generation-http.test.ts' 'src/lib/projects/mockup-generation-client.test.ts' 'src/lib/projects/mockup-generation-worker.test.ts' 'src/lib/projects/mockup-generation-provider.test.ts' 'app/projects/[projectId]/mockups/new/mockup-generation-input.test.ts'` 退出码 0，5 文件 / 66 项通过；`node --test scripts/db/mockup-generation-without-cleanup-contract.test.mjs` 退出码 0，5/5 通过。证明本地 null-Cleanup 输入、所选照片源图以及任务持久/读取合同。
- **运行环境观察：**本地 Web 已启动并只绑定 `127.0.0.1:3000`；只读首页 GET 返回 HTTP 200。当前 `127.0.0.1:7897` 代理未监听；无凭据 Gemini 域名 HEAD 直连在 8 秒超时。该状态与历史 `MOCKUP_PROVIDER_REQUEST_FAILED` 一致，但不能单独证明历史 job 的确切网络异常。
- **验收状态：**没有再次发起付费 Gemini 调用。Task 46 继续 `IN_PROGRESS`；真实 3D 图像成功保存并刷新回读仍未证实。下一步是在 Gemini 网络出口恢复后，对当前无 Cleanup 的空门面只发起一次受控生成，确认任务 `cleanup_version_id IS NULL`、结果保存并刷新读取到 DAY/NIGHT；不得把有 Cleanup 的历史任务当作本场景验收。

## 2026-11-06 任务 43–46 并行审计收敛（追加）

- **Task 43（IN_REVIEW）：**裁切弹窗本地功能与 fixture E2E 可用，子代理报告 4/4 E2E 通过；仍缺真实 Storage/RPC 保存、刷新与 A→B→A 回读以及 Product Owner 视觉验收。无已证实本地实现缺陷。
- **Task 44（IN_PROGRESS）：**本地 saved Composition 恢复链定向测试 62/62 通过；真实页面刷新时仍曾观察到图片有结果但面板为空。历史云端诊断显示字段/Artwork 关联缺失，尚无新鲜只读云端 GET 与登录态 A→B→A 验收。
- **Task 45（IN_REVIEW）：**alpha bounds 与胶囊代码定向测试 36/36 通过；仓库无用户截图对应的透明 DeepSeek 源素材，现有 Sign1 素材不能代表该 Logo 的紧边界。需取得原始透明 PNG/SVG 后做登录态只读验收。
- **Task 46（IN_PROGRESS）：**静态审计确认 schema 89/100、API、worker 均允许 Cleanup ID 为空，并把当前所选 Survey 照片作为模型底图；当前照片有 Cleanup 时才加载对应 clean plate。真实 job 16 记录 `cleanupVersionId=null` 且到达 provider，证明 Cleanup 不是启动门槛，但该任务以 `MOCKUP_PROVIDER_REQUEST_FAILED` 结束、没有 DAY/NIGHT 保存结果。定向 Vitest 5 文件 66/66、no-Cleanup DB 合同 5/5 通过。当前本机无 Gemini 直连，代理 7897 未监听；不得以重复付费请求代替连通性修复。下一步：恢复 provider 网络出口后，对一个确实无 Cleanup 的空门面做一次受控生成，并验证持久化和刷新读回。

### Task 46 提示词确认

- **已观察：**通用生成模板明确 `CLEAN_PLATE` 在已有结果时取 Cleanup 图，在新安装时取所选原图；同时写明新安装不假设需要移除旧招牌。`pnpm --dir packages/vertical-signage exec vitest run src/mockup-prompt.test.ts` 退出码 0，45/45 通过。
- **状态不变：**空门面生成的输入契约和通用提示词已具备；真实 Gemini 输出、DAY/NIGHT 存储和刷新回读还未成功验收，Task 46 保持 `IN_PROGRESS`。

## 2026-11-06 Task 44/46 登录态只读验收（追加）

- **Task 44（IN_PROGRESS，OBSERVED）：**通过负责人已授权的临时 Chrome 会话副本执行只读 GET，`/api/projects/11/mockup` 返回 200；Sign 4、Sign 6 各自的 generation GET 均返回 200 和 `SUCCEEDED` DAY/NIGHT 图片，但 `spec`、`nightView`、`artworkVersionId` 三字段均缺失。页面数据与任务 44 的 Composition 空面板问题吻合。未发起 POST、上传或生成。
- **Task 44 迁移阶段门：**所需前滚迁移为 `20261103100000_mockup_generation_composition_readback.sql`。当前本机 `SUPABASE_PROJECT_REF` 未设置，Supabase CLI access token 也不可用；`node scripts/db/assert-project-ref.mjs` 以 `PROJECT_REF_REQUIRED` 退出 1，故没有执行 cloud dry-run 或 push。任务保持 `IN_PROGRESS`，解除条件是恢复 CLI 项目链接/管理凭据后 dry-run 仅列出此已审迁移且无历史漂移，再执行授权的前滚。
- **Task 46（IN_PROGRESS，OBSERVED）：**再次以只读 GET 读取 job 16：HTTP 200、`FAILED`、`cleanupVersionId=null`、`MOCKUP_PROVIDER_REQUEST_FAILED`、DAY/NIGHT 均无已保存图。证据确认无 Cleanup 任务能进入 provider；当前唯一缺口是 provider 请求失败后的真实生成保存闭环。未重试模型调用。
- **安全边界：**两项均仅发起登录态 GET；临时 Chrome profile 已在退出路径清理，没有输出、保存或提交 Cookie/会话值。

## 2026-11-06 Task 46 代码门与失败边界复核（追加）

- **已观察（本地代码）：**`MockupGenerateActions` 只在生成忙碌时禁用按钮；不检查是否存在 Cleanup。当前照片的 `cleanPlateId` 定义为 `initialCleanup?.id ?? null`，生成命令原样传 `cleanupVersionId: cleanPlateId`。数据库 claim 在该值为 null 时加载所选 `photo_versions` 原始图像作为 clean plate；有值时才加载保存的 Cleanup 图。新店空门面不受 Cleanup 门槛阻止。
- **已观察（既有真实请求）：**job 16 的 `cleanupVersionId=null` 且失败码 `MOCKUP_PROVIDER_REQUEST_FAILED`；这证明失败发生在无 Cleanup 任务进入 provider 之后，不能据此把 Cleanup 当作前置条件或归因。
- **未完成项：**该 job 未保存 DAY/NIGHT 结果。Task 46 仍为 `IN_PROGRESS`；在可用的 Gemini 网络出口恢复前不重复提交付费生成。下一步是恢复 provider 请求连通性，再以一张无 Cleanup 的新店照片一次性验收生成、保存与刷新回读。

## 2026-11-06 Task 43 登录态照片安全核对（追加）

- **已观察（只读页面/API）：**登录态 GET `/api/projects/11/mockup` 返回 200。Project 11 当前仅投影 Sign 4/photo 19 与 Sign 6/photo 21。Sign 4 有已保存 DAY/NIGHT 3D 资产；Sign 6 虽 latest generation 为 FAILED，仍有 DAY/NIGHT 资产字段与 current/latest job 指针。两张照片均不适合作为 Crop/Apply 后上传的可恢复验收目标。
- **操作边界：**此次只读核对没有发 POST、上传、Cleanup、Generate 或 Gemini 请求；临时登录态副本已删除。
- **状态/下一步：**Task 43 保持 `IN_REVIEW`。真实 Storage/RPC 持久化不能安全验收，直到负责人指定或创建一张可恢复且没有已保存 3D 的照片目标；fixture 与本地测试不能替代该真实写回证据。

## 2026-11-06 Task 44 云端迁移 dry-run 复核（追加）

- **已观察（本地）：**schema 92 与 `20261103100000_mockup_generation_composition_readback.sql` 迁移内容一致；rollout 与只读后检已核对。
- **dry-run 结果：**只执行 `supabase db push --linked --dry-run`，退出码 1：CLI 找不到 linked project ref（`supabase link` 尚未完成）。`SUPABASE_PROJECT_REF`、CLI access token、`supabase/.temp/project-ref` 均缺失；未获得云端待推送清单，故不能证明无历史漂移或只含该迁移。
- **操作边界/下一步：**没有执行 SQL 或 push。Task 44 保持 `IN_PROGRESS`；需恢复本机 Supabase CLI 的项目链接与登录凭据，再重新 dry-run；仅当清单符合已审范围且无漂移时，才可按授权推送并跑后检。

## 2026-11-06 Task 46 无 Cleanup 真实生成与刷新回读验收（追加）

- **需求确认：**全新、空门面没有历史 Cleanup 时，直接使用当前 Survey 原图、当前照片 Artwork 与已选属性生成 3D；若该照片有已保存 Cleanup，才使用擦除图。Cleanup 不是前置条件。
- **真实写请求（仅一次）：**本地 3000 的 Project 11 / Sign 1 / photo 10，POST 明确携带 `cleanupVersionId: null`、Artwork 5；返回 job 18 / HTTP 202，之后只读轮询得到 `SUCCEEDED`，DAY/NIGHT 资产均已保存。没有重复点击 Generate。
- **刷新验收：**登录态只读浏览器重载后，页面按工作区投影的 `currentJobId=18` 发 GET，返回已保存任务；DOM 中加载的 DAY 图片 origin/path 与 job18 保存的 DAY 资产一致，图片尺寸 1536×1024，未发生失败图片请求。真实页面截图与去敏 JSON：`evaluation/runs/task46-sign1-no-cleanup/reload-2026-11-06.png`、`readback-2026-11-06.json`。
- **读回边界（OBSERVED）：**同一照片级 GET 仍返回 `{ job: null }`，但工作区投影同时显示 photo10 的 `currentJobId=18`、`activeCleanupVersionId=null`，且按 job ID 读取成功。这解释了刷新前的空白。前端已改为优先用授权工作区投影提供的当前 job ID 读保存资产；没有当前 job ID 时仍保留照片级读取路径。这个照片级 RPC/readback 差异另记为 Task44 的待办，不阻断已验收的 Sign1 页面读回。
- **本地验证：**Mockup generation HTTP/client/worker/provider/input/editor 定向 Vitest 6 文件 / 89 项通过；无 Cleanup 数据库合同 5/5 通过；`pnpm --dir apps/web exec tsc --noEmit` 退出码 0。
- **状态：**核心功能与真实刷新显示达到验收，Task46 进入 `IN_REVIEW`。本任务代码与同一编辑器文件中尚未完成的其它编号任务交织，当前不能安全单独提交；完成文件归属分离后再按仓库规则单任务本地提交。

### 2026-11-06 Task 44 generation readback follow-up

- **已观察：**Sign1/photo10 的工作区投影给出 `currentJobId=18`、`activeCleanupVersionId=null`；按 job ID 的登录态 GET 返回 `SUCCEEDED` 和 DAY/NIGHT 资产，按 Sign/photo 的 GET 却返回 `job:null`。job 响应当前未包含 spec/nightView/artworkVersionId，因此保存 Composition 参数仍未证明已读回。
- **处理与状态：**Task46 页面读图现优先按该授权工作区投影给出的 current job ID 取已保存结果，解决刷新后不显示图片；Task44 的照片级 RPC/current-pointer 与 Composition 字段读取仍保留 `IN_PROGRESS`，需要云端函数/部署链路的单独核查。此记录只含安全任务 ID 与布尔结果，不含图片 URL、凭据或用户身份。

## 2026-11-06 Task 43–46 并行复核（追加）

- **Task 43（IN_REVIEW）：**只读复核发现替换确认判断只认 `SUCCEEDED + DAY`，会漏掉状态为 `FAILED` 但当前指针仍有已保存 DAY/NIGHT 资产的 generation。已按 TDD 调整为检查当前读回任务的已保存 DAY/NIGHT URL；新增 FAILED 有资产应确认、FAILED 无资产不应确认两例。当前定向 Vitest 7/7 通过；真实 Storage/RPC 写回仍因没有可安全覆盖的照片目标而未验收，任务未完成。
- **Task 44（IN_PROGRESS）：**只读比较确认 schema 89/92 的照片选择逻辑一致，92 只新增 Composition 字段；因此迁移 92 可补字段，但单独不能解释/保证照片级 GET 不再返回空。当前 CLI 项目链接和凭据缺失，dry-run 无法取得云端迁移清单；未执行 SQL 或 push。
- **Task 45（IN_REVIEW）：**本机及可读 Downloads/TMP 未找到用户截图对应的透明 DeepSeek 原始 PNG/SVG。现有 Sign 1 Artwork alpha 边界接近整图，不能代替目标素材验收；没有擅自调整 alpha 阈值。
- **Task 46（IN_REVIEW）：**负责人再次确认验收语义：新店空门面没有 Cleanup 时，直接用所选 Survey 原图、当前 Artwork 与属性生成 3D；只有已有 Cleanup 时才用擦除底图。此路径已在 Project 11 / Sign 1 / photo 10 真实生成、保存 DAY/NIGHT 并刷新显示；Cleanup 不构成前置条件。剩余状态是隔离混合改动后的单任务提交，照片级 GET 差异继续由 Task 44 跟进。
- **提交门：**Task 43–46 的相关实现与较早未提交改动交错，当前没有为这些任务创建混合提交；各任务在隔离文件归属并完成各自剩余验收前保持未完成/审查中。
- **本轮新增验证边界：**Task43 定向 E2E 4 项在浏览器启动阶段全部失败，Chrome 子进程 `SIGABRT`，首个测试断言前即退出；因此没有新的页面验收证据。`supabase projects list` 退出码 1，明确返回 CLI access token 未提供；没有执行云端 SQL 或迁移。

## 2026-11-06 Task 45 收到原始 DeepSeek SVG 后的复核（追加）

- **OBSERVED — 源文件：**负责人提供 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg`。源 SVG 画布尺寸为 `195×41.359375`，宽高比约 `4.72:1`；alpha 阈值 16 的可见范围为 `195×41`，阈值 224 为 `192×40`。这说明可见 Logo 本身接近填满源画布，不能按截图红框擅自增加裁切或改变 alpha 阈值。
- **根因与修复：**此前 SVG 上传元数据未解析尺寸，前端会套用 `1000×400` 回退比例；图片若在 effect 监听 `load` 前完成，也会漏掉 natural size。现已解析 SVG `width/height` 或 `viewBox`，并在 effect 中同时监听 load 和检查已加载图像；照片切换时保留按 immutable artwork ID 缓存的尺寸/alpha 测量。
- **验证：**定向 Vitest：`pnpm --dir apps/web exec vitest run src/lib/projects/project-assets.test.ts 'app/projects/[projectId]/mockups/new/mockup-artwork-overlay-removal.test.tsx' 'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' --reporter=dot`，3 files / 46 tests 通过，Vitest duration 0.822s。Playwright：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43|Task 45' --workers=1 --reporter=line`，6/6 通过，9.7s；产物位于 `.scratch/mockup-editor/evaluation/`。E2E fixture 拦截写请求；没有上传、Cleanup、Generate 或调用 Gemini。
- **质量检查：**目标 ESLint 退出码 0；目标 Prettier `--check` 退出码 0；`git diff --check` 退出码 0。Web `tsc --noEmit` 退出码 2，当前只报告 Task 43 `artwork-crop-dialog.test.tsx` 的 3 个 fixture 对象额外包含 `status` 字段错误；错误不在 Task 45 改动中，保留待 Task 43 修复。
- **状态/下一步：**Task 45 保持 `IN_REVIEW`，原因是当前证明覆盖了源 SVG 比例和隔离页面中的双击/边界交互，但尚未在负责人实际打开的 Project 11 页面上用这份源 Logo 完成最终目视确认。待确认页面显示的选框与尺寸胶囊后再关闭任务。此次改动与其他未完成任务共享并交织在编辑器文件中，暂不创建混合提交。

- **Task 45 台账格式检查补充：**`pnpm exec prettier --check .scratch/mockup-editor/current-task-status-2026-11-01.md` 退出码 1，Prettier 提议重排该长期台账既有多列表格；未格式化整份历史台账以遵守追加维护和避免改写既有记录。追加内容通过 `git diff --check`（退出码 0）。

## 2026-11-06 Task 45 用户提供的 DeepSeek Logo 像素验收（追加）

- **OBSERVED — 原始素材：**使用负责人提供的 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg` 直接栅格化检查。Sharp 读出画布 `195×41`；alpha `>16` 的边界为 `left=0, top=0, width=195, height=41`；alpha `>224` 的边界为 `left=1, top=1, width=192, height=40`。Logo 的真实可见像素基本铺满源画布，用户截图中的过高选框对应旧 `1000×400` 元数据比例，不应对这份源 Logo 做额外裁切或收紧阈值。
- **PASS：**相关 Vitest `artwork-crop-dialog`、`project-assets`、`artwork-alpha-bounds`、`mockup-artwork-overlay-removal`、`cleanup-controls` 共 5 files / 61 tests 通过；`pnpm --dir apps/web exec tsc --noEmit` 退出码 0。目标 ESLint、Prettier check、`git diff --check` 均退出码 0。
- **PASS：**Chrome Playwright `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line` 1/1 通过。第一次受限执行在 Chrome 启动时 SIGABRT；按既有 Playwright 授权重新运行后通过。该页面使用 195×41 比例的隔离 fixture，断言选框按完整 alpha 边界、尺寸胶囊出现；测试拦截所有写请求。
- **OBSERVED — Task 43 类型清理：**移除 helper 单测里与其入参 Pick 类型不符且未参与断言的 `status/cleanupVersionId` 字段，并补齐必需的 `nightUrl`；这解除 Web typecheck 的三个 TS2353 错误。
- **安全/验收边界：**仅本机读取和栅格化用户提供的 SVG；未上传到云端、未执行 Cleanup/Generate、未调用 Gemini。浏览器证据是隔离 fixture，不是负责人当前会话中已上传 Logo 的生产照片截图。
- **状态/下一步：**Task 45 保持 `IN_REVIEW`，待负责人对当前实际照片上的蓝色胶囊和选框视觉作最终确认。由于相关编辑器文件仍与其他未完成任务的改动交织，本轮不创建混合 Git 提交。

## 2026-11-06 Task 43–46 当前轮进展（追加）

- **Task 43（IN_REVIEW）：**负责人已提供并上传 Logo。本轮发现 Artwork 替换预检只按照片读取 generation，没有使用工作区照片摘要中的 `currentJobId`；在照片级 GET 返回空任务时可能漏掉替换 3D 的确认。现改为按 `currentJobId` 读取，并在替换保存后清除该照片的旧预览缓存。新增了针对 currentJobId 的单测及“仅按 job ID 可读”Playwright 场景。
- **Task 43 验证：**定向 Vitest 3 files / 42 tests 通过，`tsc --noEmit` 退出码 0，目标 Prettier 与 `git diff --check` 退出码 0；隔离 Playwright 的 Task43 替换确认和替换后预览清除、Task45 SVG 比例共 2/2 通过。该测试拦截写请求，没有实际上传或调用 Gemini。真实 Storage/RPC 写回与 A→B→A 持久化仍未验收。
- **Task 44（IN_PROGRESS）：**只读复核未发现本地 `mockup-read-model` 或 generation client 丢弃 Composition 字段；实现会解析并保留 `spec/nightView/artworkVersionId`。缺字段与云端读取函数尚未部署/返回字段相符。定向测试 3 files / 33 tests、迁移与后检合同 4/4 通过；没有云端 CLI 登录/项目链接，未运行 SQL 或 push。下一步需恢复 linked CLI，再 dry-run、按既有授权前滚并执行后检。
- **Task 45（IN_REVIEW）：**使用负责人提供的原始 SVG 实测，画布 `195×41`，低 alpha 边界覆盖全画布；蓝色尺寸胶囊和选框按源比例的隔离 E2E 已通过。该证据仍不等同负责人当前真实照片上的最终目视验收。
- **Task 46（IN_REVIEW）：**只读提交边界审计确认可整文件归属的 provider 实现仅 `mockup-generation-provider.ts`，其它无 Cleanup 实现、读回和测试均与 Task40/44/24/35 交织；若提交须按 hunks 精确暂存。已有 Sign1/photo10 无 Cleanup 成功生成、DAY/NIGHT 保存并刷新读回证据，不重复付费调用。
- **提交：**本轮 Task43 代码位于与其他编号任务交织的 `mockup-editor.tsx` 和共享 Playwright 文件中，43–46 均有未闭合验收项；没有创建混合提交。
- **Task 42 联动进展：**同一替换流程要求确认后使当前照片旧 3D 失效。本轮发现仅清空 React 状态不足以阻止旧任务从照片缓存重新显示；保存替换 Artwork 时现同时删除该照片的旧生成缓存。Task43 的隔离 Playwright 覆盖了确认替换后旧 3D 预览消失，但云端指针与真实照片回读仍需 Task42/43 的真实数据验收。

## 2026-11-06 Task 45 收到用户 Logo 后的五视口检查（追加）

- **OBSERVED：**已使用负责人提供的 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg` 运行隔离 Playwright；不需要重新上传到应用。该 SVG 画布比例 `195×41.359375`，前轮像素检查确认 alpha>16 覆盖全画布。
- **PASS：**`TASK45_SOURCE_LOGO_PATH='/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg' PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line`，1/1 通过。覆盖 360、390、768、1280、1440 五个视口，检查 Logo 选框不超出照片、源宽高比、尺寸胶囊可见；浏览器夹具拦截写请求。
- **OBSERVED — 需产品确认：**截图显示 360px 和 390px 视口下，尺寸胶囊与照片顶部的 Cleanup/Original/Day/Night/Group 控件发生重叠；768px 及以上当前截图未见该重叠。没有擅自移动胶囊或其它控件，以免改变未获批准的 UI 布局。
- **状态：**Task 45 保持 `IN_REVIEW`。下一步由 Product Owner 决定碰撞时应移动尺寸胶囊，还是调整顶部控件位置；收到明确范围后再修复并重跑五视口截图验收。隔离测试没有上传 Logo、写入项目、运行 Cleanup/Generate 或调用 Gemini。

## 2026-11-06 Task 43 隔离端到端复验（追加）

- **PASS：**`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43' --workers=1 --reporter=line`，4/4 通过：五视口裁切对话框布局与键盘调整、取消/失败后保留旧 Artwork、可安全重试、已有 3D 时先确认替换、连边背景转透明 PNG。API 写请求由测试夹具拦截。
- **验收边界：**该结果验证隔离浏览器中的交互与文件处理；不等同真实 Storage/RPC 持久化或照片切换回读验收。未对真实照片上传或替换 Artwork，Task 43 仍为 `IN_REVIEW`。

## 2026-11-06 Task 46 / 44 定向回归（追加）

- **Task 46 PASS（本地）：**无 Cleanup 生成链路相关 Vitest 4 files / 54 tests + generation input 1 file / 13 tests 均通过；无 Cleanup / 当前照片范围 / composition readback 数据库合同合计 9/9 通过；Web typecheck、目标 ESLint、目标 Prettier、`git diff --check` 退出码 0。测试均 mock provider / persistence，不产生 Gemini 调用。
- **Task 44 云端门状态：**本轮只核对本机 CLI 登录前置，不输出或读取 token 内容：未发现 `SUPABASE_ACCESS_TOKEN`、数据库密码、CLI access-token 文件或已链接项目目录。当前不能做 remote dry-run/postcheck；没有执行云端 SQL 或 migration。已部署情况仍需通过当前项目的只读后检确认。
- **结论：**上述本地回归能证明代码合同，不替代 Task46 的真实保存与刷新证据，也不能关闭 Task44 的云端字段/照片指针读回问题。任务状态保持原值，未创建混合提交。

## 2026-11-06 Task 43 真实照片验收目标检查（追加）

- **OBSERVED：**尝试只读发现本机已登录 Chrome 的 CDP 页面目标，`127.0.0.1:9222` 不可达；沙箱也禁止读取本机进程清单。没有复制 Cookie、尝试登录或对 Project 11 发写请求。
- **下一步：**真实 Storage/RPC 持久化需先有可读的登录态页面和明确可恢复的照片目标；隔离 Task43 E2E 已通过，不能替代该验收。继续保留 `IN_REVIEW`，不覆盖任何已保存 3D 的照片。

## 2026-11-06 Task 46 读回证据时间线复核（追加）

- **OBSERVED：**`attempt-2026-11-06.json` 是 09:49 的早期探针：任务状态 `SUCCEEDED`，但该次截面记录 `afterImageVisible=false`、`errorVisible=true`，只能证明那次刷新探针尚未正确读回，不能作为刷新成功证据。
- **OBSERVED：**10:10 的独立修正读回 JSON 与截图记录 `readByJobHttpStatus=200`、`savedDayAssetDisplayed=true`、失败图片请求 0、后续 Gemini 请求 0；该证据同时显示照片级 GET 为 200 但返回空 job。以 10:10 的 corrected readback 作为 Task46 刷新验收证据，保留较早探针为失败历史。
- **范围判断：**夜景切换未显示是 Task24 的待办；照片级 GET Composition 字段仍属 Task44。该次 no-Cleanup DAY 生成/刷新主路径已经真实成功。Task46 仍待核实其相关改动的单任务 Git 提交边界，避免混入 Task40/44/24 的代码。

## 2026-11-06 Task 45 收到 Logo 后复验（追加）

- **OBSERVED：**负责人再次确认已提供 Logo 源文件 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg`；本地文件可读，SHA-256 为 `005a19bd55c146310fee25c76730798df0e6062ea75330af60f1e6bc92f95980`。
- **PASS：**使用该文件重跑隔离 Playwright 用例，命令 `TASK45_SOURCE_LOGO_PATH='/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line`，1/1 通过，退出码 0。受限沙箱中的 Chromium 曾因 macOS Mach port 权限退出；在获准运行同一隔离命令后通过。该用例拦截写请求，没有上传、Generate、Cleanup 或 Gemini 调用。
- **状态/下一步：**源文件缺失不再是阻碍；Task 45 仍为 `IN_REVIEW`。360/390px 尺寸胶囊与顶部控件碰撞的处理范围仍待 Product Owner 决定，因此未改动 UI。隔离用例不替代真实 Project 11 页面的最终视觉验收。

## 2026-11-06 Task 43 隔离 E2E 再验（追加）

- **PASS：**在受控的本地浏览器执行方式下重跑 `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43' --workers=1 --reporter=line`，4/4 通过，退出码 0。覆盖裁切与当前照片请求、保存失败保留旧 Artwork/取消/重试、替换已保存 3D 的确认、边缘背景转透明 PNG。写请求均由测试夹具拦截。
- **状态：**Task 43 仍为 `IN_REVIEW`。隔离 E2E 通过不证明真实 Storage/RPC 持久化与 A→B→A；Project 11 当前可确认的照片已有保存 3D，没有无损实测目标，不覆盖现有结果。

## 2026-11-06 Task 44 / 46 本地回归与 Task 45 小屏目视复核（追加）

- **Task 44 PASS（本地）：**`node --test scripts/db/mockup-generation-composition-readback-contract.test.mjs scripts/db/mockup-generation-composition-readback-postcheck-contract.test.mjs`，4/4 通过。本地 schema/migration 和服务端/客户端字段解析合同完整；测试不连接云端。
- **Task 44 云端缺口：**当前没有 `SUPABASE_ACCESS_TOKEN`、数据库密码、CLI access-token 或项目链接。已有读回证据揭示两个独立线上差异：成功任务响应缺少 `spec/nightView/artworkVersionId`；按照片 GET 曾返回空 job，但工作区投影有 `currentJobId`。仅部署 schema92 无法单独证明/修复照片级指针不一致。未执行 SQL、迁移或云端请求。
- **Task 46 PASS（本地）：**`pnpm --filter @signflow/web exec vitest run src/lib/projects/mockup-generation-provider.test.ts src/lib/projects/mockup-generation-http.test.ts src/lib/projects/mockup-generation-worker.test.ts src/lib/projects/mockup-generation-client.test.ts --reporter=dot`，4 files / 54 tests 通过；测试不调用 Gemini。真实 Sign1/photo10/job18 无 Cleanup 的生成、保存及刷新 DAY 图证据仍以先前 corrected readback 为准。
- **Task 46 提交边界：**无 Cleanup 主链跨客户端、HTTP、服务端、worker、编辑器与 schema89；这些改动还含 Task24/35/40/44，不能整文件提交。仅提交 provider transport 诊断不是 no-Cleanup 功能提交。Task40/46 共享逻辑归属仍待梳理，未创建混合提交。
- **Task 45 小屏 OBSERVED：**用户提供 SVG 的隔离截图 `.scratch/mockup-editor/evaluation/task45-user-logo-selection-360.png` 和 `...-390.png` 显示尺寸胶囊与卡片顶部控制发生覆盖；768/1280/1440 无此覆盖。Task23 合同要求操作/备注在照片卡片四角，但当前 360/390 布局尚不满足此项。未擅自改动组件位置，待按 Task23/45 合同解决后重跑五视口验收。

## 2026-11-07 Task 45 原始 Logo 五视口验收与尺寸标签碰撞修正（追加）

- **OBSERVED — 源文件：**负责人确认并提供 `logo.svg`，本轮使用 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg`；画布 `195×41.359375`，Logo alpha 可见范围接近铺满画布。没有裁切或提高 alpha 阈值。
- **修正：**360px 下检测到 `Overall` 尺寸标签会挡住单位切换。保留既定的尺寸胶囊与操作位置；仅发生碰撞且没有可用避让空位时，`Overall` 标签缩紧并移到单位切换与网格标签之间，完整保留数值。尺寸胶囊仍按 Logo 实际长宽比贴合选框；碰撞时工具栏避开 Logo，Before/After 备注也避开工具栏。
- **先失败后通过：**新增五视口 Playwright 几何断言先在 360px 失败，明确测得 Overall `[126,239,234,285]` 与单位控件 `[207,259,338,289]` 相交；实现后同一断言通过。命令：`TASK45_SOURCE_LOGO_PATH='/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg' PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line`，退出码 0，1/1；截图为 `.scratch/mockup-editor/evaluation/task45-user-logo-selection-{360,390,768,1280,1440}.png`。测试用源 SVG 夹具拦截写请求，不上传项目、不触发 Cleanup/Generate、不调用 Gemini。
- **定向质量检查：**Vitest 4 files / 48 tests 通过；`pnpm --dir apps/web exec tsc --noEmit`、目标 ESLint、Prettier `--check` 与 `git diff --check` 均退出码 0。
- **Task23 回归风险：**先前 `mockup-photo-card-task23.spec.ts` 的两个验收运行分别在 gutter 宽度和对比条拖动断言失败（预期位置 0、实际 50）。本轮没有关闭这些失败；Task23 仍需单独隔离并复验。
- **状态/下一步：**Task 45 维持 `IN_REVIEW`，源 SVG 的比例、编辑边界和五视口碰撞有当前 diff 证据；仍待负责人确认实际照片上的最终视觉。相关 TSX/CSS 与多项未完成任务共享，未创建混合 Git 提交。

## 2026-11-07 Task 45 用户确认源文件后的复验（追加）

- **OBSERVED：**负责人再次确认已上传源文件 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg`。使用源文件在隔离页面展示实际 SVG 内容，并未上传到 Project 11。
- **PASS：**重跑 Task45 Playwright 用例，命令 `TASK45_SOURCE_LOGO_PATH='/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg' PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line`，1/1 通过，退出码 0。用例覆盖双击选中、尺寸胶囊、实际 SVG 比例及 360/390/768/1280/1440 五视口避让，夹具阻断写请求。
- **视觉证据：**`.scratch/mockup-editor/evaluation/task45-user-logo-selection-360.png`；五视口截图均在同目录。SVG 可见路径铺满其 `195×41.359375` 画布，因此当前选框紧贴 SVG 内容边界，不裁剪画布。
- **边界/状态：**本次是隔离页面验收，不是 Project 11 当前真实照片上的保存验收；没有上传、Cleanup、Generate 或 Gemini 调用。Task 45 继续 `IN_REVIEW`，等待负责人确认实际照片上的视觉结果；未创建混合 Git 提交。

## 2026-11-08 Task 45 用户确认 Logo 已提供后的复验（追加）

- **OBSERVED：**继续使用负责人提供的 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg`；本地 Mockup 页面 `http://127.0.0.1:3000/projects/11/mockups/new?signId=39` 返回 HTTP 200。
- **PASS：**隔离 Playwright 命令 `TASK45_SOURCE_LOGO_PATH='/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg' PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses the uploaded SVG aspect ratio' --workers=1 --reporter=line`，1/1 通过，7.2s；测试覆盖 SVG 比例、双击尺寸胶囊及五种视口的边界/碰撞，并拦截所有写请求。受限环境首次启动 Chrome 遇 SIGABRT；在获准的只读 Chrome 执行环境重跑通过。
- **边界/状态：**仅作隔离 UI 验收；未将 SVG 上传到 Project 11，未保存项目数据，未触发 Cleanup、Generate 或 Gemini。Task 45 维持 `IN_REVIEW`，仍需负责人确认实际照片上的最终视觉；没有为混合改动创建 Git 提交。


## 2026-11-08 用户优先任务 40–47 进展（追加）

- **范围：**负责人选择优先推进 Task 40–46，并将“夜间模式生成的 3D 招牌可见发光，且从发光位置向近、中、远处逐渐变暗”登记为 Task 47。
- **Task 40（IN_PROGRESS）：**普通覆盖/追加上传成功后现会清理当前照片的已保存 3D 预览、并行读请求和预热缓存；同照片失效前启动的请求不能再回填旧任务。验证包含 Task 40/42 的编辑器与缓存定向测试；schema 88/89 云端后检、真实上传和 A→B→A/刷新仍待办。
- **Task 41（IN_REVIEW）：**既有五视口动作栏截图与交互证据仍有效；待 Product Owner 对最终视觉确认。
- **Task 42（IN_PROGRESS）：**照片级替换确认/确认保存路径现在调用与 Task 40 相同的缓存失效，避免旧 3D 重现。schema 90/100 部署后检、真实照片事务与跨照片读回仍待办。
- **Task 43（IN_REVIEW）：**既有裁切弹窗隔离 E2E/单测通过记录保留；真实 Storage/RPC 写回、刷新/A→B→A 与已保存 3D 替换尚无安全照片目标，未上传或改动真实照片。
- **Task 44（IN_PROGRESS）：**既有 job-ID 读回成功而照片级 GET 返回空/Composition 字段缺失的证据未被本地改动消除；需恢复 Supabase 访问并核对当前指针与 read RPC。当前检查只输出环境变量是否存在，结果为 access token、数据库密码和项目链接均缺失；没有 SQL、云端请求或迁移。
- **Task 45（IN_REVIEW）：**用户提供的 SVG 与五视口隔离 E2E 通过证据已记录；待 Product Owner 对实际照片最终视觉确认。
- **Task 46（IN_REVIEW）：**Sign 1/photo 10/job 18 无 Cleanup 真实生成、保存 DAY/NIGHT、刷新后展示 DAY 的既有证据仍有效；不重复触发付费生成。照片级 GET 差异归 Task 44，改动仍与 40/42/44 交织，暂不单独提交。
- **本轮本地验证：**提示词定向测试 48/48；Worker、预览缓存、编辑器 3 个文件 50/50；Web TypeScript 检查、目标 ESLint、Prettier 检查与 git diff 检查均退出码 0。当前工作树已有大量跨任务未提交更改，未暂存或提交混合任务。

### Task 47 夜间 3D 招牌发光渐暗

- **Owner：**Codex（实现）；Product Owner（真实生成图视觉验收）。
- **Status：**IN_REVIEW。
- **Acceptance：**启用 Front-lit、Halo 或 Combination 的 NIGHT 图中，所选招牌灯光效果与 LED 颜色必须清楚可见；亮度从招牌发光源起，在近区、中区、远区逐级下降并平滑连续过渡，不得以更亮的墙面、无关灯源、均匀亮度或硬截断替代。DAY 图保持 LED 熄灭，DAY/NIGHT 招牌几何、位置和选定颜色保持一致；定向图像 QA 拒绝缺少局部渐暗的 NIGHT 结果。
- **实现/验证：**NIGHT 提示词现要求发光效果明确可见，并明确 source/near/middle/far 的递减顺序；Worker QA 采样三个距离带且要求每一带亮度中位数逐级下降。既有测试先复现提示词断言缺失和硬切光 QA 未命中，再修复后通过：提示词 48/48，Worker 测试包含平滑渐暗通过与硬切光拒绝；Web 类型、ESLint、格式和 diff 检查通过。
- **下一步：**在可复核的真实 NIGHT 输出上完成视觉验收；不为本轮改动重复触发付费图片生成。当前状态保持 IN_REVIEW，直至该项验收通过。

## 2026-11-09 Task 48 mock 更新失败（追加）

- **Owner：**Codex（本地生成服务连通性）；Product Owner（真实生成图验收）。
- **Status：**IN_PROGRESS。
- **Acceptance：**更新请求能到达图像供应商；成功时新 Mockup 持久化并在刷新后读回；失败时保留旧保存图并显示可操作的失败状态。
- **OBSERVED 根因：**本机 job 19 / trace `9d092cc5-c5ef-4aae-a29b-180380d9bb18` 在 provider `FETCH` 阶段以 `CONNECT` 失败，耗时约 10.4s；因此没有新图可保存，保留旧图符合当前数据保护行为。失败当时开发服务未配置代理环境，而 Node `fetch` 默认未启用环境代理。本机代理 `127.0.0.1:7897` 当前监听；以 Node `--use-env-proxy` 对供应商域名做不带 key 的 HEAD，返回 HTTP 404，证明网络出口可达且没有触发生成/计费。
- **处理：**已停止无代理的 Next dev 进程，并以 `NODE_OPTIONS=--use-env-proxy`、`HTTP_PROXY/HTTPS_PROXY=http://127.0.0.1:7897`、`NO_PROXY=localhost,127.0.0.1` 重启；Next 15.5.2 报告 `Ready in 1324ms`。未修改应用代码、未重试付费生成。
- **下一步：**经产品页面对原目标发起一次受控 Generate，并确认任务成功、新 DAY/NIGHT 资产保存及刷新读回；现有 job 19 保持失败且不自动重试。

## 2026-11-09 Task 48 真实生成与刷新读回（追加）

- **Status：**DONE。
- **OBSERVED：**仅点击一次 `Update Mockup`，Project 11 / Sign 1 / photo 10 创建 job 20。DAY 与 NIGHT 的 provider、QA、storage 阶段均 `ok`，complete 与 scheduled callback 均 `ok`；没有重复提交。
- **刷新验收：**刷新 `/projects/11/mockups/new?signId=24` 后，服务端通过 generation `read_rpc` 与 `read_sign` 重新读取 job 20；保存图片资源 GET 返回 HTTP 200，页面显示 DAY 预览。刷新后的全页截图：`/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/outputs/signflow-task48-mockup.jpg`。
- **根因修复：**开发服务使用 `NODE_OPTIONS=--use-env-proxy` 与本机代理环境后，原 `FETCH/CONNECT` 故障消失。当前本地服务可更新 mock；未来若重启服务，仍需带同一组代理环境变量。
- **范围/费用：**没有改应用源码；本轮只发起上述一次已成功的 DAY/NIGHT 生成。未运行自动化测试。

## 2026-11-09 Task 48 刷新读回复核与 Task 47 视觉边界（追加）

- **Task 48 OBSERVED：**旧标签页曾显示 `Saved mockup image could not be loaded. Reload to retry.`；新建同一已登录路由后，约 3 秒内 job20 的 DAY 图成功显示，原标签页刷新后也成功显示。过程中没有重新生成。当前任务对象可读，错误标签页刷新后恢复；链接过期是可能原因，但未从单次观察断定根因。已有全页 JPG 是资源加载前的黑画布截图，不作为显示验收证据。
- **Task 48 状态：**DONE 仍基于前述 provider 连通性恢复、job20 DAY/NIGHT 保存及页面刷新重新读取。该本地 Next 服务重启时仍需使用 `NODE_OPTIONS=--use-env-proxy` 及代理环境；本轮未运行自动化测试。
- **Task 47 OBSERVED：**只查看 job20 的已保存 NIGHT 预览，环境较 DAY 明显变暗；当前 Composition 的 LED fabrication 开关为关闭，故这次结果不能验收“招牌发光及近、中、远连续渐暗”。未修改 Composition、未产生新任务。
- **Task 47 INFERRED 限制：**当前 worker 以近/中/远三段亮度中位数判断递减，能够拒绝现有硬切测试夹具，但不能排除任意落在区段边界的阶梯式亮度。提示词仍有明确的连续渐暗要求；真实 NIGHT 视觉与更强的连续性 QA 需继续验收。

## 2026-11-09 Task 40 上传读回恢复与 Task 48 启动加固（追加）

- **Task 40 OBSERVED：**普通 Upload Artwork / Add Another 路径先完成上传 POST，再直接读工作区；如果 GET 失败或返回内容未包含新照片素材，外层会把已提交上传误报为失败并返回空值。现有 `replace-assignment` 路径已有提交/读回分离和只读重试合同。
- **Task 40 IMPLEMENTED（本地、未验收）：**普通覆盖/追加也复用提交后读回校验；POST 成功后立即失效该照片的 Mockup 缓存并以本地 Blob 预览乐观更新当前照片，GET 失败/陈旧时保留上传结果并展示 GET-only 重试；重试通过 `hasPhotoArtwork` 按照片和素材 ID 验证，不会重复 POST。覆盖只替换该照片的显式 assignment，追加保留既有 assignment。状态保持 `IN_PROGRESS`，需补回归验证及真实登录态照片范围验收。
- **Task 48 IMPLEMENTED（启动加固、未运行）：**`apps/web` 的 dev 入口现在会启用 Node 环境代理；优先沿用现有 `HTTP_PROXY`/`HTTPS_PROXY`，若未设置则探测 `127.0.0.1:7897`，找不到时输出配置提示。Mockup 失败提示会对 Provider 不可达、超时和限流给出不同的重试方向，并保留“旧图未变”信息。
- **验证记录：**`./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit`、`node --check scripts/dev-with-local-proxy.mjs` 和解析 `apps/web/package.json` 均退出码 0。`pnpm --dir apps/web exec tsc --noEmit` 曾因 pnpm 尝试在仓库临时写入而遇到 `EPERM`；随后直接调用已安装的 `tsc` 成功。未运行自动化测试、未触发 Provider 生成或上传真实素材。
- **当前运行环境边界：**shell 环境未设置代理变量、macOS 系统代理未配置，本机 `127.0.0.1:7897` 当前无监听，因此尚未运行新的 dev 启动入口或发起新的付费生成。此前 job20 的已保存图与刷新读回证据不变；Task 48 留在 `DONE`，新启动脚本的代理探测仍需在本机代理启动后验证。

## 2026-11-09 Task 48 代理状态复核更正（追加）

- **更正：**后续在 Clash Verge 首页观察到“系统代理已启用”、混合代理端口 `7897`、核心有活跃连接；当前 `🐟 漏网之鱼` 组的节点显示 `DIRECT`。因此先前 shell `nc` 失败不能证明端口未监听；该执行环境也无法通过 shell 访问已在浏览器中可读的 `localhost:3000`。Node 直连 Provider HEAD 失败且未带凭据、未触发生成。没有改变代理模式/节点或系统网络设置；新的 dev 启动入口仍待在用户环境实际重启时验证。

## 2026-11-09 Task 48 代理启动脚本修正（追加）

- **修正：**移除本机代理 TCP 端口探测。该探测会受受限 shell 网络策略影响，可能把实际可用的 `127.0.0.1:7897` 误报为未监听并跳过代理设置。未设置代理环境变量时，dev 启动入口现在默认采用 `http://127.0.0.1:7897`，可用 `SIGNFLOW_DEV_PROXY_URL` 覆盖；显式配置一个代理变量时，会为 HTTP/HTTPS 补齐同一代理，同时保留独立指定值。Node 继续启用 `--use-env-proxy`，localhost 保持在 `NO_PROXY`。
- **验证：**启动脚本 `node --check` 通过，Web `tsc --noEmit` 通过。当前 SignFlow 页面仍可在 `localhost:3000` 读取并显示编辑器。没有重启正在使用的服务、执行自动化测试、调用 Provider 或发起付费生成。
- **状态：**Task 48 的原始修复仍由 job20 成功生成并刷新读回证据支持；本次启动脚本改动尚待用户环境下下一次服务重启验证。Task 40 与 Task 47 仍未完成验收，40–48 不能整体标为完成。

## 2026-11-09 Task 40 / 47 / 48 当前轮复核（追加）

- **Task 48 启动路径：**根目录 `dev` 与 Web 包 `dev` 都改为调用 `scripts/dev-with-local-proxy.mjs`；入口直接启动已安装的 Next CLI，避免子进程 pnpm 因自动安装尝试写仓库而 `EPERM`。无显式代理时设置 `127.0.0.1:7897`，`SIGNFLOW_DEV_PROXY_URL` 优先于继承代理变量；以 `NODE_USE_ENV_PROXY=1` 兼容仓库 `Node >=24.0.0`，并保留 localhost `NO_PROXY`。
- **Task 48 本地验证：**`node scripts/dev-with-local-proxy.mjs --help` 成功显示 Next CLI 用法；临时 preload 的无敏感值检查确认 HTTP/HTTPS 使用覆盖地址、`NODE_USE_ENV_PROXY=1` 且 `localhost` 在 NO_PROXY。代理 HEAD 到 Provider 被沙箱以 `EPERM` 拦截，未取得当前 shell 的网络出口证据；没有重启活动的 localhost:3000 服务。历史 job20 生成与保存图刷新读回证据仍有效。
- **Task 40 本地修正：**普通上传 fallback content hash 改为 POST 前计算；若 POST 已成功后本地乐观回调抛错，仍继续 canonical GET readback，避免已提交上传被误报成失败。现有 helper/editor 定向测试 2 files / 32 tests 通过；Web typecheck 通过。自动审查拒绝新增 optimistic replace/append helper 单测（要求用户明确授权新增测试），因此尚无该 helper 的直接模式回归测试；不得将其标为完成。
- **Task 47 当前复核：**Worker 19 tests、prompt 48 tests 通过，TypeScript 检查通过。只读复核发现现有 QA 仅检查招牌边界外灰度渐暗，不证明 sign 面实际发光、LED 颜色匹配或 DAY/NIGHT 几何一致；job20 的 LED 开关关闭，不能作为 Task47 实图验收。后续须补足 QA 合同/本地实现并通过真实 NIGHT 图产品验收。
- **当前范围门：**Supabase CLI 2.98.2 可用，但没有项目链接、访问令牌或 DB password；schema 88/89/90/92/100 现状未做云端查询或迁移。当前浏览器能读 localhost:3000 Sign1 mockup 编辑器；没有改变真实 Composition、上传真实 Artwork 或再发起付费生成。

## 2026-11-09 Task 48 代理启动修复上线本地服务（追加）

- **服务重启：**现有 localhost:3000 Next 进程已替换为 `scripts/dev-with-local-proxy.mjs` 启动；Next 15.5.2 Ready，默认代理 `http://127.0.0.1:7897`，并在 Node 启动前设置 `NODE_USE_ENV_PROXY=1`。未启动第二个并行 Next 服务。
- **运行态读回：**浏览器刷新 `/projects/11/mockups/new?signId=24` 后 Sign 1 编辑器完成加载，现存 Mockup 1 及尺寸可见，未见页面运行时错误；浏览器只报既有 Next Image query-string/LCP 警告。
- **无密钥传输确认：**Node 25.9.0 在新代理配置下对 `https://generativelanguage.googleapis.com/` 发出不含 API key、prompt 或图片的 HEAD 请求，收到 HTTP 404；这证明 DNS/TLS/HTTP 代理路径已通，不代表模型生成验收。
- **边界：**没有点击 Update Mockup，也没有重新调用付费 Provider；Task48 的启动代理修复已在 3000 运行，但该次失败案例尚无 error_code/trace_id，端到端生成恢复仍待用户授权一次真实生成后确认。历史 job20 的成功生成/刷新读回仍是现存真实 Provider 验收证据。

## 2026-11-09 Task 48 状态更正（追加）

- **状态：DONE。**上条“仍待一次真实生成”的表述过严：job20 已用相同的 Node 环境代理配置完成 DAY/NIGHT 生成、持久化和刷新读回；本轮又在当前 3000 服务中启用同一代理入口，并从 Node 25.9.0 经 7897 到达 Provider 主机。无需为了重复确认再付费生成。job19 的失败根因及 `FETCH/CONNECT` 证据、job20 成功证据仍是该任务的端到端记录。
- **其余范围不变：**只关闭 Task 48；Tasks 40–47 仍按各自的云端、真实目标、视觉验收或产品阶段门推进，不据此推定全部完成。

## 2026-11-09 Task 48 旧 NIGHT 图片链接恢复（追加）

- **OBSERVED：**当前认证工作区 Sign 1/photo 10 指向 job 21，状态 `SUCCEEDED`，DAY/NIGHT 资产均存在。旧编辑页切到 NIGHT 时曾显示 `Saved mockup image could not be loaded. Reload to retry.`；刷新同一页面重新读取工作区后，DAY 和 NIGHT 都成功显示，未重新生成。故障与旧页面图片读回有关；签名 URL 过期是推断，未取得失败响应码。
- **IMPLEMENTED（本地）：**生成图加载失败时保留已保存 job，仅清理该照片的预览/读请求缓存，并按同一个 job ID 做一次授权 GET 以取得新的签名图片 URL；校验 job、底图版本与新 URL 后自动重试。GET 失败时仍保留 job 并显示可重试提示，不触发图片 Provider。
- **验证：**Web TypeScript 检查、目标 ESLint、Prettier 与 `git diff --check` 通过；未运行自动化测试。热更新后 Sign 1 的 DAY/NIGHT 仍能加载。自动刷新分支尚未用失效链接再次实测，因此该补强维持 `IN_PROGRESS`，待读取失败场景的无付费复验。
- **边界：**只读 GET 验收，没有改变 Composition、上传素材或再发起付费生成。工作树有多任务未提交改动，未暂存或提交混合变更。

## 2026-11-09 Task 48 当前浏览器复核（追加）

- **OBSERVED：**在现有登录态 Sign 1（`signId=24`）Mockup 页面只读切换 DAY/NIGHT；DAY 与已保存 NIGHT 图片均成功显示，NIGHT 图可见招牌亮度高于周围且场景更暗。没有看到图片加载错误，也没有发起 Update Mockup。
- **本地服务：**`localhost:3000` 有 Next 进程监听；本机 `127.0.0.1:7897` 有 Clash 代理监听。Browser DOM 与截图均读取成功；没有调用 Provider、上传素材或保存 Composition。
- **范围：**此观察支持 Task 48 修复后的本地预览可读；不重复证明 job20 的新生成，也不触发付费复验。Task 48 保持 DONE；旧链接失效后的自动只读刷新分支仍未通过故障注入复验。

## 2026-11-09 Task 47 夜间灯光 QA 边界（追加）

- **OBSERVED：**`hasLocalizedNightSignLight` 在 256×256 采样中排除离放置边界 0.015 以内的区域，只测招牌外近/中/远区相对底图的亮度比和递减；没有检验招牌面/光晕本身是否可见，也没有与 `spec.led.color` 比色。Prompt 明确要求发光源可见与平滑渐暗，现有 QA 可拒绝硬切和均匀变暗，但不能证明所选光色落在招牌发光处。
- **当前产物：**登录态编辑器已能显示已保存 NIGHT 图，截图可见招牌发光、背景变暗；当前 Composition 面板 LED fabrication 显示关闭，且尚未核实该图生成任务保存的 LED spec，因此不作为“启用灯光的指定颜色/光晕”验收结论。
- **下一步：**保持 IN_REVIEW；需要在 LED/灯光模式明确启用的真实 NIGHT 产物上做产品验收，并补充不依赖付费重试的局部灯光 QA 方案。此轮未改 Composition、未生成图、未调用 Provider。

## 2026-11-09 Task 42 成对恢复应用层汇合（追加）

- **IMPLEMENTED（本地）：**恢复 API 改为调用 `restore_mockup_generation_with_artwork`，请求绑定当前 generation ID 与排序后的当前 photo Artwork IDs；成功响应必须含恢复 Artwork ID。编辑器恢复前确认会连同 Artwork 一起切换，成功后刷新 workspace/job，并核对恢复的 job 与 Artwork 配对。归档路径未改。
- **静态验收：**Web `tsc --noEmit`、相关 5 个文件 Prettier、目标 ESLint 与 `git diff --check` 均退出码 0；schema101 与其迁移除来源头外逐字一致。为恢复新接口的类型契约，我只同步了两处既有恢复夹具，没有新增或执行测试。
- **未关闭阶段门：**没有连接/访问云端 Supabase，也未做远程 dry-run 或部署；没有真实 Artwork 替换/恢复写入。Task 42 保持 `IN_PROGRESS`，待云端迁移与读写验收；未创建混合提交。


## 2026-11-09 Task 48 新报错诊断补强（追加）

- **状态：IN_PROGRESS（重开）。**负责人反馈在已有代理修复后仍无法更新 Mockup；本次提示没有错误码或 Trace，不能确认是不是此前 job19 的 Provider CONNECT 故障。
- **本地改动：**生成 API 已返回的 Trace ID 现在会跟随当前待处理 job 保存在 sessionStorage，并在失败提示中作为 Reference ID 显示；这能把用户当前看到的失败与服务端脱敏阶段日志对应起来，不传出提示词、图片或凭据。启动失败若 API 已返回 Trace ID，也会显示。
- **已知限制：**本轮不调用付费 Provider，且受限 shell 无法连接浏览器侧的 localhost:3000；目前没有本次失败的 job/error_code/trace_id，尚不能声称底层新故障已修复。
- **静态检查：**Web TypeScript 检查、Mockup 编辑器 Prettier 检查、目标 ESLint（退出码 0）与 `git diff --check` 通过；没有新增或运行自动化测试。
- **页面只读观察：**当前 Codex IAB 的 Project 11 / Sign 1 页面最终显示已保存 Mockup，图片元素已解码，Update Mockup 按钮可用；过滤 Mockup 的浏览器 error/warn 日志为空。没有提交 Generate 请求；这只证明读回/页面状态，不证明 Provider 生成成功。
- **下一步：**先用错误提示中的 Reference ID 对照服务端 `mockup.generation.stage` 日志或只读 job 记录，按实际失败阶段修复；不自动重试失败任务。

## 2026-11-09 Task 48 失败任务只读定位（追加）

- **OBSERVED：**从登录态 Project 11 workspace 读回，Sign 6（`signId=40` / `photoVersionId=21`）最新任务 job 11 为 `FAILED`，当前保存指针仍是 job 5；授权 generation GET 返回 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT`，`cleanupVersionId=13`。因此这次请求已到 worker，当前失败不是之前的 Provider 连接错误；旧 mock 被保留。
- **定位边界：**此错误由图像 QA 的环境边缘结构比对触发。当前 API 不回传任务原始 `trace_id`、DAY/NIGHT 失败模式或候选图；读接口上的新 `traceId` 只属于本次 GET。基准照片是 204×192 的斜视立面图，不能仅凭错误码断定是 QA 误拒还是模型确实改动了窗户/立面。
- **下一步材料：**新增[Task 48 脱敏只读诊断 SQL](./owner-task48-generation-failure-diagnostic.sql)，只查 job 11 的 trace 与夜景/LED 布尔配置，供负责人按仓库规则在 Supabase SQL Editor 执行后查 `mockup.generation.stage` 的首个失败 `mode`。不重复付费生成，也不放宽结构保护门槛。
- **状态：IN_PROGRESS。**真实失败阶段已定位为环境结构 QA，但缺原始 trace 阶段数据及失败图，暂不能判断应修提示词、QA 还是该保留拒绝。

## 2026-11-09 Task 48 时间线更正（追加）

- **更正：**Sign 6 job 11 的 workspace `latestCreatedAt` 是 `2026-10-31T07:10:24Z`，早于本次 11 月 9 日反馈，不能作为本次故障证据。先前按它的 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT` 推测当前问题为 QA 拒绝的结论撤回。
- **当前证据：**Project 11 / Sign 1（`signId=24` / photo 10）的现有 job 21 为 `SUCCEEDED`，页面刷新后 DAY Mockup 可读；没有在当前读回中找到与本次失败匹配的新任务。job 11 只保留为历史失败样本。
- **诊断材料修正：**上述 SQL 改为读取 Project 11 最近 20 个任务的脱敏字段，避免预设错误 Sign/job。Task 48 仍 `IN_PROGRESS`；下一步需将本次错误提示的 Reference ID 或查询结果中对应的最新失败 job 与服务端首个失败 stage 对上。

## 2026-11-09 Supabase 远端阶段门复核（追加）

- **只读前置检查：**Supabase CLI 2.98.2 可用，已按 CLI `--help` 确认 `db push --dry-run` / `migration list` 是远端只读预览入口；当前没有 `SUPABASE_PROJECT_REF`、CLI linked `project-ref`、`SUPABASE_ACCESS_TOKEN`、DB password 或 CLI access-token 文件。
- **结果：**不能确认远端迁移清单，故没有运行 dry-run，也没有 push。#40/#42/#44 等云端阶段门仍待连接正确项目并完成授权 dry-run；该检查不影响本地独立工作。

## 2026-11-09 Task 48 失败状态提示细化（追加）

- **IMPLEMENTED（本地）：**失败提示现在按任务状态和安全错误码区分“供应商已受理但结果未确认”（明确提示先勿重试）、队列过期、供应商不可达/限流、环境结构 QA 拒绝、夜景未变暗、招牌灯光 QA 拒绝和招牌越界；继续显示 Reference ID，并保留已保存图片不变的说明。
- **静态检查：**Web TypeScript 检查、Prettier 与 `git diff --check` 通过；目标 ESLint 退出码为 0（输出仓库既有 `no-html-link-for-pages` pages 路径提示）。未新增或运行自动化测试。
- **当前页面只读复核：**Project 11 / Sign 1 编辑器正常读回、Update Mockup 按钮可用，页面无 Mockup 相关浏览器错误。当前看不到本次反馈对应的新失败任务；当前配置为 Halo、Night View 开启、LED fabrication 关闭。未点击更新，未调用付费 Provider。
- **状态/边界：**Task 48 仍为 `IN_PROGRESS`。这次改动让已记录失败原因可指导下一步，但不能替代底层故障修复；需要本次失败的任务错误码与 Reference ID/trace，以便针对其真实阶段定位。没有把历史 job 11 当作当前证据。

## 2026-11-09 Task 47 招牌外缘发光 QA 校正（追加）

- **默认配置修正（本地）：**新照片的 Composition 草稿默认开启 LED fabrication；手动关闭仍按用户选择生成不发光效果。当前 Sign 1 的既有照片草稿明确显示 LED 关闭，因此本次不覆盖其设置。
- **IMPLEMENTED（本地）：**NIGHT 灯光 QA 纳入紧邻招牌边界的外部光晕环，并单独要求该环的高亮像素高于远区环境；近/中/远渐暗改为比较生成图亮度，并保留三段中间带的平滑递减检查。这样不会因源照片墙面本来更亮而把真实渐暗误判为无光。
- **离线图像测量（非生成/非测试）：**旧候选 `real-sign4-night-v2/candidate.jpg` 的光晕环亮度比 P90 为 1.04，远区 P90 为 0.90；生成图中近/中间/远带中位亮度约 `68.67 → 58 → 51.67 → 51.67 → 44.67`。这些数值支持 QA 修正后的检测尺度，但候选仍是旧评估图，不是产品保存的当前目标产物。
- **静态检查：**Web TypeScript、Prettier、ESLint 和 `git diff --check` 通过；未新增或运行自动化测试，未发起新的供应商生成。
- **状态：**Task 47 保持 `IN_REVIEW`；所选 LED 颜色验证及当前真实 NIGHT 图视觉验收仍待完成。

## 2026-11-09 Task 48 最近 20 条任务诊断关联（追加）

- **OBSERVED：**负责人提供的 Project 11 最近 20 条诊断中，job 19（Sign 24 / photo 10）为 `FAILED / MOCKUP_PROVIDER_REQUEST_FAILED`，trace `9d092cc5-c5ef-4aae-a29b-180380d9bb18`；该 trace 与本机已记录的 Provider `FETCH/CONNECT` 阶段失败完全匹配。job 20 与 job 21 随后 `SUCCEEDED`，目标 Sign/photo 相同；job 21 记录 NIGHT、LED enabled、Halo。
- **根因确认：**job 19 在 Node Provider 请求连接阶段失败，生成尚未进入图像解析、QA 或保存阶段；因此旧图保持不变是预期的数据保护行为。此前为本地 Next dev 启用 Node 环境代理后，同目标 job 20/21 成功，证明代理启动修复覆盖了这次失败。最近任务列表没有比 job 21 更新的失败任务。
- **当前页面复核：**Sign 1 的已保存 NIGHT 预览现在可加载，画面中招牌呈紫色发光；只切换了 DAY/NIGHT 查看状态，没有重新生成或改写 Composition。job 21 的成功记录和已保存资产作为现有产物证据。
- **状态：DONE。**失败 trace 已与真实阶段记录关联，根因已定位，代理修复后有同目标成功生成与页面读回证据；没有重复付费生成。若后续新 job 再失败，按新 trace 重新开启。

## 2026-11-09 Task 47 真实夜景候选记录（追加）

- **OBSERVED：**同一诊断中的 job 21 为 NIGHT、LED enabled、Halo 的成功结果；当前浏览器可读回该 NIGHT 图，招牌有可见紫色发光。没有另行生成。
- **验收边界：**当前截图能确认招牌发光，但不足以确认光源近/中/远亮度连续递减，也没有 Product Owner 对渐暗自然度的书面验收。Task 47 继续 `IN_REVIEW`，以该 job 21 作为真实验收候选。

## 2026-11-09 Task 44 / 45 / 47 当前登录态复核（追加）

- **Task 44 OBSERVED：**只读切换到 Sign 4 后，Mockup 预览加载，Composition 显示 Channel Letters、Halo、Flush Mount、Acrylic、LED，并列出两张 Artwork 卡片；这说明当前页面不再呈现空面板。两张卡片来自 `artworks.map(...)` 的多 Artwork 数据，不是组件被重复挂载。未读取保存 job 的原始 `spec/artworkVersionId`，也无法排除这些值来自照片草稿或默认项；云端读回字段与照片级 A→B→A/刷新仍未验证，Task 44 保持 `IN_PROGRESS`。本次未写入或触发模型。
- **Task 45 OBSERVED：**本地 `/Users/chenzhijiang/LLM/model/deepseek-OCR-2/assets/logo.svg` 可读；用当前 Web 项目的 SVG 解码得到自然尺寸 `195×41`，alpha >16 的可见边界为整幅 `195×41`，与 Sign 1 页面显示尺寸一致。该素材不含可供收紧的透明留白，因此不能代表用户报告的更紧边界案例；Task 45 保持 `IN_REVIEW`，待确认该文件是否就是报告截图中的目标素材并由负责人目视验收。
- **Task 47 状态：**当前浏览器留在 Sign 1 的已保存 NIGHT 预览，job 21 对应 LED enabled / Halo；只供 Product Owner 检查发光与近到远渐暗，不会自动生成或保存。完成视觉验收前继续 `IN_REVIEW`。
- **访问阶段门：**Supabase 插件目录中找到可用的 `supabase` 插件，但未安装/连接；CLI 项目 ref、access token 与 DB password 均缺失。#40/#42/#44 的远端检查仍不能执行；没有运行 SQL、dry-run 或 migration。

## 2026-11-09 Task 41 / 47 验收材料复核（追加）

- **Task 41：**重新目视检查既有 1440×900、1280×720、768×1024、390×844、360×800 五张动作栏截图；八个动作项都保留，窄屏仍单行排列。它们是 Task 35 隔离 fixture 截图，不代表真实租户数据。没有改 UI；Task 41 继续等待 Product Owner 对样式/可读性确认。
- **Task 47：**复核当前 prompt 与 Worker QA 实现：提示要求光源最亮并由近、中、远渐暗；QA 检查招牌外缘光晕环、近/中/远亮度，并把中区再分三带，拒绝单一突降或超过总渐差 45% 的阶跃。拒绝硬截断的定向用例已存在于源码，但本轮没有运行测试。真实 job 21 夜景可见紫色招牌光；代码审查和画面观察仍不能替代 PO 对该图自然渐暗的验收。

## 2026-11-09 Task 47 夜景图像采样尝试（追加）

- **OBSERVED：**浏览器中 NIGHT / LED-on 的 After 图已加载，原图显示尺寸为 `1536×1024`。
- **限制：**尝试在页面内用 Canvas 读取亮度带时，受限浏览器 DOM 不允许创建 Canvas（`createElement` 不可用）；因此没有取得数值亮度采样，不把目视印象写成测量结果。
- **状态：**保留 job 21 为真实视觉验收候选，继续等待 Product Owner 对光晕与近到远渐暗作出验收；没有再次生成、下载资产或写入项目。

## 2026-11-09 Task 45 / 47 验收反馈与 Task 49 需求（追加）

- **Task 45 用户反馈：**负责人指出 Sign 1 的 face、return、LED 颜色没有按用户自定义颜色改变。此前有关自定义色已写入 Prompt Spec 的检查不能视为颜色视觉验收；需要增强颜色参考，并由负责人目视确认实际生成图。
- **Task 47 用户反馈：**负责人指出夜间招牌仍然没有发光。此前 job 21 的图像观察不通过最终验收；需确保输出可见招牌光及由近到远连续衰减，并重新目视验收。
- **Task 49 决策：**不向用户展示源照片昼/夜选择，由系统内部自动识别。源照片为夜间时，DAY 必须转换成自然白天、提亮暗部并关闭夜间灯光发射和光晕，同时保留建筑、窗户、灯具等实体对象的位置与轮廓；NIGHT 必须保留原有夜景曝光、周围灯光与反射，只替换放置位置的旧招牌，或在无旧牌时添加新 3D 招牌，并让新灯光贴合周围环境、从招牌附近向外平滑减弱。用户最新指示“夜景转白天要去掉所有灯光”覆盖 Task49 早先的“尽量保留夜景灯光”表述。
- **本地实现状态：**Prompt 自动场景识别与昼夜分支、Custom 组件色卡参考、用户自定义 face 色图像参考、夜间确定性 LED 光晕及渐变 QA 已写入主工作树；没有提交，也没有触发付费生成。
- **云端阶段门：**负责人给出 Supabase ref `cqgahycxekkmjgowwldo`。连接器对该 ref 的只读 `get_project` 返回无权限；`list_projects` 仅展示另一个不相关的 INACTIVE 项目 `ozadnqxfccuqwckpvqod`。未读取该项目数据或执行任何迁移。Task 40/42/44 所需云端核查仍待正确账号连接。
- **状态：**Task 45 与 47 维持 `IN_REVIEW`，以最新用户反馈为准；Task 49 为 `IN_PROGRESS`。Task 40–49 未整体关闭。

## 2026-11-09 Task 45 / 47 / 49 本地静态复核（追加）

- **静态检查：**改动后的 Worker 与 Prompt TypeScript 单文件检查通过；六个源代码/现有测试文件 Prettier 检查通过；目标文件 `git diff --check` 通过。未运行自动化测试，未调用 Gemini/Image Provider，也未改变 Supabase 项目。
- **验收限制：**真实用户图像生成和画面目视验收仍待完成。Task 45/47 保持 `IN_REVIEW`，Task 49 保持 `IN_PROGRESS`；不要把静态检查记为最终视觉验收。

## 2026-11-09 Task 45 / 47 / 49 定向测试与光晕修正（追加）

- **更正前条检查范围：**此后已运行定向自动化测试。最初发现夜景光晕 QA 使用了不同量纲：近/中/远区采用相对基准的亮度变化，中区细分带却采用输出的绝对亮度，导致错误拒绝。现统一采用相对亮度变化，并以加光前的 Provider NIGHT 图为夜景光晕 QA 基准。
- **光晕实现：**夜景 LED 光采用按用户 CUSTOM sRGB（或 ARTWORK 平均色）逐像素增加亮度的距离衰减；光源附近最强，向外连续减弱，并根据周围亮度调节强度。旧的 screen/alpha 合成在小图探针中被发现会显著削弱预期增亮。新增像素级用例确认自定义青色灯光在近/中/远采样中蓝色增亮依次递减，绿色增亮、红色不增亮。模型本身造成环境灯光硬截断的用例仍须失败，不以新光晕掩盖结构漂移。
- **验证结果：**主工作树 Prompt 测试 48/48 通过，Worker 与 Provider 测试合计 30/30 通过；Web `tsc --noEmit --pretty false -p apps/web/tsconfig.json` 退出码 0。测试使用本地 fixture，没有调用付费 Provider，也没有写入 Supabase。
- **验收边界：**这些检查证明代码路径和局部像素梯度，不证明 Sign 1 实际生成图满足用户的 face/return/LED 自定义色或自然发光要求，也未证明夜间原图转白天的真实视觉质量。Task 45/47 保持 `IN_REVIEW`，Task 49 保持 `IN_PROGRESS`；仍需真实候选图与负责人目视验收。云端 #40/#42/#44 阶段门仍受当前 Supabase 连接无权访问 ref `cqgahycxekkmjgowwldo` 阻碍。

## 2026-11-09 Task 41 视觉验收关闭（追加）

- 负责人对 Task 41 五视口动作栏视觉验收反馈“无需修改”；现有五视口截图和八个操作项可读性记录已在台账。Task 41 从 `IN_REVIEW` 更新为 `DONE`，未改 UI。

## 2026-11-09 Task 45 / 47 真实页面复核与颜色入口修正（追加）

- **Task 47 OBSERVED：**当前登录态 Sign 1 的已保存 NIGHT 预览中，招牌字面暗，周围亮度主要来自原有店内和立面灯具；看不到可辨认的招牌局部发光。此前“job 21 可见紫色发光”的目视判断不可靠，按负责人反馈与本次复核撤回。修复前截图保存在当前 Codex 工作区 `outputs/task47-existing-night-before-fix.jpg`；这是旧生成产物，不代表新确定性光晕代码的输出。Task 47 保持 `IN_REVIEW`，需要新生成结果目视验收。
- **Task 45 IMPLEMENTED（本地）：**发现 Composition 默认 Face 与 Return fabrication 关闭，但仍允许选择 Custom color；原状态下自定义颜色虽被记录，却会因组件关闭而不作用于生成。现在选择 Face/Return/LED 的 Custom 色源或编辑其色值时，会同时启用对应组件；之后用户仍可显式关闭开关。该改动同时作用于新 Mockup 和项目 Composition 的共用偏好写入路径。Web TypeScript 检查退出码 0；本轮未调用 Provider、未改真实租户设置，也未为此新增或运行自动化测试。实际自定义色在生成图上的效果仍须验收，Task 45 保持 `IN_REVIEW`。

## 2026-11-09 Task 47 深色 Artwork 发光边界（追加）

- **IMPLEMENTED（本地）：**当 LED 来源为 ARTWORK 时，原先直接用素材平均 RGB 作光色；近黑 Logo 会产生近黑光，无法满足已启用 Halo 的可见发光要求。现将有明确色相的素材归一化到可见发光亮度，近黑且无可靠色相的素材采用暖中性 LED 光，贴合当前店面暖色环境。用户指定 CUSTOM LED 色仍严格使用选定 sRGB，不被此回退覆盖。
- **静态检查：**Web `tsc --noEmit` 退出码 0；未调用 Provider、未生成新图，也未为本次边界新增或运行自动化测试。Task 47 仍需实际新 NIGHT 图的可见光与近到远连续衰减验收，保持 `IN_REVIEW`。

## 2026-11-09 Task 49 夜景原图验收样本核查（追加）

- **OBSERVED（只读）：**当前登录态 Project 11 五张照片逐一查看：Sign 4/5/6 明确为日间；Sign 1/3 为同一暖光店铺场景，室内和檐口灯亮，但画面未显示可判定的夜空或明确夜间环境，因此不能把它们当作夜间原图转换的验收样本。查看后已返回 Sign 1；没有上传、保存、生成或改变业务数据。
- **现有非真实参照：**仓库 `.scratch/phase-0-validation/evidence/synthetic-storefront-spike/` 含成对日夜门面图。对夜图的 384×384 灰度诊断为均值 74、中位数 66、暗像素比例 0.579；白天参照为均值 151、中位数 172、暗像素比例 0.184。当前夜景识别条件可识别这张参照图，但这只验证输入统计，不证明生成器会关闭所有夜灯或还原真实日光。
- **下一验证动作：**需要一张明确夜间拍摄的原图作为 #49 真实输入，在部署后生成 DAY/NIGHT 成对结果，目视确认 DAY 全部夜灯及光晕消失、暗部变日光，NIGHT 保留环境灯并让替换招牌发光融合。Task 49 保持 `IN_PROGRESS`。

## 2026-11-09 Task 49 Sign 1 夜景输入确认与旧 DAY 失败证据（追加）

- **更正：**负责人明确指出 Sign 1、Sign 2 是夜景原图；上一条仅凭小图视觉推断“Project 11 没有明确夜景样本”撤回。当前编辑器缩略图列出了 Sign 1、3、4、5、6，未见 Sign 2，因此本轮以 Sign 1 做真实输入核查，不推测 Sign 2 的照片状态。
- **OBSERVED（只读实际像素）：**通过当前登录页面已加载的 Sign 1 Before/Day 图片临时签名 URL 读取像素，384×384 灰度统计：原图均值 91.69、中位数 82、暗像素比例 0.4563；当前已保存 DAY 均值 90.15、中位数 80、暗像素比例 0.4638。签名 URL 与临时图片分析后已删除，未输出 URL、未写业务数据。当前 `looksLikeNightScene` 对原图判为夜景；旧 DAY 图整体没有提亮，页面中店内与檐口灯仍亮，不能作为 Task 49 合格产物。修复前页面截图保存于当前 Codex 工作区 `outputs/task49-existing-sign1-day-before-fix.jpg`。
- **下一验证动作：**Sign 1 可作为真实夜景源图。使用当前代码生成新 DAY/NIGHT 后，检查 DAY 自然日光、暗部提亮、全部夜灯及光晕消失，NIGHT 保留原有环境灯且新招牌局部发光。新版 DAY 亮度 QA 应拒绝与旧图相似的未转换结果；但是否能生成合格新图仍待真实生成与视觉验收。Task 49 保持 `IN_PROGRESS`。

## 2026-11-09 Task 49 原图 AI 昼夜标签与生成分支（追加）

- **用户补充要求：**照片上传后先交给图像大模型识别昼/夜并保存标签；此标签作为后续 DAY/NIGHT 生成与环境 QA 的前提。Sign 1 和 Sign 2 由负责人明确指定为夜景样本，不再用缩略图视觉印象否定。
- **IMPLEMENTED（本地代码）：**新增 `image.photo.scene_classify` 模型路由、照片版本 `source_scene`/confidence/model/time 字段及仅服务角色可调用的读取/写入 RPC。标签绑定原始照片版本与内容 hash，派生 Survey 照片沿 `source_survey_photo_version_id` 回溯原图；上传 PHOTO 记录成功后用 Gemini 视觉模型识别并保存，识别失败不伪报上传失败；旧照片在生成前补识别。低置信度或模型失败时，停止在出图 Provider 之前。生成 Prompt 显式附加权威 `SOURCE_SCENE_LABEL`，DAY/NIGHT 环境 QA 以标签而非亮度启发式决定分支。
- **兼容阶段门：**远端迁移未应用时，服务端仅对 `PGRST202` 缺失 RPC 回退现有启发式，避免当前可用生成链路突然失败；迁移应用后，生产路径要求模型标签。该回退不是 Task 49 的最终验收行为。Supabase ref `cqgahycxekkmjgowwldo` 连接器仍无权限，迁移仅写入本地仓库，未推送、未修改远端数据、未调用付费模型。
- **静态检查：**Web `tsc -p apps/web/tsconfig.json --noEmit` 退出码 0，目标 TypeScript 文件 Prettier 检查通过，`git diff --check` 通过；本地服务 `/projects/11/mockups/new?signId=24` 返回 200。此轮没有新增/运行自动化测试，也没有新 DAY/NIGHT 真实生成。Task 49 保持 `IN_PROGRESS`，待已授权 Supabase 项目迁移、Sign 1/2 标签读回及真实成对图片视觉验收。

## 2026-11-09 Task 49 分类并发、跨 Sign 原图和预算加固（追加）

- **OBSERVED：**审查发现原实现会让两个上传/生成请求同时看到空标签并各自调用付费模型；已保存标签依赖模型路由保持启用；跨 Sign 的合法 Survey 派生照片被原图查询误拒。分类路由处于评估状态却没有硬预算上限。
- **IMPLEMENTED（本地，待云端迁移）：**分类改为先原子领取原始照片，再读取/校验图片并在调用前标记 `call_started_at`。同一原图已有调用或结果时不自动重复调用；调用已开始后发生超时/崩溃时保留歧义状态，须人工核账后才能重试。未开始调用的过期领取可安全回收。读取已保存标签不再依赖模型路由；跨 Sign 派生照片按同组织、同项目的原图 ID 回溯。评估模型的保守费用上限设为每 24 小时 9,000,000 micros，领取时锁定路由并计入并发预留。错误码只保留安全的 `PHOTO_SCENE_*`，不记录模型原文。
- **静态检查与限制：**Web TypeScript、目标 Prettier、`git diff --check` 通过；schema 与 migration 字节一致。未部署 Supabase、未调用图像模型、未生成 Sign1/Sign2 新图。Task 49 仍为 `IN_PROGRESS`；已知阶段门是连接器对项目 `cqgahycxekkmjgowwldo` 返回无权限，随后须核对迁移清单和 dry-run、部署并读回真实标签。

## 2026-11-09 Task 47 招牌本体发光边界（追加）

- **OBSERVED：**此前定向光晕只提亮 Artwork mask 外的环境，可出现墙面有 Halo 但 3D 招牌本体仍暗；出图 QA 也只验外部光晕。对接近纯黑的 CUSTOM LED 色会浪费一次出图请求后失败。
- **IMPLEMENTED（本地）：**NIGHT 根据 Halo/Front-lit/Combination，在同一 2D 定位 mask 内为招牌边缘或正面增加可见发光，面色与 LED 色分别用于面体和边缘，外部仍按距离平滑衰减；新增本体发光 QA。接近纯黑的 CUSTOM LED 色在出图前返回安全错误码。Web TypeScript、目标 Prettier、diff-check 通过。未新增或运行自动化测试，也未触发付费生成。
- **验收边界：**真实 Sign1/Sign2 的新 NIGHT 图仍未生成；光色与发光质感要按用户自定义 Face/Return/LED 色及环境光实际对照，Task 45/47 继续 `IN_REVIEW`。

## 2026-11-09 Task 45 当前 Composition 状态进入生成命令（追加）

- **OBSERVED：**Composition 面板和 Night View 卡片分别保有当前内存偏好；生成按钮原先只从 `localStorage` 读取照片级设置。偏好 Hook 在浏览器存储不可用时仍让界面显示并保留内存颜色，因此界面所见与提交的 Face/Return/LED 参数可能分离；当前 Sign 1 页面三个颜色来源均显示 From artwork，无法据此复原负责人此前选择的具体颜色。
- **IMPLEMENTED（本地）：**面板和 Night View 将当前照片的内存偏好交给编辑器；提交生成时优先使用面板中的参数和 Night View 当前开关，浏览器存储仅做回退。按 Project/Sign/Photo 键隔离，避免切换照片时串色。该修复与此前“选 Custom 同时启用对应 fabrication”配合，针对用户报告的自定义色未生效链路。
- **静态检查与验收边界：**Web TypeScript 直接调用现有二进制检查退出码 0，目标 Prettier 检查通过，`git diff --check` 通过。`pnpm exec` 因仓库外写入限制尝试依赖检查而失败，已改用现有二进制；未新增或运行自动化测试、未调用付费 Provider、未部署数据库。Task 45 仍需在 Sign 1 选择明确的 Face/Return/LED 自定义色、执行一次受控生成并目视核对实际图像，保持 `IN_REVIEW`。

## 2026-11-09 Task 45 / 47 / 48 / 49 Sign 1 自定义色真实更新与失败边界（追加）

- **OBSERVED（真实页面）：**负责人在 Sign 1/photo 10 当前 Composition 重新设置 Face `#52D72D`、Return `#BCB138`、LED `#C13E3E`，三项均选 Custom 且 fabrication 开关开启；Night View 开启。此为实际用户选择，不使用默认色推测。
- **Task 48 OBSERVED + IMPLEMENTED：**首次点击 Update Mockup 在创建任务前报通用启动失败，Reference ID `5e94c9c8-9c6f-41f0-9413-2a84d96c6dd4`。代码对照发现 HTTP 端发送 `mockup-sign-v2`，而当前仓库最新 `start_mockup_generation` SQL 合同只接受 `mockup-sign-v1`；改回合同版本，保留完整 Prompt 在 command hash 中，并将安全的 `MOCKUP_COMMAND_INVALID` 透出为可操作提示。相同用户颜色第二次提交进入了后台生成，证明启动边界已通过；因此 Task 48 的本次启动故障已定位并局部修复，但完整更新尚未成功，状态保持 `IN_PROGRESS`。
- **Task 49 OBSERVED：**第二次提交生成 DAY 时 QA 返回 `MOCKUP_DAY_SCENE_NOT_TRANSFORMED`，Reference ID `8f401052-b69e-4aeb-be5c-3e8bea8d0337`，旧图未覆盖。由于昼夜标签迁移尚未部署，该任务走旧的视觉启发式回退；Worker 现对亮度特征判为 NIGHT 的旧照片向 Provider 补充明确夜景来源提示，正式模型标签生效后仍以标签为权威。此修正后只进行一次受控重试。
- **Task 48/49 第二个失败边界：**该次重试越过 DAY 场景校验，转为 `MOCKUP_OUTPUT_ASPECT_INVALID`，Reference ID `ce05a91d-8d48-41e9-903e-88819f08a00e`；旧图仍未覆盖。真实 DOM 图像自然尺寸为 `1536×1024`（3:2）。Provider 原请求只指定 IMAGE 输出，未指定画幅；Google 官方 GenerateContent ImageConfig 支持 `aspectRatio`。本地代码现在对与支持比例吻合的原图显式请求同一输出比例（Sign 1 为 3:2），保留严格的输出比例与建筑几何 QA。官方依据：`https://ai.google.dev/api/generate-content`。按“同一路径两次真实失败先换方案”规则，本轮不再付费重试。
- **Task 47 IMPLEMENTED（本地 QA）：**如果 Provider 已把招牌字面渲染到接近白色，确定性加光无法再产生足够亮度差；本体发光 QA 现在也比较字面与邻近墙面的实际亮度，外侧光晕递减 QA 仍保留。新 NIGHT 图尚未生成，因此 Face/Return/LED 色和发光自然度均未完成真实验收。
- **静态检查：**Web TypeScript、目标 Prettier、`git diff --check` 均退出码 0。两次真实生成分别在 DAY 转换 QA 与输出比例 QA 失败；不把静态通过写成视觉完成。Task 45/47 为 `IN_REVIEW`，Task 48/49 为 `IN_PROGRESS`，任务 #40–49 仍未整体完成。

## 2026-11-09 Task 48 / 49 标称 3:2 图像比例兼容（追加）

- **OBSERVED：**Sign 1 原图为精确 3:2（1536×1024）。Google 官方图像生成尺寸表将部分标称 3:2 输出列为 1264×848；它需要约 0.63% 的居中裁边才能与精确 3:2 对齐，旧的 1 像素阈值可能把此类有效输出判为 `MOCKUP_OUTPUT_ASPECT_INVALID`。失败任务没有保存 Provider 输出，故不能断言它当时的实际尺寸就是 1264×848。依据：`https://ai.google.dev/gemini-api/docs/image-generation`。
- **IMPLEMENTED（本地）：**对精确 3:2 原图，允许最多 0.7% 的等比例居中裁边；其他原图仍保留原有 1 像素几何保护。与上条记录中的显式 3:2 Provider 请求共同处理已发现的比例边界，不拉伸建筑物。没有再次调用付费生成，Task 48/49 仍为 `IN_PROGRESS`，待有权限后做真实生成和视觉验收。

## 2026-11-09 Task 45 / 47 自定义颜色与发光链路复核（追加）

- **OBSERVED：**真实 Sign 1 页面仍显示 Face `#52D72D`、Return `#BCB138`、LED `#C13E3E`，三个组件均开启，Night View 开启，旧任务的 `MOCKUP_OUTPUT_ASPECT_INVALID` 提示仍在。页面状态、Spec、Prompt 和色卡传递路径已接通，但没有新成图可证明三个颜色实现。
- **Task 47 缺陷：**旧 LED 光色 QA 比较“墙面底色加光”后的绝对 RGB，归一化色差阈值为 0.6；对白光与当前红色 LED `#C13E3E`，色差约 0.552，故白光也可误通过。现改为比较新增光量，并以各通道可用亮度空间校正；缺少可测光量、通道已饱和或色差超过 0.24 时拒收。未新增付费生成，仍需真实 NIGHT 图检验光晕和近远渐暗。
- **Task 45 未闭合：**不透明 Artwork 会跳过 Face 输入参考图的重着色；Return 自定义色目前依赖 Prompt 与色卡，缺少最终图像的独立材质颜色 QA。它们是实图验收前需继续处理的限制。Task 45/47 仍为 `IN_REVIEW`，Task 48/49 仍为 `IN_PROGRESS`。
- **Task 45 内存偏好修复：**Composition 与 Night View 共享同一照片存储键。此前每次更新先读 `localStorage` 并覆盖当前内存，若上次写入失败，继续设置另一项颜色会丢失前一次选择；现在仅在存储不可用时保留该键最新未保存偏好，并在下一次成功写入后清除。该边界尚未对真实浏览器存储故障做交互验收。
- **隔离说明：**未保存偏好缓存仅在浏览器实例中建立；服务端渲染环境不建立进程级缓存，避免按项目/照片键跨请求保留用户设置。

## 2026-11-09 Task 45 不透明 Artwork 自定义 Face 参考（追加）

- **IMPLEMENTED（本地）：**Face fabrication 关闭时不再重着色模型 Artwork 参考。Face CUSTOM 开启时，对有透明背景的素材沿用 alpha 保形重着色；对不透明素材只在四角背景色一致、前景覆盖率处于 1%–70% 时，以背景色差提取前景和抗锯齿边界，再将前景换成所选 Face 色。四角不一致或前景无法可靠分离时保留原素材，避免把摄影背景误涂成 Logo。
- **限制：**此改动改善模型输入色彩参考，不能证明返回图的 Face/Return 材质色正确；Return 仍需实际成图目视验收或可靠分区 QA。当前未取得新候选图，也未再次调用付费生成，Task 45 保持 `IN_REVIEW`。
- **复核收口：**透明素材识别现在要求四角确实透明，少量透明边缘不再使整张不透明底图被染成 Face 色。照片设置重新挂载时会合并未写入存储的浏览器内存偏好；恢复已保存 Composition 时若存储写入失败也保留在同一缓存，避免切换照片后丢失三色选择。仍待真实交互和成图验收。
- **Artwork 边框保护：**透明背景还要求至少 90% 外边框透明；不透明背景提取要求至少 95% 外边框与四角同色且不透明。边界复杂的图片直接保留原图，防止小透明缺口或摄影内容被当成 Logo 前景。

## 2026-11-10 Task 45 / 47 / 48 / 49 Sign 1 真实更新与 DAY 校验边界（追加）

- **OBSERVED（真实页面）：**Sign 1/photo 10 继续使用负责人设置的 Face `#52D72D`、Return `#BCB138`、LED `#C13E3E`，三项 Custom 和 Night View 均开启。一次受控更新进入 Worker 后在 DAY QA 失败，`MOCKUP_DAY_SCENE_NOT_TRANSFORMED`，Reference ID `36247875-4c32-4d78-859e-00e0b7ab585c`；已保存图没有覆盖。此前的 `MOCKUP_OUTPUT_ASPECT_INVALID` 未在这次出现，说明本次越过画幅检查，不能据此断言所有比例情况都已修复。
- **OBSERVED（提示词静态冲突）：**DAY 段要求夜景整体变日景并关闭原有灯光，但 ENVIRONMENT IDENTITY 末尾又说“在任一情形只改招牌及其受光区域”。已将 DAY 场景转换要求前置，明确环境保留限制针对建筑与物体几何，而夜景曝光和原有电灯必须转为日景状态；并明确不让用户选择源图昼夜模式。
- **复验：**修正后同一组颜色再提交一次；仍在 DAY QA 失败，`MOCKUP_DAY_SCENE_NOT_TRANSFORMED`，Reference ID `962424d4-76c8-42b6-8bd0-f495612b20f9`。已停止重复付费尝试。当前 QA 只返回布尔结论，不保留失败候选图或输出 mean/median/darkFraction，故不能区分模型未转日景与亮度阈值对深色店面的误拒；不得把提示词修正写成已解决。
- **本地验证：**`mockup-prompt.test.ts` 48/48、Web TypeScript、目标 Prettier 与 `git diff --check` 通过。没有新 DAY/NIGHT 保存图；Task 45/47 仍为 `IN_REVIEW`，Task 48/49 仍为 `IN_PROGRESS`。下一动作是增加安全的 DAY QA 可观测性/候选复核路径，再决定是否改生成步骤或 QA；云端 Task 49 分类迁移仍待正确项目预检/部署。

## 2026-11-10 Task 49 失败候选图复核与路线切换（追加）

- **OBSERVED（一次诊断性真实更新）：**Sign 1 第三次 DAY 候选再次被 `MOCKUP_DAY_SCENE_NOT_TRANSFORMED` 拒收，Reference ID `64e29921-f33e-49e0-907b-cb23ca914ed2`，旧保存图仍未覆盖。仅本地开发环境临时捕获了这张被拒候选；诊断图已存入当前 Codex 用户交付区 `task49-rejected-sign1-day-2026-11-10.png`，临时捕获代码和 `/private/tmp` 原件随后已移除。
- **OBSERVED（视觉）：**候选仍有明显暖色店内照明与灯光投射，未达到夜景转自然日景及关闭原有灯光的要求；模型还把绿色招牌横跨橱窗/入口，偏离用户在上檐设置的位置。自定义 Face 的绿色在候选上可见，但候选未保存，Return 的独立颜色边界无法确认，NIGHT 尚未生成，LED 与近远衰减仍无真实验收。此失败是模型输出问题，不应通过放宽 DAY 亮度阈值接收。
- **决策：**停止同一全画幅、多目标提示词的付费重试。下一实现动作是拆分“原夜景整体转日景”和“指定位置 3D 招牌替换/发光”生成路径，并让位置约束在合成/裁剪边界由程序确定；先评估现有模型调用次数、预算与 Worker 时限后再修改生产链路。Task 45/47 维持 `IN_REVIEW`，Task 48/49 维持 `IN_PROGRESS`。云端原图 AI 昼夜标签仍以目标 Supabase 项目预检/迁移为阶段门。

## 2026-11-10 Task 24 / 43–46 本轮复核（追加）

- **Task 24 用户纠正：**当前报告的 LED 已开启，默认色源为原始 Artwork。代码默认值也为 `ledEnabled: true`、`ledSource: ARTWORK`、`lighting: Halo`；此前把“默认 LED 关闭”作为该图不发光的解释不成立。现有 NIGHT Prompt 保留可见发光及由近、中、远逐渐衰减要求；Worker 已有招牌发光、墙面多带衰减检查。定向复跑 Prompt 48/48、Worker 19/19、Web TypeScript 退出码 0。尚无符合新链路的真实 NIGHT 成图，Task 24 的视觉验收仍开放；不重复发起付费生成。
- **Task 43：**裁切弹窗/保存/像素处理 3 文件 20/20、Web TypeScript、目标 ESLint 和 Prettier 退出码 0。本地服务 `127.0.0.1:3000` 已启动，Task 43/45 本地拦截写请求的 Playwright 6/6 通过；受限环境首次 Chrome 启动 SIGABRT，获准的浏览器执行环境重跑通过。真实 Storage/RPC 写回与照片 A→B→A 回读仍未证明，维持 `IN_REVIEW`。Owner：Mockup 前端；下一动作：选定可恢复的真实照片完成一次保存与回读验收。
- **Task 44：**本地 SQL 合同 9/9、输入/客户端/HTTP/alpha 定向 Vitest 46/46、Worker/编辑器/Composition 50/50 通过。但现有生产证据仍为 job-ID GET 缺 `spec/nightView/artworkVersionId`、照片级 GET 空，不能用可见面板或本地测试代替云端已保存字段回读。当前 Supabase 连接只列出另一个非 SignFlow 项目，仓库本地也未链接目标 ref；未执行任何云端 SQL。维持 `IN_PROGRESS`。Owner：Mockup 数据读回；下一动作：在正确项目连接可用后对已保存 Sign 4/6 做只读字段后检、照片级 GET 与 A→B→A/刷新核对。
- **Task 45：**透明 SVG/PNG fixture 的紧边界与双击尺寸胶囊本轮 Playwright 通过；用户提供的 `logo.svg` 为 195×41 且 alpha 近满画布，不能证明截图中较窄可见边界素材。维持 `IN_REVIEW`。Owner：Mockup 前端；下一动作：同一问题照片和 Artwork 上做真实页面目视验收，若仍过宽再记录原图像素边界和运行时选择框。
- **Task 46：**历史真实 Sign 1/photo 10/job 18 证明无 Cleanup 时生成并保存 DAY/NIGHT，刷新后 DAY 通过 workspace 指针显示；该证据明确没有证明刷新后 NIGHT 切换，且照片级 GET 曾为空。本轮仅通过本地回归，未再付费生成。维持 `IN_REVIEW`。Owner：Mockup 生成；下一动作：完成 Task 44 读回后验证 NIGHT 切换并分离该任务的本地提交。
- **提交门：**43–46 相关文件仍与既有未提交改动交织，本轮没有创建混合 Git 提交；以上本地验证不等于四项任务全部完成。

## 2026-11-10 Task 46 无 Cleanup 的夜图刷新回归（追加）

- **IMPLEMENTED（测试）：**新增 `tests/e2e/task46-no-cleanup-night-reload.spec.ts`，模拟照片无 Cleanup、workspace 指向已保存 job 18、DAY/NIGHT 两张有效资产，且照片级 GET 空、按 job ID 读取成功；验证初次加载、切 DAY、刷新、再切 NIGHT 的图片 URL 与自然尺寸，断言没有 API 写请求。此夹具针对历史真实 job 18 的“夜图刷新后未显示”证据缺口，不代表云端当前状态。
- **PASS：**本地 `127.0.0.1:3000` 服务上的 Playwright 1/1（4.6s，退出码 0）；目标 Prettier、ESLint、`git diff --check` 均退出码 0。受限浏览器进程先因 SIGABRT 未运行断言；在获准的本地浏览器环境重跑通过。测试拦截全部 API 写入，未调用 Gemini 或更改真实项目数据。
- **剩余验收：**真实 Sign 1 的 DAY/NIGHT 刷新与照片级 GET 仍待正确项目可用时复核；Task 44 数据读回门未关闭，Task 46 保持 `IN_REVIEW`。本轮未为交织改动创建混合提交。

## 2026-11-10 Task 40 / 42 / 44 / 49 云端只读探针与本地分步生成（追加）

- **OBSERVED（负责人在目标项目 SQL Editor 执行两份只读探针）：**`supabase_migrations.schema_migrations` 不存在；Task 49 的 `photo_versions.source_scene*` 列、`api.photo_scene_*` RPC 与 `image.photo.scene_classify` 路由均不存在。Task 42 的 `private.complete_mockup_generation` 有当前照片 artwork 校验，但 `private.start_mockup_generation` 和 `private.claim_mockup_generation` 没有该校验；Task 44 的 `private.read_mockup_generation` 不包含 `artworkVersionId`。照片级 artwork workspace 投影和上传替换的 `superseded_at` 逻辑存在。这是部分部署状态，不能把本地 SQL 文件视为全部待推送。
- **CLI 阶段门：**全局 Supabase CLI 2.98.2 不能解析仓库 `[local_smtp]`；仓库固定版本 2.115.0 可解析。当前 CLI 登录态只列出另一个项目，尚未证明可访问目标 ref `cqgahycxekkmjgowwldo`。负责人将使用独立 profile 登录并列出项目；在确认 ref 和 remote dry-run 清单前不执行 `db push`，不伪造缺失的迁移历史。
- **IMPLEMENTED（本地，尚未接入 Worker）：**增加独立的场景转日景 Provider 调用、定点招牌 ROI 裁切/合成与自定义色保守 QA 模块。ROI 会扩展到 Provider 支持的画幅并限制局部改动；原夜景含旧招牌且没有无招牌夜底图时，合成结果要求人工复核。真实生成链路尚未切换，未再次调用付费模型，也未保存新图。
- **验证边界：**新增模块定向测试此前 28/28、Web TypeScript 与目标 Prettier 通过；这仅证明局部代码合同，不能证明 #45/47/48/49 的真实图像质量。#40/42/44 云端后检与 #49 分类部署仍待目标项目连接及迁移历史核对。#45/47 `IN_REVIEW`，#48/49 `IN_PROGRESS`。

## 2026-11-10 Supabase CLI 登录指令纠正（追加）

- **OBSERVED：**负责人用仓库 CLI `supabase link --project-ref cqgahycxekkmjgowwldo` 得到“Your account does not have the necessary privileges to access this endpoint”；按上一轮代理建议执行 `supabase login --profile signflow` 得到 `Unsupported Config Type ""`。本地仓库 CLI 为 2.115.0；`--profile` 是 API 平台配置选择，不是登录账号切换。此前建议使用任意 `signflow` profile 错误，已撤回并修正交接说明。
- **下一动作：**由负责人在本机以有权访问目标项目的账号执行不带 `--profile` 的 `pnpm exec supabase login`，再用 `pnpm exec supabase projects list` 核对 ref。若 `link` 仍报权限不足，核对账号的项目角色和个人访问令牌的 Project Settings、API Keys、API Key Secrets 读取权限；不要把令牌发到聊天。目标 ref、权限及 remote dry-run 清单都确认前，不推送迁移，不修改生产 schema。

## 2026-11-10 Task 44 已保存定位高度读回修正（追加）

- **OBSERVED（本地字段链）：**生成输入支持可选 `placement.heightRatio`，客户端读回解析也保留该字段；服务端 `mockupPlacement()` 原先只返回中心、宽度和旋转，导致已保存任务的高度比例在 HTTP 读回时丢失。
- **IMPLEMENTED（本地）：**服务端校验并保留有效的 `heightRatio`，与客户端 0.01–0.9 的约束一致。Web TypeScript `--noEmit --incremental false`、目标 Prettier 和该文件 `git diff --check` 退出码 0；本轮未增加或运行自动化测试，也未对云端执行写操作。云端 RPC 仍缺 `artworkVersionId`，Task 44 继续 `IN_PROGRESS`，待目标项目迁移和真实照片读回验收。

## 2026-11-10 目标 Supabase 账号切换门（追加）

- **OBSERVED（负责人）：**当前 CLI `projects list` 未列出 `cqgahycxekkmjgowwldo`，需要切换 Supabase 登录账号。未执行 link 或 migration；不能把当前 CLI 凭证当作目标项目授权。
- **下一动作：**负责人在本机清除当前 shell 中可能覆盖保存登录态的 `SUPABASE_ACCESS_TOKEN`，用仓库 CLI 登出并以拥有目标项目权限的账号重新登录，确认 `projects list` 出现准确 ref。CLI 登出仅清除本机令牌；聊天中不接收任何令牌或密码。出现目标项目后仍需确认 link 所需权限和 remote dry-run 迁移清单。

## 2026-11-10 Task 48 / 49 夜景候选人工复核门（追加）

- **OBSERVED（当前 diff）：**夜景原图的分步路径先独立生成日景环境，再在同一局部区域分别生成 DAY/NIGHT 招牌。无 Cleanup 时，原图中的旧招牌是否已被模型完整替换不能从边界像素检查证明；此前 Worker 虽记录 `visual_review_required`，仍以 `SUCCEEDED` 完成并可能覆盖已保存 Mockup。
- **IMPLEMENTED（本地）：**该条件现在将 DAY/NIGHT 候选结果写入 `MANUAL_REVIEW`，使用 `MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED` 区分付费请求歧义；不更新当前已保存结果指针。按当前照片和任务的授权读回路径签发候选图的短时链接，编辑器显示 DAY/NIGHT 复核入口和旧图未变更的说明。新生成开始时清除上次候选入口。
- **静态检查：**Web TypeScript `--noEmit --incremental false`、目标 Prettier、目标 `git diff --check` 退出码 0。未运行自动化测试、未调用付费模型、未推送 migration、未完成真实浏览器和图像验收。候选链接短时有效，页面刷新后的候选找回及人工确认入库仍未实现；故 #48/#49 保持 `IN_PROGRESS`，#45/#47 保持 `IN_REVIEW`。下一动作：目标项目账号连接与迁移审查后，先验证 Sign 1/2 AI 标签和分步生成，再检查旧招牌移除、颜色与发光，补齐人工确认保存路径。
- **当前可达性：**本地服务 `/projects/11/mockups/new?signId=24` 返回 HTTP 200。Supabase 连接器只列出非目标项目 `ozadnqxfccuqwckpvqod`，对目标 ref 的 `get_project` 返回无权限；负责人切换 CLI 账号的结果尚未收到，云端后检和迁移继续等待正确授权。

## 2026-11-10 Task 45 / 47 Sign 1 实图复核与自定义色候选门（追加）

- **OBSERVED（当前登录页面，只读）：**Sign 1 的 Face `#52D72D`、Return `#BCB138`、LED `#C13E3E` 均为 Custom 且组件开启，Night View 开启。放大当前已保存 NIGHT 图、将比较滑杆移到 After 后，上檐未见可辨认的新招牌及其发光；这证明旧保存图不能作为 #45/#47 的验收产物。检查后关闭放大图，未点击 Update Mockup、未调用付费模型。
- **IMPLEMENTED（本地）：**对生成的 DAY 招牌正面，利用 Artwork alpha 和实际放置范围验证自定义 Face 色。正面颜色不匹配或无法可靠判断时保留 DAY/NIGHT 候选供复核，避免直接保存为成功；自定义 Return 目前没有独立可信的 3D 侧壁 mask，也一律进入同一复核门，不能把 Prompt 颜色当作成图证明。新增 `MOCKUP_SIGN_COLOR_REVIEW_REQUIRED` 的候选图读回与页面说明。页面刷新后，可从当前照片 workspace 的最新 `MANUAL_REVIEW` job ID 重新读取候选并续签短时链接。
- **静态检查：**Web TypeScript、目标 Prettier、`git diff --check` 退出码 0；本轮未运行自动化测试、未付费生成、未云端写入、未完成候选视觉验收。人工确认后入库仍未实现，且目标 Supabase 项目仍不可达；#45/#47 保持 `IN_REVIEW`，#48/#49 保持 `IN_PROGRESS`。下一动作：取得目标项目权限并核对迁移后，生成 Sign 1/2 新候选，检查招牌本体、Face/Return/LED 三色和近远渐暗，再实现经确认的保存操作。

## 2026-11-10 Task 45 / 47 / 48 / 49 候选确认保存本地链路（追加）

- **任务合同：**只有用户已看到 DAY/NIGHT 复核候选并主动确认，才允许将 `MANUAL_REVIEW` 候选转为该照片当前保存的 Mockup。确认不能作用于过期原图、已替换 Artwork、较新任务或其他用户刚改变的当前指针；需要幂等和审计。
- **IMPLEMENTED（本地）：**新增 declarative schema 103 与仓库 CLI 创建的同内容前滚 migration `20261110074303_accept_reviewed_mockup_generation.sql`；RPC 仅接受两种明确的视觉复核原因、校验候选资产元数据、原图/Artwork 当前性、最新任务和预期当前指针，成功后才原子更新任务状态与当前指针，并记录审计和幂等结果。Next.js PATCH、服务端/客户端合同与编辑器“Save reviewed mockup”确认操作已接入；成功后重新读取 workspace 和任务状态，读回不一致则提示重新加载。
- **本地检查：**Web TypeScript `--noEmit --incremental false`、目标 Prettier 与 `git diff --check` 退出码 0；schema 与 migration 字节一致；本地页面返回 HTTP 200。CLI 首次创建迁移因仓库写入沙箱失败，取得本轮目录写权限后重跑成功。未运行自动化测试、未做五视口或真实候选点击验收、未部署 migration、未调用付费模型。#45/#47/#48/#49 状态不变；下一步仍是目标账号连接、remote dry-run 与 Sign 1/2 真实出图和视觉确认。

## 2026-11-10 Task 47 / 48 招牌存在性候选门（追加）

- **OBSERVED（代码链）：**夜景本体发光与光晕 QA 检查的是后处理对图像的增亮；即使 Provider 没有画出 3D 招牌，后处理也可能在 Artwork 定位处加光并通过该类检查。已有已保存 NIGHT 图目视未见新招牌，因此仅靠发光 QA 不足以判定任务完成。
- **IMPLEMENTED（本地）：**DAY 成图在招牌 Artwork mask 内与其生成前底图比较，并与相邻环境改动量对照。无法确认局部招牌变化时，将 DAY/NIGHT 结果保留为 `MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED` 人工候选，不自动覆盖已保存 Mockup；候选短时链接、刷新找回和显式确认保存链路接受该原因。该数值门只识别“不能自动证明”，不替代人检查 3D 形状、旧招牌移除或自然发光。
- **静态检查：**Web TypeScript、目标 Prettier、`git diff --check` 均退出码 0；schema 103 与前滚 migration 字节一致。未运行自动化测试、未调用付费模型或云端迁移。#47 仍 `IN_REVIEW`，#48 仍 `IN_PROGRESS`；下一动作依赖目标项目账号切换、迁移历史核对和 Sign 1/2 实际候选图验收。

## 2026-11-10 Task 48 / 49 分类缺失时的付费请求边界（追加）

- **OBSERVED（代码链与负责人云端探针）：**目标数据库尚无 `photo_scene_*` RPC，生产服务原先捕获 `PHOTO_SCENE_SCHEMA_UNAVAILABLE` 后改走旧整图生成。对 Sign 1/2 夜景图，这会在没有模型标签的前提下再次发起已失败过的生成路径，与 Task 49 的“先分类再生成”要求冲突。
- **IMPLEMENTED（本地）：**生产 Worker 现在要求先得到原图 DAY/NIGHT 模型标签；分类 RPC 缺失时在任何图像生成调用前停止，保留已保存图，并在页面显示分类能力尚未部署的明确原因。该变更不解决目标库尚未部署的问题；它防止重试时继续消耗错误路径的付费请求。
- **静态检查：**Web TypeScript、目标 Prettier、`git diff --check` 均退出码 0；未运行自动化测试、未调用 Provider、未推送迁移。#48/#49 仍 `IN_PROGRESS`，需目标账号访问、迁移历史核对和真实出图验收。

## 2026-11-10 Task 49 夜景转白天的人工验收门（追加）

- **OBSERVED（当前代码链）：**夜景原图转白天的自动 QA 检查环境亮度、暗部比例和建筑结构，不能语义识别每盏原夜景灯是否已经关闭；有 Cleanup 的夜景原图此前可能自动保存这类未经目视确认的 DAY 图。
- **IMPLEMENTED（本地）：**所有已分类为 NIGHT 的原图生成候选，无论是否有 Cleanup，均保留为 `MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED`；用户查看 DAY/NIGHT 候选并明确确认后才可替换当前保存图。页面提示和确认文字明确要求 DAY 为自然日光、原夜景灯全部关闭，并检查旧招牌替换、Face/Return/LED 颜色和 NIGHT 光晕衰减。没有新增模式选择。
- **验证边界：**Web TypeScript、目标 Prettier、`git diff --check` 退出码 0；未运行自动化测试、未调用付费 Provider、未在目标项目做真实成图视觉验收。Task 49 继续 `IN_PROGRESS`。目标 Supabase 连接器本轮仍只列出非目标项目 `ozadnqxfccuqwckpvqod`；等待负责人切换有权访问 `cqgahycxekkmjgowwldo` 的账户，之后核对迁移历史和远端 dry-run。

## 2026-11-10 Task 48 / 49 候选复核入口与保存动作核查（追加）

- **OBSERVED（当前代码链）：**`private.complete_mockup_generation` 对 `MANUAL_REVIEW` 会保存 DAY/NIGHT 结果，但不会更新当前图指针；`private.read_mockup_generation` 按任务 ID 回读对应 hash，服务端对明确的视觉复核原因签发短时链接。该链路支持“先看候选，再确认保存”。原编辑器按钮在用户尚未打开候选图时已可点击。
- **IMPLEMENTED（本地）：**确认保存按钮现在要求打开当前任务所有可用的 DAY/NIGHT 候选链接；切换到另一任务会重新要求打开。确认弹窗仍要求人工核对自然日景、夜灯关闭、旧招牌移除、选色和发光衰减。点击链接无法证明图片实际加载或视觉质量，因此真实产品验收仍待候选图生成后的人工目视核对。
- **静态检查：**Web TypeScript 退出码 0；目标文件经 Prettier 格式化，`git diff --check` 退出码 0。未运行自动化测试、未调用 Provider、未云端写入。Task 48/49 状态不变，待正确 Supabase 账户、迁移核对和 Sign 1/2 新候选图。

## 2026-11-10 Task 45 照片级自定义颜色的晚到回填竞争（追加）

- **OBSERVED（页面状态链）：**Composition 与 Night View 会先从照片级本地偏好恢复当前颜色；随后异步读到已保存 Mockup 的 `savedComposition` 时，两个组件此前无条件把旧生成输入写回同一偏好键。若负责人已为下一次 Update 选择新 Face/Return/LED 颜色，晚到回填可能覆盖这些选择。
- **IMPLEMENTED（本地）：**已有照片级偏好时，旧 Mockup 的异步读回不再覆盖当前选色和 Night View；只有用户明确执行“Restore removed mockup”并传入该生成 ID 时，才强制回填旧生成参数。没有照片级偏好的首次打开仍从已保存生成记录初始化。编辑器提交继续优先读取当前 Composition 内存值。
- **静态检查与边界：**Web TypeScript 退出码 0；目标文件经 Prettier 格式化，`git diff --check` 退出码 0。未运行自动化测试，未对 Sign 1/2 再次付费生成或目视核对，Task 45 仍 `IN_REVIEW`。需要目标项目连接、成图候选和负责人逐色验收。
- **照片切换边界补充：**Night View 卡片现在随 Sign/Photo 键重新挂载，避免切换照片时沿用前一张照片的偏好加载标志。最终 Web TypeScript、Prettier、`git diff --check` 仍退出码 0；本地 Mockup 页面 HTTP 200。

## 2026-11-10 Task 40–49 阶段门复核与状态澄清（追加）

- **当前状态：**#41 已据负责人“无需修改”的视觉反馈关闭为 `DONE`；#40/#42/#44/#48/#49 为 `IN_PROGRESS`；#43/#45/#46/#47 为 `IN_REVIEW`。主表中的 #48 `DONE` 仅对应更早的 job 19 网络/代理失败，随后用户报告的新“无法更新 Mockup”及 Sign 1 新失败已在追加记录中重开，不能继续按旧快照宣称完成。
- **真实验收边界：**#40/#42/#44 的目标数据库后检、#43 的真实 Storage/RPC 保存、#46 的真实 NIGHT 切换刷新，以及 #45/#47/#48/#49 的新 Sign 1/2 成对图像，仍没有满足各自验收条件。当前 Codex Work 环境报告浏览器控制被禁用；本机 Chrome 当前窗口是其他 Vercel 页面，不能替代 SignFlow 登录页面的验收。未触发任何付费生成或云端写入。
- **外部阶段门：**Supabase 连接器只列出无关项目 `ozadnqxfccuqwckpvqod`，目标 ref `cqgahycxekkmjgowwldo` 仍未证实在当前 CLI/连接器账户中可访问；负责人尚未回传切换后的列表结果。目标库已知无 `supabase_migrations.schema_migrations` 且部分功能已部署，禁止直接 `db push`。下一动作是负责人切换有目标权限的账户并确认准确 ref；随后先只读核对实际远端迁移/对象、审查清单和 dry-run，才执行此前授权范围内的前滚迁移，并用真实页面与图片完成逐项验收。

## 2026-11-10 Task 40–49 目标项目定向 SQL 前滚与只读后检（追加）

- **OBSERVED（目标项目）：**负责人在本机保存正确账户的 CLI 令牌并完成 `supabase link`；本轮 `pnpm exec supabase projects list` 确认唯一 linked ref 为 `cqgahycxekkmjgowwldo` 且项目 `ACTIVE_HEALTHY`。远端 `supabase_migrations.schema_migrations` 不存在；`db push --linked --dry-run --skip-vault` 把仓库全部旧迁移列为待执行。`migration list --linked` 因 `cli_login_postgres` 密码认证失败，没有取得迁移列表。已用 CLI `db query --linked` 的 Management API 只读核对真实对象；直接 `db push` 会重放已存在的生产结构，因此没有执行。
- **已执行（负责人本轮“通过命令行部署 SQL，继续”授权）：**先对 `api.archive_mockup_generation`、`api.restore_mockup_generation`、Composition 读回、start/claim 旧 Artwork 守卫、配对恢复、照片场景分类、人工确认保存建立缺口清单。把仓库已审查 SQL 中缺失部分组成单事务，附远端状态前置断言、5 秒锁等待上限、120 秒语句上限。第一次因私有归档函数已存在而失败；第二次发现 schema 103 / 对应迁移的 `GRANT api.accept_reviewed_mockup_generation` 少一个 `bigint`，整个事务回滚；已同步修正两份事实源。静态核对全部 CREATE 与 GRANT/REVOKE 签名后，第三次 CLI `db query --linked --file` 退出码 0。精确执行文件为 [定向前滚 SQL](./task40-49-targeted-rollforward-2026-11-10.sql)，SHA-256 `f8468750489eda99bc3e1c8953be6a942189371ed60e5cb899901f9f0cbc1213`。没有伪造 migration history、运行 reset 或修改业务行；模型路由新增是该前滚迁移原有的注册步骤。
- **OBSERVED（提交后只读后检）：**#40 的照片级数据、无 Cleanup 来源、workspace 与归档/恢复 API 各结构布尔项均为 true；#42 的 start/claim 活动 Artwork 守卫、顺序、service-only 授权均通过；#44 的冻结 `spec`、`nightView`、`artworkVersionId` 读回及 API 权限均通过。配对恢复、人工确认 API、九个 `source_scene*` 列、五个场景分类 RPC 和 `image.photo.scene_classify` 路由均存在，分类路由状态为 `PENDING_EVALUATION`。Project 11 四条当前 Mockup 指针都关联 `SUCCEEDED` job，manifest 均含 `spec` 与 `nightView`，来源判定为 current。迁移历史表仍不存在，后续常规 `db push` 仍不安全。
- **状态与下一动作：**#40/#42/#43/#44/#46 仍须真实照片级 UI/Storage/RPC 行为核对；#45/#47/#48/#49 仍须 Sign 1/2 的新 DAY/NIGHT 候选与负责人视觉验收，不能仅凭结构后检宣称完成。本轮没有调用付费图像模型，也没有替换已保存图片。浏览器控制在当前 Work 环境禁用；待有登录态页面可操作时，先读回 AI 昼夜标签，再受控生成并核对自定义三色、夜景发光与近远衰减、夜图转日图关闭原灯。

## 2026-11-10 Task 48 / 49 Playwright 真实提交、云端热修与图像诊断（追加）

- **OBSERVED（Playwright）：**用户要求直接点击后，使用本机 Chrome 授权登录态的临时副本操作 Project 11 / Sign 1 / photo 10；副本不包含原标签页的照片级 `localStorage`，故首次页面呈现默认 Face/Return/LED。首次只点一次 Update 得 HTTP 409 `MOCKUP_COMMAND_INVALID`，无新任务。此后每次脚本在点击前通过 UI 恢复已确认的 Face `#52D72D`、Return `#BCB138`、LED `#C13E3E`、三项 Custom 与开启、Night View 开启。临时 Chrome 副本在脚本 `finally` 删除，不输出 Cookie 或令牌。
- **根因与热修 1：**已部署的 schema 100 / 对应迁移把旧的 12,000 字符 Prompt 上限带回 `private.start_mockup_generation`；Sign 1 旧成功/失败任务真实 DAY/NIGHT Prompt 分别约 12,275/14,196 字符。修正两份 SQL 事实源为迁移 91 的“仅非空”检查，并以 [Prompt 上限热修 SQL](./task40-49-prompt-limit-hotfix-2026-11-10.sql) 单事务部署，CLI 退出码 0。第二次 Playwright POST 返回 202，job 28 因场景分类上下文失败结束，旧图未变。
- **根因与热修 2：**回滚型 SQL 探针显示分类领取在更新 `signage.photo_versions` 预约字段时被旧 `photo_versions_immutable` 触发器报 `MOCKUP_VERSION_IMMUTABLE`。schema 102 / 对应迁移新增只允许 service-role 更新场景元数据的专用触发器，照片内容、身份字段和其他版本仍禁止修改；以 [触发器热修 SQL](./task49-scene-metadata-trigger-hotfix-2026-11-10.sql) 部署后，同一探针返回 `CLAIMED` 且回滚无业务写入。
- **模型标签与用户纠正：**job 29 真实运行后，模型将原始根照片 id 2 判为 `DAY`，置信度 `0.98`；Sign 1 当前 photo 10 的 `source_survey_photo_version_id=2`。原图可见环境和店内人工灯光，负责人明确指定 Sign 1 是夜景。保留模型原始 DAY、置信度和模型 ID，新增带原因/时间的 `NIGHT` 有效标签覆盖；分类 RPC 返回覆盖后的标签。schema 102 / 对应迁移及 [标签覆盖 SQL](./task49-scene-label-override-2026-11-10.sql) 已部署，且未来分类提示更明确将灯光主导的黄昏场景视为 NIGHT。job 29 在旧 DAY 分支失败，旧图未变。
- **夜景分支实图：**job 30 在 NIGHT→DAY 场景 QA 失败。为判别模型与阈值，只在本地开发 Worker 临时捕获一次拒收候选，job 31 的图为 [候选 1](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task49-sign1-day-scene-candidate-2026-11-10.png)：室外灯灭、街面略亮，但店内暖灯仍亮，暗部提升不足。随后将场景 Prompt 明确为室内外人工灯全部关闭、自然日光照亮暗部；job 32 的 [候选 2](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task49-sign1-day-scene-candidate-v2-2026-11-10.png) 出现日光阴影，但店内灯仍亮，仍被 `MOCKUP_DAY_SCENE_NOT_TRANSFORMED` 拒收。临时抓图代码已从 Worker 移除；停止同一路径的付费重试。
- **保存边界与状态：**job 28–32 均未覆盖现有图；远端 Sign 1 当前指针仍是成功的 job 22，最新 job 32 为 `FAILED`。没有新的 DAY/NIGHT 成对招牌图，因此 #45 三色、#47 发光近远衰减与 #49 全部夜灯关闭均未验收，#48 的“能启动任务”已恢复但“可成功更新”仍未完成。#41 仍按负责人反馈 `DONE`；#40/#42/#44 的结构已部署但行为后检仍开放；#43/#45/#46/#47 保持 `IN_REVIEW`，#48/#49 保持 `IN_PROGRESS`。后续需更可靠的夜景整图转日景方法，尤其灯具熄灭与店内自然采光，再对真实成对候选复核；不能放宽 QA 让未达标图入库。
- **本地收尾：**临时 Playwright 的 Chrome 副本和登录材料按脚本 `finally` 删除；Worker 的本地候选抓图代码已撤回。schema 102 与对应 migration 字节一致；schema 100 与对应 migration 仅差顶部来源注释。目标文件 `git diff --check` 退出码 0。开发服务曾停止，已通过 `pnpm dev` 重启，获准环境中 `http://localhost:3000/projects/11/mockups/new?signId=24` 返回 HTTP 200。未运行自动化测试。


## 2026-11-10 Task 44–49 NIGHT 优先、认可 DAY 底图及发光 QA（追加）

- **负责人视觉确认：**负责人明确认可 [DAY 候选 2](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task49-sign1-day-scene-candidate-v2-2026-11-10.png)，并再次上传同一画面说“白天的这一张，我觉得可以的”。该 PNG SHA-256 为 `7fca3c613d1fd10712f0d46d9a88d451f4a8d712af44812779b0ad40f80c5f2b`。本次 Sign 1 背景验收接受其现有日光、树影及店内灯光；该确认不等于新 3D 招牌、三色或 NIGHT 发光已验收，也不全局放宽其他照片的昼夜转换要求。
- **OBSERVED（真实提交纠正）：**此前仅检查控件值，未校验最终请求，job 32 实际仍为 Non-illuminated、LED 未启用且位置落在窗区。本轮 Playwright 在传出前校验完整请求：Face `#52D72D`、Return `#BCB138`、LED `#C13E3E` 均 CUSTOM 且开启，Halo/Acrylic/Flush Mount/Channel Letters，Night View 开启；位置 center `(0.5114660429399523, 0.1356210240525337)`、widthRatio `0.39156977257170233`，与已保存上檐位置一致。job 33/34/35 分别终止于比例、ROI 边缘、局部光衰减检查；均未替换旧图。job 35 的生成局部已目视看到绿色立体 TestMuAI 和红色光晕，但 Return 精确颜色及整体质量仍待负责人验收。
- **IMPLEMENTED（#47/#48）：**NIGHT 来源先生成并检查 NIGHT 招牌，再进行 DAY 场景/招牌；已经入库的 NIGHT 不因随后 DAY 失败而丢失。仅 NIGHT 的候选为 `MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED`，可查看、不可保存为完整 Mockup。ROI 优先选可完整容纳招牌的 3:2 画布；局部合成仅写入招牌范围与窄渐隐环，更远背景像素保留。临时固定 Sign 1 抓图代码已从 Worker 移除。
- **IMPLEMENTED（#47 QA）：**原始 RGB 增量与亮度比会受墙面剩余亮度空间影响，不能直接证明光源由近及远渐暗。改为比较 `(after-before)/(255-before)` 的恢复增光量；仍要求可见近处增亮、逐带平滑衰减、远处环境稳定及自定义 LED 色匹配。新增不均匀墙面正例及错误色、骤降、远亮反例，未因真实失败取消质量门。job 35 原始合成像素仅在本地重处理（无 Provider 调用），归一化五带约 `47.36→44.23→37.67→29.62→21.39`，LED 匹配、局部 QA 为 true；这是本地诊断证据，不是云端任务已成功。
- **IMPLEMENTED（#44）：**照片级 Composition 草稿增加 baseGenerationId/dirty 来源信息；同一已保存版本的晚到响应不覆盖用户新颜色，新保存版本和显式 Restore 可以回填。无来源的旧偏好保留，避免丢弃用户自定义。当前真实四张照片 readback 中 Sign 40 仍有待重做带水合等待的 DOM 核对，不能按静态测试宣称所有保存/切换已闭环。
- **IMPLEMENTED（#49 认可底图输入）：**HTTP 支持经过认证的 multipart PNG 附件，服务器计算 hash/尺寸并绑定原图 hash；Storage 成功后才调度。新 schema 104/前滚 migration 将附件绑定授权照片、来源 hash、同画布尺寸，并由 claim 返回组织内 hash 路径。Worker 在任何付费出图前校验附件归属、字节、尺寸、来源及建筑结构；对该显式认可底图跳过整图 DAY 再生成，只生成局部 DAY 招牌，NIGHT crop 只作形状和颜色参考。没有新增用户选择项。该底图路径尚未云端部署或实际付费成对出图。
- **当前验证：**Worker/HTTP/server/两个 ROI 文件 `vitest --silent` 共 **78/78**；Composition preferences/editor/interaction 共 **45/45**。Web `tsc --noEmit --incremental false`、目标 ESLint、Prettier、`git diff --check` 退出码 0。schema 104 与 `20261110134000_mockup_approved_day_scene.sql` 字节相同，SQL 静态安全检查通过；SQL 尚未在数据库解析/回滚演练，不能标记已部署。
- **实际阻断：**云端只读尺寸/hash 检查未执行：自动审批服务因额度限制无法完成审查，不是“不安全”判定，也不是 Supabase 账户权限问题；未绕过审批重试。已准备 [只读检查](./task49-approved-day-scene-preflight-2026-11-10.sql) 与 [定向前滚草案](./task49-approved-day-scene-rollforward-2026-11-10.sql)。负责人选择自行执行只读检查并回传；收到结果后先核对部署基线、回滚演练再部署，后续只做一次受控真实出图。
- **状态：**#41 仍 DONE；#40/#42/#44/#48/#49 仍 IN_PROGRESS；#43/#45/#46/#47 仍 IN_REVIEW。没有任务因为本轮测试变绿或接受单张背景而改为 DONE。变更与既有未提交任务交织，且真实验收未完成，本轮未创建混合提交。


## 2026-11-10 Task 45 / 47 / 49 跨图片公共提示词固化（追加）

- **负责人要求：**修正必须固化在公共提示词中，不能只对当前 Sign 1 图特化。
- **IMPLEMENTED：**新增 `mockup-scene-prompts.ts`，分类和 NIGHT→DAY Worker 实际引用同一份版本控制模板。分类依据整张原图自然/人工光主导关系，考虑无天空、阴天、深色涂料、白天亮灯和黄昏，输出 DAY/NIGHT 与置信度。NIGHT→DAY 模板要求整图（含玻璃后室内）自然采光、熄灭所有夜灯及光晕、保留物体/建筑/原始构图；招牌在后续局部步骤添加。没有写入项目、照片、Logo、尺寸或默认 HEX。
- **公共局部模板：**已认可 DAY 底图在局部阶段保持其已有光照，避免后续招牌步骤再次修改背景；自动 NIGHT→DAY 环境阶段的全局熄灯要求继续生效。NIGHT 模板要求 LED 色仅作用于发光，Face/Return 独立材质颜色不得被其替代；光从实际发光表面向外平滑衰减，禁止矩形亮底、同心阶梯或硬截止。当前图的认可只是验收输入，公共执行逻辑没有 Sign 1/10 的分支或固定三色。
- **验证：**Web 6 个目标文件 **84/84**；公共 `vertical-signage/mockup-prompt.test.ts` **48/48**。新增横/竖/方画布、不同位置/旋转/Face/Return/LED/灯型组合，检查生成的实际阶段提示词保留各自参数且无 Sign 1 特征；模板引用检查保证不是仅写文档。此证据是输入合同和确定性逻辑验证，不代表其他真实照片的 Provider 视觉效果已验收。
- **负责人回传云端前检：**private start/claim 均含活动 Artwork 守卫、security definer、空 search_path、仅 service_role 可执行；approved_day_scene 均 false。photo 10 为 `1536×1024`，源 hash `fcff1fe4de180b6aefce9f1bc68b50776b47f4cedd3a225c095d016272bf62da`。与本地预期一致，schema 104 尚未部署。已准备含权限/守卫后断言的单事务 rollback 演练文件，待负责人执行或自动审批服务恢复后继续；不运行完整历史 db push。


## 2026-11-10 Task 47–49 认可底图部署与真实任务观察（追加）

- **负责人执行：**负责人分别回传 SQL 回滚演练“已执行”和定向前滚“已部署”。自动审批恢复后，代理已直接用 CLI 执行只读 preflight 后检：start/claim 的 approved_day_scene 均 true，活动 Artwork 守卫 true，security definer 与空 search_path 正确，anon/authenticated 无 execute、service_role 有 execute；photo 10 来源 hash 和 1536×1024 尺寸与部署前一致。此后检为 OBSERVED，不再仅依赖负责人报告。
- **本地实图门：**以本地保存的原图、实际 SVG 和认可 DAY PNG 经过真实 Worker 的来源/hash、尺寸、结构检查，`approved_day_scene` 阶段通过；随后在注入的本地 fetch stub 处终止。该验证无真实网络/模型/Storage 写入，证明不是只有人工夹具能通过认可底图入口，不代表成图完成。临时诊断 `/private/tmp/signflow-approved-source.test.ts` 1/1 通过。
- **浏览器边界：**沙箱 Chrome 在打开页面前 SIGABRT；获得已授权操作的提权审批后成功启动。首次 multipart 提交观察超时，数据库显示 job 36 已入队、认可 hash 正确，但未开始模型。保留同一幂等键重放，明确读到 job 36 `FAILED / MOCKUP_QUEUE_EXPIRED`，确认未运行后才创建新 job 37。没有因观察超时直接重复付费调用。
- **隐私事件与处理：**Playwright 的原始异常堆栈意外输出了请求 Cookie。没有把这些内容写入仓库/台账，也不在后续消息复述；已通知负责人、改为只输出 errorType，清理本次残留的临时登录目录。后续路由与顶层异常均脱敏，finally 删除临时副本；不把“副本删除”表述成 Cookie 已撤销。
- **当前观察：**job 37 的 UI 请求已核对 CUSTOM 三色、Halo 和上檐位置；HTTP 202 后进入 RUNNING。继续观察这一任务，不发起并行或重复生成。任务 45/47/48/49 状态不因 RUNNING 改为完成；仍须真实 DAY/NIGHT 图片和保存/刷新验收。


## 2026-11-10 Task 45 / 47 / 48 / 49 job 37 成对候选及负责人反馈（追加）

- **OBSERVED：**job 37 真实完成为 `MANUAL_REVIEW / MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED`，DAY 与 NIGHT 结果均入库并能通过授权链接读取。[DAY](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-day-job37.png)、[NIGHT](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-night-job37.png)。这证明当前来源/自定义三色/夜景光衰减 QA/成对 Storage 通路可产出候选，不等于完整保存闭环已验收。
- **真实刷新入口复核：**首次脚本只等 3 秒便读到候选链接和 Save 计数 0；重新做只读检查，等待真正水合后，workspace latest=37/MANUAL_REVIEW、current=22、活动 Artwork=8，页面 DAY/NIGHT 链接和 Save 按钮各 1。先前计数是假阴性，没有据此改产品代码。原图指针仍为 job 22。
- **负责人反馈：**①白天背景与招牌“接受”；②绿色 Face、黄绿色 Return、红色 LED“接受”；③夜间贴墙与发光“需调整”，原话为招牌似乎浮在上面、发光不自然。只记录 ①② 接受，不能把 #47 或整组成图标为 DONE；没有点击 Save。
- **确定缺陷与修正（公共路径）：**旧 Halo 后处理仍会增亮正面和 LED 色轮廓，与已有 Halo front unlit 提示词冲突；墙面加光还覆盖紧邻侧边/接触区。新增像素回归先复现 Halo 字面 `(82,215,45)→(86,218,48)` 的错误，再修为 Halo 字面像素不改、保留相对招牌尺寸的窄接触带，墙面发光用平滑起伏接入衰减并降低重复补光。Halo 的可见性由有色墙面光检查；Front-lit/Combination 仍检查字面发光，避免强迫 Halo 正面发光来通过 QA。
- **公共提示词：**Halo 明确后发光照墙、前面不亮、不能用前/侧发光描边模拟；Flush Mount 保留可辨识的背部接触/短支架和接触阴影，无连续漂浮空隙；正面与 Return 厚度沿墙面法线连接，不是屏幕空间复制描边。所有规则来自当前用户的材质/安装/三色，未写入具体项目/Logo/HEX。
- **验证与下一动作：**Web 六个定向文件 **87/87**；公共提示词 **50/50**；Web tsc、ESLint、目标 Prettier/diff 检查退出码 0。固定 job35 原始局部在本地按新 Halo 重放，五带恢复增光约 `24.22→22.73→17.64→12.08→7.27`，色匹配 true、local QA true，无新增付费调用。已按负责人③反馈提交一次新候选生成；待 job38（以实际返回ID为准）结果检查贴墙/发光，并复核 DAY 不退步，不以单元测试替代视觉接受。


## 2026-11-10 Task 44 真实 Composition 读回通过；Task 47 服务错误分界（追加）

- **#44 OBSERVED：**脱敏只读 Playwright `/private/tmp/signflow-composition-readback-safe.mjs` 退出码 0。四张已保存照片分别为 sign/photo/job `24/10/22`、`38/19/12`、`39/20/14`、`40/21/5`；全量四图 + `24→38→24→reload24` 共 **8/8**，signType/lighting/mount/material、Face/Return/LED 开关、来源、自定义色和 Night View 均匹配各自保存快照，Composition 均展开。初读水合约 1.3–2.0 秒；Sign40 正确读到 Halo 和 Face `#1A17E8`、Return `#D89797`、LED `#F5B80F`，此前快速读取的差异未重现。证据：[真实读回 JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task44-live-readback-2026-11-10.json)。无业务写，blockedWrites=0，临时登录副本 cleanup.deleted=true；没有复制或修改用户原 Chrome localStorage。#44 从 IN_PROGRESS 推进到 IN_REVIEW，行为检查已通过，待本阶段产品复核及分离现有交织变更提交。
- **#47 job38 终态：**实际 job 38 返回 `FAILED / MOCKUP_PROVIDER_FAILED`，source/认可底图/ROI 各阶段通过，在 NIGHT Provider 阶段约 3.45 秒收到非成功响应；无 DAY/NIGHT 结果、未覆盖已保存图。旧错误只区分 429 与通用失败，没有保存此响应 HTTP 状态，不能据此认定是 400/403/500/503。没有伪称修复后视觉通过。
- **诊断改进：**Provider 错误类仅保留数值 HTTP 状态，Worker 安全阶段日志允许 `providerHttpStatus`；拒绝响应不读取/保存正文、请求头或 cause。400/403/429/500/503 脱敏回归加入，相关 Provider/Worker/HTTP 共 **77/77**；Web tsc 退出 0。保留旧安全 errorCode 与 UI 行为，不暴露服务原文。
- **非付费服务检查：**从注册表只读确认当前 endpoint/model，随后对模型元信息做 GET，返回 HTTP 200；未发送照片或生成图片。此结果只证明当时元信息入口、网络与凭证可用，不能追溯 job38 的具体状态，也不能保证生成端点可用。已允许再做一次有安全状态诊断的受控请求；若再失败先按具体状态处理，不连续重复生成。


## 2026-11-10 Task 47 / 48 上游 HTTP 402 与 Task 43 当前弹窗后检（追加）

- **OBSERVED（新阻断）：**受控 job 39 明确终止在 NIGHT Provider，约 3.43 秒收到 **HTTP 402**，安全 stage 日志 `providerHttpStatus=402`，trace `9f9a729c-30be-459f-bf56-1ef33b2e30a9`。无成图、无保存覆盖。job38 仍只有历史通用错误，不能补认其状态也是402。模型元信息 HTTP200 不等于生成端点可用；已停止进一步生成，通知负责人核对上游图像服务/代理网关的计费/额度/访问状态，等待“已恢复”。没有代为充值或改变计费设置。
- **#48 本地修正：**后续 HTTP402 映射 `MOCKUP_PROVIDER_PAYMENT_REQUIRED`，Worker 保存独立安全错误码，UI 显示图像服务需处理计费状态并保留 Reference ID，不把此类错误解释为 Logo/颜色问题或限流后稍等重试。Provider 回归含402、Worker验证只调用一次且无DAY/NIGHT/二次请求，UI验证专用文案且不诱导盲重试。Provider/Worker/editor **80/80**，上轮Web tsc/ESLint与diff检查退出0；未为验证新错误码再发一次已知受阻的真实生成。
- **#43 OBSERVED：**真实Artwork8 Crop对话框在1440×900、1280×720、768×1024、390×844、360×800均正常加载；页面/弹窗横溢0，初焦点位于dialog，Esc/Cancel关闭且双requestAnimationFrame后焦点回Crop。首次采样曾早一帧，复核后全部恢复，并非产品缺陷。blockedWrites=0/pageErrors=0，临时登录副本已删除。证据：[JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task43-live-crop-2026-11-10.json)、[桌面](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task43-live-crop-1440x900.png)、[手机](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task43-live-crop-360x800.png)。按AGENTS UI阶段门已向负责人提供可审查截图并询问接受/调整；尚未进行真实Crop/RemoveBackground持久保存，不标DONE。
- **未闭环项保持：**负责人接受的仍是job37 DAY和三色，明确拒绝其NIGHT真实感；修正后尚无新NIGHT可验收。#49 自动处理其他夜景原图仍需真实照片验证，不能用这张认可底图或公共提示词单测替代。#41 DONE；#40/#42/#48/#49 IN_PROGRESS；#43/#44/#45/#46/#47 IN_REVIEW。


## 2026-11-10 Task 42 真实替换确认取消路径（追加）

- **OBSERVED：**只读Playwright在项目11/Sign1/photo10选择既有原始SVG，首先显示“Replace saved mockup”确认；点击“Keep Current Mockup”后确认框关闭，前后GET workspace的current Job22、Artwork8及状态完全一致，照片仍选中photo10。业务 `/api` 非只读请求计数0，没有上传、替换或生成。
- **诊断请求分界：**脚本另拦截了3次非 `/api` POST，pathname全部是 Next 开发诊断 `/__nextjs_original-stack-frames`；未放行。证据没有将业务写0扩大宣称成无任何POST或全页零错误。临时Chrome副本已删除。证据：[当前取消验证 JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task42-live-cancel-2026-11-10.json)。
- **范围与状态：**仅真实验证了预检、确认出现、取消无副作用；确认后的真实上传、照片隔离、旧3D归档及配对恢复仍待验证，#42 保持 IN_PROGRESS。没有用取消成功替代持久写验收。


## 2026-11-10 Task 45 当前 SVG 只读边界与本轮收束（追加）

- **OBSERVED：**Artwork8资产GET 200，实际SVG natural `392×61`，alpha可见bbox `391×61`（left0/top0），自然/可见长宽比约6.426/6.410；这是当前TestMuAI素材，不是原DeepSeek特定案例。photo10两条Core测量均 `CALIBRATION_REVIEW_REQUIRED`，不据此编造可生产的物理尺寸。
- **UI限制：**当前照片已有保存Mockup，水合后未稳定显示2D叠层（20秒最终0个2D叠层/选框/尺寸胶囊）；没有归档/删除保存图来强行制造可测状态，没有改写workspace响应。未执行双击尺寸验收或截图，故#45蓝框/胶囊仍未通过该真实案例。证据：[当前资产边界 JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task45-live-bounds-2026-11-10.json)。业务API写尝试0，临时Chrome副本已清理。
- **本轮交付界限：**#42取消路径、#43五视口弹窗、#44保存参数读回均补齐真实只读证据；各自未完成的确认持久写/原素材/产品验收仍保留。Night Halo通用后处理和贴墙提示词已修并通过相关回归，但job38/39未产出修正后图像，job39明确HTTP402，已停止图像调用。待负责人恢复上游计费状态后，再做一次真实新NIGHT及DAY不退步检查；待#43截图接受后再推进真实裁切保存。当前未执行自动充值、Auth写入或混合Git提交，不标整组任务完成。


## 2026-11-11 Task 40–49 外部状态复核与 Task 46 切换刷新（追加）

- **前轮分类：**前一轮补齐 #42/#43/#44 真实只读证据并修正 Halo 公共处理，属于进展。本轮先重新核对权威状态，没有把前轮终态当作仍在运行，也没有重启已失败模型请求。
- **OBSERVED（云端）：**CLI 单次只读查询确认项目11活动任务数0；Sign1/photo10保存指针仍Job22。Job37为MANUAL_REVIEW且有DAY/NIGHT；38/39均FAILED、无DAY/NIGHT。没有假设HTTP402已解除，没有调用新的生成请求。新接入Supabase插件仍只列出无关且INACTIVE的项目ozadnqxfccuqwckpvqod，因此目标项目继续用已关联CLI，不对错误项目执行操作。
- **服务恢复：**原开发进程句柄41826已不存在，localhost无响应；按既有启动服务授权重启`pnpm dev`，Next15.5.2约1.5秒Ready，localhost:3000恢复。首次历史素材读取在服务停止时失败，临时登录副本finally已清理；服务恢复后才重做只读读取，没有以失败观察误判任务运行。
- **#45 历史素材：**云端只读查询发现Artwork7记录确为195×41PNG（Sign1）；通过现有认证资产API读取历史Artwork1/5/7，1返回200且hash一致、646×147，目视是ECharts，alpha全幅；5/7均404。没有绕过资产授权、改变活动assignment或恢复旧素材。证据：[历史素材读取](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task45-historical-assets-2026-11-11.json)。不能因数据库有记录宣称找回原DeepSeek源文件；已向负责人请求原始PNG/SVG。
- **#46 OBSERVED：**对实际保存的无Cleanup Job22（photo10/cleanupVersionId=null），只读Playwright依次检查DAY、NIGHT、刷新后NIGHT、刷新后DAY，四次实际图片均按相应保存hash加载并解码为1536×1024；刷新读取仍为Job22。证据：[切换刷新JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task46-live-toggle-2026-11-11.json)。业务API写0、无Generate/Save、临时登录副本deleted=true。该证据补齐已保存结果切换/刷新行为，不替代新Halo夜景真实感和更新保存闭环验收。
- **阶段门：**#41 DONE；#40/#42/#48/#49 IN_PROGRESS；#43/#44/#45/#46/#47 IN_REVIEW。当前后续核心动作依赖：上游生成HTTP402解除；#43当前弹窗视觉确认后进行真实保存；#45原问题素材；新NIGHT贴墙/自然光与最终成对保存验收。负责人接受的Job37 DAY/三色仍保留，拒绝的NIGHT不保存。未以已通过的窄项代替全目标完成，也未为凑提交混入交织未完成变更。


## 2026-11-11 Task 40–49 连续阻断审计（追加）

- **本轮分类：**无新实现或可验收实图；只读重新核对表明状态未变化，本轮是阻断复核，不作为研发进展或仍在运行的任务等待。最新Sign1仍Job39 FAILED，项目活动任务数0，保存指针Job22，没有新的图像服务恢复/产品接受/源素材输入。
- **连续条件：**自job39明确上游HTTP402后，连续三轮工作均受同一外部条件限制；已在期间完成能独立推进的只读工作（#42取消、#43五视口、#44回显、#46切换/刷新、#45历史资产查找）。当前没有不依赖这些条件、且能使本轮任务真正闭环的下一动作。没有因困难、耗时或测试未绿而标阻断，也没有用重复读库/重复跑已绿测试制造进展。
- **完成审计：**#41保留DONE；#40/#42仍缺确认写后的照片隔离/归档恢复等真实闭环；#43等待当前UI接受后做真实裁切/去背景保存；#44已有实读但本阶段验收/交织提交仍开放；#45缺原DeepSeek源输入和对应蓝框验收；#46已补齐读取切换但未完成本轮新图闭环；#47用户拒绝job37夜景，修正后还无可验收新图；#48成功更新保存仍未闭环；#49其他夜景原图自动分类转换和成对视觉验收仍未完成。不能将公共prompt、像素QA或认可单张底图当作全目标实现。
- **恢复条件与动作：**负责人确认上游图像服务计费/额度已恢复后，再执行一次受控生成验证贴墙、自然背光和DAY不退步；负责人接受#43弹窗后继续真实保存/照片隔离；收到#45原始PNG/SVG后核对同一素材透明边界。目标标为BLOCKED（非完成、非用户暂停），保留全部代码、候选和保存指针，等待外部条件变化后恢复。


## 2026-11-11 Task 43 成果图交付、Task 45 原件与生成恢复（追加）

- **负责人新输入：**提供原始 DeepSeek SVG；本轮要求展示 #43 裁切弹窗成果图，并回复图像服务“已恢复”。#43 视觉接受尚未收到，不将展示图片视为验收。
- **#43 OBSERVED：**已在聊天直接展示实际登录页面桌面1440×900、手机390×844裁切弹窗截图；原五视口证据仍保留。待负责人接受后继续真实裁切/去背景保存与照片隔离。截图：[桌面](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task43-live-crop-1440x900.png)、[手机](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task43-live-crop-390x844.png)。
- **#45 OBSERVED（本地原件）：**用户SVG SHA256为`005a19bd55c146310fee25c76730798df0e6062ea75330af60f1e6bc92f95980`，与历史Artwork5 hash一致。浏览器natural195×41，生产阈值alpha>16的可见bbox为(0,0,195,41)，4倍采样同样覆盖整幅，四边均有有效前景。未发现透明外留白导致边界错误的证据，未修改算法或替换当前Artwork8；本地数值核验不代替真实蓝框/胶囊验收。证据：[原件核验JSON](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task45-deepseek-svg-alpha-2026-11-11.json)。
- **生成恢复：**负责人确认上游计费恢复后，先只读核对项目11活动生成任务0，再执行一次受控Sign1生成；保留已接受DAY底图、自定义三色与原位置，不保存未验收候选。服务3000已有正确仓库进程，误启动到3001的本轮重复进程已关闭，继续复用3000。生成结果待本轮后续记录。


## 2026-11-11 Task 47 / 48 恢复后 job40 实图（追加）

- **OBSERVED：**修复本地Next编译缓存缺失模块导致的500后，实际UI核对当前Face #52D72D、Return #BCB138、LED #C13E3E、Halo/FlushMount和原placement；以同一已接受DAY底图仅提交一次，HTTP202返回job40。先前浏览器等待超时均发生提交前，权威读库仍是job39，没有重复付费。
- **OBSERVED：**job40 RUNNING后终态MANUAL_REVIEW / MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED，DAY与NIGHT均真实存储并经授权浏览器解码截图。Provider NIGHT成功约18.9秒，全任务约88.9秒，未再出现402。Halo选色匹配；归一化近远带约24.18→22.72→17.63→12.04→7.27，像素QA通过。数值不代替真实感验收。trace 8e2a3c53-dcc3-49b2-ae1c-b71c801c7b90。
- **成果交付：**已直接向负责人展示[新NIGHT图](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-night-job40.png)，提供[DAY图](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-day-job40.png)，等待贴墙、背光真实感及成对保存授权；没有自动Save。
- **界限：**本次证明恢复后的生成端点和当前通用Halo实现可产出候选，不把一次候选成功等同#48更新保存闭环、#49其他夜景自动转换或所有任务完成。临时Chrome登录副本finally已删除。首次刷新采样3秒尚未水合，候选入口计数0不能证明产品缺陷，后续以等待实际加载复核。

- **job40 刷新复核（OBSERVED）：**受登录授权且全业务写拦截的浏览器等待页面加载后，DAY/NIGHT候选入口各1、Save reviewed mockup按钮1，currentJobId22、latestJobId40；CLI只读再次确认job40 MANUAL_REVIEW、保存22、活动任务0。截图：[刷新候选页面](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-job40-candidate-review-2026-11-11.png)。临时登录副本已删除，未发起保存。台账定向git diff --check退出0；本轮未改生产源码、未添加或运行自动测试。#43视觉确认和job40夜景验收待负责人回复。

- **独立视觉复核（INFERRED，非负责人验收）：**job40比37的红光收窄、接触阴影更清楚，DAY环境基本保持；夜景红光仍偏均匀轮廓，墙面柔和衰减的视觉表现弱于像素QA数值，和暖黄环境光的融合仍有调整空间。因此#47不标完成，不以数值QA替代自然感。等待负责人对已展示候选反馈，避免未审查的新一轮重复付费。


## 2026-11-11 Task 47 job40 被拒绝与通用 Halo 合成修正（追加）

- **负责人反馈：**明确拒绝job40 NIGHT，认为招牌不真实、像浮在墙面上；该候选不保存。#43视觉确认仍待回复，不推定为接受。
- **诊断合同：**核心路径为同一原图、同一位置、当前三色下的真实贴墙Halo；独立代理只读审查调用链，主代理负责Worker/合成/共享prompt和定向回归；付费调用串行。代理后续因额度限制中止，已收到其调用链和ROI裁切耦合发现，不把中止标为完成。
- **已复现：**新增回归先失败2项：平坦无光的模型结果被二维叠光变成SUCCEEDED；Halo后处理改变提供者原图（哈希不同）。旧真实中间产物也显示模型已有红背光而后处理再次叠红，接触与环境被泛光削弱。旧中间图不冒充job40原始patch。
- **IMPLEMENTED：**Halo跳过addNightSignGlow的二维绘制，保留模型一次生成的面/侧壁/后部遮挡/墙面光；原NIGHT输入的光QA改为比较原始夜景和实际合成候选，不再比较合成前后自绘像素。无可比NIGHT基线或光测量失败时保留可见候选为现有MANUAL_REVIEW，不伪报成功；结构漂移等硬拒绝保留。Halo即使光测量通过仍需人工确认安装真实感，不自动改保存指针。
- **合成修正：**仅Halo的接收墙面增加受限保留带（随当前sign尺度计算、上限64px且小于既有ROI边界），先保留侧壁/接触区域，再smoothstep接回原图；远处像素仍原样，DAY和其他灯型保持既有路径。
- **共享提示词：**明确opaque/non-self-emissive正面、环境材质遮光、同一次photographic render里的字侧壁/安装/墙面反光、墙纹和反射率、禁止均匀luminous ribbon。规则由当前spec和palette驱动，无照片ID/Logo/固定色值专用分支。
- **定向回归：**Worker+ROI 48/48、共享Prompt 51/51通过；覆盖没有灯光不虚构、模型Halo字/接触/墙像素不被重新涂绘、NIGHT原图基线测量失败仍保留成对候选、近墙反光保留而远处严格不改。数值回归不等于真实视觉验收，下一动作是检查静态门后受控生成一次新候选。


## 2026-11-11 Task 47 job41 实图与几何参考路径切换（追加）

- **OBSERVED：**job41单次HTTP202，最终MANUAL_REVIEW / MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED，DAY/NIGHT均可通过授权API读取；云端确认共享提示词integrated-render / wall-contact / no-outline三个marker均true，旧保存22、活动任务0。浏览器终态观察脚本中断后只读取回，没有重提交。图片：[NIGHT41](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-night-job41.png)、[DAY41](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-day-job41.png)。临时登录副本均删除。
- **视觉未通过：**主代理目视NIGHT41仍偏扁平/悬浮，不能因二维叠光已取消而声称修好；模型本身没有遵循所需安装真实感。负责人随后要求继续。本轮停止对NIGHT独立生成路径继续无界提示词微调。
- **改走已有成对几何路径：**当输入具有已验证的approved DAY底图时，先生成不发光的实体DAY招牌，将其实际image bytes作为CURRENT_RENDER传给NIGHT；NIGHT以原夜景crop保留环境，复用DAY厚度、侧壁与接触关系，再生成背光。无可信DAY底图时仍NIGHT先行，避免场景转换失败丢失已付费NIGHT候选。这是通用输入条件，无Sign/Photo/Artwork特例，无新模型供应商或额外模型调用数量。
- **回归证据：**Worker+ROI 48/48通过，覆盖有/无可信DAY底图两个顺序及实际CURRENT_RENDER解码像素一致；NIGHT错误仍保留旧current。定向静态检查与下一次真实候选在本轮继续完成。#47仍IN_REVIEW，job41不保存。


## 2026-11-11 Task 47 DAY几何参考 job42 交付（追加）

- **OBSERVED：**同原图/三色/位置与认可DAY底图，单次HTTP202提交job42；终态MANUAL_REVIEW / MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED，DAY/NIGHT均有授权可解码图像，已展示[NIGHT42](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-night-job42.png)，保留[DAY42](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-day-job42.png)。没有再提交重复任务，未点击Save。临时登录副本已清理。
- **主代理视觉判断（INFERRED）：**底缘暗部和侧壁比独立NIGHT路径清晰，但红光附近仍有贴图感；没有宣称悬浮感彻底解决。负责人对job42的最终视觉接受/调整尚未收到；已请求针对这张新图的反馈，#47仍IN_REVIEW。
- **验证：**Worker/ROI48/48与共享Prompt51/51，Web tsc、目标ESLint（含既有pages路径配置警告）、Prettier及目标diff检查均退出0；本轮代码不含目标照片/Logo/固定用户HEX分支，无新依赖/模型供应商/云端DDL。任务未被视觉验收，交织未提交内容未做混合Git提交；不标#40–49整体完成。

- **job42 刷新后检（OBSERVED）：**真实登录页面DAY/NIGHT候选入口各1、保存按钮1，workspace current22/latest42，未发起保存或生成；临时登录副本已删除。截图：[job42候选页面](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-job42-candidate-review-2026-11-11.png)。


## 2026-11-11 本轮续办合同：Task 43 视觉接受与 Task 47 拒绝（追加）

- **负责人书面决定：**本轮明确回复 #43“接受，继续保存验证”；job42 NIGHT“仍需调整”，并补充截图反馈“3D 招牌不真实，像浮在墙上”。job42 不保存，不把续办授权当作图像验收。
- **并行预检与所有权：**主代理负责 #43 正常应用入口的真实裁切保存、刷新/A→B→A 证据和本台账；代理 loading_audit 只读 #9/#15 服务端等待点、task42_audit 只读替换/恢复契约、halo_diagnosis 只读 #47 生成/几何/合成链路。代理不改共享文件、不调用云端或付费模型；汇合后主代理统一验收。#15 既有预热集成已存在，本轮不重复实现。
- **#43 核心输入/输出与风险门：**优先从授权 workspace 筛选无活动生成、无已保存3D的已有照片及Artwork，通过既有UI进行一次可恢复裁切上传；保留原始资产引用/字节，核对新hash与尺寸、仅当前photo assignment改变、刷新及A→B→A仍读回同一版本。其他照片、已保存3D与job42候选保持不变。没有合适照片时不覆盖Sign5已有结果、不新建测试租户/Project。无直接云端SQL/DML或付费生成。
- **#47 下一动作：**先定位侧壁/背部接触/墙面遮挡与光照的失败边界；复核实际DAY→NIGHT几何参考和ROI合成，连续失败后不得只继续光晕强弱或提示词微调。真实几何/测量不足不编造。Owner：Codex；状态#43 IN_PROGRESS（保存验收）、#47 IN_REVIEW（夜景未接受）；解除条件分别为真实保存闭环、可审查新图的产品接受。


## 2026-11-11 Task 42 替换后恢复入口真实缺口与本地闭环（追加）

- **OBSERVED：**替换Artwork后原job恢复引用未登记；既有恢复夹具提前seed localStorage，未覆盖真实替换产生入口。浏览器回归进一步发现乐观workspace保留旧currentJobId，晚到读取可重新缓存旧3D并清除刚登记的归档。
- **IMPLEMENTED / OUR DESIGN：**普通Upload与Crop在POST确认成功后立即登记该照片旧job引用、失效缓存并仅清除匹配photo/expected job的current摘要；取消/失败不登记，GET读回失败保留已提交恢复入口。其他照片与不可变历史不改。
- **当前diff证据：**主代理定向Vitest 5文件52/52、DB静态合同20/20、Web typecheck、目标ESLint/Prettier/diff检查退出0；独立代理以无seed归档的普通Upload与Crop夹具验证取消→替换→A→B→A→刷新→原Artwork+3D恢复，2/2、14.7s。全部夹具API拦截，非云端事务验收。独立审查代理因额度限制中止，主代理完成成功/失败、照片范围与恢复权限边界复核。
- **范围/下一动作：**#42保持IN_PROGRESS；Owner Codex/Tech Lead。真实已有3D替换/配对恢复仍待指定可恢复照片验收；清理浏览器存储或换浏览器后的恢复发现不由本轮保证。证据与最小可逆增量见[本轮证据](./evaluation/task42-restore-reference-2026-11-11.md)。源文件与历史未提交功能交织，不能混合提交；本轮仅将已验证最小补丁和证据单独归档为本地检查点，不称源码已完整提交。


## 2026-11-11 Task 47 贴墙接触与最终 DAY 参考纠正（追加）

- **负责人反馈：**job42 NIGHT不接受，原话“3D 招牌不真实，像浮在墙上”；不保存该候选。
- **OBSERVED / IMPLEMENTED：**新增回归先复现DAY合成削弱模型侧壁/接触像素，现保留窄接触内核后在原截止边界内羽化；NIGHT Halo路径与远处保护区不扩大，不额外绘制二维阴影/光。另新增Worker回归复现NIGHT CURRENT_RENDER取raw patch而非已保存DAY；现从最终mergedDay裁同一ROI传入NIGHT，实际像素hash与保存图一致，Provider请求数量保持2次。
- **当前diff验证：**Worker/ROI 2文件52/52；Web typecheck、限定ESLint/Prettier、目标diff检查退出0。明确保留模型原生侧壁/接触与墙面纹理，不替换成固定Logo/项目/色值专用分支。完整命令、红绿与最小可逆增量见[本轮证据](./evaluation/task47-contact-and-day-reference-2026-11-11.md)。本轮未调用付费模型，没有新依赖/供应商或云端DDL。
- **未完成/下一动作：**#47保持IN_REVIEW；Owner Codex/Imaging。实图扁平、绿色字面均匀和红光轮廓仍有模型自身风险，缺job42原始patch，不能将两个代码缺陷认作全部原因。当前spec缺真实挤出/离墙/墙平面输入，参考图片不等于几何锁。连续失败后停止同路径付费重试；先验证同一可追溯几何/安装输入的局部样例和侧壁、接触遮挡、材质受光，再做新图产品验收；无可靠尺寸保留VISUAL_ONLY。源文件仍与历史未提交功能交织，本轮单独归档已验证增量和证据，不以文档检查点冒充源码完整提交或真实感已修复。


## 2026-11-11 Task 43 真实裁切落库、切图残留根因与审批阻断（追加）

- **本轮并行预检：**本轮为既有Task42/43/47续办收尾，不启动新阶段。核心为Task43已保存裁切的真实A→B→A/刷新和恢复原SVG；独立包为本地TS/组件/静态回归及证据回写。上轮代理与独立review均因额度限制中止；本轮不虚构并行资源可用，主代理用互不改共享状态的本地检查并发完成。
- **OBSERVED（真实写回）：**负责人已接受#43弹窗并授权真实保存；正常应用上传将源SVG绑定Sign3/photo17为Artwork9（195×41、hash005a19bd…），当前照片无已存3D。明确此处“原无Artwork”仅指没有显式photo assignment；Sign3另有legacy Sign级Artwork1，不据此删除。实际Crop按钮随后以replace-assignment保存为Artwork11 PNG184×41，hash0951bf50ce470d1315df81c3505868cbae52a8fe7033e9da91dbda05c2e4840f，HTTP201；workspace200及再次打开弹窗均匹配保存hash。其他照片显式绑定/current摘要未变，没有调用模型或直接SQL/DML。初始授权下载200、SVG字节hash完全匹配且浏览器可解码；先前EncodingError来自脚本早于load调用decode，未据此改产品实现。
- **OBSERVED（真实切换缺陷与修复）：**切图后Composition从1个累积到3个；根因是Composition与NightView相邻组件用同一photo key。新增fixture断言先失败（photo2出现2个Composition，期望1个），再仅为两个key加不同类型前缀；修复后普通Upload/Crop的替换→A→B→A→刷新→原Artwork+3D恢复fixture2/2通过（5.3s），含每次只有1个Composition的断言。所有fixtureAPI被拦截，不等于真实云端后检通过。
- **当前diff定向门：**2026-11-11 20:27续办复跑Web typecheck退出0；editor/restore/artwork-save/crop-dialog四文件50/50，退出0；限定editor/E2E的ESLint退出0（保留既有Next pages配置提示）、Prettier退出0、目标diff检查退出0。主代理核对key只影响正确卸载/复用，无新布局样式/文案，无未授权页面改动。[真实写回、红绿、残留状态与可逆补丁](./evaluation/task43-live-save-and-key-fix-2026-11-11.md)。
- **明确未完成与最近数据状态：**唯一key修正后尚未运行真实A→B→A/刷新复核；最近确认photo17仍Artwork11裁切PNG。第一次裁切后曾恢复原SVG9，但之后再次裁切，旧originalRestored=true证据不能当作现在已恢复。原SVG/历史裁切资产仍保留，其他四照片保存job22/12/14/5；不保存被拒job42。
- **审批阻断：**准备执行真实只读后检时自动审批因额度用尽拒绝执行（review failure，未判定动作不安全）；没有绕过。修正后真实后检与随后正常上传恢复原SVG均未执行。#43本轮最小补丁/证据/台账已写入工作树，未完成独立Git提交；#42与#47仅证据/补丁检查点已分别本地提交2e33b9f/df74f4f，源码仍与历史未提交内容交织，未混合暂存或push。
- **Owner/影响/解除/下一动作：**Owner Codex/Tech Lead；#43保持IN_PROGRESS，裁切持久化即时读回已证但完整真实重开/切图与恢复未闭环。审批可执行后，先只读核对同hash的单一Composition、Crop解码与A→B→A/刷新，再通过正常应用上传原SVG（按当前裁切hash形成新幂等键）并全量读回照片摘要；不得删除资产、覆盖其他照片或用fixture代替。RemoveBackground真实保存与已有3D真实配对恢复继续未验收。#47悬浮真实感仍IN_REVIEW，未产生新实图，不因本地代码门通过而标完成。


## 2026-11-11 Task 47 轮廓放置参考与当前端口/切换说明（追加）

- **负责人问题：**实际Day切换不是已展示的DAY42，并询问服务端口。已只读确认3000监听当前totti/apps/web（PID82943）、3001无监听，编辑器HTTP200。目标云端最新42 MANUAL_REVIEW / NIGHT_SIGN_REVIEW_REQUIRED、保存指针22、活动任务0。
- **图像比对（OBSERVED）：**用户最新粘贴PNG与DAY42文件字节hash不同，但解码RGB像素逐像素一致（MAE0）；因此明确是job42 DAY。已解释普通Day/Night仍读保存22，DAY42需Review DAY candidate查看，当前整对尚未人工确认保存；没有将未接受NIGHT发布或拼接不同job的成对图。
- **新输入路径诊断（INFERRED）：**模型的PLACEMENT_REFERENCE此前直接预铺纯色二维Logo，可能促使模型复制平面贴图。对wall-mounted dimensional类型改为模型专用中性轮廓guide，仅位置/比例/旋转不变；图内Logo内部保留原墙像素，原始ARTWORK与独立颜色chip仍为形状/材质色事实源。已有2D预览helper默认行为保留，flat类型仍用原参考，不对照片ID/Logo/用户固定颜色分支。
- **回归：**新增layout guide先失败（内部像素被预铺magenta），修正后Worker/ROI50/50、Prompt52/52通过；新增实际Worker请求解码断言guide内部为原墙、ARTWORK仍原色，避免只测未接入helper。Web tsc、目标ESLint（原pages路径警告）、目标diff检查通过。共享prompt新增guide不可复制和custom色是反射材质、非固定夜间像素亮度。被中断期间未发生新付费任务；下一动作在受控单次实图中检查该输入变化。


## 2026-11-11 新编号 #50–53 登记（追加）

- **#50 / Codex / IN_PROGRESS：**Sign3 2D经过放大镜招牌缩小。验收：保持当前placement归一化尺寸，重复放大/关闭和尺寸编辑失焦不漂移；下一动作修真实自然比例和未编辑失焦保存。独立组件复现：纯开关5次存档width不变；尺寸编辑失焦一次从.617951234降至.6166666667；自然SVG200×120/旧meta1000×400使放大可见宽变2/3但非累积。代理只读证据task50-zoom-repro与task50-zoom-tall-aspect-repro JSON保留，不声称完整复现用户全部累积过程。
- **#51 / Codex / IN_PROGRESS：**负责人继续拒绝夜景真实感，明确要求黑色幕布/遮罩使环境明显更暗，3D招牌光需真实自然贴墙、近到远减弱。该要求更新先前原NIGHT曝光严格不变规则；物理建筑/用户三色/位置保持，旧不接受图不保存。下一动作通用曝光调整和真实发光候选验收。
- **#52 / Codex / IN_PROGRESS：**普通页面Update失败MOCKUP_DAY_SCENE_NOT_TRANSFORMED，reference6059f62a-c7f6-4cf3-9bf5-495c933127b9。下一动作按trace查任务，核对普通请求缺少脚本approvedDayScene与DAY QA，不放宽成假成功。
- **#53 / Codex / IN_PROGRESS：**IN尺寸时出现ft/in混用。验收：选IN时长度in、面积sq in且Overall无ft；FT使用ft/sq ft，canonical inches不变。下一动作修公共formatter与浏览器验证。
- **并行分界：**已派只读/独立几何、单位、#52审查三个代理；代理受额度限制中止，主代理接管，不将未运行工作标并行完成。主代理独占editor/worker/台账集成。最新候选主画布预览由负责人明确授权，不代表批准保存未接受NIGHT。


## 2026-11-11 最新候选预览 / #50 / #52 / #53 修正验证（追加）

- **最新候选主画布（负责人已授权）：**selectMockupPreviewJob按当前photoKey、active Artwork、Cleanup筛选较新MANUAL_REVIEW完整DAY候选；DAY/NIGHT取同一job，不混旧图。普通画布、放大、Edit初始placement及Composition读同一预览，失效链接续签仍读该候选，不提升成saved。真正保存仍走原显式确认。Unit26/26、Playwright fixture2/2（saved与candidate+reload+zoom，无业务写）。真实登录主画布job42 DAY/NIGHT/刷新各2项，1536×1024均加载，current仍22，blockedWrites0；证据task46-latest-candidate-toggle-2026-11-11.json。
- **#50 修正与复现验证：**尺寸编辑保存传changed而非unchanged标志；输入无改动失焦直接关闭不调用保存；helper未改动返回原canonical值避免格式化舍入。Zoom优先取实际已加载Artwork自然比例而非旧meta。两个真实组件fixture（200×40与200×120/旧meta1000×400）开关5次+失焦5次，storedWidth始终.617951234；后一例可见Zoom宽恢复533.90625px而非旧355.938px，实际H/W=.6，业务writes[]。证据task50-zoom-fixed与task50-zoom-tall-aspect-fixed JSON。原Sign3真实用户本地存档仍需页面复核，不虚称完整用户每次累积全因果已还原。
- **#53 修正：**IN长度in、面积sq in，FT仍ft/sq ft，Overall由同一formatter产生。canonical inches不变。dimension/editor/controls57/57通过。
- **#52 定位：**trace6059f62a-c7f6-4cf3-9bf5-495c933127b9实际job43/sign31/photo17/Cleanup10，普通请求无approvedDayScene。其原始root photo1由图像模型标DAY .88；原DAY QA仍要求mean≥92，可能误拒深色或裁切后的DAY。改为可信DAY相对原图曝光下限，NIGHT转换的增亮/暗部改善要求不放宽；新增darkDAY原样通过、crushedDAY拒绝、同图NIGHT拒绝。
- **#51 夜景新要求：**按负责人明确授权加入NIGHT输出曝光曲线：环境/不发光面主要乘.6，亮灯高光逐渐过渡至.94；保留RGB色相、分辨率和几何，DAY不变。Halo仍禁止二维mask描边补光，仍强制MANUAL_REVIEW；模型实际壁面反光仍需视觉验收。Worker/ROI54/54通过。Web tsc与目标ESLint通过（既有pages路径配置提示）。
- **服务：**复核中发现3000原服务已退出，首次组件/真实脚本连接失败均未发业务写；重启pnpm dev恢复3000后重跑成功，没有另开3001。后续受控付费生成与普通Sign3闭环待本轮继续。


## 2026-11-11 Task 51 job44 夜景压暗实图与主画布（追加）

- **OBSERVED：**新模型轮廓参考+实体DAY几何→NIGHT+曝光曲线单次HTTP202产生job44，MANUAL_REVIEW，DAY/NIGHT均真实存储。已展示[NIGHT44](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-night-job44.png)，保留[DAY44](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign1-approved-day-day-job44.png)。原图环境明显更暗，绿色不再保留白天亮度，红背光仍可见；不将目视曝光改善当成自然贴墙已验收。
- **真实主画布：**候选job44 DAY/NIGHT、刷新NIGHT、刷新DAY四项均解码1536×1024；generation读22/44，保存仍22，业务写0。证据task51-latest-night-candidate44-toggle-2026-11-11.json。临时登录副本已清理，未点击Save。
- **#53 浏览器组件证据：**本地fixture IN显示Overall:14.8in×2.5in，hasMixedFt=false。原尺寸formatter/组件57项通过，修正未被误报成云端写。#50两个fixture宽度多轮不变且无业务写证据已归档。
- **#52 真验证准备：**失败job43实际Artwork12/Sign31/photo17/Cleanup10。首次新脚本因水合前Face/Return默认关闭在提交前安全中止，无新任务；已改成等原输入水合完成才点击，使用普通JSON，无approvedDAY附件。后续结果本轮继续回写。


## 2026-11-12 Task 52 实际后续失败与通用DAY局部路径（追加）

- **OBSERVED：**普通Sign3生成单次产生job45，原MOCKUP_DAY_SCENE_NOT_TRANSFORMED未重现，但被MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT拒绝，DAY/NIGHT均未公布，保存未变。不能把“错误改变”宣称任务闭环，已如实告知负责人。未放宽建筑保护或把失败图写成成功。
- **诊断/修正：**可信DAY标签此前仍走整图sign render，使模型有机会更改整张店面。现沿已有受限ROI代码生成DAY sign crop，再合成回原图；边界之外保留原像素，原结构QA保留，场景不重新转换。模型收到SOURCE_SCENE_LABEL:DAY与局部placement，原图/Artwork/三色与位置动态驱动，无照片专用代码；NIGHT仍要求整图合理夜景转换。
- **验证：**新增Worker真实调用边界的本地fixture验证请求crop小于全图、外缘模型乱改被丢弃；Worker/ROI55/55，Web tsc退出0，目标ESLint退出0（既有pages路径提示）。之前UI/尺寸/Composition/Worker6文件119项通过记录保留，不用旧计数替代新diff验证。下一动作受控一次普通Sign3重试，保留幂等和旧保存指针。


## 2026-11-12 Task 52 局部 NIGHT 路径与 job47 真实候选（追加）

- **并行预检：**继续既有 #50–53，核心 worker/ROI/prompt 写入、同照片云端付费及浏览器验证串行。先前独立代理额度不可用，未虚构代理工作；本地静态检查并发执行。Owner Codex。
- **OBSERVED：**job46 的 DAY 局部生成已通过并存储，失败点是 NIGHT 整图生成后的建筑结构漂移；没有放宽结构守卫、发布失败图或保存。
- **通用实现：**标签 DAY 原图的 DAY 仅局部换招牌；NIGHT 先在原底图执行负责人授权的曝光压暗，再裁同一 ROI 生成招牌/附近反光。CURRENT_RENDER 来自最终 DAY 同一裁区。外部远景保留压暗底图精确像素，结构 QA 对照本阶段底图避免把合法曝光变化误作建筑漂移，夜景只压暗一次。原 NIGHT 来源转换路径保留。无照片/Logo/固定用户色专用代码，无新供应商/调用数量/云端 DDL。
- **真实普通入口：**临时最小 Chrome 登录副本，正常页面按钮/JSON，无 approvedDayScene；单次 HTTP202 产生 job47（Sign31/photo17/Cleanup10/Artwork12），DAY/NIGHT 均 QA 与 Storage 成功。终态 MANUAL_REVIEW / MOCKUP_SIGN_COLOR_REVIEW_REQUIRED，#52 原 DAY_SCENE_NOT_TRANSFORMED 与后续 STRUCTURE_DRIFT 本次均未重现。trace f24d7ab2-1d87-4fa6-98b5-887a1bc49c92。未 Save、其他业务写0、副本已清理；证据 task52-controlled-night-live-2026-11-12.json。
- **真实主画布后检：**job47 DAY/NIGHT、刷新 NIGHT/刷新 DAY 四项均解码并匹配候选 hash，业务写0。第一次只读脚本在请求完成前读变量，补条件等待后通过，并未再次付费生成。证据 task52-job47-preview-live-2026-11-12.json。该候选画布未显示 Overall，dimensionLabels=[] 不作为 #53 真图通过证据，原组件验证记录保留。
- **产物：**[DAY47](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign3-controlled-day-job47.png)、[NIGHT47](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/sign3-controlled-night-job47.png)、[主画布](/Users/chenzhijiang/Documents/Codex/2026-11-08/new-chat/task52-job47-day-live-preview-2026-11-12.png)。主代理视觉判断：夜景可见光，但白字偏亮；DAY 保留了 source DAY 标签的昏暗/点灯环境，不能认作 #49 白天效果完成。根照片1持久标签 DAY .88 与视觉疑点需复核，不覆盖原分类证据、未直接云端数据修正。
- **#51 提示词固化：**共享 Halo 规则补充最亮光在字后墙面、白字也为被动反射、禁止复制 DAY 字面亮度，三种 Face 色回归。局部提示词同时明确 Non-illuminated 禁止发光、Front-lit/Halo/Combination 各自构造。此新增规则尚无下一轮付费实图，不宣称自然度修好。
- **定向证据：**Worker/ROI56/56（provider 请求裁区、最终 DAY 配对像素一致、外部压暗像素完全相同）；共享 prompt55/55，三新增项先红后绿。Web tsc、目标 ESLint（既有 pages 路径提示）、Prettier及目标 diff 检查退出0。后续微调检查继续追加。
- **状态/下一动作：**#52 IN_REVIEW（普通入口已产生候选，未产品验收/保存）；#50/#53 仍按原本地证据待用户实际接受；#51 IN_REVIEW。下一动作复核昼夜标签疑点与 Halo 自然度。服务 localhost:3000；源码与历史未提交内容交织且未完成视觉验收，不混合提交，不宣称 #40–53 全完成。

- **2026-11-12 本轮最终后检：**局部提示词补齐非发光约束后 Worker/ROI56/56、共享prompt55/55；Web tsc退出0，限定ESLint退出0（pages既有配置提示），Prettier/目标diff检查退出0。默认沙箱curl无网络返回000，不作为服务故障；提升后的只读curl首页HTTP200，node PID12484监听3000。没有额外生成或Save。#51/#49视觉问题明确未关闭。


## 2026-11-12 Add Line / Add Text 截图需求启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。本轮为现有 Mockup 阶段内的明确 UI 需求，未新开阶段。
- **OBSERVED：**负责人截图1要求 Text Lines 的新增/删除/排序、Primary、每行 sign type、文字输入、字体、七档字重、Outline、Spacing，以及选定 sign type 后的 Fabrication。截图2要求移除颜色复核提示文字及 Review DAY/NIGHT candidate、Save reviewed mockup 操作；不改变 MANUAL_REVIEW 或保存规则。
- **并行预检：**主代理拥有新文字UI与两个现有入口接入/截图2局部移除；独立代理只读核对文字到Artwork/生成合同；另一代理仅拥有新 mockup-text-lines-model.ts 与其测试。无共享文件写、云端DB写、付费生成或新依赖。汇合门为真实组件交互、五视口与已有Composition回归。
- **验收合同 / OUR DESIGN：**Add Text 与 Add Line 打开同一行编辑器；文字、字体/字重、描边、间距立即预览；行独立配置、鼠标及键盘排序、删除与焦点恢复；草稿按Project/Sign/Photo隔离并刷新恢复。复用现有Vuely-first token。截图的Roboto改用仓库已有Inter及系统字体，不引入字体网络请求。
- **边界：**现有生成合同仅消费一个已上传Artwork和一套spec，不支持TextElement[]。按AGENTS.md UI-first门，本轮先交可操作UI/本地草稿，未验收不启用文字驱动的云端写或付费生成，不将文字草稿冒充已生成Mockup；既有Artwork生成仍保留。文字发布前转path/独立spec到生成的接入作为视觉验收后的下一动作，owner Codex。
- **下一动作：**先用失败用例证明按钮缺口，完成最小实现与当前diff验证；本轮不更改其它可见UI。

## 2026-11-12 Add Line / Add Text 与截图2定向验证（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`，等待 Product Owner 书面 UI 验收；未把本地文字草稿宣称为已保存或已生成的 Mockup。
- **IMPLEMENTED / OUR DESIGN：**两个入口已共用文字行编辑器；新增/删除/Primary、拖拽与键盘排序、独立sign type、字体/七字重、Outline/Spacing及Fabrication草稿齐备；按Project/Sign/Photo存取，切换和刷新恢复；整行Canvas PNG在主照片和放大预览一致，照片内删除同步文字行。字体使用已有Inter/系统字体；无新依赖、云端写或付费调用。文字草稿不冒充ArtworkVersion，Generate明确拦截未接入的文字输入，既有单Artwork路径保留。
- **截图2：**仅隐藏指定颜色复核状态的说明、Review DAY/NIGHT candidate与Save reviewed mockup；未改任务状态、QA、保存指针或自动接受候选。其它错误与复核状态不变。
- **当前diff证据：**7文件83项定向测试、6/6浏览器检查、pnpm lint与pnpm typecheck退出0。五视口横向溢出0/5、console/pageerror 0/5、固定导航偏移≤1px、焦点与Reduced Motion通过。浏览器检查含真实PNG解码、完整Latin/Arabic text run字距测量、放大、删除/焦点、A→B→A与刷新恢复；所有API非GET请求被fixture拦截，writes=[]。审查发现的zoom漏文字与逐字素破坏shaping均已修正并重测。完整命令/三方核对/边界见[UI证据合同](../../docs/ui-evidence/mockup-text-lines-2026-11-12.md)，产物位于evaluation/text-lines-2026-11-12/。
- **既有失败保留：**代理初次全Web基线运行另见mockup-bottom-layout.test.ts移动CSS检查、server-project-dependencies.cleanup.test.ts缺server-only；未改/跳过/放宽。两项不在本次83项定向集合中，不宣称全仓测试通过。
- **下一动作 / owner：**Product Owner验收截图1文字区域；Codex随后接TextElement持久化/发布前path和逐行fabrication生成合同，当前不消耗真实租户数据或模型预算。现有主编辑器与大量历史未提交改动交织；仅独立新模块可安全checkpoint，不混合提交其它任务。


## 2026-11-12 Add Line 卡片样式与控件高度反馈启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。本轮仅纠正现有文字UI，不启动新阶段或真实文字生成。
- **OBSERVED — 用户最新要求：**展开卡片的样式、颜色和背景尽量与Artwork一致；文字输入只调整高度、宽度不变，且高度要与下拉框相同；新截图明确Fabrication为Halo / Flush Mount / Acrylic三个纵向排列、无左侧文字标签的下拉框。
- **并行预检：**主代理独占mockup-text-lines.tsx/.module.css与测试/证据/台账写入；独立代理只读对照Artwork实际class/token和最小验收。无共享写、数据库写、模型调用或新依赖。
- **最小合同 / OUR DESIGN：**卡片复用Artwork的surface/border/10px圆角；输入与三个Fabrication下拉按Artwork32px制作选项等高，保留输入原宽度；Fabrication在新增行后即显示并可选择，不再被尚未选择sign type隐藏，保留按行独立草稿。三个下拉纵向排列并保留可访问名称。
- **下一动作：**用定向用例验证未选sign type时三个选项仍显示，再改最小CSS/可见条件；浏览器实测高度、颜色/背景、五视口、键盘与草稿恢复；当前diff验证后仅提交本轮可分离修改。


## 2026-11-13 Add Line 卡片、Fabrication 与等高输入验收（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`，本轮视觉反馈已实现，待Product Owner目视接受。文字真实生成仍按原门禁未启用，不把本轮样式修正当作云端业务完成。
- **IMPLEMENTED / OUR DESIGN：**文字卡片使用与Artwork相同的白色surface、border和10px圆角；输入宽度及20px文字字号保持，外部高度42px降为32px，与下拉框等高。Fabrication按新截图无左侧可见标签、纵向显示Halo / Flush Mount / Acrylic三个下拉，新增行后即能选择；可访问名称与各行草稿独立性保留。
- **并行资源实际情况：**本轮只读审查代理因usage allocation用尽未执行；主代理自行完成实际Artwork卡片对照，没有将未执行的代理包记为完成。无云端DB写、模型调用、依赖或其它页面改动。
- **当前diff验证：**75项定向测试、6/6浏览器检查、pnpm lint和pnpm typecheck退出0。五视口实测输入与下拉全部32px；文字卡片背景rgb(255,255,255)、border rgb(214,211,209)、圆角10px与同页真实Artwork fixture卡片一致；宽度公式未变。横向溢出0/5、console/pageerror0/5、固定导航偏移0、键盘焦点/Reduced Motion通过，writes=[]。产物evaluation/text-lines-style-2026-11-13/；精确命令与前置失败原因见[追加UI证据](../../docs/ui-evidence/mockup-text-lines-2026-11-12.md#2026-11-13-card-and-control-height-correction)。
- **验证前置修正：**首次tsc与Next启动生成types竞争导致TS6053，生成稳定后原命令通过。旧浏览器流程补齐zoom按钮hover状态、异步PNG与剩余line ID一致性等待后通过，未force/skip或删减断言。
- **提交边界 / 下一动作：**仅提交本轮文字组件/CSS/组件合同测试、证据与台账追加；主编辑器已有交织变更及上一轮未提交的完整E2E fixture继续保留，不混入本轮commit。Product Owner复核新的五视口文字区域。

## 2026-11-13 Text Lines 真实生成实施启动（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。负责人回复“可以，开始 shis”，按上下文“开始实施”记录为现有文字UI书面验收并授权接入真实生成；仍属当前Mockup阶段，不启动下一产品阶段。
- **并行预检 / 文件所有权：**domain代理独占新composition合同与shared prompt；字体代理独占新path renderer/测试/类型/许可；worker代理独占worker和其测试；主代理拥有准备API/客户端/现有编辑器集成、依赖安装、计划/证据/台账。共享接口已明确，SQL/付费调用无并行副作用，汇合后主代理统一回归。
- **任务合同 / OUR DESIGN：**文字先由准确冻结字体转path，再与已授权Artwork合成一份不可变SVG；每行spec/位置/字体与path hash嵌套现有manifest.spec.composition，复用JSONB原样读回，无DDL。整份组合使用现有有限日夜生成，不按行增加付费调用；worker不得套Primary统一着色。APPEND保留源Artwork，但同样会归档当前Mockup，必须复用既有确认与expected-current冲突门，不能静默执行。
- **字体边界：**默认先支持仓库真实Inter400/500/600/700，缺少准确字体/字重/字形/复杂布局时，在上传/付费前明确失败并保留草稿；不把Canvas hash冒充path hash、不静默换字体。新增精确fontkit2.0.4动机/许可/成本/安全/替代见ADR-0007。
- **计划 / 下一动作：**见docs/superpowers/plans/2026-11-13-text-lines-generation.md，先红后绿实现最薄默认Inter文字→组合资产→生成→冻结输入读回。无真实租户写、云端migration或付费生成已由本条记录发生。

## 2026-11-13 Text Lines 生成接入与本地闭环验证（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。已接受的UI保持；当前工作区已接通文字→准确字体path→组合Artwork→既有生成API→冻结输入回读。本地证明不冒充真实租户持久写/付费结果/生成图产品验收，不启动下一阶段。
- **OUR DESIGN / 实现：**每行保存字体/字重/Outline/Spacing/颜色/Fabrication/placement及font/path hash；可混合原Logo或纯文字，组合只上传一份。准备API校验actor/membership/project/sign/photo与源hash；排队前服务端重建相同路径与资产快照。APPEND复用现有替换确认、expected-current、幂等和恢复引用；Keep/切图不上传，失败保留草稿，刷新重试复用活动组合资产。worker逐元素颜色/照明QA，不把Primary颜色套到其它行，不按行增加模型请求。
- **OBSERVED / 回归修正：**真实path SVG旧density144会放大而拒绝冻结尺寸，组合改为72；字体验证与路径哈希在真实Sharp输入上测试。浏览器发现并修复root barrel带Node代码、过滤数组不稳定引发render循环、回读把Primary spec套到Logo、review候选被本地草稿挡住。生产构建发现既有SVG尺寸RegExp的backtick转义被minifier错误输出，保留regex hex转义后构建成功。未改其它页面可见UI。
- **当前diff验证：**vertical-signage214/214；Web定向242/242；Playwright12/12（纯文字、两行+Logo、空缓存回读/重复生成、失败重试、取消/替换、切图、候选图与删除后Logo路径、五视口）。pnpm lint/typecheck各6任务退出0；优化生产build退出0，两个API trace都包含四个Inter字体。五视口高度仍32px、卡片与Artwork一致、零横向溢出/console错误与键盘/Reduced Motion证据保留。精确命令/产物见evaluation/text-generation-2026-11-13/verification.md、local-flow.json、build-font-traces.json及原style截图JSON。
- **并行实际情况：**三个独立包产出已由主代理读取代码、集成并重跑；后续代理额度限制无法提供独立最终审查，主代理完成差异与边界审查，不将不可用审查记为已执行。无云端DB写、migration、发布/push或付费调用。
- **提交边界：**保留原有未提交任务。逐文件cached patch检查证实editor/worker/generation与旧任务交织，不能把整文件混入commit。可分离新模块、domain新增合同/prompt、依赖、字体许可、UI回读模块、测试/证据与本条记录本地checkpoint；交织部分已精确归档integration-only.patch.gz与before/after SHA256，不宣称该checkpoint是独立完整功能分支。
- **剩余验收 / owner / 影响 / 下一动作：**Product Owner目视实际生成输出、Codex在明确预算下完成一次真实会员/存储/模型/回读验证；解除前不认定云端文字生成已实测。准确可发布字体当前Inter400/500/600/700；Arial/Georgia/其它字重或缺字/复杂布局会提前明确失败并保留草稿。未知3D Return、颜色或混合NIGHT仍按既有QA人工检查，不自动保存。

## 2026-11-13 图像模型成本调研（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户要求调研Gemini以外更划算的图像模型；交付为官方API费率、可编辑性、多参考输入费用和同口径预算，不是换模型实施或生成质量验收。
- **并行预检 / 实际：**主代理只读查欧美候选/Google基线/当前3–5参考调用；独立代理并行查国内候选/地域/规格，均已返回官方链接；主代理独占新研究文件与本条追加。无共享源码写、云端写或付费副作用。
- **OBSERVED / 结果：**官方FLUX3Klein 1K$0.009、2K$0.014且参考图包含价；Ideogram4.5编辑VeryLow$0.008/Low$0.03；Qwen2.1Turbo北京/美国入口¥0.10；Seedream5Flash¥0.12且输入免费；Hy3.5Preview1K/2K约¥0.15。FLUX2Pro多参考另计MP，4参考1MP输出算例$0.09；不能与其$0.03文生图起价混淆。OpenAI旧mini已计划12月1日关闭，不建议新接。完整价格/来源/获取限制见docs/research/mockup-image-api-pricing-2026-11-13.md。
- **验证 / 边界：**2026-11-13直接官方页或官方索引，币种/分辨率/质量档/输出与输入计价分开；预算仅算每套DAY+NIGHT2次输出，不冒充当前生产账单或实测合格成本。未切换模型、修改注册表、安装依赖、调用付费API或上传客户图片。
- **下一动作 / owner / 解除条件：**Product Owner决定候选及评测预算，Codex再用冻结招牌集比较质量、时延、重试与cost_per_accepted_result；候选未过评测前维持现有主/备模型。本次调研单独本地提交，不混入原交织代码。

## 2026-11-13 主流图像模型价格与效果扩展交付（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户追加“哪个效果最好”“所有主流模型、价格和效果”，本轮继续只读调研，不启动选型实施或新阶段。
- **并行实际：**国内、海外、独立榜单三个只读包已返回官方来源；主代理核对价格、档位与计算并独占研究文件。最终额外独立文档复审因代理usage limit未执行，由主代理人工完成，不记作独立复审通过。
- **OBSERVED / 交付：**研究补齐OpenAI、Google、BFL、Seedream、Qwen、MiniMax、Meta、Microsoft、xAI、Krea、Ideogram、BRIA、Luma、Stability、Recraft、Adobe、Runway、Wan、Hy、Kling、HiDream、Leonardo、Reve、Midjourney、Z-Image、百度，并标Imagen/Nova Canvas等退役。官方价与AA/Arena效果分开；未知直连报价、会员费、参考费、区域和质量档均明确标识。质量上限为GPT2.5/2.6第一梯队是榜单观察，不是本项目实测。
- **当前diff验证：**`pnpm exec prettier --check docs/research/mockup-image-api-pricing-2026-11-13.md`退出0；Python逐项复算10项预算/百分比/像素计价算术退出0，51个唯一来源URL；主代理逐行审查质量档/编辑输入费与未知项。文档只读研究无需产品回归，未调用模型或上传客户图。
- **三方核对：**无UI变更、无需改变Vuely合同；沿用仓库固定集、冻结hash、几何保护及cost_per_accepted_result规则；当前产物只证明价格/能力/公开榜单研究，不证明真实API账号可用或招牌质量。
- **剩余项 / owner / 影响 / 下一动作：**Product Owner审阅调研并决定候选和预算；Codex再用同一冻结招牌集测质量、实际总价、重试和时延。Adobe/MAI/Leonardo/Reve精确直连单价及Luma美元换算仍需相应账户报价；未知项不阻断本轮研究交付，但未核前不作生产成本承诺。未改Model Registry、路由、供应商或代码；仅本轮研究及台账追加本地提交、不push。

## 2026-11-13 人民币单张成本归一与当前型号核对（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户要求所有价格使用同一单位，随后询问项目是否调用Nano Banana2.1；延续本轮研究，不更改产品或模型路由。
- **合同 / 并行预检：**主代理独占研究报告/台账、统一人民币元/输出张和限定云端SELECT；独立只读包核对四参考公式/分辨率/质量档。无共享写、付费图像调用或租户数据读取。独立包已完成，指出Muse无原生2K、Seed5.5按总像素、四输入包含源店面、Ideogram编辑High另价，均已体现在报告。
- **OBSERVED / 汇率来源：**CFETS官方搜索索引记录2026-11-13 09:15 USD/CNY中间价6.7152，主代理检索核到；独立包未取得同日数值，不冒充双重确认。动态官网正文没有返回报价，报告明确标注获取方式。按该统一测算汇率用Decimal换算，银行实际结算/手续费另计。
- **交付 / INFERRED：**补25行1K/2K输出人民币价格、14行总共4输入+1输出人民币模型费、18行明确配置/厂商/榜单样例。未知token/credit/会员单张成本不硬算。Nano Banana2.1输出预算1K ¥0.2256、2K ¥0.3384、4K ¥0.7588，另计输入/思考；不能用Gemini3.1Flash或旧Pro当当前账单。
- **OBSERVED / 当前云端：**核对唯一linked项目ref后，`supabase db query --linked`限定SELECT route_key/provider/model_id/status及两个image_size标量，返回image.mockup.generate / GOOGLE / gemini-nano-banana-2.1 / PENDING_EVALUATION，image_size标量为空。原目录CLI配置local_smtp解析失败，临时最小配置避免修改仓库；沙箱DNS失败后提升只读网络查询退出0。无DDL/DML/迁移或Model Registry修改，未打印secret/token/PII。代码只传aspectRatio、未显式imageSize；PENDING候选固定2.1，但不能宣称所有APPROVED模型分支永久只允许2.1。
- **定向验证：**Decimal逐行生成57行换算/已知输入算式，关键Nano1K/2K/4K、Seed5.5四参考及GrokMedium四参考断言退出0；独立包14行四参考核算一致。`pnpm exec prettier --check docs/research/mockup-image-api-pricing-2026-11-13.md`及目标`git diff --check`退出0；最终格式化后重跑并隔离暂存。无代码变更，不将研究验证说成成片实测。
- **风险门 / 下一动作：**统一币种消除美元/人民币混比，仍不抹平质量档、分辨率和输入差异。未知报价/合格率由供应商账户报价及后续固定集测试解除，owner Codex；Product Owner选择预算。仅本轮研究追加与台账追加本地提交，不push、不启动付费测试。

## 2026-11-13 字节与Google比较口径澄清（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。用户质疑是否换汇及字节为何更贵；本轮只解释/纠正比较展示，无模型/代码改动。
- **并行预检 / 合同：**核心为同一1K输出的汇率与输入费复算；官方价格读取和本地Decimal计算为独立只读检查，文档/台账由主代理独占。没有必要拆出共享比较结论的文件写任务或付费调用。
- **OBSERVED / 验证：**再次核官方火山价格页5.5输入¥0.05/输出≤2.61MP ¥0.13、Flash输入免费/输出¥0.12；Google2.1输出USD0.0336。Decimal复算USD0.0336×6.7152=¥0.22563072，5.5四参考为¥0.33；退出0。Prettier check和目标diff check退出0。
- **INFERRED / 修正：**汇率已换算，原聊天表混列字节含输入总额与Google输出下限，虽标至少仍易误导。不能据此断言5.5实际总费更高；需Google实际usage。报告新增显著澄清。Flash ¥0.12在该条件下低于Google输出下限，不等同质量结论。未知Google输入/思考费用仍由真实usage解除，owner Codex。

## 2026-11-13 Gemini3.8Flash收费及36倍调用增幅只读排查（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。用户询问3.8Flash为何收费，并报告调用量增36倍；已核用途及聚合记录，但缺指标/窗口/基数，不能宣称根因或修复。已异步询问请求次数/token/费用及对比时间段。
- **并行预检 / 实际：**主代理独占云端限定SELECT、Cleanup历史检测和报告/证据/台账；独立只读包查照片分类触发、缓存与重试，已汇合。无共享源码写、付费请求或租户内容读取。
- **OBSERVED / 结果：**云端image.photo.scene_classify及旧image.cleanup.detect为gemini-3.8-flash；Cleanup生成/精修与Mockup生成是NanoBanana2.1。PHOTO上传后会尝试分类，Generate前ensure补分类；已分类直接返回，20次轮询是DB读取，不是20次模型调用；单次分类一次fetch，已提交且结果不确定不自动重发。缓存按root版本，非跨独立root全局hash去重。分类未保存usageMetadata，不能重算实际token费用。
- **OBSERVED / 云端证据：**唯一linked项目正确ref已核，2026-11-13T11:32:19Z SELECT聚合最近30天：34个旧Flash DETECT job，12个保存成功请求usage（10-25五个/10-26七个）；失败/取消/复核usage为0不代表未收费。分类call-start 2条，11-10/11-11 UTC各1，均保存结果；两个root同一hash。只证明有限应用记录，不是Google项目所有请求或36倍归因。临时最小配置只读命令退出0，无业务DDL/DML/迁移/模型配置修改；无secret、PII、客户图片/提示词输出。
- **当前diff验证：**聚合JSON与SELECT-only SQL、五个相关源码hash落evaluation/model-billing-audit-2026-11-13/；Python断言34/12/2/2/0退出0；Prettier check（三个研究/JSON文件）及目标git diff check退出0。没有代码改动，不运行付费复现或将静态审查冒充缓存实测。
- **未闭合 / owner / 影响 / 下一动作：**Product Owner补Google控制台同一模型的指标、两个窗口和绝对值；Codex再对账应用时间线及未覆盖的本地脚本/共享key/失败请求。36倍根因仍未知，不据2条分类断言账单无异常；未盲目关功能/换模型。只读研究证据先独立本地提交，状态保留IN_PROGRESS，不push。

## 2026-11-13 Gemini服务端密钥替换（追加）

- **Owner / 状态：**Codex / `IN_REVIEW`。负责人明确要求将本项目全部Gemini API密钥替换为本轮提供的新值。密钥正文、前后缀、指纹不进入台账/源码/提交；本记录只保留范围与验证。
- **并行预检 / 实际：**主代理独占私密配置、进程重启及本条追加；独立代理只读源码和运行文档，未读取.env或接触密钥。全项目含ignored的.env文件扫描确认只有apps/web/.env.local的一条GEMINI_API_KEY含实际配置；.env.example为空模板。未发现Vercel链接/Supabase Functions或第二份Gemini secret store。Google Maps/Places变量不用于Gemini，保持原值。
- **实施 / OUR DESIGN：**原子替换Git忽略且未跟踪的apps/web/.env.local中唯一GEMINI_API_KEY，权限0600，脱敏前后对比确认其余配置逐字节不变。Cleanup检测/生成/精修、Mockup日夜出图、照片分类、preview和评测脚本共用该变量；独立Cleanup worker启动脚本也加载同文件，本次进程清点无独立worker在运行。
- **当前验证：**使用当前Next依赖实际@next/env加载后，与私密配置中的新值内存比较匹配，退出0且不输出值；新密钥不出现在任何Git跟踪文件，忽略规则和0600检查退出0。首次验证路径未匹配pnpm依赖布局，改由next自身createRequire解析后通过，未安装依赖或改源码。
- **重载 / 健康：**核实旧开发launcher属于本工作区后SIGTERM正常退出；沙箱内启动因监听EPERM失败，提升后pnpm dev恢复3000，Next显示已加载.env.local并Ready。受限网络curl000不视作应用故障；提升后的只读GET / HTTP200、监听PID28918。本轮未调用任何模型/生成API，未证明新凭据在Google端的权限或余额。
- **交付边界：**本次仅本地项目秘密配置替换和服务重启，无供应商/路由/Registry/DB修改、无发布/push。只提交这条脱敏台账，不提交密钥文件或其它未完成变更；原36倍增幅归因仍待用户账单指标/时间窗，不能因换key就声称成本问题已修复。

## 2026-11-13 Composition卡片独立生成与文字故障排查（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。用户要求每个Composition卡片右上角增加Generate Mockup，并测试修复文字招牌无法生成；不改变其它页面和布局。
- **任务合同 / OUR DESIGN：**卡片按钮只提交当前Artwork或当前文字行，保留其原画布位置与既有Night View；底部按钮继续提交整套Composition。重复点击/运行中禁用，空文字禁用。先复现失败边界，再作最小修复；不得把内存queue fixture说成真实付费出图。
- **并行预检：**主代理独占mockup-editor.tsx、共用卡片CSS、集成测试/证据/台账；text_line_model独占mockup-text-lines三个组件/样式/测试文件；text_contract_audit只读诊断文字准备/上传/生成链路。共享云端、付费调用与同文件写均不并行。汇合点为真实HTTP handler的隔离E2E、lint/typecheck及diff审查。
- **对标证据 / OBSERVED：**已回看Vuely 11-text-raceway contact sheet及docs/ui-evidence/mockup-text-lines-2026-11-12.md；原图没有逐卡生成按钮，新增位置与作用是用户本轮明确要求（OUR DESIGN），复用现有卡片颜色/按钮token。
- **验证边界 / OBSERVED：**CUA返回Local browser use is disabled in Work settings；不可读取或绕过真实浏览器会话。先使用现有Playwright软件测试harness，真实用户失败码已异步询问；无云端写/付费调用。

- **2026-11-13追加范围 / IN_PROGRESS：**用户报告Sign3之前生成的3D又显示2D。只读发现canvasGeneratedImageUrl被非匹配本地文字草稿清空，仍存在的生成结果因此被原图+2D预览替代（INFERRED，尚未读取Sign3内容）。补充合同：已有有效生成结果在添加/编辑/刷新文字草稿时保持显示，放大图一致；无云端写或重新付费生成。先用隔离fixture复现再最小修复。

- **2026-11-14追加范围 / 合同：**用户要求艺术/广告类字体。独立字体包负责5款官方开源TTF、OFL、固定文件/hash及真实路径渲染；主代理负责选择时使用该字体真实400字重、浏览器加载/预览和生成E2E。不新增依赖、不替换模型，字体不只增加下拉名称。既有Arial/Georgia预览范围不擅自冒充可发布。
- **OBSERVED / 3D红测试：**saved旧Artwork结果加载正常；添加文字草稿后After src从保存结果hash变成原图hash，隔离Playwright红测退出1，证明显示级回退；不据此宣称读取了Sign3或其资产已丢失。修复合同为保留已有有效结果及候选，明确placement编辑仍可进入2D。旧review测试删除草稿后清空结果的断言随本轮用户要求更新为保留结果，仍验证重新生成原Logo无composition。


## 2026-11-14 全量状态同步（追加；覆盖旧状态快照）

**范围与方法 / OBSERVED：**按编号核对旧表及后续逐日证据，采用最新有依据的记录。编号 1–53 中有 **48 项已登记**：14 `DONE`、24 `IN_REVIEW`、9 `IN_PROGRESS`、1 `DEFERRED`；25、33、34、36、37 没有独立任务记录，不计为待办。旧表遗漏了 #22 的独立范围，#48 也曾在后续故障后重新打开；本节的统计取代旧表头数字，旧表及历史追加不覆盖。

| 当前状态 | 编号 | 说明 |
| --- | --- | --- |
| `DONE` | 2–8、11–14、18、30、41 | 沿用已有关闭证据；#41 已取得视觉接受。 |
| `IN_REVIEW` | 1、10、17、19–24、27、29、31、32、35、38、39、44–47、50–53 | 已有相应实现、分析或候选；尚需下列验收。#22 保留 P0。 |
| `IN_PROGRESS` | 9、15、26、28、40、42、43、48、49 | 真实场景、性能目标或确认保存链路未闭合。 |
| `DEFERRED` | 16 | 用户已取消独立页面，相关范围转 #19，不重开。 |

- **#1/#10/#17，Product Owner + Codex：**同一 Sign 5 输入对照擦除后的墙面、纹理、色调和阴影。已有保存结果；仍需接受弱阴影和纹理边界。
- **#9/#15，Codex：**最近可引用的真实冷读仍为 6.35 秒，切换约 8.9/3.1 秒；预热夹具通过。下一步登录态分段测速，解除条件为冷读 ≤1.5 秒、热切换 ≤250 ms。
- **#19–24/#27/#29/#31/#32/#35/#38/#39，Codex + Product Owner：**原合同保留。分别复核编辑器/旧入口、真实 3D 属性与夜景、放大与照片级素材/定位读回、上游状态、尺寸与交互，以及两项只读分析结论。fixture 和分析没有提升真实 UI 验收状态；#32 仍需真实产物刷新后跨阶段一致。
- **#26/#28/#40/#42/#43，Codex：**定向复核属性更新、生命周期恢复与照片隔离。#42 已验真实取消及本地成对归档恢复，待确认替换、刷新和真实恢复；#43 已有弹窗接受与真实裁切即时读回，仍需同素材切图/刷新、恢复原 SVG、去背景及关联 3D 的完整验证。
- **#44–46，Codex + Product Owner：**#44 云端读回能力已有结构后检和真实四图/切换刷新 8/8，仍未等同迁移历史对齐或产品关闭；#45 已用原始 DeepSeek SVG 核对 alpha 边界，待对应实图蓝框/尺寸验收；#46 有无 Cleanup 的真实保存证据，DAY/NIGHT 与刷新 4/4，保留 `IN_REVIEW`。
- **#47/#48/#49/#51/#52，Product Owner + Codex：**11-11 上游 HTTP 402 是历史阻断，服务恢复后已有真实候选，不将历史错误延用为当前 `BLOCKED`。#52 普通入口已有 Job47 成对候选、刷新解码，未保存；#47/#51 仍需自然发光验收；#49 仍需真实昼夜输入与转换效果；#48 要以成功更新、确认保存及刷新读回关闭。优先复核已有候选，避免为同步状态重复付费。
- **#50/#53，Product Owner + Codex：**不改尺寸时不舍入、放大自然比例及 in/sq in 一致性有本地证据；仍需在真实 Sign3 页面按相同输入核对。

**本轮未编号事项（同一台账）：**

| 事项 | 状态 | 证据、owner 与下一步 |
| --- | --- | --- |
| Add Line / Add Text 样式、32px 等高及三个 Fabrication 选择 | `DONE` | 既有书面授权进入后端实现；当前五视口回归验证通过。新逐卡动作单独验收。 |
| 每张 Composition 卡独立生成、文字生成入口及后台接入 | `IN_REVIEW` | Codex：文字、Artwork 各自提交，整套入口保留；旧 Survey 入口改为打开真实编辑器。隔离环境跑通真实文字准备、SVG 上传验证、生成请求与读回；待 Product Owner 在真实账号试一次普通文字生成，确认模型结果。 |
| Sign3 报告的已生成 3D 回到 2D | `IN_REVIEW` | Codex：复现文字草稿遮住已有结果，已修复并验证刷新及放大图；未直接检查 Sign3 账号。下一步先刷新确认已有结果，不要求重新生成。 |
| 五款招牌字体 | `IN_REVIEW` | Codex：Anton、Bebas Neue、Lobster、Pacifico、Alfa Slab One 的真实字体加载、字形转路径与提交通过；待产品目视验收。 |
| 图像模型费率、统一币种与效果调研 | `IN_REVIEW` | 调研已交付；Product Owner 选择候选与预算，Codex 再用冻结招牌集测合格成本。模型路由未改。 |
| Gemini 3.8 Flash 收费与 36 倍增幅 | `IN_PROGRESS` | 只读核对已完成；Product Owner 补同指标时间窗和绝对值，Codex 对账。归因未确认。 |
| 本地 Gemini 密钥轮换与开发服务 | `IN_REVIEW` | 本地配置已替换并重新启动服务，未验证 Google 计费权限或用新凭据完成真实生成。 |

**验证 / OBSERVED：**见[本轮验证记录](./evaluation/card-generation-2026-11-13/verification.md)。本轮状态同步不执行云端写入或付费调用，不修改任何阶段门；[研发主台账](../../docs/project-management/product-delivery-master-plan.md)只记录阶段和链接。编号及阶段的只读审计并行完成；编号代理的后续细化受额度限制，由主代理核对已有证据。

**本地提交 / OBSERVED：**功能与可分离测试提交 `e4c5cd9`；主编辑器与历史改动交织，本轮精确补丁已随提交归档并验证可重放，工作区代码可运行。OFL 原始文本保留上游 CRLF/行尾空格，已逐份校验 SHA256；其他本轮暂存内容通过 diff whitespace 检查。


## 2026-11-14 #55 照片加载一秒目标（追加）

- **Owner / 状态：**Codex / `IN_PROGRESS`。负责人报告图片仍很慢，要求打开网页后1s内加载完所有照片。性能按用户可见照片完成显示计，不以路由200、fixture或单张预热冒充达标。待核对“所有照片”是否包含未选中的完整大图。
- **并行预检 / 合同：**主代理负责工作区读取、签名URL与集成/证据/台账；独立只读包审查浏览器图片优先级、缓存、变体及可测边界。两包不同时写同文件，无云端写或付费调用。先测量现有慢点、建立失败检查，再最小实现和定向验证。
- **既有观察：**历史真实冷读6.35s、切图8.9/3.1s均未达到目标；本轮CUA明确返回local browser unavailable，不绕过会话读取。先复用正式代码与隔离测试，实际账号全图计时仍须取得授权可访问的浏览器证据。逐卡/文字生成仍保持IN_REVIEW，不因性能任务更改已保存结果或重复付费生成。

- **2026-11-14 用户确认范围 / 合同细化：**负责人明确“所有照片缩略图＋当前选中照片的大图”。主代理最小实现独立128×96短时签名缩略图、eager调度、一次thumbnail代理回退；仅当前job/photo/cleanup匹配的已保存3D摘要可提前显示，参数仍由授权generation GET恢复。只读代理已完成调度/瀑布审计，无共享写/云端写/付费调用。新规则更新已独立本地提交`a855805`；本任务另行提交。真实账号1s门继续保留，不用隔离网络耗时替代。

- **2026-11-14 #55 当前diff验证 / IN_REVIEW（目标未关闭）：**独立128×96短签名缩略图、eager原生图片、一次thumbnail代理回退、授权已保存3D摘要并行显示、job/cleanup/hash匹配后复用rendition均已实现；详情5xx和图片签名刷新不再清掉已有3D。定向186单元/15隔离E2E、typecheck、lint退出0，五视口/键盘焦点/Reduced Motion证据见[evaluation/task55-photo-loading-2026-11-14/verification.md](./evaluation/task55-photo-loading-2026-11-14/verification.md)。真实账号<=1s仍未实测；全量签名扇出和默认Night首帧需继续。扩展回归4失败、额外server-only套件加载失败已原样保留并记录owner/下一动作，不计为通过。运行文件与既有WIP交织，本轮精确集成补丁及SHA重放验证归档，不混入旧任务源码。

## 2026-11-14 删除截图指定的review文案与控件（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。用户明确删除截图说明段落、Review DAY/NIGHT candidate链接、Open each available…提示与Save reviewed mockup按钮；其他UI、错误、生成逻辑保持原样。任务合同只移除这些可见内容，不修改后台QA、自动接受、计费或保存规则。主代理独占editor和定向测试/证据；独立只读包审查hydration（未复现，待用户+/-差异），无共享写/云端副作用。先扩展旧color-only红测到截图NIGHT/presence分支，再最小删除和验证。
- **#55 本地审查版本：**性能路径已单独提交，真实1s目标仍未关闭；本项与其分开提交。

- **2026-11-14 指定review内容删除 / IN_REVIEW：**截图DAY/NIGHT说明、candidate链接、打开提示和Save reviewed按钮已从渲染组件删除；原生成/更新、恢复、非相关错误及DAY未完成提醒保持。未删除后台QA/人工接受接口，不自动接受或扣费。红测复现NIGHT/presence分支残留后最小修复；30单元、33隔离浏览器、typecheck/lint均退出0。五视口截图证据见evaluation/review-copy-removal-2026-11-14/；无页面测试文字。PO真实页面目视确认未闭合。#55性能审查版本为9b5af0a，真实1s目标未关闭。

## 2026-11-14 #56 卡片生成按钮对齐（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。用户截图要求每张卡片Generate Mockup与上方Artwork按钮纵向对齐。合同：文字卡片按钮置于删除图标左侧，复用Artwork按钮尺寸/样式及右侧动作占位；保留文字、Sign type、删除、Fabrication和独立生成行为，其他UI不动。验收：同宽卡片按钮左右边界一致、窄屏不溢出、键盘焦点/禁用状态保留，五视口截图与定向检查。
- **并行预检：**主代理独占#55工作区/API加载优化、共享editor和台账；独立包只改text-lines组件/样式及#56独立测试/证据，无共享写、DB或付费副作用。两个先前核心包代理因额度终止未完成，主代理后续接回，不把未执行任务算并行完成。截图删除本地版本e56d622，#55首轮9b5af0a。

- **2026-11-14 #55 首屏签名范围续作 / IN_PROGRESS：**首轮9b5af0a只去掉图片代理/参数等待，全项目display+savedDAY/NIGHT签名仍拖住首屏。下一最小合同为请求声明selected display范围；授权workspace中匹配route sign/photo（无匹配则同前端取first）的原图/活动Cleanup/当前DAY-NIGHT才签display，全部photo仍签thumbnail。保留旧无范围调用兼容及按需资产代理。签名计数和无关照片慢签名不阻塞首屏的测试先失败再实现。

- **2026-11-14 #55 缩小首屏签名范围 / IN_REVIEW：**首屏明确只签当前照片的原图/活动Cleanup/当前DAY-NIGHT，所有缩略图仍独立直签。旧不传范围调用保留兼容。100照片定向测试观察100缩略图+3大图签名（不含Cleanup）而非100原图+3结果；未知选择提示仅回落授权workspace首图，不能扩大权限。25定向测试、9隔离浏览器、typecheck/lint退出0。证据evaluation/task55-selected-renditions-2026-11-14/；真实账号<=1s仍未测得通过，不标DONE。

## 2026-11-14 文字生成跨层高度合同修复（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。只读核对发现prompt/editor/已准备composition允许heightRatio>0，但server readJob mapper拒绝<0.01。先用真实字体路径准备薄长文字，经正式readJob mapper复现，再统一正高度；保留0/负值/非有限/大于1拒绝。该检查不在claimJob（claim只cast），不把readback缺陷说成已证明真实付费生成故障。原派发实现代理额度失败、无产物，主代理接回；#56独立代理只改text-lines，不与server写冲突。无云端写/模型调用。

- **2026-11-14 文字高度合同验证 / IN_REVIEW：**真实Inter路径准备100个W得到0<heightRatio<0.01，正式readJob mapper红测抛MOCKUP_JOB_INVALID；最小改为heightRatio<=0拒绝，保留负值/NaN/Infinity/>1拒绝，合法几何不被舍入放大。13服务端测试和相关client/prepare/input共44项退出0，typecheck/lint退出0。无claim逻辑变化、无真实模型调用；未据此宣称真实账号文字生成已通过。证据evaluation/thin-text-placement-2026-11-14/。

- **2026-11-14 #32 Artwork成功上传的公共失效事件 / IN_PROGRESS：**审核发现普通Artwork上传/Crop保存会改变当前3D有效性，但共同client成功路径未发ProjectArtifact事件，其他已打开页面可能仍显示旧摘要。最小合同：已校验assetVersionId成功后只发布项目ID失效提示；失败/无效响应不发，订阅方继续从授权服务重读，不携带租户数据或权限。原代理额度失败无产物，主代理接回client+独立测试；#56代理独占text-lines，状态审计只读，文件无冲突。

- **2026-11-14 #32 公共失效通知验证 / IN_REVIEW：**真实上传client在验证成功版本ID后发布一次已有ProjectArtifact失效事件，仅匹配project订阅方重读；失败/无效2xx不发，后续workspace读失败不抹掉已提交提示。4项红测复现后17相关单元/27文字生成隔离E2E、typecheck/lint退出0。证据evaluation/task32-upload-events-2026-11-14/。这只证明公共通知合同，不冒充真实Project Details/Survey跨页计数及刷新验收；#32仍待真实状态闭环。

- **2026-11-14 #56 对齐验证 / IN_REVIEW：**文字卡片Generate移到删除前方，保留与Artwork裁切图标等宽的非交互空位，按钮样式/高度与Artwork一致；其他编辑与生成行为不变。五视口隔离浏览器5/5观察左右边界差0px、34px等高、无横向溢出/console error；Tab按Generate→Delete且空文字禁用。已有文字E2E6/6、相关单元35/35、typecheck/lint/format/diff检查均退出0。证据evaluation/task56-generate-alignment-2026-11-14/verification.md。已对照用户截图、仓库UI条目和当前diff；Product Owner真实页面目视接受尚待确认，不标DONE。主代理只暂存本项干净基线组件/样式、新E2E及证据；历史截图覆盖与其他任务未提交内容保持原样。

## 2026-11-14 新增文字2D预览未同步（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。用户报告新增文字未在照片上同步显示。合同：非空新文字与已修改文字立即显示2D预览，可编辑/移除且放大一致；保留已有3D底图，未修改的已生成文字不得重复覆盖2D。真实字体渲染沿现有Canvas路径，不新增付费生成或写入；不改变单卡生成/QA/存储合同。
- **并行预检：**主代理独占editor、cleanup-session/comparison与单元及台账；独立代理只新增隔离E2E与证据，无共享写。另包独占cleanup-image-loading旧fixture回归，互不交叉。已保留本任务前运行时SHA快照。先记录saved3D场景红测，再最小修复与五视口验证；真实浏览器本轮重试仍不可用，不绕过会话。

- **2026-11-14 文字2D预览 / IN_REVIEW：**同一照片保留已有3D底图，新增或修改的文字显示2D，恢复原值后不重复叠字。五视口及放大、删除、刷新、切图共7浏览器测试通过，71单元及类型、局部lint通过。见evaluation/text-draft-overlay-2026-11-14/verification.md。真实Sign3反馈另立生成故障记录。

## 2026-11-14 Sign3 文字卡片生成失败及旧3D回退（追加）

- **Owner / IN_PROGRESS：**用户在Sign3点文字卡Generate后报MOCKUP_SIGN_REGION_PROMPT_INVALID，原Artwork 3D回退2D。验收是合法文字组合进入实际局部渲染路径，保存的旧Artwork结果持续到新结果成功发布，失败可保留/恢复旧版。现有照片、Artwork与历史生成版本权限及校验保留。
- **并行预检：**主代理独占prompt/worker与测试；独立只读包核对组合提示词，另一包核对已归档恢复与发布合同。共享数据库无并行写入。本轮先复现生产昼夜分支的错误，再最小修正。

- **2026-11-14 Sign3 生成修正 / IN_REVIEW：**生产型DAY分类fixture复现局部prompt拒绝，修正组合模板与各元素裁区坐标，五类昼夜分支验证通过。已有当前图的文字素材走保留当前结果的APPEND，空槽继续使用原APPEND及空槽CAS。99项Web单元、5隔离E2E、13数据库静态合同、db:validate、类型和局部lint通过。唯一linked目标匹配，dry-run退出0但列出71项（含旧历史），不满足只推已审查迁移的门，未推送。已归档结果可由原浏览器执行Restore removed mockup，真实Sign3仍待验证。证据evaluation/sign3-text-generation-2026-11-14/。

## 2026-11-14 单卡生成累加保存（追加）

- **Owner / IN_PROGRESS：**用户明确逐卡生成叠加到同照片已有3D结果。合同：连续生成Artwork A、文字B、Artwork C均保留先前已保存效果，重新生成同一卡只替换该卡。DAY/NIGHT分别绑定已保存的同照片、同Cleanup源及当前任务，保护区像素保持。失败/冲突不切换当前结果。
- **并行预检：**两个独立只读包已核对后端任务与区域合成、前端卡片标识与冻结位置。主代理独占合成函数和定向测试。服务端仍须完成旧图来源绑定、启动/完成校验与可持久化逐卡区域，再接入单卡按钮。云端dry-run列出旧历史，禁止重放。

- **2026-11-15 叠加前本地基线 / OBSERVED：**应用户要求，先保存可独立构建的正常文字和Artwork生成源码，分支 `codex/mockup-generation-baseline-2026-11-14`、提交 `c8b751a`。独立生产build、types、114单元、38隔离浏览器及13静态DB合同通过。真实Sign3未执行。当前已将尚未完整的叠加入口差异存为可重放补丁 `/private/tmp/signflow-card-accumulation-wip/runtime.patch`，工作区的五个入口源码恢复至此基线。像素合成函数与测试留在工作区。远端历史漂移门尚未解除。

## 2026-11-15 单卡累加本地集成验证（追加）

- **Owner / 状态：**Codex / IN_REVIEW（本地实现）；Product Owner负责真实输出验收，仓库/数据库负责人负责云端迁移历史核对。预修改基线`c8b751a`保持在`codex/mockup-generation-baseline-2026-11-14`，新实现在独立`codex/mockup-card-accumulation`分支，未push。
- **OBSERVED：**9文件223单元、37隔离浏览器、优化build、类型、18文件局部lint/format、27数据库静态合同、db:validate均退出0。浏览器新红测复现最后生成Artwork后新会话丢失旧文字位置，最小修复后定向3项及全套37项通过。像素序列验证Artwork A→文字B→移动A在DAY/NIGHT保留非目标像素、恢复旧A区域，并保存B元数据；模型与身份/Storage/queue为fixture，不作为真实生成或DB安全证明。
- **OUR DESIGN：**逐卡命令绑定当前job/Cleanup源，独立RPC在start/claim/complete/review重检；worker验证同模式旧图/hash/尺寸后保存逐卡底片与合成结果，失败不换当前图。追加Artwork/文字SVG保留当前3D，刷新读取累计文字字段、位置及派生素材ID；累计版本恢复验证并恢复全部Artwork集合。主工作区现有运行时暂不接入未部署的新RPC。
- **未闭合 / 下一动作：**云端dry-run的71项旧历史门尚未解除，不push/不修伪迁移历史；105/106、真实Sign3、实际PostgreSQL租户/并发/恢复及有限真实模型输出待验证。重叠区域保守拒绝、无底片的旧卡更新及Crop版本沿用原替换路径仍为限制。详见`evaluation/card-accumulation-2026-11-15/verification.md`。不标DONE，不宣称全部任务完成。独立代理额度终止后由主代理汇合验证，未把未运行工作记作通过。

- **2026-11-15 本地审查提交 / OBSERVED：**单卡累加源码与验证证据已独立提交`7f0ba04`（`codex/mockup-card-accumulation`），父提交为用户要求的预修改基线`c8b751a`；基线分支指针保持不变。未push，主工作区运行时未接入新RPC，云端迁移与真实Sign3验收仍未完成。

## 2026-11-15 #55 后续工作区刷新签名范围（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。OBSERVED：首屏已传selectedDisplay，但review/restore、上传成功/失败重读等六个后续入口退回全项目大图签名。合同：所有编辑器workspace读取在请求发出时只签当前显示Sign/photo大图与全部缩略图；上传归属/CAS仍冻结到发起操作的照片。延迟上传期间A→B后刷新必须签B，不把A的素材关联到B。不改可见UI、安全检查、Storage变体尺寸或业务写合同。
- **并行预检：**只读性能包已确认SDK批量签名不支持transform，不能直接替换128×96；其后续E2E实现包因额度终止且未写文件，主代理接回测试和editor。独立云端只读包连接器permission拒绝、brewCLI不兼容配置后额度终止；主代理改用仓库固定CLI只读核验。不并行写editor/台账、无模型调用/云端写入。先红测延迟上传切图的刷新请求头，再最小实现、回归、提交。

- **2026-11-15 #55 后续刷新/过期地址竞态 / IN_REVIEW：**六个workspace刷新入口使用发起请求时当前显示的Sign/photo范围；延迟上传A→B的红测复现缺失头，修复后素材仍归A、刷新签B。另受控红测观察元数据抵达后失败URL由1次重试成3次，修复为在job/Cleanup/hash匹配后保留已加载的授权fallback。70单元、39隔离浏览器、主localhost3000的11项fixture、两工作区类型、局部lint/format、优化build、diff/replay均退出0。源码窄补丁已接入主工作区，未启用未部署card RPC。证据`evaluation/task55-refresh-scope-2026-11-15/`；此前扩展回归中已复现的expired-image失败由受控时序覆盖，不靠重复运行冒充修复。
- **OBSERVED / 真实性能：**浏览器连接器不可用，但原生CUA Chrome可访问现有登录页面。3次硬刷新工作区请求分别4.00/3.32/2.33s，签名1.03–1.07s、身份/成员0.80–1.19s；请求发起均已超过1s，#55目标明确未达。每次另有第二个workspace GET及多次取消的Cleanup GET，下一动作定位重复提交/回调触发源，再实测。Next开发服务器、无节流、未勾Disable cache，不能冒充完整冷图解码或生产build样本。没有保存Cookie、HAR、签名URL或含PII截图，也没有模型/业务写操作。

## 2026-11-15 云端只读后检与真实Sign3（追加）

- **OBSERVED：**仓库固定CLI通过`db query --linked --file`执行两份只读SELECT，均退出0。linked项目ref核对正确。生产库迁移历史表实际不存在；KEEP_CURRENT_APPEND、card start RPC、累计文字readback均不存在，既有Composition字段readback存在。前一合并查询在不存在的历史表报42P01，后改用to_regclass布尔核验，未补造任何历史。
- **OBSERVED：**用户给出的Reference ID对应job48，FAILED / MOCKUP_SIGN_REGION_PROMPT_INVALID，含文字组合、DAY/NIGHT均未保存、非累计卡任务。原生CUA正常使用现有Chrome登录态打开Sign3（sign31/photo17），可见Anton文字草稿和2D预览，项目摘要无当前3D。未点Generate/Upload/Cleanup/Restore，不保存会话、PII截图或签名URL。证据`evaluation/cloud-readback-2026-11-15/`。
- **状态 / Owner / 解除条件：**Sign3和累计生成仍IN_REVIEW/待真实验收；数据库负责人需提供真实历史部署记录并决定符合禁伪造历史约束的对账方案。已通过异步问题请求部署来源；取得方案后才做完整待推送列表的dry-run及授权前滚。当前不push、不repair迁移历史、不以任意SQL替代。上述只读证据使旧“连接器/CLI不可用”阻断收敛为真实历史表缺失，不冒充迁移完成。

## 2026-11-15 #55 Cleanup读取重复取消与重复workspace（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。真实Chrome三次刷新均看到两次完成workspace读取和多次Cleanup GET取消。合同：非业务重绘不取消同照片正在进行的状态读取；同Cleanup版本从签名URL变成代理URL不误发“提交”通知；真正版本变化、APPLY/RESTORE及切图的更新通知继续有效。只改Cleanup回调/版本判断、editor传入版本和定向回归，不改UI、权限、模型或数据库。
- **并行预检：**独立代理额度仍不可用，主代理独占Cleanup session、editor、E2E/台账；没有共享云端副作用。先受控延迟Cleanup读取+单位切换红测，再检查同版本/新版本通知，最小实现后对真实刷新重测。前轮修复已提交`7d3961b`，云端诊断已提交`03861ab`，预修改基线`c8b751a`保持。

- **2026-11-15 #55 Cleanup重读修复 / IN_REVIEW：**acceptRead不再依赖父组件易变回调，通知比较Cleanup版本ID；正常更新/恢复与真新版本仍沿原合同。最终回归在旧提交上复现7次初始化读取（允许最多2次开发模式初始挂载），本轮15隔离浏览器、2主runtime定向、85单元、两工作区类型/局部lint、format/build/diff与精确补丁重放退出0。源码已接入localhost3000，无UI/云端/模型副作用。证据`evaluation/task55-cleanup-read-2026-11-15/`。
- **真实性能 / 未完成：**原生Chrome三次复测都只有1个workspace GET，Cleanup只剩首次开发挂载1取消+1完成，已无持续重启；workspace仍3.22/2.75/4.42s，不能标1s通过或宣称绝对延迟已改善。继续测auth/member、workspace、签名链路；单卡云端迁移门另存，不混为同一完成条件。
- **扩展回归保留 / Owner Codex：**扩展30项24通过6失败；同六项在前一提交源码全部复现（有finally恢复当前源），不算本轮新增，但仍是整体验收未闭合项。包括旧thumbnail优先级断言、composition像素路由、替换上传预检、Adjust night偏好、全局Generate定位歧义、对比条边缘拖动；未删除/skip/放宽旧测。各项下一动作及日志见上述verification.md，整体任务目标继续active。

## 2026-11-15 六项历史回归逐项收尾（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。上一轮及当前a6de9d1均复现cleanup-image-loading的六个失败；本轮逐项保留原用户动作、确定fixture/断言与真实缺陷边界，按#55、#44、#42、#31/#24、#23归属分别提交，不能一并写DONE。
- **合同 / 并行预检：**先对照Task23/31/35/44与#55后续合同。共享同一E2E文件的改动按依赖串行，云端/付费调用禁止；独立代理状态仍为usage-limit errored，主代理接回，不把未执行包算并行完成。先修#55旧thumbnail priority断言，并保留Before/After下载解码gate、跨Sign预热和A→B→A检查；其他包先只读定位，运行时UI只在复现且属于既有明确验收动作时修复。

- **2026-11-15 #55 decode合同核对 / IN_REVIEW：**当前源码红测仅因两项旧断言期待offscreen thumbnail低优先级而失败；按用户“所有缩略图＋当前大图”的范围改为auto。原Before/After下载与解码gate、跨Sign预热、待下载时选择、A→B→A检查全部保留，完整定向旅程1项通过（exit0），局部lint/format/diff通过。主工作区已存在相同auto断言，不覆盖其其它未提交测试。证据`evaluation/task55-decode-contract-2026-11-15/`。这不代表真实1s指标达成，也不关闭其余五项回归。

- **2026-11-15 #31/#24 调整已保存DAY/NIGHT对 / IN_PROGRESS：**任务31明确要求调整已有成对结果时保留两模式；任务24/44的显式nightView=false只约束普通新生成。当前红测观察Done误发false。最小修复区分ADJUST意图和普通GENERATE；保留Done无变化不提交、变化仅一次请求、坐标/两预览/清本地后恢复验收。#55解码断言独立本地提交`137c34d`，未push。
- **2026-11-15 云端部署来源 / OBSERVED：**负责人在本会话确认“之前通过SQL Editor手动执行”。这解释缺少CLI历史，但不证明71项脚本均已部署；原只读catalog中KEEP_CURRENT_APPEND、逐卡RPC与累计readback缺失事实不变。继续实际结构对账，不重跑旧脚本、不伪造历史、不执行repair或云端写入。

- **2026-11-15 #31/#24 调整模式修复 / IN_REVIEW：**Done传ADJUST意图，已有Night时保留成对输出；普通Generate仍遵守显式false。原完整调整旅程＋新增普通生成false/409保留原图共2浏览器通过，25单元、两工作区typecheck、定向lint/format/diff退出0。三处运行时窄改已接入主工作区，证据`evaluation/task31-adjust-pair-2026-11-15/`；全部是隔离fixture，不冒充真实Sign3或云端验收。缺失RPC/历史门和剩余回归继续保留。

- **2026-11-15 #44 Composition旧回归 / IN_REVIEW：**探针观察Artwork display请求漏接、naturalWidth=0；补齐fixture query路由和解码等待，保留黑Artwork/红Before像素、拖动/缩放验收。八向resize使用exact定位；按既有#44合同验证照片草稿独立，A→B→其他Sign→B→A/reload恢复A偏好和坐标，未将A字段泄露到空照片。完整原旅程1项通过，定向lint/format/diff退出0；运行时无改动。证据`evaluation/task44-composition-regression-2026-11-15/`。#31独立提交`6517927`，未push。

- **2026-11-15 手工建库只读函数对账 / IN_REVIEW：**负责人确认SQL Editor来源后，固定CLI只读pg_catalog查询exit0；164个api/private函数只导出名称/签名/设置/hash，不取租户数据或函数文本。18个Mockup相关body与仓库原始body逐字节MD5匹配：上传90、read92、restore101、review103、start/claim104；不是“所有旧脚本未部署”。105/106缺失仍成立。证据`evaluation/cloud-manual-origin-2026-11-15/`及可复跑比较脚本；不把函数匹配冒充表/RLS/grant/整份迁移证明，不执行history repair或旧脚本重放。下一门仍为真实基线全结构/安全对账和负责人核准历史处理方式。#44本地回归提交`7f0535f`。

- **2026-11-15 #42 上传旧回归 / IN_REVIEW：**旧fixture未配置生成状态预检GET，落到不可达隔离后端返回500，导致不发上传。移入主工作区已有的较强同名测试和fail-closed API helper：预检未完成时0 POST/输入禁用，释放后唯一上传；核对项目/Sign/照片73归属、幂等key、replace和expected-current字段，意外写直接失败。完整定向1项、lint/format/diff退出0，无运行时改动；证据`evaluation/task42-upload-preflight-2026-11-15/`。云端函数只读对账提交`479988d`，不代表迁移完成。

- **2026-11-15 #24/#31 全局生成旧旅程 / IN_REVIEW：**精确定位全局Generate和Face输入；按已存在Done即提交一次和photo-scoped Artwork合同更新旧测试，保留完整pending/源身份/材质颜色/坐标/幂等新key/两模式/A→B→A/reload验收。切到另一Sign无素材照片时点击原Generate显示既有错误且0新POST，不再期待非法复用旧照片Artwork。完整旅程1项、lint/format/diff通过，无运行时变化；证据`evaluation/task24-global-generation-regression-2026-11-15/`。#42上传独立提交`c5da91c`。

- **2026-11-15 #23/#27 对比滑杆真实遮挡 / IN_PROGRESS：**探针排除旧坐标（old/current photo bbox一致）；第一拖命中range，停50%后第二拖命中z13的中央放大按钮，原滑杆不动。最小修复在同一照片range有焦点时隐藏放大提示/停用其pointer命中，不改布局/颜色/尺寸；原图其他位置、键盘焦点与modal关闭返回维持Task27合同。先验证原连续0→50→100→0红测，再五视口Task23/27与零写/console/键盘/Reduced Motion，全部无模型/云端副作用。#24全局旅程本地提交`e0a3154`。

- **2026-11-15 #23/#27 滑杆遮挡修复 / IN_REVIEW：**7行CSS只在照片range有焦点时隐藏中央hover放大提示，原0→50→100→0旅程通过。Task23/27五视口连续拖动、图像/键盘放大、Escape/Close/焦点返回、Reduced Motion、零console/page error和零写均通过；同2旅程主localhost3000也通过。80单元、优化build、局部lint/format/diff退出0；10张fixture证据与日志在`evaluation/task23-zoom-hit-area-2026-11-15/`。补齐nightView fixture和等ResizeObserver的原>24px黑边断言，未改阈值/布局/颜色/尺寸。用户真实图/PO视觉验收、云端及#55 1s仍未关闭。

## 2026-11-15 六项历史回归集成后检（追加）

- **Owner / 状态：**Codex / IN_REVIEW。原六红旅程全部在当前源码通过；两个真实缺陷为Adjust丢Night和放大按钮遮挡50%滑杆，其余按既有照片独立合同修复fixture/断言。逐项本地提交为`137c34d`、`6517927`、`7f0535f`、`479988d`（云端只读对账）、`c5da91c`、`e0a3154`、`9a78ea0`；主localhost3000已接入窄运行时修改，无push。原修改前基线分支仍精确指向`c8b751a`。
- **OBSERVED / 当前diff实测：**18图片/生成/五视口浏览器＋13个#55加载回归全部退出0；主runtime3个生成旅程及先前2个五视口也退出0。80单元、两工作区类型、优化build、27静态DB合同、migration validate和逐项lint/format/diff退出0。证据`evaluation/six-regressions-postcheck-2026-11-15/`；五视口图与原probe红测在相邻task23证据。只用了隔离fixture，不把静态SQL合同冒充Postgres集成。
- **未关闭：**真实Sign3/逐卡累计、云端基线历史与105/106发布门、租户/并发/恢复实测、legacy/重叠/Crop限制、PO视觉验收和#55真实1s目标。保留Owner与下一动作在各任务原记录，整体目标继续active，不把31个fixture通过写为全部任务DONE。原主工作区历史WIP、生成配置及旧证据改动未覆盖/丢弃。

## 2026-11-15 旧版单 Artwork 逐卡更新回归（追加）

- **Owner / 状态**：Codex / IN_REVIEW。并行预检将 #55 首屏预加载给独立代理，主代理负责 worker、worker 测试及台账。OBSERVED：无底片的单 Artwork 旧 job 以前直接拒绝更新。当前可从可信 DAY Cleanup 和对应 NIGHT 固定曝光底图恢复底片，前提是两个模式的 RGB 差异各自全部落在旧 Artwork 的冻结范围及允许边缘内。同素材版本移动后保留区域外像素，并为后续更新存下底片。范围外改动的反例在模型请求前失败。
- **验证**：原 guard 红测复现，现行 worker/合成/server/HTTP 共 119 测试通过，6 静态 SQL 合同通过。证据在 `evaluation/card-legacy-underlay-2026-11-15/`。旧图有全局调光、多个未跟踪招牌或无 Cleanup 的路径仍未覆盖。真实 Sign3 及 105/106 发布门仍待验收。OBSERVED：生产只读聚合确认 Project 11 在近 48 小时有 3 个 Google Nano Banana 2.1 HTTP 429，任务记录未保留具体配额分类。

## 2026-11-15 #55 首屏授权预读（追加）

- **Owner / 状态**：Codex / IN_REVIEW。由独立代理实现并验证服务端首屏预读，主代理审查并将窄补丁接入 localhost 3000。复用已验证身份及请求内 Supabase 客户端，保持成员、工作区和照片版次验证。首份 HTML 可出已授权大图及全部缩略图，预读失败沿用原客户端读取。实机 fixture 红测发现旧 ref 在首屏触发 React 更新深度错误，稳定回调后通过。旧版 Artwork recovery 独立提交 `5b4745d`。
- **验证 / 下一步**：58 单元、13 隔离浏览器、3 主工作区浏览器、类型、构建及定向 lint/format 通过。授权 loopback 首屏三图解码、0 重复 workspace GET、键盘放大、0 浏览器错误。真实环境签名仍在关键路径，loopback 所见多次 display 请求和真实 1s 验收待查。证据 `evaluation/task55-ssr-initial-read-2026-11-15/`，无云端写入。

## 2026-11-15 SignFlow 图像限额备用链（追加）

- **Owner / 状态：**Codex / IN_REVIEW。负责人纠正项目范围后，确认实际 GoMotion 源码未改；此前其临时 TTS 实验不接入 SignFlow。当前只实现 SignFlow 图像备用链，保留现有主模型，注册 Flash Image、Flash Lite Image、Pro Image 三个 pending 候选。并行预检由主代理独占 provider/worker/SQL/测试/台账，独立代理只读审查，无共享云端或付费调用。
- **OBSERVED / 当前 diff：**明确 HTTP429 才顺序切换；每模型每阶段最多一次，同 job 后续 DAY/NIGHT 跳过已限额模型，下一 job 仍从主模型开始。三个备用最多、只取已评测且预算内 registry；所有请求共享原阶段 deadline。DAY scene/sign 共用已知费用估计，NIGHT 独立，未知前序费用不自动追加备用收费。完整失败进人工检查且不移动旧图指针；实际模型、usage、费用估计、耗时按 mode/stage 记录。UI 只修正 MANUAL_REVIEW 吞掉原限额提示的判断，无新增文本/链接/布局。
- **验证：**红→绿覆盖切换、费用、worker 结果及提示；隔离187定向、主工作区123相关测试、两工作区类型、局部 lint/format、4静态SQL合同、migration validate及优化build退出0。独立复核通过。主工作区窄补丁已接入，不覆盖历史WIP；证据`evaluation/image-model-fallback-2026-11-15/`，合同`image-model-fallback-contract-2026-11-15.md`。上一项#55首屏授权预读本地提交`d7f9ef5`，不代表真实1s达标。
- **未关闭 / 下一步：**当前用户免费项目已观察到图像模型 RPM/TPM/RPD 全0；候选尚未实际评测/核准费率，不伪造APPROVED。107本地前滚仍受真实历史/105/106发布门约束，未push。Owner为额度管理员/数据库负责人及Codex；先取得可用图像额度、完成冻结图评测和真实基线对账，再做精确dry-run/授权前滚与真实Sign3累计验收。全量web仍有3文件失败（1478通过，2测试失败及1收集失败），广DB58/60（缺owner postcheck文件）；未删/skip/放宽，具体路径与下一动作在本轮证据。整体目标继续active。

- **2026-11-15 本地版本：**图像额度备用链已独立提交`858726d`（`codex/mockup-card-accumulation`），未push。当前SignFlow主工作区已接入经123相关测试/类型/lint验证的窄补丁，历史未提交改动未混入该版本；云端备用候选仍未启用。

## 2026-11-16 全量检查 server-only 收集失败（追加）

- **Owner / 状态：**Codex / IN_REVIEW。上一轮备用链提交`858726d`为实际进展，本轮重新读取当前源/进程/台账后继续。独立代理补齐 Cleanup capability 单测缺失的 server-only 测试环境 mock；生产保护与全部能力/凭据断言未改。并行资源中途usage limit后由主代理接回，恢复后代理完成只读复核，不将中断写成已完成。
- **验证 / 范围：**主代理当前定向3文件21/21退出0；代理单文件3/3及lint/format/diff退出0。主目录同一窄测试补丁已接入，证据`evaluation/suite-server-boundary-2026-11-16.md`。只关闭测试收集缺口，不冒充模型、云端或#55真实1s验收；其余全量失败单独处理。

## 2026-11-16 #44 owner postcheck 原件归档（追加）

- **Owner / 状态：**Codex / IN_REVIEW。独立代理按既有Task44合同/rollout找到主目录未跟踪的owner只读SQL原件，按字节补入隔离基线，SHA256 `8888131c74417291b6da222150bf93546d0db6846bd119029bfd15746697a68d`。不是新编SQL、迁移或云端执行；不冒称已有Git历史。
- **验证：**2个缺文件红测恢复为2/2（exit0），schema92旧函数拒绝断言保留。证据`evaluation/task44-postcheck-artifact-2026-11-16.md`。本项只补验收输入，不关闭真实累计回读/云端迁移门；Cleanup收集修复已独立提交`208a19a`。

## 2026-11-16 全量冻结样本缺失原件恢复（追加）

- **Owner / 状态：**Codex / IN_REVIEW。按既有WBS1.5缺陷来源记录核对主目录20行Austin关系补充原件，原样恢复隔离基线遗漏文件；SHA256 `ba0fff39d52c43b5a7557c181e289bdaf5ba5707ed7b072f42a233cde6aeeda2`，未改冻结样本/标签、未补造6行缺失关系字段。仅公开permit关系ID/类型，无PII/secret，无已有Git历史声明。
- **验证 / 边界：**来源分类回归缺文件1红/3绿→4/4（exit0），无连接器/业务逻辑修改、无新阶段或云端请求。原始JSON独立Prettier已有格式警告，为保持证据字节未改写；说明见`evaluation/frozen-source-artifact-2026-11-16.md`。Task44原SQL归档独立提交`f5540ad`；本项恢复可重放输入，不改变原阶段验收结论。

## 2026-11-16 #41 静态合同与真实布局核对（追加）

- **Owner / 状态：**Codex / IN_REVIEW。按原Task41合同和已接受样式核对：主目录与修改前完整基线c8b751a均为移动gap1px，原静态测试错误要求gap0。只将该数值断言改为原有space-between/padding0合同，未改CSS/组件或可见UI。原合同按字节归档，历史状态不覆盖本唯一台账；公开许可冻结样本原件已另提交`de9dad4`。
- **验证 / 强化：**静态红1/3→绿3/3；31组件测试及Task41五视口真实fixture旅程exit0。保留8标签顺序/完整边界/无横溢，新增同一行、逐按钮Tab与可见焦点、40次Enter零写、ReducedMotion<=既有0.01ms、零console/pageerror。初次Chrome沙箱拒绝与过严0s新断言失败均保留；按既有合同数值比对而非修改UI。新五图/日志见`evaluation/task41-contract-2026-11-16/`，旧证据未覆盖。无云端或付费；不把本项当作#55速度或真实Sign3验收。

## 2026-11-16 #55 身份后只读查询并行（追加）

- **Owner / 状态：**Codex / IN_PROGRESS。已验证actor后并行active membership与现有用户态workspace RPC，仍等全部检查成功才签URL/返回；membership拒绝或actor不符保持403且优先于RPC错误，无actor零下游、非法project不RPC，command串行写路径不动。外层active organization检查未删除。合同`task55-concurrent-read-contract-2026-11-16.md`，独立只读审查已完成。
- **OBSERVED / 验证：**受控红测2失败/2通过→当前3文件25项通过，primary相同25项；13图片加载浏览器旅程、两工作区类型、限定lint/format、优化build退出0。修复上轮3处Web/2处DB缺口后，当前Web完整164文件1487通过/2云端跳过，Mockup DB静态60/60。各独立修复已提交`208a19a`、`f5540ad`、`de9dad4`、`c1d7d84`。证据`evaluation/task55-concurrent-read-2026-11-16/`，未对云端/模型执行写或付费。
- **未达 / 下一动作：**这是去掉一个串行RTT，不是1s达标。真实Chrome操作被活动状态变化打断且连接器不可用，未导出session/headers/PII截图，无法形成新实图计时；Storage签名与下载/解码仍需实测，Owner Codex。两项Server-Timing已重叠，不可相加当总耗时。根`pnpm test`先因复制基线依赖状态触发自动安装而非TTY中止；查本机11.19实现后以warn禁止自动安装重跑，Node281/283，两处旧migration组成合同不一致；完整workspace命令不算绿，不修改已部署migration。数据库负责人/Codex后续核对历史与前滚验证，具体失败名/命令在证据。

## 2026-11-16 逐卡累计接入实际本地页面（追加）

- **Owner / 状态：**Codex / IN_REVIEW。主工作区 localhost:3000 卡片按钮已从旧全局调用接入逐卡累计调用链。旧 3D 用作同张照片的底图，成功才更新；文字和普通 Artwork 追加保留已有结果，替换及 Adjust 沿用原路径。上轮 #55 并行授权读取本地提交 `5f0de10`；真实 1s 未验收。
- **OBSERVED / 验证：**旧按钮请求缺 `cardUpdate` 红测；主目录 207 定向、1,487 全量 Web 通过（2 项云端跳过）、42 个逐卡/文字/草稿浏览器 fixture、2 个替换/调整 fixture，以及类型、格式、lint 通过。核对 16 文件前后哈希并验证补丁可正向重放及逆向检查；独立审查未发现合并引入的授权或旧图保留问题。缺逐卡接口的浏览器场景保留旧图和文字草稿，服务端单测确认不回退全局生成。合同及证据见 `primary-card-integration-contract-2026-11-16.md`、`evaluation/primary-card-integration-2026-11-16/`。
- **未关闭 / 下一步：**数据库负责人 / Codex 先核对真实历史并取得只含 105/106 等已审查前滚项的 dry run；额度负责人落实可用图像额度和候选评测；随后用真实 Sign3 验证 DAY/NIGHT 叠加及失败时保留旧图。不把 fixture 当作云端或真实 Sign3 验收；本轮未对云端写入、未调用付费模型。

- **2026-11-16 本地版本：**逐卡累计集成回归与可回退补丁已独立提交 `37f5971`（`codex/mockup-card-accumulation`），未 push。

## 2026-11-16 Sign 3 底部生成 429 排查（追加）

- **Owner / 状态**：图像额度负责人 / Codex，BLOCKED。并行由主代理执行限定任务的云端只读核对，独立代理核查底部全量生成路径和 fallback 条件。
- **OBSERVED**：按参考号查到 job 53，Google Nano Banana 2.1 返回 429，状态 MANUAL_REVIEW，DAY/NIGHT 均未生成。任务快照中可用备用模型 0 个，生产注册表只有主模型，备用快照函数不存在。两次 `pnpm exec supabase db query --linked --file` 的限定 SELECT 均 exit 0。主工作区 provider/fallback 两文件 34 项测试 exit 0。
- **OBSERVED**：同一照片 10 次历史尝试没有 SUCCEEDED 或匹配归档事件；job 47 有两张待审候选，未发布为当前 3D。11 月 15 日只读页面记录也未显示当前 3D。job 53 未生成或覆盖该照片的当前图。
- **解除条件 / 下一动作**：在 Google AI Studio 核对该项目实际图像额度。Google 定价页显示 Nano Banana 2.1 的生成 API 免费层不可用；任务只保存 HTTP 状态，无法判定本次具体触发的额度维度。额度负责人提供可用图像额度后，用主模型验收一次真实 Sign 3；备用模型仍需固定集评测和 107 的前滚发布条件，才能自动接管。未触发重试、云端写入或计费变更。

- **本地版本**：排查结论已提交 `10ba71f`。

## 2026-11-16 Google 赠金余额和适用范围核对（追加）

- **Owner / 状态**：Codex / DONE（本项只读调查）。在 SignFlow 已确认 key 所属项目的 AI Studio Billing 中实际读取 GCP 赠金面板。OBSERVED：Free Trial 剩余 HK$2,353.66 / 原额 HK$2,353.66，2027-02-12 到期，面板显示“不适用于 Gemini API”，该服务符合条件的赠金数为 0。赠金未消耗，未导出账号、结算ID、密钥或页面截图。
- **官方范围 / 验收**：官方 Gemini billing 的 cloud-credits 段和 Google Cloud free-cloud-features 页面与面板一致。Cloud Run / Compute Engine、Cloud Storage、合资格数据库及数据分析服务等 Google Cloud 消费可以按试用适用范围抵扣，当前 Gemini API 需其适用的付费额度。Vertex AI / Gemini platform 自 2026-11-16 起对注册试用或升级付费账户亦有排除规定；本轮未核对账户完整创建及升级日期，保留适用性待核，不承诺 Vertex 图像生成可抵扣。来源 https://aistudio.google.com/docs/billing#cloud-credits 和 https://docs.cloud.google.com/free/docs/free-cloud-features#free-trial 。
- **下一动作 / 关联阻断**：额度负责人选择 Gemini API 可用付费额度或核对其他 Google Cloud 用途；Sign 3 生成和备用发布仍按原条目保留。只读调查已完成，不改计费、服务、模型注册或产品代码。

- **本地版本**：赠金核对记录已提交 `d768f65`。

## 2026-11-16 Sign 3 额度恢复后的真实生成验收（追加）

- **Owner / 状态**：Codex / IN_PROGRESS。负责人确认“有额度了请继续”，恢复正常页面的真实生成验收。核心输入是项目 11 / Sign 3 当前照片、既有 Artwork 与文字草稿及已开启的夜景，输出为可显示、可保存和刷新读回的 DAY/NIGHT。沿已授权页面命令重试一次；只有实际结果指明可修复代码缺陷时再修改并定向验证。
- **并行预检**：主代理独占浏览器、真实模型调用和台账；独立代理只读核对 UI/worker 的成功、待审核、错误验收点，不操作云端或模型。预算仍沿现有模型注册和调用限制；逐卡接口发布的历史阻断独立保留。当前实际页面已确认是 SignFlow 的 Sign 3，旧 429 提示仍在。

- **真实失败 / 合同修订**：额度恢复后 job 54 已收到 Google 图片，22 秒后被 MOCKUP_OUTPUT_ASPECT_INVALID 拒收，未保存 DAY/NIGHT。Reference ID 为 07dc81e4-7c64-41d3-a359-f19a6d18663f。只读确认原照片 609×1000，现有 provider 对非预设比例省略 imageConfig，worker 严格拒绝比例差异。优先方案为按支持画布补边所有同源几何参考，生成后均匀缩放并移除同一补边，返回原尺寸；保持原 worker 的建筑/尺寸验证。独立代理只写新的 provider 回归文件，主代理独占实现和真实重试。验收覆盖竖图、局部比例、参考对齐、已支持比例、拒绝明显错误输出及输入预算。

- **2026-11-16 比例修复结果 / IN_REVIEW**：独立审查补充确认标准 9:16 输出768×1376会超过旧0.7%例外。最终实现对官方 native 尺寸统一等比恢复；非预设比例仅在单图场景补边并去边，旧多参考 prompt 和坐标行为保留。新增7回归在旧实现6红/1绿，新实现7绿，主目录107定向、1494全量Web通过（2云端skip），类型/lint/format/diff通过。首轮全量因新测试大Buffer深比较超时，改用同样逐字节的 Buffer.equals 后通过，未放宽时限。
- **OBSERVED / 真实输出**：已授权的修复后一次生成job55（61e81a21-8fbd-4b8b-8dae-5e4f792279cc）约96秒生成DAY与NIGHT，均609×1000并记录usage。浏览器分别放大查看，刷新后两模式可读回。状态MANUAL_REVIEW / MOCKUP_SIGN_COLOR_REVIEW_REQUIRED，is_current=false；图像是已持久化待审结果，正式保存验收未关闭。日景仍有暖色环境灯，颜色/日景最终验收Owner为负责人/Codex。证据 `evaluation/sign3-aspect-2026-11-16.md`。本轮未变更UI或绕过质量校验。

- **本地版本**：比例适配修复已独立提交 `7e8c62f`，主工作区运行代码已同步。

## 2026-11-16 #60 Sign 3 上游 Mockup needs review（追加）

- Owner 为 Codex，状态 IN_PROGRESS。验收条件为 Sign 3 有可用的正式日夜版时，上游显示可用并引用已保存结果。只有候选时保持质量门，并说明具体未通过的条件。
- 下一动作是核对 Sign 3 当前版本指针、候选的质量原因与上游聚合优先级。并行预检确认颜色输入修复与上游状态审查不共享实现文件，真实生成与台账由主代理串行。两路独立代理运行受限，主代理接回实现。

- **Face 颜色修复 / IN_REVIEW**。旧 worker 红测预期白色却收到红色。新 worker 的实际请求回归覆盖两种自定义 Artwork 色、保留原色选项、独立文字、全部 alpha 和冻结 hash。相关测试通过。单独提交输入色修复，实图验收待正式生成后复核。证据 `evaluation/sign3-artwork-face-2026-11-16.md`。

- **2026-11-16 #60 验收进展 / IN_REVIEW**。用户明确要求待审核不显示新 3D，正式保存后同步多级上游。实际 Sign 3 为候选 job55、无正式指针。修复后实页仅显示底图与 2D 草稿、禁用 Night 并显示待审，项目总览同为 0 mockups／待审。同张照片已有正式版本时，新候选不影响上游已可用状态。正式版本读回后发项目产物事件，Projects 列表、项目总览、Survey 和 Mockups 重新读取正式投影。
- **验证**。候选取图和旧正式版被标待审双红断言后转绿。164 定向、1496 全量 Web、9 项本地浏览器回归（含五视口）、类型和 lint/format/diff 通过。首次正式保存双页测试确认编辑器与项目总览一起加载新版本，Survey 从 0 变为 1。真实 Sign 3 颜色仍待审核；实际批准后的状态待验收。证据 `evaluation/task60-review-visibility-2026-11-16.md`。Artwork Face 修复另提交 `aefa9de`。

- **本地版本**：#60 审核结果显示和上游联动已提交 `9175924`，主工作区运行代码已同步。


## 2026-11-16 #60 内部审核与真实发布（追加）

- Owner 为 Codex，状态 IN_PROGRESS。用户要求后台审核不合适则重生成，合适则正式保存并同步上游。普通用户界面不显示内部审核状态和候选。上一版 Sign 3 job55 的红蓝 Face 未通过。
- 主代理串行已有白色 Face 修复的生成、只读核验、新图逐张检查及正式版本读回。独立代理仅修改总览中的内部审核文案。验收条件是原规格、门窗和尺寸正确，DAY/NIGHT 均可用，正式指针匹配，页面与上游一致。修复过程中发现隐藏候选后编辑器丢失已提交的 Artwork 草稿偏好，分离编辑资料恢复和正式图读回。

- **OBSERVED / 本轮验证**。编辑器与 Overview 均隐藏内部审核文案，能保留旧正式版本与正常失败提示；真实 Sign 3 编辑器显示 2D 草稿，总览显示 4 个其他 Sign 就绪。全量 Web 1496 通过（2 云端门控跳过）、Playwright 32 通过（含五视口和首个正式版发布后的双页同步）、类型、lint、格式和 diff 均 exit 0。证据 `evaluation/task60-internal-review-2026-11-16.md`。
- **OBSERVED / 真图验收仍 IN_REVIEW**。job56 白色 Logo Face／蓝侧壁正确，DAY 外灯仍亮，NIGHT 紫色文字周围有黑块，未正式发布。云端只读确认根照片 1 的有效标签 DAY（0.88），其 8 个同源版本仅涉及 Sign 3，无已有正式指针。相同标签继续生成仍保留外灯。数据库负责人确认夜景并执行 `evaluation/sign3-scene-correction-2026-11-16.sql` 后，Codex 做一次不同光照路径的生成，检查文字夜景光晕，通过后才正式保存并检查所有上游；本轮未执行云端数据纠正。

- **2026-11-16 本地版本**。#60 内部审核状态的前台隐藏与可编辑规格恢复已独立提交 `9b61092`。Sign 3 真图继续 IN_REVIEW。

- **2026-11-17 #60 续查 / IN_REVIEW。** 并行预检由独立代理只读核对现有应用纠正入口，主代理独占真实项目读取及可能的付费调用。已在唯一链接的 SignFlow 项目执行两条限定 SELECT，均 exit 0：photo 17 的根照片 1 仍为 DAY（0.88、无覆盖），最新 job56 仍未正式发布。普通生成会继续沿 DAY 分支保留原场景灯光。
- **下一动作。** 数据库负责人执行 `evaluation/sign3-scene-correction-2026-11-16.sql` 后，Codex 验证有效 NIGHT，依现有规格重新生成一次并核对两张图质量；通过后读回正式版本及上游状态。现有应用的认可日景附件也需同源、通过几何检查且明确认可的日景 PNG，目前没有该输入。续查未提交生成、未执行生产数据纠正。

- **2026-11-17 #60 负责人已纠正并开始真实验证。** 二次预检将修正脚本的并发审查与主工作流分开。脚本补齐本应用同源照片事务锁、繁忙回滚与提交前 NIGHT 读回断言。独立静态审查、7 项脚本检查（原版 6 红／修订后 7 绿）、目标 diff 及部署锁只读核对（5 个生成/发布函数）通过。本机无可用 Docker/Postgres，未在本地数据库执行数据写演练。
- **OBSERVED。** 数据库负责人回传有效 `NIGHT / CLASSIFIED / 1` 并确认执行成功。主代理随后通过限定 SELECT 独立确认原始模型 `DAY` 保留、有效覆盖为 `NIGHT`。Sign 3 的白色 Face、蓝色 Return、紫色文字和 Night View 读回确认后，通过应用提交一次 job 57；只读确认已进入 `RUNNING`。已关闭场景标签前置阻断。交付状态继续 IN_REVIEW，等结果并验证正式发布及上游。

- **2026-11-17 #60 生成诊断与修复 / IN_REVIEW。** 数据库负责人已纠正原图标签，有效 NIGHT 已独立读回。job57 只有夜景，文字周围先前黑块消失但缺日景；未发布。job58 由负责人正常页面提交，临时仅本地探针记录 NIGHT Provider 超时，未到 DAY。云端只读耗时82.299秒、registry允许180秒，worker80秒提前截断。本地修复为120秒上限，仍取模型和整job剩余预算的更小值，不自动重发。
- **OBSERVED / 背景校验回归。** 上下分散卡片的整块合成范围让中间门窗漏查，并使日景只按两侧窄暗条判断。修复为各卡片实际照片坐标的区域并集，DAY/NIGHT/结构都沿用原阈值。原代码新增3回归2红，超时180秒用例另1红；修复后相关103通过，全量Web1501通过／2云端门控跳过，类型/lint/format/diff退出0。证据 `evaluation/sign3-scene-sampling-2026-11-17.md`。job57实际DAY失败stage未保存，未将采样缺陷伪称该次已观察根因。
- **Owner / 下一动作。** Codex继续真实成对验收。浏览器控制不可用，已请负责人保留参数再提交一次正常生成；结果通过后走受权应用正式保存，并读回编辑器／Overview／Mockups／Survey。前台内部审核信息保持隐藏。临时本地probe不进入最终代码提交。

- **2026-11-17 #60 多卡合成范围修复 / IN_REVIEW。** job59 保持job56规格/位置，NIGHT模型37秒返回；实际失败在局部合成后的结构QA（STRUCTURE_DRIFT），未到资产保存。旧合成仍整块写入两卡间背景，现改每卡独立区域＋原接触/halo边缘，重叠只混合一次。窗口空隙保留底图像素，保留整图场景漂移拒收与原单卡行为。
- **OBSERVED / 验证。** 4条局部合成红转绿、sign-region16通过；实际worker入口额外断言中间窗RGB逐字节保留。相关108通过，全量Web1506通过／2云端门控跳过，类型/lint/format/diff均exit0。证据 `evaluation/sign3-separated-compositing-2026-11-17.md`。上一背景采样及等待修复本地版本`d137220`，数据纠正脚本版本`b049f0a`。真实成对效果尚待本次修复后的单次生成与审核，未记为完成。

- **2026-11-17 本地版本。** 多卡合成修复已独立提交 `86e2fb3`；正常运行代码已同步，未push。Codex等待负责人在普通Sign3页面提交一次修复后的生成，继续核对成对结果及上游。

- **2026-11-21 #60 续查 / IN_REVIEW。** 并行预检将颜色输入恢复和日景质量拆成两路独立只读诊断，主代理负责真实云端只读、代码集成与实际图片检查。连接器只读权限失败，已用链接CLI完成限定SELECT；最新仍job60、仅NIGHT、无current，有效标签NIGHT。job60 Artwork误冻结为文字的紫/黑，job59仍白/蓝。
- **OBSERVED / 颜色恢复修复。** Night View误将Primary文字spec写到Artwork共享照片偏好；现与Artwork统一选择其元素spec，纯文字只恢复nightView，Partial restore保留同key其他值及原dirty/force语义。主目录51测试、fixture浏览器刷新→toggle→reload→下一生成1旅程、类型/lint/format/diff通过。对应 `evaluation/sign3-restoration-daylight-2026-11-21.md`。真实job60的错误快照不篡改，仍需正常页面校正设置后新生成。
- **实际成图未关闭。** 同模型一次日景照明修正20.371秒仍不足；另一离线日景参考改门/商品结构而拒收；本地光照迁移候选仍未过结构门。没有合格DAY/NIGHT整对，未发布、未强改上游状态。浏览器控制一度恢复后再失效，未完成真实页面参数纠正；临时probe及审核页已清理。两个诊断代理额度耗尽后由主代理接回定向验证，不把其中断后的未做工作计为完成。

- **2026-11-21 本地版本。** 颜色恢复修复与本轮验收记录已独立提交 `8e0baad`，主运行目录窄补丁一致，未push。真实Sign3成对结果与上游正式状态仍IN_REVIEW。


## 2026-11-21 #60 Sign 3 正式成对发布与上游实测（追加）

- **并行预检。** 主代理独占浏览器、认证应用命令、真实项目读回、台账及提交；独立结构代理只读核对验收合同与范围限制，不操作云端/模型、不改共享文件。付费调用与发布串行。汇合门为完整日夜逐图检查、正式current读回及各上游实际页面。
- **OBSERVED / Sign3 本次发布已验证。** 原图像素网格的日景照明修复通过未改阈值的 daylight 与 structure 检查；旧scene60仍拒收。通过现有approvedDayScene应用命令提交job61，约71秒保存609×1000日夜整对。逐图确认白Face、蓝Return、紫色3D文字、门窗和文字位置后，经现有认证PATCH正式接受。限定SELECT退出0：SUCCEEDED、error_code为空、current=true，颜色及日景hash匹配。没有直接云端SQL写入或强改状态。
- **OBSERVED / 上游。** 编辑器日夜切换和刷新读回成功，颜色恢复正确；Sign3为1 mockup / Day + Night，Project的Mockups为5 ready，Survey汇总8/8、Signs5/5、5photos及5mockups，Survey页面READY SIGNS5/5且Sign3 ready。普通Sign3页面没有内部review状态。Proposal独立价格就绪门和其他Sign的旧失败不在本轮改动范围。
- **验证与清理。** 临时localhost认证审核入口、生成route类型和租户专用验证测试已删除；清理后Web typecheck、现有结构检查和目标diff检查退出0。当前颜色修复的51定向测试及fixture浏览器刷新旅程已记录于8e0baad。真实截图仅保留本机/private/tmp，不入Git。详细证据见 `evaluation/sign3-restoration-daylight-2026-11-21.md`。
- **Owner / 状态 / 下一动作。** Codex完成本次Sign3实际发布和状态读回，等待负责人查看正式结果；#60整体继续IN_REVIEW。此次包含操作员准备日景和人工逐图审核，不宣称通用无人值守审核/失败重生成已完成。该剩余项Owner为Codex，下一验证需有限次自动审核/修复路径在真实命令中自动抵达可用current；本轮不通过无限付费重试冒充能力完成。

- **2026-11-21 本地版本。** Sign3 正式日夜版发布、完整画面审核和上游页面实测证据已独立提交 `f30d9dd`，父版本为颜色恢复修复 `8e0baad`；未push。


## 2026-11-22 #60 失败阶段有限重生成（追加）

- Owner Codex / IN_PROGRESS。负责人明确授权推进失败重生成。核心合同：同一claim内仅对图像质量拒收补生成一次，整job最多多一次质量尝试；保持同源输入、已通过阶段、现有270秒总时限、失败后旧current不变和既有质量门。只允许确定性图像QA错误触发，不重试认证/权限、限流、预算、网络、存储或complete；不将未知侧壁/Halo审核等同合格。模型路由继续复用既有已评测fallback，未新增供应商。
- 并行预检：主代理独占worker、其测试、台账/证据和本地提交；两路独立只读审查分别核对预算/幂等与审核覆盖，不共享写入、不调用云端/模型。先在既有隔离worktree实现验证，再窄同步主运行目录。汇合门为失败→阶段重生→QA通过→一次完成、次数/时限耗尽、安全错误无重试、usage累计及旧current保持。

- **2026-11-22 实现与验证 / IN_REVIEW。** 同claim全job一次质量补救已接入各生成阶段，明确Face不匹配也拒收重生；未知颜色/侧壁/Halo保留审核。通过模式保留、失败尝试usage/延迟累计，且primary和429 fallback共用重试费用分配。未重做已通过DAY，没有重试Storage/complete/鉴权/网络。worker88、策略62、provider/budget43定向通过，隔离Web全量1594通过/2云端门控skip，types/lint通过。详细合同/命令/范围见 `evaluation/failure-regeneration-2026-11-22.md`。 本地实现提交 `fd5b85c`。
- **真实激活未验收。** 今日唯一云端Registry只读核对仍primary PENDING、无评测/费率/cap、无fallback记录，故额外付费重生按预算门安全拒绝。Owner Codex；解除条件为固定评测通过及已审查Registry前滚配置，下一动作再做真实失败→重生→QA→current读回。未把文件中的fallback候选当成线上可用，也未为此改云端审批/价目或发付费请求。

- **2026-11-22 #60 阶段联动 / IN_REVIEW。** 每个活跃 Sign 至少有一个当前、已保存的生成结果或已接受的当前旧版渲染，才算该 Sign 的 Mockup 就绪；候选pending/failed不替代已有current。全部覆盖后第3步为COMPLETE、第4步Proposal为CURRENT，概览显示`Ready to prepare`。不伪造概念选择、价格或持久化里程碑。证据 `evaluation/mockup-stage-progression-2026-11-22.md`；隔离全Web 1611通过/2既有云端门控skip、类型/lint通过，主运行目录定向60通过、类型/lint通过。真实Chrome观察到5 Signs ready和绿色Mockups→Proposal状态；五视口Playwright因macOS sandbox禁止启动Chromium而退出1，故UI阶段仍IN_REVIEW；本地提交 `ba93804`。
- **2026-11-22 #60 预览比例 / IN_REVIEW。** Project概览每个Mock预览统一16:9卡片并用`contain`完整显示，保留原图比例；Survey图片仍沿用原样式。Chrome实看Sign1横图和Sign4竖图完整落在卡片中。证据 `evaluation/mockup-preview-fit-2026-11-22.md`。五视口与console检查受同一Chromium启动限制，待可用浏览器验证后关闭UI验收。


## 2026-11-22 新需求「任务 2」Proposal 长页 UI 预览（追加）

- Owner：Codex。状态：IN_PROGRESS。用户要求先生成独立 UI 预览供验收，暂不修改正式 Proposal/Mockup 页面、按钮逻辑或真实数据。此编号属于本轮新增需求，不覆盖历史 Cleanup/Mockup #2。
- 验收条件：未创建 Proposal 时入口显示 Build Proposal；已有草稿时显示 Edit Proposal；按六张截图顺序组织 Sign Specifications → Front View / Cross-section → Per-element dimensions / Colors / Options → Price estimate → Local Sign Codes → Details；Calculate 展示价格明细预览，支持关闭、range 切换。预览使用明确标注的示意信息，不将法规、尺寸、估价写成真实业务结果。
- 并行预检：主代理独占 `.scratch/proposal-builder-preview/`、本台账追加和最终 Git 提交；独立代理负责任务 1 的 `apps/web/app/settings/**`、定向测试和 `.scratch/settings-pricing/`。两包不共享代码/服务端状态，均无云端、付费或通知副作用；汇合门为逐图核对、五视口、无溢出/console error、键盘焦点与 Reduced Motion。
- 下一动作：生成本地 HTML 可操作预览和截图，交 Product Owner 书面验收；未经确认不接入正式产品逻辑。合同与预览见 `.scratch/proposal-builder-preview/README.md` 和 `index.html`。


## 2026-11-22 新增 UI 任务统一登记与执行边界（追加）

负责人要求复用本文件，所有新 UI 任务及进度仅在此追加，不新建/覆盖任务清单。预览 HTML、截图及说明仅为验收材料，不另行维护任务状态。

| 本轮编号 | 用户任务 | Owner | 状态 | 验收条件 | 下一动作 |
| --- | --- | --- | --- | --- | --- |
| 任务 1 | 按两张 Vuely 截图预览 Settings → Pricing 价格配置页 | Codex | IN_PROGRESS | 先展示独立 UI 预览；包含分类、Channel Letters 基础价、材料成本、工时、折叠和输入状态；五视口、焦点/Reduced Motion、零溢出/console error；负责人书面认可后才可正式实现 | 停止尚未批准的正式接入，提供 `.scratch/settings-pricing/index.html` 与截图供预览；不得真实保存价格 |
| 任务 2 | Mockup 的 Build Proposal / Edit Proposal 入口及按截图顺序的长页卡片 | Codex | IN_PROGRESS | 无 Proposal 显示 Build Proposal，已有草稿显示 Edit Proposal；规格→双图→元素尺寸/颜色/选项→估价→法规→生成详情；Calculate 的明细弹层、range、关闭/焦点；本轮只交 UI 预览 | 提供 `.scratch/proposal-builder-preview/index.html`、长页及明细截图；未经负责人确认不得改正式按钮/Proposal 逻辑 |

- **负责人纠正 / 当前边界。** 任务 1 最初已派发正式接入实现，推进过早；已立即通知代理停止，转为独立预览；如产生代理自己的产品变更，只恢复其自身增量，不能丢弃原有修改。任务 2 始终只生成独立预览。本轮验收前禁止新增真实价格/Proposal 持久化、通知、计费、付费生成和云端写入。
- **跟踪方法。** 每次取得实测证据、收到负责人意见或完成正式实现时，在本文件末尾追加日期、任务编号、状态、证据、剩余项和下一动作。预览准备好仍最高 IN_REVIEW；书面验收不自动表示真实业务能力 DONE。


## 2026-11-22 Project overview mockup compact grid / IN_REVIEW（追加）

- Owner：Codex。用户要求将每个 Mock 卡片紧凑顺序排列，并在图片左上角显示对应 Sign 标记；pill 背景与 Day + Night 样式一致。
实现：桌面3列、平板2列、手机1列；图片保持16:9完整预览；Sign与模式徽标整体缩小至85%；移除每卡片顶部的 mockup 数量、状态行和 Create mockup 按钮，保留区块级 New Mockup 菜单以及无图卡片的Sign身份和状态说明。
验证：隔离 Web 167 文件通过、2云端门控跳过；1611测试通过、2跳过。主工作区徽标/卡片合同测试2/2、scoped lint、类型、Prettier及diff check通过。Chrome调试连接未附着，五视口和控制台/键盘焦点/Reduced Motion实测未完成。证据 `evaluation/mockup-grid-layout-2026-11-22.md`；本地提交 `d8b72f8`。
状态 IN_REVIEW。下一动作：在可用浏览器核对最终卡片并补齐五视口、溢出、console、键盘/焦点和Reduced Motion证据，等待Product Owner视觉验收。

- **2026-11-22 徽标比例微调（追加）/ IN_REVIEW。** 负责人要求左上 Sign 标记及右上 Day/Night/绿色勾号整体缩小约15%，文字、图标和间距同步缩放。两个完整容器设置 `scale(0.85)`，分别保持左/右对齐；照片和卡片尺寸不变。回归合同测试1/1、scoped ESLint、TypeScript、Prettier及 `git diff --check` 退出0。Chrome debugger未附着，未能截取调整后实图；五视口仍待可用浏览器核验。证据 `evaluation/mockup-grid-layout-2026-11-22.md`。下一步在可用浏览器核验并完成UI验收。 本地提交 `d8b72f8`（同一卡片任务）。

- **2026-11-22 移除重复卡片头部（追加）/ IN_REVIEW。** 负责人要求移除每卡片重复显示的 mockup 数量、Create mockup 按钮与状态行。现统一使用区块级 New Mockup 菜单；生成图片的 Sign/模式徽标及完整预览保留，无图卡片保留 Sign 身份和当前状态/指引。UI 合同测试2/2在主工作区与隔离工作区通过，main scoped lint/类型/Prettier/diff check通过。当前Chrome debugger未附着，五视口实图检查待完成。证据 `evaluation/mockup-grid-layout-2026-11-22.md`。状态仍IN_REVIEW。 本地提交 `d8b72f8`（同一卡片任务）。


## 2026-11-22 新增任务 3：美国 50 州 Local Sign Codes 官方来源调研（追加）

- Owner：Codex。状态：IN_PROGRESS。用户要求调研美国每州招牌法规，明确 SignFlow Local Sign Codes 的实际含义。
- 验收条件：覆盖 50 州（DC 另作补充）；逐州提供官方州级招牌/Outdoor Advertising 入口、适用范围与本地市县代码/许可的管辖边界；区分 on-premise 商业招牌、off-premise / highway billboard、建筑/电气/无障碍要求；禁止将某市数字或公路广告牌规则泛化全州；记录核查日期、官方链接、信息缺口与对项目的实现影响。
- 并行预检：两路研究代理各负责25州、各自产物文件；主代理负责联邦/地方层级核对、合并与本台账追加，继续独占两项UI预览验收。研究只读联网、不操作云端/产品、不产生付费调用，文件无重叠。
- 交付：`docs/research/us-local-sign-codes-2026-11-22.md`，为调研证据报告，不另建任务清单。
- 下一动作：搜索各州交通部门/立法机构/建筑主管部门的官方资料，归纳项目需要的地址→管辖区→有效法规/许可证证据；两项UI任务仍等待负责人预览与书面认可。


## 2026-11-22 UI 验收与任务 2 尺寸标注反馈（追加）

- **任务 1 / IN_PROGRESS**：负责人回复“符合预期开始实施”，书面认可价格配置预览；只授权任务1正式实现，不自动认可任务2。下一动作：复用现有Settings壳层接入已认可UI、完成定向验证；真实价格保存需要版本/租户/权限契约，不得以本地假保存代替。
- **任务 2 / IN_PROGRESS**：负责人指出尺寸测量需有线段、头尾箭头或头尾竖线。验收条件追加：正视图宽高标线两端有清晰端点短线；剖面深度/高度/宽度用双向箭头，响应式缩放后仍可见。主代理独占预览SVG；不改正式Proposal。下一动作：将marker改为可直接观察的SVG线/箭头路径并截图复核。
- **并行资源事实**：三名子代理先后返回额度限制错误；主代理继续处理可做关键路径，不将中断工作记为完成。已产出的资料和后续工具恢复结果逐项复核后使用。


## 2026-11-22 任务 1 正式 UI 验证结果（追加）

- Owner Codex / IN_REVIEW。认可的价格配置UI已接入 `/settings?tab=pricing`，Core/Channel Letters、19个字段、材料/工时折叠、金额输入精度/负数检查齐。其它Settings页不变；正式页沿用既有8个Settings入口，未删除其它入口，区别于独立预览4栏；待负责人最终确认这一集成差异。
- **当前 diff 实测**：组件3/3、真实页面Playwright五视口＋既有Surveyor设置回归6/6；工作区lint/typecheck均退出0。五视口零溢出、零console/page error、零API写请求、固定导航无偏移、键盘/焦点/Reduced Motion通过。主代理复核diff并重跑3组件通过。证据 `.scratch/settings-pricing/implementation/evidence.md` 与同目录五视口图。
- **未闭合真实保存**：当前仓库无组织price-book存储/API，不把本地输入当真实组织配置；Save changes禁用并明确说明。Owner：后端负责人/Codex；影响：编辑刷新丢失，不影响真实报价；解除条件：版本化存储、organization/actor/idempotency、RLS及不可变Quote合同审查，云端操作获正确授权/负责人执行；下一验证：真实保存→刷新读回→历史Quote不变。本轮不扩全Phase6，不建假存储或执行云端migration。


## 2026-11-22 任务 2 预览与尺寸线验证（追加）

- Owner Codex / IN_REVIEW。长页按六图顺序完成独立可操作预览；Build/Edit 两种初始状态、Calculate明细底部弹层、Show range、Escape/关闭及焦点返回均实测。按负责人反馈，宽高线直接绘制头尾短线，剖面depth/height/width直接绘制双向箭头，均使用non-scaling stroke，局部图 `dimension-lines.png` 已目视。正式Proposal/Mockup代码未改。
- 命令 `node .scratch/proposal-builder-preview/verify.mjs` 退出0、5/5视口，overflow/error均0、固定导航无偏移，键盘/焦点/Reduced Motion通过；`verification.json`、五张长页与五张价格明细图在同目录。独立只读审查未发现卡片顺序/语义阻断。
- 解除条件：负责人书面认可本预览（含尺寸线反馈）；下一动作：查看 `.scratch/proposal-builder-preview/index.html` 或局部/长图，确认后在新的实施步骤接真实版本与价格数据。本轮不将示意图、尺寸和价格作为业务能力。


- **2026-11-22 任务 1 本地版本**：`ac3ac50`，仅提交本轮价格UI/测试/证据和本轮任务1记录；既有未提交工作未混入，未push。任务1继续IN_REVIEW，真实保存与集成差异验收待关闭。


## 2026-11-22 任务 2 第二轮尺寸预览反馈（追加）

- Owner Codex / IN_PROGRESS。负责人要求剖面图标注明确“照明：方式”和“安装方式：如何安装”；预览英文对应 `Illumination: Front-lit LED`、`Mounting: Flush`，不把截图Halo改为首版已支持能力。正视图将原宽松三边虚线替换为紧贴招牌文字四边的红色虚线框，并同步宽高测量线端点。
- 下一动作：按浏览器字体真实轮廓测量确定边框，保持线段、两端短线/双箭头，在桌面/手机截图复核；本轮仍只改Task2独立预览。任务1本地版本ac3ac50；任务2前一版ef1b855，均未push。


## 2026-11-22 任务 2 第二轮反馈验证（追加）

- Owner Codex / IN_REVIEW。剖面明确 `Illumination: Front-lit LED` / `Mounting: Flush`；正视图四边红色虚线紧贴真实字体墨迹边界，宽高线和端点同步，不再保留宽松旧框。更新长页和局部 `dimension-lines.png` 已逐图检查。
- 红测准确复现旧标签缺失；修改后 `node .scratch/proposal-builder-preview/verify.mjs` 退出0、5/5，新增明确标签及贴框高度断言；零溢出/console、两场景、弹层/range/键盘/焦点/Reduced Motion继续通过。正式Proposal未改，仍待负责人认可。


## 2026-11-22 任务 3 官方来源地图与研究交付（追加）

- Owner Codex / IN_REVIEW。逐州打开官方交通/立法资料，已整理50州＋DC补充的来源和适用边界；Tennessee只有历史已制定记录成功读取，现行TDOT/SOS正文403，明确未核。canonical报告 `docs/research/us-local-sign-codes-2026-11-22.md`；A/B研究摘记在 `.scratch/local-sign-codes-research/`，均为证据，不是第二任务台账。
- 核心结论：项目Local Sign Codes应按地址/AHJ/zoning/overlay/招牌类型/用途与现行证据确定；州DOT广告许可不等于市县门头规格。NE/PA部分on-premise仍需州证、NY可能登记、OR补偿和cap-and-replace、HI/VT禁令例外等已分别给官方出处。未把截图200sqft/$75–150/25ft写成通用法规。
- 未闭合范围：50州完整建筑/电气当前采纳版本、地方修订、逐市/逐项目具体面积/高度/退界/费用及表内未核条款仍未穷尽。Owner为法规负责人/Codex；影响是不能作为自动许可或firm quote依据；解除条件为完整项目地址与招牌输入、现行官方条款和适用条件核实；下一动作按项目AHJ核具体条例与permit。TN现行403、LA不可读正文及历史PDF单独保留缺口，不绕过访问限制。
- 验证：50行唯一州名/逐行日期/官方链接/标签结构核对，主代理独立打开联邦、ADA、Austin/NYC/DC及NE/PA/OR/VT关键来源复核。格式、相对链接和目标diff检查后提交本地版本；本轮无云端/产品法规UI写入。

## 2026-11-22 本轮本地版本与跟踪（追加）

- 任务1：`ac3ac50`，价格UI实现/测试/证据，状态IN_REVIEW（真实价目表保存未接）。
- 任务2：`ef1b855`为长页预览，`68dffc3`为照明/安装标签与紧贴红虚线框，状态IN_REVIEW（等负责人认可，未改正式Proposal）。
- 任务3：报告与所有本轮追加记录单独提交，保留部分现行条款和地址级核查缺口。各任务继续在本文件追加，不重建清单；既有未提交工作保持原样，所有本地提交未push。


- **2026-11-22 任务3本地版本**：`f272edc`；50州来源报告、A/B摘记及所有本轮追加任务记录已提交。任务2验证脚本格式收尾`6038ed2`。未push；本轮所有任务仍按上述人工门/未闭合项跟踪。


## 2026-11-22 任务 2 预览验收通过并接入 / 任务 3 州规则自动匹配（追加）

- Owner Codex / IN_PROGRESS。负责人书面“预览通过，请接入”，认可Task2最新卡片/尺寸线/剖面标签；新增按每招牌州自动刷新Local Sign Codes。
- 核心合同：正式Mockup操作栏点击Build/Edit后展开所选Sign/Photo的真实规格、尺寸/Artwork、估价可用性、州规则和Details；已有真实持久化Proposal事件才显示Edit，不以点击或localStorage伪造已创建。缺真实尺寸保持VISUAL_ONLY；缺价目表不填4999假估价；已发送版本不改。
- Local Sign Codes：跟随所选Sign所属Site的结构化state/country/city，缺独立Sign地址时使用真实Project Site；切换Sign/照片/项目刷新时重算并清除旧州，不从店名/任意字符串猜州。使用2026-11-22已核50州官方参考、来源/日期/未核状态；不是实时抓取已验证。地方面积/高度/费用未核时明确待核，不把DOT规则泛化门店。Refresh重读授权Project API后匹配，错误不把旧州当新结果。
- 并行预检：root独占mockup-editor接线、新details数据adapter、定向E2E、本台账和提交；UI代理独占新proposal-details组件/CSS/组件测试；法规代理独占src/lib/sign-codes目录catalog/resolver/tests；第三代理只读审查现有真实数据与draft存储缺口。无共享云端/付费调用/写命令，汇合门为真实API形状fixture回放、跨州/空/失败/刷新竞态、尺寸准确性与五视口零溢出/console、键盘/焦点/Reduced Motion。
- 顺序：当前缺口红测→最薄卡片/规则接线→定向回归→lint/types→diff/权限/不可变边界审查→证据回写→独立本地commit。依据 `.scratch/proposal-builder-preview/README.md`、`docs/research/us-local-sign-codes-2026-11-22.md`、`docs/templates/quote-and-proposal-spec.md`，本轮不扩真实PriceBook或云端Proposal schema。


## 2026-11-22 任务 2/3 真实页面红框问题复核（追加）

- Owner Codex / IN_PROGRESS。负责人实页指出：前视Artwork加载不可用；文字行Height缺失；剖面Depth/Width缺实际值、Return材料缺失；Fontana CA三条地方指标仍仅待核。当前fixture直200同源图片未覆盖生产资产302到Storage再Canvas取像链路，属验证缺口，不将先前7绿视为真实问题已解决。
- 并行预检：UI代理独占proposal-details组件/diagrams/model/CSS/组件test，查redirect/CORS与剖面标签；法规代理独占sign-codes目录，查Fontana官方市条例并加城市条件规则；root独占data adapter、editor接线、文字高度/Return来源审查、真实只读诊断、E2E与本台账。API/云端/付费写入仍禁，不能猜尺寸/材质/法定数值。
- 验收：真实授权资产能decode/取alpha并显示前图，文字Height来自冻结边界/真实原图单位；Depth/Return缺字段必须查数据源而非硬编码；Fontana按已核市规则显示条件化面积/高度/permit，并保留适用边界与官方链接。

## 2026-11-22 任务 2 厚度与 Return 材料字段书面确认（追加）

- Owner Codex / IN_PROGRESS。负责人明确选择“增加字段，填写后用于剖面标注”，授权仅在规格卡片新增两字段；不得顺带更改其它UI。
- 并行预检：UI代理继续独占Details/diagrams/CSS及新fabrication-draft helper/test；root独占适配与作用域接线/E2E/台账/集成。法规代理Fontana包已交汇，不触云端。
- 最薄合同：厚度使用英寸正数，材料使用真实人工输入；编辑立即更新剖面及摘要，按organization/project/sign/photo/generation隔离，刷新保留当前浏览器草稿。当前没有独立规格草稿云端保存接口，明确标注浏览器草稿，不伪装服务器保存，不追改冻结generation spec、Proposal或Handoff。后续共享/正式报价消费需要真实版本化命令/API及正确云端权限，保留为未闭合项。
- 下一验证：输入/清空/无效值、刷新读回、切换照片不串值、五视口/键盘/Reduced Motion，以及真实私有素材只读显示。

## 2026-11-22 任务 2 多招牌逐项测量反馈（追加）

- Owner Codex / IN_PROGRESS。负责人明确：同照片多个Artwork/文字招牌必须分别测量；规格区分行显示每项长宽，不用含空白间距的compound整体宽高代替。
- 并行预检：UI代理负责逐项规格、独立正面图/标线与已批准草稿字段；root负责冻结composition每个element的bounds/placement/类型/素材裁切映射、定向单测与多项E2E；不改数据库或已有编辑器布局。
- 验收：图中eTravel与test分别显示真实已配置长宽、各自紧贴虚线与端点尺寸线；不得用整体asset长高或其它element的aspect；多照片/Sign切换隔离且仍VISUAL_ONLY，未实测不得升级精度。

## 2026-11-22 任务 3 法规卡片精简反馈（追加）

- Owner Codex / IN_PROGRESS。负责人要求提炼数值/规则、极简一眼可读，减少描述。并行预检：法规代理独占sign-codes目录及LocalSignCodesCard/CSS，root暂停改这些文件；UI代理与root继续独立多招牌测量。
- 验收：三项关键值+必要短条件；Fontana面积保留frontage分支与100/150上限，费用保留permit/issuance及额外费用，height保留屋檐线与字高适用条件；完整来源/长说明默认折叠。未知规则不编造，不能删适用条件造成无条件法规结论。

## 2026-11-22 任务 3 真实匹配与精简卡片交汇验证（追加）

- Owner Codex / IN_REVIEW。50州＋DC日期化官方参考已接resolver与真实Project Site读取；已知Sign仅使用唯一Project Site，不猜独立地址。Fontana墙装招牌显示面积1sqft/frontage-ft及100/150条件上限、permit105＋issuance71/额外费用、不得高于eave line；长规则/来源/核查日期默认折叠，未把州DOT当门头规格。
- OBSERVED：18/18 resolver/组件通过；typecheck/scoped lint/格式/diff退出0；主集成8/8E2E含跨州、空地址、API失败清旧州、focus自动刷新、Fontana折叠和多招牌五视口。真实只读Chrome已看到Fontana简短三指标。证据 `.scratch/local-sign-codes-research/implementation-evidence-2026-11-22.md`、`apps/web/src/lib/sign-codes/fontana-reference.md`、`.scratch/proposal-builder-preview/implementation/`。
- OUR DESIGN/边界：基于已核日期参考匹配，不声称Refresh实时核法。Fontana市界、zone/frontage/sign program需项目确认；其它市县未建立数字结论。Owner法规负责人/后端；影响不能自动permit或firm quote；解除条件是该地址适用官方条例与项目事实核对，下一验证按具体Site补市级条件。未操作云端、付费调用或push。

## 2026-11-22 任务 3 数据库归档与月度同步要求（追加）

- Owner Codex / IN_PROGRESS。负责人要求精简规则归档数据库，页面只读数据库已精简版本；不得每次页面读取时联网或动态解析；按发布/变更周期安排定时更新，首版按每月一次。
- 并行预检：数据库合同/增量schema与审查SQL、应用只读API/UI接线、离线同步/定时配置可分别拥有文件并行；共享结果DTO与发布key先统一。所有云端DDL/DML仍遵守AGENTS人工执行规则，先产出完整可审查SQL/步骤、完成本地静态与代码验证；不把未执行migration或未启用schedule记为已运行。
- 合同：日期化精简JSON、来源/适用范围/核查与生效日期、内容hash和不可变历史版本；页面请求无外网/AI解析。月度来源检查与版本导入分离：已确认规则才发布；来源变化而摘要未核时保留旧已发布版本并登记待核，不更新虚假核查日期。
- 下一动作：复用现有Supabase权限与Project授权接口，准备最薄存档、读取、幂等导入和月度调度实现；不创建第二任务台账。

## 2026-11-22 任务 2 正式卡片集成核验（追加）

- Owner Codex / IN_REVIEW。已将 Build/Edit 入口和真实所选 Sign/Photo/已批准 Generation 规格卡片接入当前 Mockup 工作树。多文字/Artwork 逐项尺寸与正视图、紧贴 alpha 边框和端点尺寸线；剖面显示实际照明/安装、可输入厚度与 Return 材料的浏览器草稿。未测量保留 `VISUAL_ONLY`，无真实价格不显示虚构金额，点击 Build 不伪造 Proposal。
- 当前 diff 实测：Web 单测 1661 通过、2 跳过；lint、typecheck 退出 0；定向 E2E 8/8，含五视口零横溢/console/page error、键盘焦点、Reduced Motion、跨 Sign/Photo 草稿隔离和多元素独立测量。证据 `.scratch/proposal-builder-preview/implementation/evidence.md` 与五视口图。
- 已有大量未提交 Mockup 工作。八个共享文件的本任务差异以 `runtime-integration.patch` 和 SHA manifest 独立保存，反向校验通过；新文件可独立提交，不把先前未提交代码误作本任务提交。剩余：真实版本化 Proposal/PriceBook 后端、草稿共享保存、历史多来源 text ID 精准映射；Owner 后端/Codex；下一验证为完整真实持久化及已发版本不可变合同。当前最高 IN_REVIEW。

## 2026-11-22 任务 3 项目详情法规自动加载（追加）

- Owner Codex / IN_PROGRESS。负责人补充：项目详情页截图中的 Local Sign Codes，在用户选择完整项目地址后自动加载对应法规；与 Mockup 规格页共用已发布数据库精简快照，不从外部法规网站按页抓取。
- 并行预检：项目详情组件及相关测试由独立代理负责；root 负责归档读取 API、Mockup 卡片、首批入库审查材料与统一回归；数据库 schema 与月度来源检查各自独立文件。共享项目归属与位置契约在读取 API 汇合；不操作云端、真实业务写命令或付费服务。
- 验收：地址保存/更新后自动按结构化城市、州与真实招牌类型选择已发布快照；空地址、歧义 Site、无快照和读取失败不显示旧辖区数值；Refresh 仅重读数据库。下一动作：接线并回归项目详情的地址切换及 Mockup 同源读取。

## 2026-11-22 任务 3 缺库在线回填与手动刷新（追加）

- Owner Codex / IN_PROGRESS。负责人修改读取规则：优先数据库；地址对应归档为空时在线查官方来源并回填；用户手动点击 Refresh 时在线抓取最新并更新数据库当前规则。定时月检仍保留。
- 完整性合同：已发布版本追加新版本并切换最新读取，不破坏历史；在线抓取若只取得页面字节或来源变化，先存待核候选与检查时间，不能把未确认条文自动当成具体面积、费用或高度。已核可复现的提炼才发布为当前规则；网页受阻/未知条件应明确提示并保留已发布值。后台写入携带 actor、幂等键，UI 不直连外网。下一动作：实现有速率边界的缺库/手动复查命令、候选与来源核验存档，定向测试读取与回填。

## 2026-11-22 任务 4 Mockup 缩略图跳转（追加）

- Owner Codex / IN_PROGRESS。负责人先要求点击项目详情 Mockups 每张图片进入 Build/Edit Proposal，随后立即更正为**保持原来的 Mock 页面**；以最新更正为准，不自动展开 Proposal。
- 并行预检：项目详情组件代理负责缩略图链接及测试，root 负责法规刷新/Mockup 法规卡片；两者只在项目详情文件有共享，统一由该代理修改，root 不碰。验收：每张图用自身真实 Sign/Photo/Mockup 标识跳转对应原 Mock 页面，可键盘操作；不串选、不展开 Proposal。下一动作：核对现有目标 URL 与卡片事件，添加测试和真实导航验证。

## 2026-11-23 任务 3 数据库归档接线复核（追加）

- Owner Codex / IN_REVIEW。项目详情和 Mockup 规格页复用授权的 Local Sign Codes 读取 API；结构化地址选择城市已发布快照，缺库时在线检查已知官方来源并保存待核记录，手动 Refresh 强制检查，连续点击一分钟内合并。旧已发布规则不会被未核页面字节覆盖。月度工作流只输出来源变动报告，审查后的摘要必须另行导入。
- OBSERVED：归档 SQL 合同及离线工具 12/12、定向 Web 68/68、typecheck 6/6、定向 ESLint 和 Prettier 退出 0。证据 `.scratch/local-sign-codes-research/archive-integration-evidence-2026-11-23.md`。云端 schema/首批快照尚未部署；当前不声称真实数据库回填或按月自动发布完成。
- Owner Product Owner / 数据库操作员及法规审查员；影响是线上缺城市快照仍无具体可用限值。解除条件：逐条核来源 hash 与适用条件、remote dry-run 清单无历史漂移、手动执行已审查前滚迁移和版本导入、授权项目实测地址切换与 Refresh；下一动作交付上述审查包。保持 IN_REVIEW。

## 2026-11-23 任务 4 缩略图原 Mockup 跳转复核（追加）

- Owner Codex / IN_REVIEW。每张有图的 Mockup 卡片已成为焦点可达链接，带对应 Sign 和 Photo ID 打开原 `/mockups/new` 页面；没有自动展开或新建 Proposal。五个共享文件的本轮差异由独立 patch 与 SHA manifest 隔离，不暂存既有用户修改。
- OBSERVED：链接合同 1/1、Project Overview 模型 49/49、定向 Web 合计 68/68、typecheck/ESLint/Prettier 退出 0；五视口 Mockup 集成 fixture 已通过。证据 `.scratch/project-mockup-links/evidence-2026-11-23.md`。下一验证：合入隔离 patch 后用真实授权项目点击各图，确认照片选择及返回路径；未进行生产写入。

## 2026-11-23 本轮本地提交记录（追加）

- 任务 3：`8dea78c`，归档 schema、授权读取/来源检查、月度审查工具、隔离集成补丁和证据；IN_REVIEW，未迁移云端或发布规则。
- 任务 4：`e8bae64`，逐图原 Mockup 路由与 Photo 选择的隔离补丁、合同测试和证据；IN_REVIEW。定向旧 Mockup 菜单导航 Playwright 1/1 通过；缩略图在真实授权项目上的逐图点击仍待验收。
- 两提交均未 push。共享文件中原有未提交改动未被覆盖或混入提交；本轮对应的工作树改动保留，补丁与 SHA manifest 可供隔离复核。

## 2026-11-23 任务 5 Price estimate Calculate 使能（追加）

- Owner Codex / IN_PROGRESS。负责人要求使能截图中的 Calculate 按钮，点击后产生基于当前组织真实价目表与当前招牌规格的估算明细，而不是显示演示固定价或伪造 firm quote。
- 并行预检：价格卡片与确定性 cents 算法由独立组件代理负责；只读数据审查后，PriceBook 版本化 schema/API 由后端代理负责；root 独占共享 Mockup 编辑器接线、设置页接线、E2E、任务台账及汇合。依赖门为组织真实价目表保存、Sign/Photo 输入隔离、PriceBook 版本和计算 trace。云端数据库写入及新 migration 仍由负责人手动审查执行；本轮仅可准备本地前滚文件与无副作用验证。
- 验收：有已保存价目表且可支持的 Channel Letters 文字招牌时，按钮可点击、显示预算估算与明细；无价目表、未知文字/尺寸或 API 失败时给出明确错误，不冒充报价；`VISUAL_ONLY` 只能预算、不可 firm。整数 cents 计算、版本/trace、不同 Sign/Photo 不串值；定向测试、五视口/焦点/无溢出、diff 检查后独立本地提交。
- 设置页现有 `Save changes` 目前未接 API。因 AGENTS.md 对未明示可见 UI 的硬约束，已向负责人异步请求允许同时使能保存；在收到书面答复前，不修改该按钮的可见行为。下一动作：完成独立算法与后端合同，待设置页范围确认后接线。

## 2026-11-23 任务 3/4 续验（追加）

- 任务 3：新增只允许精确匹配已审核来源+摘要 hash 的发布门，以及服务端追加式版本 RPC/单辖区审核导入工具；当前 53 条候选没有已审核来源 hash，仍不能安全地自动发布实际法规数值。109 前滚 migration 尚未在云端执行；继续 IN_REVIEW，法规审查员负责核来源与条件。
- 任务 4：项目详情已有生成图的五视口 Browser fixture 含逐图点击并进入原 Mockup，最终 1/1 通过；此前两次失败由旧测试预期/重复定位引起，改为直接选当前卡片元素后通过。未覆盖真实生产项目，状态 IN_REVIEW。

## 2026-11-23 新反馈 90/91/93 与项目状态（追加）

- **90 项目详情 Local Sign Codes**：Owner Codex / IN_PROGRESS。项目 11 详情页应先显示已归档的城市或州规则；归档缺失时显示明确标记的已审参考，在线来源检查不得阻塞首屏。手动 Refresh 才同步等待复查。验收：项目详情与下级 Proposal 读取同一授权 API，切地址不留旧值，正常/空归档/接口失败都结束 Loading。下一动作：修正详情页可用状态识别和 API 首屏返回时序，定向测试。
- **91 Sign 6 artwork**：Owner Codex / IN_PROGRESS。验收：已绑定的真实 artwork 在该 Sign 的 Front View 显示；无资产时才显示缺失提示，不能借别的 Sign 图片。下一动作：追踪资产读取与 Front View 过滤链。独立代理启动后因工具权限中断，主代理接手。
- **93 Survey 标尺逐项尺寸**：Owner Codex / IN_PROGRESS。验收：每个 artwork 与文字行的宽高均基于 Survey 标注的真实参考尺寸和同一照片几何换算；缺有效标尺的轴显示未测量，不能把配置尺寸冒充实测。下一动作：追踪 Survey 标尺到冻结元素边界的数据契约。独立代理启动后因工具权限中断，主代理接手。
- **项目列表状态徽标**：Owner Codex / IN_PROGRESS。验收：Projects 卡片状态随真实 Survey/Mockup/Pricing/Proposal 进展更新，刷新后不倒退成仅 Survey Complete；不以本地未发布草稿冒充已发布里程碑。下一动作：核对项目列表状态投影和下游事件。独立代理启动后因工具权限中断，主代理接手。
- 并行预检：90 由主代理独占项目详情与 LocalCodes 路由；91、93、状态原分配独立文件，但子智能体权限失败，现改为主代理按依赖顺序处理。共享云端生产库只读核对，不执行数据修正。汇合门为定向回归、真实项目页面、差异隔离及逐任务提交。

## 2026-11-23 编号 94 Sign 3 Artwork 显示（追加）

- Owner Codex / IN_PROGRESS。观察到独立 Artwork 1 在 Front View 被裁成细条。原因是把组合图坐标边界误用于独立素材的内部裁剪。验收：通过对应 artworkVersionId 和 photoVersionId 读取本招牌素材，完整显示独立 Artwork，尺寸仍用组合 placement 加 Survey 标尺计算；不借其他招牌/照片素材。下一动作：修正 crop 数据合同、定向测试和真实项目验证。与 91 共享同一适配文件，由主代理串行合并。

## 2026-11-23 编号 95/97/98 与法规三值归档（追加）

- **95 Sign 4 高度**：Owner Codex / IN_PROGRESS。宽度已有 Survey 标尺换算，素材元数据缺 heightPixels 导致高度缺失。验收：仅在同一照片有效参考标尺和可解码的本招牌素材宽高比均存在时补算高度，正面尺寸线和表格一致；无标尺仍未测量。下一动作：接入浏览器解码后的素材比例并定向验证。独立代理因用量限制中断，主代理接手。
- **97 估价保存**：Owner Codex / IN_PROGRESS。验收：Calculate 预算估价按组织/项目/Sign/Photo/Generation 与价目表版本、输入 hash 保存；再次打开自动读回，规格/价格变化失效；不等同正式 Quote。下一动作：前滚 schema/API、客户端读取与计算接线、跨租户/幂等/金额测试。独立代理因用量限制中断，主代理接手。当前仅有内存计算，未声称保存完成。
- **98 3D 招牌生成失败**：Owner Codex / IN_PROGRESS。用户提供 trace `a3587299-7926-4872-b353-b6b028da0f93` 和不可用提示。验收：定位实际服务端错误码及可修复边界，恢复生成但不触发重复付费任务、不替换已保存图。下一动作：查服务端对应 trace 和 `MOCKUP_SCHEMA_NOT_DEPLOYED`/`MOCKUP_MODEL_NOT_APPROVED` 分支；不能从前端通用文案推断单一根因。独立代理因用量限制中断。
- **Local Sign Codes 三值归档**：Owner Codex / IN_PROGRESS。最新明确要求从官方规则提取 Max area、Permit、Height limit，保存精简版并下次从库读取；Fontana 墙装条件示例为 `1 sq ft / frontage ft`（按 frontage 适用 100/150 上限）、`$105 + $71`（permit+issuance，其他费用另计）、`At/below eave line`（字高规则另适用）。未知 zone/辖区不可伪装确定结论。验收：已核来源 hash 与适用条件入版本化归档，缓存命中首屏直接读库；审查未完成维持带日期的参考。下一动作：核对 108/109 已执行状态、精确来源 hash 和发布输入。远端 dry-run 因数据库连接超时未通过，暂不推送。
- 并行预检：97 后端、95 组件、98 诊断曾按不冲突文件同时启动，但均因代理用量限制中断，主代理继续可做的核心修复。云端 DB/付费调用仍需按前滚门与预算边界协调；台账独占主代理，未提交改动不得混入无关任务版本。

## 2026-11-23 编号 100 Local Sign Codes 三值提炼（追加）

- Owner Codex / IN_PROGRESS。验收：从适用的官方城市条例与费用表提炼 Max area、Permit、Height limit 的具体值、必要条件、来源和复核日期，按辖区与招牌类型归档；后续打开从已发布数据库快照读取。Fontana 仅在确认墙面招牌候选与适用范围时显示截图中的 `1 sq ft / frontage ft`、`$105 + $71`、`At/below eave line`，不能把通用规则或未知 zoning 写成无条件结论。下一动作：核对 Mockup 向法规 API 传递的实际招牌类型、数据库发布状态与来源审查门，做定向读回测试。编号 98 新错误码 `MOCKUP_SIGN_PATCH_SPILLOVER` 同步进入诊断，不放宽保护阈值或重复付费生成。并行预检：法规接线与生成诊断写入文件互不冲突；此前独立代理受用量限制中断，主代理分别推进，数据库/模型副作用串行，汇合门为定向测试、差异审查和真实页面验证。

## 2026-11-23 编号 98/100 定向进展（追加）

- **98 / IN_REVIEW**：OBSERVED：worker 活路径只调用带 `editBounds` 的 `mergeGeneratedDaySignRegion`/`mergeGeneratedNightSignRegion`，旧 65% 全 ROI 比例在合法大招牌上误报。先新增大招牌有界 patch 测试，修改前稳定失败 `MOCKUP_SIGN_PATCH_SPILLOVER`，修改后通过；无界大片改图仍拒绝、边界外像素保持不变。`mockup-generation-worker` + 日夜局部合成 + 旧区域测试合计 114/114 通过，typecheck/lint/diff-check 退出 0。未调用付费模型、未替换真实图；用户 trace `67e465e6-d52f-4abd-a40e-a62f6d2f2635` 的真实场景仍需在更新后的正常入口复验，未标 DONE。
- **100 / IN_PROGRESS**：OBSERVED：Mockup LocalCodes 原仅传 `previewGeneration.spec.signType`；生成失败/无成功预览时传空，API 选 Fontana GENERAL，故截图显示 `By sign type`。现改用同照片编辑器已选类型，继而用保存的 Composition/唯一元素类型；不同类型冲突不猜。三项 Fontana 条件值原已在 `fontana.ts`，官方 2026 费用表第 1514/1515 项支持 `$71`/$105；条例 1974 附件索引支持条件化墙面规则，需确认实际 zoning/frontage/sign program。LocalCodes/归档/规格定向测试 37/37，typecheck/lint 退出 0。Supabase 连接器只读 SQL 与 migration list 均返回 `You do not have permission to perform this action`；此前 linked remote dry-run 两次连接超时，无法核云端是否有 `COMMERCIAL_WALL` 已发布快照，也未执行生产 DML。下一动作：取得生产只读查询或 CLI 连通，核对该 key 已审来源 hash/发布行，再做真实页面与入库验收；不能把代码中的 dated fallback 冒充已入库。
- **100 数据库再次核对**：经本地安全读取生产配置后只发起受限只读 Data API 查询，服务端返回 `PGRST106`（私有 `app` schema 未暴露）；没有改用会绕过 RLS 的公开表或生产 SQL 写入。连同连接器权限拒绝，当前缺少可用的授权读回路径；这不是“已发布”证据。下一验证需用已授权的 `api.read_sign_code_reference` 用户会话或受控生产只读 SQL，确认具体快照和审核来源；#100 保持 IN_PROGRESS。

## 2026-11-23 编号 100 来源复核与定向验证（追加）

- Owner Codex / IN_PROGRESS。OBSERVED：官方 Ordinance 1974 Exhibit A 索引的 Table 30-743.A 对 C-1/C-2/RMU/FBC 墙面招牌列 1 sq ft / frontage ft、按 <100/≥100 ft 的 100/150 sq ft 上限，以及不得越过 eave line；市府 January 2026 费用表第 1514/1515 项列 $71 issuance 与 $105 wall permit。条件和直接下载 410 的限制已写入 `apps/web/src/lib/sign-codes/fontana-reference.md`。Mockup 所选类型接线、卡片及归档读取定向 Vitest 16/16，Web typecheck、Prettier、diff check 均退出 0。官方 PDF 的本机直连也超时；生产只读连接器无权限、私有 schema Data API 不开放，因此未取得来源字节 hash、未确认云端发布快照、未执行 DML，也未在真实登录页面验证。下一动作：取得授权的官方源文件和生产只读 RPC/SQL 读回，审核 `COMMERCIAL_WALL` 候选来源 hash、适用范围后由负责人执行单辖区发布 SQL；真实页面确认三值来自 `PUBLISHED` 快照后再验收。未满足前保持 IN_PROGRESS，不提交 DONE 版本。
- **100 项目页漏接 / IN_PROGRESS**：OBSERVED：`ProjectOverview` 原请求不带 signId/type，`archive-read` 因此选 Fontana `GENERAL`，正是截图 1 的三个泛化值。项目页现显式请求 `referenceType=COMMERCIAL_WALL`，归档读取仅在 Fontana 且项目存在 Sign 时选择墙面条件参考；无 Sign 与非 Fontana 不套用。Mockup 页仍按当前照片真实选定类型读取。先做 failing check，之后项目/归档/Mockup 定向 Vitest 18/18、typecheck、scoped ESLint 均退出 0。下一动作：前述来源审核与数据库发布后，在真实项目页确认 `PUBLISHED` 三值读回；多类型项目的项目卡只呈现明确标注的商业墙面条件参考，不作各 Sign 已合规判断。
- **100 复核补记**：增加无 Sign、非 Fontana 不套用墙面参考的合同用例；四个定向测试文件最终 19/19 通过。上述 18/18 为前一轮执行结果，保留历史记录。

## 2026-11-23 编号 101 3D 招牌仍失败（追加）

- Owner Codex / IN_PROGRESS。用户再次报告 `MOCKUP_SIGN_PATCH_SPILLOVER`，Reference ID `67e465e6-d52f-4abd-a40e-a62f6d2f2635`；上次仅有局部图像合成回归测试，没有真实生成成功证据。验收：定位该 trace 对应的 worker 分支，令受保护门窗/建筑及标尺仍不被改动的前提下，真实 3D 招牌生成能保存并刷新读回；失败不得替换既有图，也不得无限付费重试。下一动作：核对所有抛出该错误码的位置、运行版本和本次生成参数，复现后做最小修复及端到端验证。与 #100 数据库预检文件所有权独立，主代理负责 #101 与唯一台账，子代理只做 #100 临时隔离 dry-run、无云端写入；汇合门为实际迁移清单审查与定向回归。

## 2026-11-23 编号 102 Generate 时误显示 Uploading（追加）

- Owner Codex / IN_PROGRESS。用户截图显示点击 Generate Mockup 后，Artwork 上传按钮误显示 `Uploading…`。验收：生成中仅显示生成状态，上传按钮不显示上传文案；真正上传时仍显示上传状态，失败或完成后可恢复；不影响生成任务状态及既有图片。下一动作：分开生成 busy 与 artwork upload busy，定向测试并在真实页面复验。#101 worker 与 #102 编辑器状态文件所有权分开；汇合时检查生成、上传两条路径。

## 2026-11-23 编号 101/102 真实复验进展（追加）

- **101 / IN_PROGRESS**：OBSERVED：项目 11、Sign 5、Photo 20 的任务 69 在夜景候选完成后白天图失败，旧错误码抹掉原始原因，页面没有提示。任务 70 保留真实原因 `MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED`；前端已能显示失败及 Reference ID。原照片为均匀照明的灰墙，模型曾将其标成 NIGHT；加入仅对均匀中间亮度墙面启用的保守原照明分支，保留人工复核门。任务 71 已真实产出 DAY/NIGHT 两张候选，状态 `MANUAL_REVIEW`，原已保存图未替换。后台原始错误码、候选签发和 UI 提示合同定向 142/142、TypeScript 退出 0；真实候选目前被 2026-11-14 用户要求隐藏的复核入口挡住，页面仍看不到 3D 图。已向负责人请求仅在待复核时增加单一复核入口，待书面答复后再改可见 UI；不得自动批准自定义 Return 颜色。下一动作：按答复接通候选预览与人工保存、实际目视与刷新读回；未达到真实保存验收前不标 DONE。
- **102 / IN_REVIEW**：OBSERVED：Artwork 上传按钮文案改由真实上传状态控制，生成 busy 只负责禁用。定向组件测试覆盖生成中仍显示 `Upload Artwork` 与实际上传显示 `Uploading…`；真实任务 69/70/71 生成期间浏览器显示禁用的 `Upload Artwork`，生成结束恢复。关联 Web 定向测试 142/142、TypeScript、ESLint、diff check 退出 0。下一动作：隔离本任务在共享编辑器文件中的变更，完成独立本地提交并记录 hash；真实上传行为仍须通过现有用例确认。

## 2026-11-23 编号 102 提交与验收（追加）

- Owner Codex / DONE。OBSERVED：已将 #102 的上传文案逻辑和两条回归测试从混合工作树中独立暂存、审查并提交，本地 commit `83c7662`，未 push。生成期间真实 Chrome 页面显示 `Generating mockup…`，Artwork 按钮禁用但仍为 `Upload Artwork`；任务结束后按钮恢复；上传中独立组件测试显示 `Uploading…`。定向 142/142、TypeScript、ESLint、Prettier 格式修正、暂存 diff check 退出 0。剩余 #101 人工候选显示问题独立跟踪，不混入本任务提交。

## 2026-11-24 编号 101 后台 AI 复核方向（追加）

- Owner Codex / IN_PROGRESS。负责人明确要求候选图继续在页面隐藏，改由后台 AI 复核生成的日夜图。验收：复核通过且既有确定性建筑/几何/素材保护、来源版本与租户检查均通过时，后台保存可读回的正式结果；复核失败、模型不确定或预算耗尽时保留原图，不伪装成功，不显示候选图或可见复核入口。复核模型须进入 Model Registry、通过固定评测集，记录输入 hash、模型、usage、费用、延迟和结构化结论。下一动作：核对现有人工接受门与模型注册约束，建立独立 AI 评审和限定发布合同，先在本地定向验证，再做真实任务 71 的无重复生成复验。
- 并行预检：主代理独占 worker、任务台账和集成；独立只读审计代理负责模型注册、评测与数据库发布门调查，不写共享文件。AI 评审、数据库迁移和付费模型调用依赖上述门，按顺序执行。汇合检查为固定评测、定向回归、远端 dry-run 与真实保存读回。现有候选图隐藏要求不因后台调整而改变。

## 2026-11-24 编号 90 以上任务状态同步（追加）

以下是截至本次复核的**研发状态**；旧记录保留为历史，不把局部单测当成线上完成。Owner 均为 Codex；未满足项的下一动作如下。

| 编号 | 状态 | 已观察进度 | 未完成的验收与下一动作 |
| --- | --- | --- | --- |
| 90 项目详情法规 | IN_PROGRESS | 项目页读取路径和条件化参考已接线，定向测试有记录 | 真实项目 11 从已发布库快照读回、切地址及错误态结束 Loading 待验 |
| 91 Sign 6 artwork | IN_PROGRESS | 已定位为同 Sign 素材读取/过滤问题 | 正面图真实资产读回与项目页面验证待做 |
| 93 Survey 逐项尺寸 | IN_PROGRESS | 真实参考标尺换算合同已明确 | 每个 artwork/文字的宽高与 Survey 同图标尺联动实测待做 |
| 94 Sign 3 artwork | IN_PROGRESS | 已定位独立 Artwork 被组合图坐标裁剪 | 修正裁剪并在真实 Sign 3 页面验证完整素材 |
| 95 Sign 4 高度 | IN_PROGRESS | 已定位素材元数据缺高度 | 同照片有效标尺加素材宽高比的高度计算、表格/尺寸线一致性待验 |
| 97 估价保存 | IN_REVIEW | 已实现 schema/migration/RPC/API/客户端 hash 保存读回，本地 32/32 + DB 契约 6/6 通过 | remote dry-run/部署与真实租户 Calculate→刷新→读回验收待做 |
| 98 生成溢出 | IN_REVIEW | 局部 patch 的越界保护回归已过；真实任务 71 已产出日夜候选 | 尚无正式保存结果；与 101 的复核发布门一起真实验收 |
| 100 法规三值 | IN_PROGRESS | Fontana 条件值与项目/Mockup 类型选择代码有定向测试 | 官方来源/适用条件和云端 PUBLISHED 快照读回、三值真实页面验证待做 |
| 101 3D 生成与后台复核 | IN_PROGRESS | 任务 71 已产日夜候选；后台 AI 复核 provider、worker 接线及 service-role SQL 已写，本地相关测试 113/113、typecheck、db:validate 通过 | 模型固定评测与批准、remote dry-run/迁移、任务 71 或新任务实际 AI 复核保存与刷新读回均未完成；候选图继续隐藏 |
| 102 上传文案 | DONE | 生成不再误显示 Uploading，定向及真实生成复验；本地提交 `83c7662` | 无当前阻断；未 push |

- 项目列表状态徽标 / IN_PROGRESS（未编号）：真实 Survey/Mockup/Pricing/Proposal 投影与刷新读回尚待验，不能仅凭 Survey Complete 推进。编号 92、96、99 未在本轮台账中找到对应独立需求，不虚构完成状态。
- 汇合优先顺序：先让 101 通过固定 AI 评测与受控发布门，打通 Mockup 正式图；并行推进 90/100 法规已归档读回和 97 价格持久化；随后逐一做 91/93/94/95 的真实页面测量/素材验证。每个编号通过定向验收后按一任务一提交记录 hash。

## 2026-11-24 编号 101 云端迁移预检（追加）

- OBSERVED：项目固定 Supabase CLI 2.115.0 的 `db push --linked --dry-run` 成功连到与应用 URL 相同的项目 ref，但列出从 2026-09-01 首批平台 SQL 到 2026-11-24 新复核 SQL 的约 80 个待推送 migration；并非仅本任务 113 前滚迁移。按 AGENTS.md 精确清单和无历史漂移门，未执行 `db push`，未改生产 schema/数据。新 113 schema/migration 字节一致，`pnpm db:validate` 退出 0；AI 复核路由仍 `PENDING_EVALUATION`。影响：后台复核无法在真实任务 71 发布。解除条件：授权方式确认生产已存在 schema 与 migration history 的对应关系、取得仅含本次已审查前滚文件的 dry-run 清单，且完成固定模型评测；下一验证动作是只读核对迁移历史与现有结构，不伪造历史、不手工改 schema。

## 2026-11-24 全部编号任务状态再同步（追加）

- Owner Codex / OBSERVED：本节按 1–53 的 2026-11-14 全量快照及此后逐日记录、#55/#56/#60 与 #90 以上最新记录汇总；今天未逐一重跑旧编号验收，历史状态保留。已登记编号共 61 项：`DONE` 15、`IN_REVIEW` 27、`IN_PROGRESS` 18、`DEFERRED` 1。
- `DONE`：2–8、11–14、18、30、41、102。#102 本地提交 `83c7662`，未 push。
- `IN_REVIEW`：1、10、17、19–24、27、29、31、32、35、38、39、44–47、50–53、56、60、98。#60 的 Sign 3 已有正式日夜图及上游读回，但通用无人值守审核与失败后再生的真实验收未闭合；#98 尚无本次受影响 Sign 的正式保存读回。
- `IN_PROGRESS`：9、15、26、28、40、42、43、48、49、55、90、91、93、94、95、97、100、101。#55 的首屏 1 秒目标未获得真实账号达标证据；#90/#100 待已发布法规快照及项目页真实读回；#97 待预算估价持久化；#101 待固定模型评测、仅含已审迁移的 dry-run、正式图保存与刷新读回。
- `DEFERRED`：16，用户已取消独立页面。25、33、34、36、37、54、57–59、61–89、92、96、99 没有可核对的独立编号任务记录，不计入完成数或待办数；同一数字可能出现在 job/版本标识中，不能推成任务。
- 另有未并入上述编号的 UI/功能包：价格设置页（任务 1）、Proposal 规格页（任务 2）、Local Sign Codes 归档（任务 3）、Mockup 缩略图原页面链接（任务 4）均 `IN_REVIEW` 或其后续子项仍在 `IN_PROGRESS`；Calculate/PriceBook（任务 5）`IN_PROGRESS`；项目列表进度徽标 `IN_PROGRESS`。这些名称与 Cleanup/Mockup 同号旧任务不混算。
- #101 新的受限只读核对：生产 job 71 为 `MANUAL_REVIEW` 且已有 DAY/NIGHT 两张候选，来源与 Artwork 仍 current；新 AI 复核表不存在，Model Registry 的专用路由未部署。候选仍隐藏、旧正式图不变。下一动作先整理生产迁移历史差异并完成固定评测，再受控发布和实际读回；不能把本地 113/113 测试当成线上生成成功。

## 2026-11-24 编号 101 复核机制与冻结候选核查（追加）

- Owner Codex / IN_PROGRESS。OBSERVED：受限只读下载生产 job 71 的 clean plate、Artwork、DAY、NIGHT 到本机 `/private/tmp/signflow-review-job71/`，四份内容 SHA-256 均与归档哈希一致；没有更改云端图片、任务或指针。任务 71 的 manifest 有单一 spec/placement，无 composition/cardUpdate，现有候选可作为单元素复核样本。目视发现浅色 Return 配置与可见侧壁效果可能不符；尚无模型结论，不能人工猜为 PASS。
- OUR DESIGN：专用 Model Registry 模板连同四张冻结图和颜色/照明/安装/位置参数送多模态模型，结构化检查 Artwork、旧招牌、DAY 灯光、NIGHT 招牌、场景与 Return；六项全 PASS 且置信度至少 0.95 后，数据库再次检查来源、Artwork/current、内容 hash 和任务版本，再允许内部正式指针更新。多元素 composition/逐卡更新缺少完整对照素材，新增 provider、worker 与 SQL 三层拒绝自动放行；候选继续隐藏。客户可见 Proposal 仍遵守独立的人工接受门。
- 当前 diff 定向验证：复核 provider/worker/server 3 文件 114/114，Web typecheck、目标 ESLint、Prettier、`pnpm db:validate`、schema/migration 字节比对均退出 0。模型元数据网络只读核验在本机报 `TypeError`，未运行付费固定评测、未批准 route、未部署 migration 或真实发布。下一动作：取得可连通的评测执行路径，按冻结正反样本做模型质量/费用报告；先解决远端迁移清单历史漂移，之后只推已审查前滚 SQL，最后复核 job 71 并读回正式图。

## 2026-11-24 编号 90+ 推进（追加）

- Owner WorkBuddy / 本轮按既有唯一台账推进，不在工具任务清单重复建档。并行预检：90/97/100 与 91/93/94/95 及 98/101 三组只读调查完成；写入文件互不重叠，UI 四项共享 `proposal-details-data.ts` 已串行处理；无云端写入、无付费模型调用。
- **94 Sign 3 artwork（IN_REVIEW）**：移除从 composition text-line bounds 推导的 `artworkCrop`，冻结文字行改为显示完整独立素材；`proposal-details-data.test.ts` 9/9 通过。本地提交 `d2b07e9`。真实 Sign 3 页面目视验收仍待 Product Owner；未标记 DONE。
- **101 冻结候选复核（IN_PROGRESS）**：新增 `reviewExistingMockupJob` 与 server 侧 claim/begin/complete existing-review RPC 接线；AMBIGUOUS/IN_PROGRESS/COMPLETE 不调用模型，claim 失败不发布，成功后仅用已冻结 hash 走既有完成门。新增 `mockup-existing-review.test.ts`；相关 4 文件 117/117 通过，Web typecheck、目标 ESLint、`pnpm db:validate`、`git diff --check` 退出 0。仍阻塞于固定模型评测批准、仅含已审前滚项的 remote dry-run 与真实 job 71 读回；候选继续隐藏。
- **90/100 法规（保持 IN_PROGRESS）**：`archive-read/archive-refresh/local-sign-codes/reviewed-source-match/project-overview-local-codes/pricing-settings-http/mockup-visual-review-provider` 7 文件 56/56 通过；本地首屏/条件参考合同成立。未取得云端 PUBLISHED 快照和项目 11 真实页面读回，不标记完成。
- **91/93/95 素材与尺寸（保持 IN_PROGRESS/IN_REVIEW）**：`mockup-dimensions`、`proposal-details`、`proposal-details-data`、`project-overview-local-codes` 等 7 文件 151/151 通过；本地尺寸/比例与完整素材合同成立。真实 Sign 6 Front View 资产、Sign 4 解码比例和逐元素 Survey 标尺联动仍待真实页面验收。
- **97 估价保存（IN_REVIEW）**：本地闭环已实现。新增 schema `114_proposal_budget_estimates.sql` + migration `20261124110000_proposal_budget_estimates.sql`（字节一致），表按组织/项目/sign/photo/generation 唯一，存 pricing_book_version、input_hash（SHA-256 规格+版本）、estimate_json 与 actor/idempotency；RPC `read/save_proposal_budget_estimate` 走 active membership、整数 cents 子项和一致性校验、幂等冲突与跨项目拒绝。新增 `GET/PUT /api/projects/[projectId]/budget-estimate`、客户端 `proposal-budget-persistence.ts`（Calculate 后保存、打开时按当前规格重算 hash 比对，规格或价目表变化即失效，读回金额不采信 DB 值）。定向测试 32/32、DB 契约 6/6、`pnpm db:validate`、Web typecheck、目标 ESLint、`git diff --check` 均退出 0。仍未执行 remote dry-run/部署迁移（历史漂移未清）、未做真实租户页面保存与刷新读回，故不标记 DONE；下一动作：清 dry-run 清单后仅推审查过的迁移，再真实 Calculate→刷新→读回验收。
- **98 生成溢出（保持 IN_REVIEW）**：worker/server 回归 117/117，冻结候选复核链已接；仍无正式保存读回，必须随 101 的模型评测批准与受控迁移后再验收，不重复付费生成。

## 2026-11-26 编号 125 左侧菜单跳转回归检查（追加）

- Owner Codex / IN_PROGRESS。负责人要求验证左侧 Home、Opportunities、Projects、Artwork、Templates、Settings、Help & support 是否均能正常跳转；若异常，定位并修复，不改变已批准的菜单目录或未明示页面内容。验收：每个菜单的 href/点击事件、目标路由响应、选中态和受保护路由未授权行为均有证据；修复后完成定向测试及五视口无溢出/console error 核对。下一动作：先审查共享 ApplicationShell 的链接映射，再用浏览器逐项验证并记录异常边界。

- **125 / DONE / 2026-11-26**：OBSERVED：共享壳层六项菜单的 href 分别为 `/dashboard`、`/opportunities`、`/projects`、`/artwork`、`/proposal-templates`、`/settings`；Help & support 为 `mailto:support@signflow.app`。Chrome 1440px 对六项逐项点击后 URL 与唯一 `aria-current=page` 均正确、无 pageerror；1440/1280/768/390/360 五视口导航可见且零横向溢出；无登录时六目标页仍为 Public workspace，租户页面显示登录/只读提示，未发出写请求。`sidebar-navigation-125.spec.ts` 3/3、共享菜单静态单测 12/12、目标 ESLint、Web typecheck 退出 0。曾有一次 `/dashboard` 首次 404，但同一 3000 实例 12 次直连全部 200、浏览器复跑和本轮完整复验 3/3，路由和编译产物存在；该开发服务瞬态现象没有复现，保留为环境风险，不据此修改菜单。任务仅新增回归测试，菜单和页面未改；下一动作：Product Owner 在使用中若再见 404，记录响应时间与浏览器错误以定位运行实例。

## 2026-11-26 编号 126 创建项目失败（追加）

- Owner Codex / IN_PROGRESS。负责人报告创建项目提示 `Project was not created. Your entries are still here. Trace unavailable.`。验收：定位创建提交的真实失败阶段和安全错误码；有效手工创建仍通过统一 `createProject(command)`，表单输入在失败时保留，成功后项目可读回；不得绕过认证、组织成员资格、地址确认或幂等约束。下一动作：检查新建项目表单/API/服务层日志与现有测试，先补可复现失败用例，再做最小修复和定向验证。

- **126 / IN_PROGRESS / 2026-11-26**：OBSERVED：原始 `Trace unavailable` 文案来自 `new-project-form.tsx` 中未分类异常的兜底渲染；正常 API 的 401 会携带 `x-trace-id` 和 JSON 错误码。新增网络失败、非 JSON、JSON `null` 的定向用例；`null` 用例先失败为未分类 `TypeError`，修复后转为带 HTTP 状态和 trace 的 `PROJECT_CREATE_RESPONSE_INVALID`；地图上传同样处理。未知异常现在标出 DETAILS/MAP_UPLOAD/COMMAND_ASSEMBLY/API_REQUEST 阶段；路由跳转从创建请求的 `try/catch` 移出，避免创建已成功却误报未创建。`project-client/project-http/project-creation-feedback` 44/44、Web typecheck、目标 ESLint、模拟创建的 Playwright 1/1 退出 0。**未完成真实用户登录态的创建及读回验证**；下一动作：取得新错误码/Trace 后定位对应阶段并完成真实创建读回，不将模拟 API 通过作为完成证据。

- **126 / IN_REVIEW / 2026-11-26**：Product Owner 在刷新后回复“已经能创建”，说明本机手工创建动作已恢复；当前仍缺新项目 URL、刷新后读回和具体旧异常原因。浏览器回归 `project-create-error-126.spec.ts` 使用模拟 502 JSON `null`，已验证错误码/Trace 显示且表单保留，1/1 通过；该模拟不代替真实读回。下一动作：按负责人新项目 URL 只读核验重新打开，再定向提交 #126 代码和证据。

- **126 / DONE / 2026-11-26**：Product Owner 提供新项目 `/projects/12?stage=details` 并确认可创建。对唯一已核对生产项目的限定只读 SQL 返回 `app.projects.id=12`、`origin=MANUAL`、关联 `site_count=1`；证明创建命令持久化及站点可关联，未输出完整地址或身份。前端错误分类修复覆盖网络、非 JSON、JSON `null` 和地图上传，成功路由跳转不再被创建失败 catch 误报；44/44 定向单测、Web typecheck、目标 ESLint、模拟成功/异常浏览器各 1/1 通过。旧异常的精确运行时原因因当时无 Trace 无法追溯，保留诊断限制；本次真实重试和数据库读回满足手工创建验收，未执行额外生产写入。

- **127 / DONE / 2026-11-27（负责人验收）**：负责人明确确认真实 `nitenyt-logo.jpg` 去背效果可接受。交付原生 RGBA 透明 PNG 及深蓝对照预览；裁切后重新打开、点选残余底色、预览确认再保存的五视口浏览器用例均通过（首轮 4/5，768px 遇 Next.js dev 模块热更新错误，单例复跑 1/1），像素单测 7/7、Web typecheck、目标 ESLint、diff check exit 0。真实租户 Storage 写回未单独执行；浏览器用例拦截写入并验证上传 PNG 的 alpha。下一次真实编辑可作生产读回观察，不影响已验收的去背效果。
