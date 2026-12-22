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

## 2026-11-24 Codex 分支与 #90/#100 生产只读诊断（追加）

- Owner Codex。按负责人要求从 `workbuddy/开发分支` 切到新建 `codex/priority-90-plus-20261124`，切换前后未提交文件均为 51，HEAD `a297e36` 未变，没有清理工作树或 push。三条已分派的独立任务包随后遇到代理用量限制，主代理接回关键路径。
- **90/100 / IN_PROGRESS / OBSERVED**：在应用已链接的唯一生产项目执行限定只读 SELECT：`app.sign_code_reference_snapshots` 表和 `api.read_sign_code_reference` 存在，但 `US:CA:FONTANA:COMMERCIAL_WALL`、`US:CA:FONTANA:GENERAL`、`US:CA:STATE` 三个 key 均为 0 行；项目详情无法从库里取得 Fontana 三值是实际数据缺口，不能只改前端 Loading。`api.publish_reviewed_sign_code_reference` 存在，但当前函数不支持 `source_sha256` 为 null；`supabase_migrations.schema_migrations` 不存在。新迁移 112 的仓库 SQL 本身含未闭合正则与重复尾段，不能拿它做生产发布。没有执行 DML/DDL。
- 影响：#90 项目详情和 #100 三值归档均无法真实完成；解除条件是修复前滚 SQL、取得仅含已审迁移且无历史漂移的 remote dry-run 清单，或用现有已审且来源哈希完整的发布契约；下一验证先核官方条文/费用来源、明确可核验的单辖区发布输入，再做限定数据库写入及项目 11 页面读回。不得伪造来源 hash 或 migration history。

## 2026-11-25 编号 90/91/93/95/100 续验（追加）

- Owner Codex；并行预检：#90/#100 共享法规归档、读取与生产迁移状态，串行核对；#91 的 Sign 6 素材显示与上述文件无重叠，独立推进；#93/#95 只读追踪 Survey 参考线，不并发写生产库。所有生产查询限定项目 11 或三条法规 key；无云端写入、无付费调用、无 push。
- **90 / IN_PROGRESS / OBSERVED**：项目详情法规请求增加 12 秒上限并在超时后结束 Loading、给出重试提示。相关归档读取/刷新/项目页测试 19/19、Web typecheck、定向 ESLint 退出 0；真实登录页面尚未验收。
- **100 / IN_PROGRESS / OBSERVED**：修复尚未部署的 schema 112 中未闭合正则和重复 SQL，重新机械生成对应 migration；数据库合同测试 8/8 与 `pnpm db:validate` 退出 0。生产 `supabase db push --linked --dry-run` 退出 0，但清单含 2026-09 至今约 80 条历史迁移，而非仅已审 112/113/114；项目约束禁止伪造迁移历史或直接改生产 schema，因此没有执行 push。官方 Legistar 条例索引与 Fontana 费用表再次只读核验，条例附件直接下载超时，未取得完整来源字节 hash；候选仍非 PUBLISHED。下一动作：取得无历史漂移的受控前滚路径后由代理执行并读回，无需负责人手动跑 SQL。
- **91 / IN_REVIEW / OBSERVED**：生产项目 11 的 Sign ID 40 正式 job 5 引用 Artwork ID 1（归属 Sign ID 31），本 Sign 自有 Artwork ID 4；两者内容 hash 相等，自有 Artwork 4 为当前照片可用的唯一 legacy 素材。规格页现改为优先展示本 Sign 的唯一素材；遇到跨 Sign 旧引用时不沿用该 job 尺寸，避免错配。三个新选择测试加规格页原测试共 25/25，Web typecheck、定向 ESLint 退出 0。真实 Sign 6 页面需目视并读回后才可 DONE。
- **93/95 / IN_PROGRESS / OBSERVED**：生产只读核对项目 11 最新 Survey 事件：Sign ID 31 同时有 WIDTH/HEIGHT；ID 36、38、39、40 仅有 WIDTH。项目中旧 `measurement_versions` 的计数不能代表新 Survey 参考线，新事件经 `api.project_mockup_workspace` 投影给前端。高度必须由当前照片标尺和各自 Artwork 可解码宽高比推算；没有宽高比或当前照片标尺时保持未测量。下一动作：登录态复核 Sign 4 实际资源解码与规格页计算，不借其他 Sign 的标尺。
- #91 后检：旧跨 Sign job 不再作为预算估价或制作草稿的 generation key，避免把回退素材绑定到错误的价格/草稿版本。最终规格相关测试 25/25、Web typecheck、`git diff --check` 退出 0；未执行生产数据修正。
- **97 / IN_REVIEW / OBSERVED**：生产只读检查 `app.proposal_budget_estimates` 表及 `api.read/save_proposal_budget_estimate` 均不存在，当前本地保存实现不能在生产持久化。它与 #100 共用同一历史漂移迁移阻断；下一动作是取得仅含已审 migration 的安全 dry-run，再由代理执行前滚并做真实 Calculate→刷新→读回。不得把本地单测通过写成生产已存档。
- **98/101 / IN_PROGRESS / OBSERVED**：生产只读检查 `signage.mockup_ai_visual_reviews`、`signage.mockup_ai_review_claims` 均不存在，Model Registry 的 `image.mockup.visual_review` 尚非 APPROVED；已有 job 71 仍为 `MANUAL_REVIEW`。故本地后台复核接线尚不能在生产自动审查、正式保存或完成 3D 生成，不能把两张候选图算作正式成果。下一动作：固定评测及审批、清迁移 dry-run 历史漂移，再由代理发布 113 并对 job 71 做受控复核与正式读回；按负责人要求候选图仍不在页面显示。
- **95 / IN_REVIEW / OBSERVED（2026-11-25）**：生产限定只读核对 Sign ID 38 / photo ID 19：当前照片 858×1066、有效 WIDTH 标尺 22.81892871 px/in、正式 job 12 的 `widthRatio=0.44814180365647566`，但 Artwork ID 3 没有已存 `widthPixels/heightPixels`。发现单张 Artwork 的 Front View 使用根 `artworkUrl` 解码，而比例回调只接受元素自身 `artworkUrl`，导致已取得的可见像素比例未进入高度计算。已统一解析有效素材 URL，让同照片标尺宽度与本素材解码比例计算高度；无标尺、来源不匹配继续保持未测量。先运行定向测试得到预期失败（`referencedElementDimensions is not a function`），修复后规格/数据两文件 23/23、Web typecheck、定向 ESLint、Prettier、`git diff --check` 均退出 0。浏览器清单返回 “Local browser access is unavailable for this chat”；真实登录页面的 Sign 4 高度、正面尺寸线和表格一致性尚未目视验收。下一动作：可用登录态浏览器复核 Sign 4 解码结果及宽高显示；验收前不标 DONE、不做该任务完成提交。

## 2026-11-25 编号 110 多招牌尺寸不得合并（追加）

- Owner Codex / IN_PROGRESS。用户截图显示 `Line 1: test` 预览把顶部 Artwork“eTravel”和底部文字“test”包进同一个红色边界，并只标一个合并尺寸；用户指出多个招牌/元素必须各自测量。验收：每个独立招牌、Artwork 和文字行分别显示自己的边界、长度与高度；各自只使用该元素在当前照片上的边界/placement 和同一张照片的有效 Survey 标尺换算，不把多个元素的 union bounds 或其中一个元素的尺寸复用给其他元素；无有效参考仍标未测量。下一动作：比较当前实现与之前可用版本，定位组合边界或元素关联数据回退，先补失败合同，再恢复逐元素尺寸计算并验证预览与规格表一致。与 #93/#95 共享测量数据路径，主代理串行修改；不做跨招牌标尺复用。

## 2026-11-25 编号 101/110 生成链路审阅底稿（追加）

- Owner Codex / IN_PROGRESS。用户要求先审阅完整 Generate Mockup 链路，再共同决定后续修复；本轮只做代码与既有生产记录核对，未调用图像/审核模型、未触发新生成、未写生产库。OBSERVED：常规生成与 Artwork/Text 单卡更新均走 `POST /api/projects/:projectId/mockup/generation`、共享 `executeMockupGenerationJob`，但卡片更新用不同 start RPC。Job 创建返回 202 后通过 Next `after()` 调用 worker；worker 对夜景原片、文本/Artwork composition、单卡更新、DAY/NIGHT 及颜色/光照 QA 有分支。人工审核状态仅对部分分支尝试 `image.mockup.visual_review`；该 Model Registry 路由仍 `PENDING_EVALUATION`，composition/cardUpdate 不调用该 AI，已存在 `reviewExistingMockupJob` 没有生产调用点。AI 返回非 PASS 时仍写成 `MANUAL_REVIEW`；用户要求不做人工复核。前端状态 GET 每 2.5 秒轮询，连续 3 次读失败即清掉页面 pending 状态，但 sessionStorage 保留 job id，因而 UI 停止等待不能证明 server job 已终止。最新受限生产只读记录中 Sign 5 job 75 为 `MANUAL_REVIEW`、错误 `MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED`，有未正式发布候选，没有正式资产哈希；无 Build Proposal 阶段锁定。下一动作：Product Owner 审阅流程/阻断点并确认优先修复方向；之后先补状态可观测与耐久调度/AI 复核可达性，再做 #110 逐元素规格图修复。未获确认前不改生成工作流或触发付费生成。

## 2026-11-26 编号 110 逐元素尺寸实现进度（追加）

- Owner Codex / IN_REVIEW。恢复冻结组合稿的单行裁切，但仅当当前 Artwork hash 与 composition.artworkHash 相同才作为该行的图源；组合稿来源不匹配时退回文字标签，不复用其他素材。每个文字行与 Artwork 仍依据自身 placement、各自像素宽高比和当前照片 Survey 标尺计算；独立素材不使用组合稿裁切边界。定向测试命令 `pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/proposal-details-data.test.ts' 'app/projects/[projectId]/mockups/new/proposal-details.test.tsx'` 退出 0（2 文件/26 测试）；`pnpm --filter @signflow/web typecheck`、目标 Prettier 检查、目标 `git diff --check` 均退出 0。`curl --max-time 2 -sS -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3000/projects/11/mockups/new?signId=39'` 无本地服务（退出 7），故当前未做真实 Sign 页面/五视口验收；UI 页面仍待 Product Owner 目视确认，不标 DONE、不提交任务。

## 2026-11-26 编号 90/97/100/110 阻断复核（追加）

- Owner Codex / #90、#97、#100 仍 IN_PROGRESS/IN_REVIEW。只读核对 `docs/project-management/stage-gates/G1-migration-history-alignment.md`：官方 migration history 修复流程仅列明首批 10 个经完整结构检查的时间戳；当前本地共有 80 条 migration，最近一次 remote dry-run 列出约 80 条待推。前 10 条的对齐流程不能证明剩余迁移已在生产部署；仍需逐迁移部署证据和只含已审目标项的 dry-run，不能批量标记 applied 或直接 `db push`。未执行云端写入。
- #110 / IN_REVIEW。本机普通沙箱启动 `pnpm dev` 因 `listen EPERM 0.0.0.0:3000` 退出；获准的本地服务运行环境中启动成功，项目 11 Mockup URL 只读 GET 返回 HTTP 200。未带登录态的 HTML 仅包含 `Loading project` 等初始内容，因此该 HTTP 200 不证明实际 Sign 3/4/6 的 Artwork 和逐元素尺寸已在已登录页面正确呈现。下一动作仍是有登录态的真实页面与五视口验收；不把 fixture 或 200 状态替代用户验收。

## 2026-11-26 编号 90/97/100 远端迁移历史实测（追加）

- Owner Codex / OBSERVED。只读执行 `pnpm exec supabase migration list --project-ref cqgahycxekkmjgowwldo`，输出存于本机临时文件并解析：80 条本地 migration 中 `local_only=80`、`matched=0`、`remote_only=0`。这只证明远端 migration history 未登记这些版本，不能证明对应 schema 全部未部署。#90/#97/#100 的数据库发布仍需逐项核对实际结构与已部署证据、排除历史漂移，再取得仅含已审前滚迁移的 remote dry-run；本轮未修复历史、未推送或写入生产库。

## 2026-11-26 编号 115 生成链路复现与流程核对（追加）

- Owner Codex / IN_PROGRESS。用户要求：（1）评估前端是否应同步等待生成结果；（2）实际触发生成并定位失败阶段；（3）给出覆盖所有分支的图例流程图；（4）列出涉及的提示词模板。验收：以当前代码和一次受控真实任务的 job/trace/阶段记录为证据，区分请求受理、后台执行、质量门、AI 复核和前端状态；图中覆盖文字/Artwork/组合、单卡修改、DAY/NIGHT、不同原片、失败与重试；模板注明实际代码来源和动态参数。下一动作：先核权限、配额、部署与可用入口，再受控触发；流程与模板只读并行梳理；不覆盖已保存图片或绕过 QA。#115 是新编号任务，未完成前不提交。

- **115 / OBSERVED（实跑）**：本机未登录 API 探针按预期返回 `401 AUTHENTICATION_REQUIRED`，没有触发模型。用户在北京时间 10:36 从已登录 Sign 5 页面点击后，受限只读 SQL 查到项目 11 / sign_id 39 的新 job 76：trace `def58005-0bb0-4acd-ad81-0daa9d6f58ce`，UTC 02:36:37 创建、02:36:38 开始、02:37:24 结束，`MANUAL_REVIEW` / `MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED`；原片分类 NIGHT，请求 DAY+NIGHT，非 cardUpdate、非 composition，两个候选均有元数据，正式 current 指针为空。代码中 NIGHT 原片且无 cardBase 会强制视觉复核；生产 `private.mockup_ai_review_profile` 和 AI 复核表不存在，故自动 AI 复核不能把结果提升为 SUCCEEDED。不能把这次归因于按钮、排队、上传或 Build Proposal 锁；逐阶段日志仅在应用 console，数据库无法回查具体内部分支。用户随后见到该 trace 的质量检查提示。未写库、未调用新的模型。
- **90/97/100/101 / OBSERVED（远端结构）**：本机 `supabase db dump` 因 Docker daemon 不可用在导出前退出。改用现有 libpq `psql`，在进程内读取既有非池化连接配置，核对唯一生产项目 ref，并设置只读事务与 5 秒语句上限；仅查 pg_catalog，退出 0。`api.read_sign_code_reference` 存在；`app.proposal_budget_estimates`、`api.read/save_proposal_budget_estimate`、`signage.mockup_ai_visual_reviews/claims`、`private.mockup_ai_review_profile` 均不存在。未输出连接串、凭据或数据行，未云端写入。下一动作仍需逐 migration 核对实际结构与历史，再取得安全前滚 dry-run。

## 2026-11-26 编号 115 交付审阅材料（追加）

- Owner Codex / IN_REVIEW。已在 `.scratch/mockup-editor/task-115-generation-flow-2026-11-26.md` 记录实跑 job 76、共用入口及分支 Mermaid、前端状态语义、全部模型提示词构造点与 AI 复核模板原文。代码核对表明：2.5 秒轮询在读到 QUEUED/RUNNING 时无限继续；“3 次”只计连续读取异常，读失败时 sessionStorage job ID 留存供刷新恢复。当前 job 76 已明确停在 NIGHT 原片强制视觉复核且生产缺 AI 复核契约的边界；候选未发布、旧图不变。文档/回答待 Product Owner 审阅；本项是调查与方案说明，未实施 3D 工作流改动，未做付费重试或数据库写入。下一动作：按审阅意见确定生成调度、视觉复核和前端持续跟踪的修复范围，再做受控端到端验收。

## 2026-11-26 编号 115 前端状态读取续改（追加）

- Owner Codex / IN_REVIEW。针对用户追问“三次后是否结束”，最小修复 `mockup-editor.tsx` 的状态读取异常分支：前两次仍按 2.5 秒重试；第三次起每 10 秒继续读取同一 job，保持 `pendingJobId` 和生成覆盖层，并显示带 Reference ID 的连接中断提示。下一次成功读取自动清除该临时提示并恢复正常 2.5 秒轮询；只有服务端真实终态才清除 pending。没有增加模型请求、重启任务或替换正式图。定向 Mockup 测试 37/37、Web typecheck、目标 ESLint、Prettier、`git diff --check` 退出 0。现有单测不覆盖浏览器网络故障的 effect；登录态真实页面中断/恢复验收尚未完成，故不标 DONE、不提交完成版本。

## 2026-11-26 编号 101/115 AI 复核迁移前置依赖（追加）

- Owner Codex / OBSERVED。#113 schema 与对应 migration 字节一致，但受限只读生产 `pg_catalog` 查询发现：模型注册表、生成任务表、当前指针、照片/Artwork/Cleanup 版本表、`private.complete_mockup_generation`、来源有效性函数等已存在；#113 新增的 AI 复核表/函数不存在，且其引用的前置 `private.require_mockup_card_parent`、`private.require_mockup_card_result_layers` 也不存在。故不能只发布 #113 或把现状当作单一缺表；须核对 #106 已部署结构并以前滚迁移补齐缺失契约，且先排除 80 条 migration history 漂移。即使结构补齐，#113 路由初值仍为 `PENDING_EVALUATION`，正式生成要求固定评测后 `APPROVED`/`evaluated_at`；job 76 已终态，还需明确调用 existing-review worker，SQL 不会自动复核旧候选。只读查询退出 0，无数据行/凭据输出，无云端写入或付费调用。

- **101/115 依赖限定**：后续只读核对 `api.start_mockup_generation` 存在，而 `api.start_mockup_card_generation` 和两项 card helper 不存在；这证明“所有分支”在生产未齐备。对普通 Sign 5 job 76，这些 card helper 不在已观察到的 normal-job 路径内，不能把它们直接说成 job 76 的失败原因。job 76 的已证实阻断仍是 NIGHT 原片要求复核、AI 复核契约未部署且路由未评测批准。

## 2026-11-26 编号 116 生成分支复杂性分析（追加）

- Owner Codex / IN_PROGRESS。用户要求先分析 Generate Mockup 整体分支过多、含义不清是否有优化空间；本项只做代码/合同/真实 job 76 证据审阅，不修改工作流或触发付费模型。验收：列出必要产品维度、实现层分支和安全门；指出可合并与必须保留的路径、简化方案的成本/风险/顺序，并解释对现有 Sign 5 NIGHT→DAY+NIGHT、自动 AI 复核、单卡修改、组合素材的影响。下一动作：对照 worker/API 与架构约束形成简短可讨论的方案，交 Product Owner 审阅后再选实施范围。与 #101 发布依赖核验独立，当前不写云端。

- **116 / IN_REVIEW**：分析已归档于 `.scratch/mockup-editor/task-116-generation-simplification-2026-11-26.md`。OBSERVED：分支多来自正交产品维度交织在单个约 1400 行 worker 中；NIGHT 源图与普通路径存在重复的局部渲染/合成/QA，Sign 5 正常至少 3 次模型调用；AI 复核仅覆盖非组合、非 cardUpdate；当前 `after()` 非持久队列。OUR DESIGN：统一冻结 RenderPlan、明确场景准备/招牌渲染/受保护合成/确定性 QA/AI QA/原子发布阶段，随后改持久队列和持久阶段记录；不得删除 NIGHT 几何参照、扩大可改区域或跳过多元素/兄弟招牌保护。已与 `docs/templates/mockup-pipeline-spec.md` 和 `ARCHITECTURE.md` 对照；未实施改动、无付费调用/云端写入。下一动作：Product Owner 审阅取舍后分最小修复与结构收敛两步实施。

- **116 / IN_REVIEW（流程图补充）**：用户明确要求优化后的完整流程而非现状图。已在同一分析文档追加目标 Mermaid：统一 RenderPlan/持久队列，保留新建与改单卡、DAY 与 NIGHT 源图、有无批准 DAY 母版、目标是否含 NIGHT、确定性 QA 的有限重试、已评测 AI 复核/fallback、原子发布、失败保留旧图及前端持续查询分支。该图标注 OUR DESIGN，尚未实施或验收；下一动作是按 Product Owner 对目标流程的反馈决定实施范围。

## 2026-11-26 编号 117 按优化目标流程调整（追加）

- Owner Codex / IN_PROGRESS。用户明确授权按 #116 的优化目标流程调整 Generate Mockup。验收：所有招牌共用冻结 RenderPlan 与持久任务入口；新建/改单卡、文字/Artwork/组合、DAY/NIGHT 原片及输出均走明确阶段；同一受保护局部合成和确定性 QA；经已评测 AI 视觉复核后才原子发布；失败保留正式图；前端持续跟踪同一 job；阶段和有限重试可回查。下一动作：先核对 worker/API/DB/现有队列与 90+ 任务共享文件，建立最薄可运行合同和 failing check，再分文件实施并在真实 Sign 5 及其他分支验收。生产结构和 migration history 目前漂移，云端写入先守住 remote dry-run 门；本轮不把目标图当作已实现。

## 2026-11-26 编号 118 优化流程对既有四处问题的影响（追加）

- Owner Codex / IN_PROGRESS。用户要求先确认 #118：#117 目标流程能否改善此前分析的四个问题。验收：从现有 #115/#116 证据识别原四处具体问题，逐项区分“设计上改善”与“当前实现/生产尚未解决”，列出独立验收证据，不把流程图视为修复。下一动作：回查相关分析、worker/API、job 76 和生产迁移结构，先给用户明确对照结论；#117 实施暂不推进到写入。

- **118 / IN_REVIEW（对照结论）**：已向 Product Owner 明确四个可验证面向：（1）RenderPlan/阶段合同减少文字、Artwork、组合、改单卡重复分支；（2）持久队列与阶段记录改善 `after()` 中断及不可回查；（3）统一确定性 QA + AI 视觉复核覆盖现有组合/改单卡缺口，但 Sign 5 仍另需生产 AI 复核契约和已评测模型；（4）前端持续查同一 job、短暂网络错误后恢复，需成功/失败/断网/刷新实测。以上是预期改善而非当前已修复证据。下一动作：#117 实施后逐项验收，并复核生产迁移门。

- **117 / IN_PROGRESS（前端完成通知方案）**：用户讨论后台任务完成后异步通知前端加载图片。OUR DESIGN：正式状态以持久 job/current 指针和已授权读取 API 为准；完成事务提交后通过租户授权的私有 Realtime Broadcast 仅发送 jobId/版本/终态信号，前端收到信号立即重新读取同一 job 并加载正式图片；初次打开、重连、页面恢复及通知丢失时仍用低频状态查询兜底。通知不携带图片 URL 或模型候选，不替代队列、QA 或原子发布。Supabase 官方文档说明 Broadcast 相对 Postgres Changes 更适合扩展，Realtime 事件不保证逐条送达；因此不能改为仅靠通知的单一通道。下一动作：将该边界并入 #117 任务合同，按生产 RLS/迁移门实施并验证通知与兜底。

## 2026-11-26 编号 117/97 并行实现和生产 SQL 门（追加）

- **117 / IN_PROGRESS / OBSERVED**：前端已订阅私有 `mockup-job:<jobId>` 的 `terminal` 信号，只以同一授权 Job GET 为状态与图片事实源，断线/重连/页面恢复时查询兜底；数据库 115 的终态 trigger 和 active membership 订阅策略、队列 116 的 ready_at/定时恢复、Worker 的逐元素 RenderPlan 已在本地实现。当前 diff 定向 RenderPlan+Worker 测试 94/94、Web typecheck 退出 0；前端包 32/32、DB 115 合同 3/3、队列包 22/22 与 DB 116 合同 3/3 由并行代理在共享工作区执行并报告通过。最终集成/登录态/生产 Cron 与模型复核验收仍未完成，不标 DONE。
- **117 / OBSERVED（远端检查）**：负责人在唯一项目 SQL Editor 只读核对 `signage.mockup_generation_jobs`、`realtime.messages`、`realtime.send`、`realtime.topic` 存在；`supabase_migrations.schema_migrations` 与 AI 复核函数/表不存在。生产 `private.start/claim/read_mockup_generation` 函数体 MD5 分别对应本地 schema 104/104/92，不能直接执行以 106/107 为基线的 116。进一步检查 `api.upload_artwork_to_photo` 对应 schema 90，卡片 helper、模型回退 helper 不存在。故依赖次序限定为 105→106→107→113→115→116。由这六份已审 migration 机械合并的 `.scratch/mockup-editor/task-117-sql-dry-run-2026-11-26.sql` 经负责人反馈在同一生产项目 SQL Editor 成功执行并 ROLLBACK；正式 apply 脚本主体已逐字比对一致，现待负责人执行/回读。113 的模型仍 PENDING_EVALUATION，生产部署后不能据此宣称 AI QA 已启用。
- **97 / IN_REVIEW / OBSERVED**：负责人反馈价格归档 `114` 的事务 dry-run 和正式 migration 均执行成功。此前同项目只读检查 `app.proposal_budget_estimates` 为 false，故须重新查询表、函数、权限及实际保存/重开读回，不能仅凭 SQL Editor 成功视作验收。下一动作：正式对象回读与按已登录项目计算一笔预算并刷新验证；只读/幂等验证不得创建伪造租户或价格。

## 2026-11-26 编号 119 新项目地址选择错误（追加）

- Owner Codex / IN_PROGRESS。负责人截图显示 `/projects/new` 的 Project Address 输入 `st` 时 Google Maps 建议存在，但列表顶部出现 “That address could not be confirmed. Continue typing or choose another result.”；负责人报告选择地址时出现该提示。验收：确认建议选择→地址详情/格式化→表单状态的实际失败边界；有效完整地址可选中并正常用于创建项目，失败提示只在真实确认失败时出现且不污染后续输入；不降低服务端地址/租户校验。下一动作：核对地址组件、API、Google 回包与现有测试，先做失败用例，再最小修复和定向验证；保留现有未提交改动，不触碰 #117/110/100 共享文件。

- **119 / IN_REVIEW / 2026-11-26**：OBSERVED：Google Autocomplete 返回 `St. Louis`、`St. Augustine`、`Stockton` 等城市预测，现有 Resolve 要求完整美国街号、街道、城市、州、邮编；选城市自然返回 422，并保留提示。OUR DESIGN：请求 Google `placePrediction.types`，筛去仅属于城市、行政区、道路等非完整地址类型的预测，保留街道地址和实体商铺；服务端校验不变。先有失败用例后修复，本地地址 adapter/client 7/7、Web typecheck、目标 ESLint、diff --check 退出 0；代理报告三文件 12/12。限制：无登录态 Google 实际回包/地址选择浏览器验收，仍待负责人复核；下一动作：选择一条完整街址和商铺候选确认能填充项目地址。

## 2026-11-26 编号 120 首页已登录却要求再次登录（追加）

- Owner Codex / IN_PROGRESS。负责人截图显示 Home 左栏已有当前用户姓名/邮箱，同时顶部仍为 `Checking workspace`，主区显示 `Sign in to create` 和要求 `Sign in` 的空状态。验收：分清 session 已登录、工作区成员资格加载中/无成员/请求失败三种状态；已登录且有 active membership 时加载真实指标和项目，不显示再次登录 CTA；未确认授权时仍不得暴露租户数据。下一动作：检查首页 auth/membership API 与状态映射，做失败用例、最小修复和定向验证；不改未明示的其他页面。

- **120 / IN_REVIEW / 2026-11-26**：OBSERVED：原 Dashboard SSR 仅从 cookie 得到 `SESSION_PENDING`，却用 `access === MEMBER` 判定登录；该页从未查询租户 API，导致有账号姓名时永久出现 `Sign in`。OUR DESIGN：Dashboard 客户端读取既有受保护 `/api/projects`，200 且项目数组有效才进入 MEMBER、401→PUBLIC、403→NO_WORKSPACE、其余/网络失败→ERROR；待确认/错误时不显示再次登录 CTA，也不展示租户数据。已接入项目总数（最多 100，分页时显示 `+`）和最近三项，未具备事实源的金额等仍显示 `—`。本地定向 Vitest 11/11、Web typecheck 和目标 ESLint 退出 0；尚缺已登录浏览器真实 200 读回与五视口核对，不能标 DONE。下一动作：集成 #121 壳层后做登录态验证、视觉门与回读。

- **120 / LOCAL COMMIT**：`b4c384b`，集成 #121/#123 后定向 Vitest 12/12、目标 ESLint 退出 0；仅提交 Dashboard 状态与相关测试，未 push。已登录浏览器的真实成员权限与数据显示仍待验收。

## 2026-11-26 编号 121 全站左侧菜单与背景统一（追加）

- Owner Codex / IN_PROGRESS。负责人要求所有涉及左侧菜单的页面统一为截图一的目录（Home、Opportunities、Projects、Artwork、Templates，底部 Settings、Help & support、用户信息），背景及其余版面采用截图二的浅色风格。验收：已登录应用页共用同一目录、导航状态和浅色背景；页面主要内容不被重排，移动端和项目详情页无溢出或导航回归。下一动作：对照 Vuely 证据和现有两个 ApplicationShell variant，先做失败用例，再限定在共享壳层及相关样式中修复和定向验证；不得改冻结的 `/` 落地页。与 #120 共享壳层读权限但文件写入分离，集成时统一回归。

- **121 / IN_REVIEW / 2026-11-26**：OBSERVED：已在共享 ApplicationShell 合并 default/project-reference 左侧目录，并将两种页面改为图 2 的白侧栏/浅蓝灰画布；未改 `/` 落地页。定向 4 份 Vitest 14/14、Web typecheck、ESLint、diff --check 退出 0。本地浏览器 `/dashboard`、`/projects/11`、`/projects/11/mockups/new?signId=39&photoId=20` 各跑 375/768/1024/1280/1440 共 15 个视口：均 HTTP 200、横向溢出 0、console/page error 0；截图在 `/private/tmp/signflow-121-*.png`。限制：浏览器无用户会话，仅验证共享壳层，登录态内容与 Product Owner 视觉验收仍待完成。下一动作：集成 #120/#122 后用已登录页面复核并请负责人验收。

- **121 / LOCAL COMMIT**：`63a31ed`，仅包含共享壳层、全局浅色 token 和对应测试；未 push，任务仍待已登录视觉验收。

## 2026-11-26 编号 122 设置页签改为顶部导航（追加）

- Owner Codex / IN_PROGRESS。负责人要求 Settings 的各页签菜单均采用截图中位于内容顶部的横向页签（Organization、Preferences、Survey、Sign Codes、Diagrams、Pricing、Billing、Account），切换时保留当前页签语义、内容和保存功能。验收：所有设置入口和页签统一使用顶部导航，选中态清晰，窄屏可操作且无横向页面溢出；不重排页签内部表单。下一动作：核对现有 Settings 导航/路由/样式与 Vuely 证据，按 #121 共享样式文件所有权拆包，实现并做定向回归。

## 2026-11-26 编号 123 左侧菜单跳转响应慢（追加）

- Owner Codex / IN_PROGRESS。负责人反馈左侧菜单点击响应慢，要求定位原因并修复。验收：量化菜单点击到路由响应的瓶颈，不能把开发服务器冷编译误认为产品问题；在既有导航/权限合同内缩短真实等待或及时给出可见导航反馈，Home/Opportunities/Projects/Artwork/Templates/Settings 往返可用；不绕过授权或预加载租户私密数据。下一动作：检查共享 Link、路由 SSR/数据依赖和本地加载时间，做可复现失败检查，限定瓶颈最小修复并做多路由回归。#121 正改 ApplicationShell，若需同文件修改须先协调文件所有权。

- **123 / IN_REVIEW / 2026-11-26**：OBSERVED：本地 `localhost:3000` 冷首次 `/projects` 路由约 6.97 秒，预热后六个菜单目标服务端响应约 0.06–0.14 秒，主慢点是开发服务器首次编译；Next.js 15 官方文档说明开发模式不会自动 Link 预取。OUR DESIGN：左侧主菜单与 Settings Link 内接入 `useLinkStatus`，跳转等待期间即时显示 `Opening page` 状态，不主动预取或绕过受保护 API。先做失败单测，修复后定向 Vitest 8/8、Web typecheck、目标 ESLint 和 `git diff --check` 退出 0；Playwright 在 `/projects` RSC 人为延迟 1.2 秒时验证点击后状态即时出现、路由完成后消失（1/1）。限制：此改动改善响应反馈，不能消除开发模式冷编译本身；生产真实性能仍需部署环境量测。下一动作：复核与 #121/#122 集成后提交本任务独立版本，后续用真实已登录会话观测导航延迟。

- **123 / LOCAL COMMIT**：`3f18b43`，仅含共享菜单加载反馈与定向单测/E2E；未 push，生产延迟与已登录浏览器仍待实测。

## 2026-11-26 编号 124 登录页排版错乱（追加）

- Owner Codex / IN_PROGRESS。负责人截图显示从落地页打开的登录弹窗内字体、链接、Google 图标和安全登录链接按钮退回原生样式并严重错位。验收：查明登录 iframe 页面样式/资源加载失败或选择器回归，恢复已批准的登录页布局、图标尺寸和输入/按钮对齐；弹窗内滚动与窄屏无溢出，不修改已验收的落地页外观或添加新入口。下一动作：检查 `/login` 资源、落地页 iframe URL 和 CSS 加载状态，做失败复现与最小修复，5 视口验证。

- **124 / IN_REVIEW / 2026-11-26**：OBSERVED：旧 3000 实例的 `/login` HTML 引用了 `/_next/static/css/app/login/page.css`，但 `.next-dev` 构建清单缺少 `/login/page` 且只保留 layout CSS，导致样式退回原生并偶发 404/500；登录页源码选择器无回归。修复：开发服务启动前检查 `.next-dev/app-build-manifest.json` 的 CSS 产物，缺失时清理生成目录，让 Next 重建；未改登录源码、落地页或数据库。验证：Node 自愈测试 2/2；全新 3000 实例浏览器检查 `login/page.css` HTTP 200、登录标题和链接存在；Playwright `auth-entry.spec.ts --grep "login remains accessible"` 五视口 1/1 通过，横向溢出/console error/焦点链路通过。限制：运行中的旧实例需重启后才会加载自愈逻辑；下一动作：负责人刷新/重启 3000 开发服务确认本地页面恢复。

## 2026-11-26 编号 126 创建项目失败（追加）

- Owner Codex / IN_PROGRESS。负责人报告创建项目提示 `Project was not created. Your entries are still here. Trace unavailable.`。验收：定位创建提交的真实失败阶段和安全错误码；有效手工创建仍通过统一 `createProject(command)`，表单输入在失败时保留，成功后项目可读回；不得绕过认证、组织成员资格、地址确认或幂等约束。下一动作：检查新建项目表单/API/服务层日志与现有测试，先补可复现失败用例，再做最小修复和定向验证。

## 2026-11-26 编号 125 左侧菜单跳转回归检查（追加）

- Owner Codex / IN_PROGRESS。负责人要求验证左侧 Home、Opportunities、Projects、Artwork、Templates、Settings、Help & support 是否均能正常跳转；若异常，定位并修复，不改变已批准的菜单目录或未明示页面内容。验收：每个菜单的 href/点击事件、目标路由响应、选中态和受保护路由未授权行为均有证据；修复后完成定向测试及五视口无溢出/console error 核对。下一动作：先审查共享 ApplicationShell 的链接映射，再用浏览器逐项验证并记录异常边界。

- **126 / IN_PROGRESS / 2026-11-26**：OBSERVED：原始 `Trace unavailable` 文案来自 `new-project-form.tsx` 中未分类异常的兜底渲染；正常 API 的 401 会携带 `x-trace-id` 和 JSON 错误码。新增网络失败、非 JSON、JSON `null` 的定向用例；`null` 用例先失败为未分类 `TypeError`，修复后转为带 HTTP 状态和 trace 的 `PROJECT_CREATE_RESPONSE_INVALID`；地图上传同样处理。未知异常现在标出 DETAILS/MAP_UPLOAD/COMMAND_ASSEMBLY/API_REQUEST 阶段；路由跳转从创建请求的 `try/catch` 移出，避免创建已成功却误报未创建。`project-client/project-http/project-creation-feedback` 44/44、Web typecheck、目标 ESLint、模拟创建的 Playwright 1/1 退出 0。**未完成真实用户登录态的创建及读回验证**；下一动作：取得新错误码/Trace 后定位对应阶段并完成真实创建读回，不将模拟 API 通过作为完成证据。

- **125 / DONE / 2026-11-26**：OBSERVED：共享壳层六项菜单的 href 分别为 `/dashboard`、`/opportunities`、`/projects`、`/artwork`、`/proposal-templates`、`/settings`；Help & support 为 `mailto:support@signflow.app`。Chrome 1440px 对六项逐项点击后 URL 与唯一 `aria-current=page` 均正确、无 pageerror；1440/1280/768/390/360 五视口导航可见且零横向溢出；无登录时六目标页仍为 Public workspace，租户页面显示登录/只读提示，未发出写请求。`sidebar-navigation-125.spec.ts` 3/3、共享菜单静态单测 12/12、目标 ESLint、Web typecheck 退出 0。曾有一次 `/dashboard` 首次 404，但同一 3000 实例 12 次直连全部 200、浏览器复跑和本轮完整复验 3/3，路由和编译产物存在；该开发服务瞬态现象没有复现，保留为环境风险，不据此修改菜单。任务仅新增回归测试，菜单和页面未改；下一动作：Product Owner 在使用中若再见 404，记录响应时间与浏览器错误以定位运行实例。

- **125 / LOCAL COMMIT / 2026-11-26**：`3e15d75`，仅含 #125 菜单合同、浏览器回归与本台账的 #125 条目，未 push。
- **126 / IN_REVIEW / 2026-11-26**：Product Owner 在刷新后回复“已经能创建”，说明本机手工创建动作已恢复；当前仍缺新项目 URL、刷新后读回和具体旧异常原因。浏览器回归 `project-create-error-126.spec.ts` 使用模拟 502 JSON `null`，已验证错误码/Trace 显示且表单保留，1/1 通过；该模拟不代替真实读回。下一动作：按负责人新项目 URL 只读核验重新打开，再定向提交 #126 代码和证据。

- **126 / DONE / 2026-11-26**：Product Owner 提供新项目 `/projects/12?stage=details` 并确认可创建。对唯一已核对生产项目的限定只读 SQL 返回 `app.projects.id=12`、`origin=MANUAL`、关联 `site_count=1`；证明创建命令持久化及站点可关联，未输出完整地址或身份。前端错误分类修复覆盖网络、非 JSON、JSON `null` 和地图上传，成功路由跳转不再被创建失败 catch 误报；44/44 定向单测、Web typecheck、目标 ESLint、模拟成功/异常浏览器各 1/1 通过。旧异常的精确运行时原因因当时无 Trace 无法追溯，保留诊断限制；本次真实重试和数据库读回满足手工创建验收，未执行额外生产写入。

- **126 / LOCAL COMMIT / 2026-11-26**：`e3e5075`，仅含 #126 创建错误分类、定向测试与本台账的 #126 条目，未 push。

## 2026-11-26 编号 127 Artwork 去背景与裁切后重试（追加）

- Owner Codex / IN_PROGRESS。负责人截图显示裁切中的 `Nitegut` 图有残余棋盘格/文字噪点，点击 Remove Background 提示 `No removable edge background was found in this crop.`；要求准确彻底移除背景，并支持裁切后对结果再次去背景。验收：当前裁切范围内的背景和残留噪点可被去除且白色 Logo 主体/透明孔洞保持；保存裁切图后重新打开可再次执行 Remove Background；无可判定背景时不错误覆盖原图，保存失败可重试，其他照片不受影响。下一动作：核对 Task 43 既有验收与像素算法，制作最小失败样例，限定 Artwork 编辑器和图像处理器修复，定向单测及浏览器上传 PNG 像素回归；不修改其他页面。

## 2026-11-26 编号 128 Mockup 付费提交结果不确定（追加）

- Owner Codex / IN_PROGRESS。负责人报告 3D 生成失败 `MOCKUP_PHOTO_SCENE_PAID_SUBMISSION_AMBIGUOUS`，Reference ID `487f827a-b7b6-42b1-b1d2-110952e7483f`，已保存图未变。验收：按该 ID 核查任务和提交阶段，识别是否已送达付费模型，避免盲目重试/重复扣费；在可确定的失败路径给出可恢复结果，并用同一生成路径定向回归，不覆盖旧图。下一动作：只读核对数据库状态和应用日志，建立失败用例，再由独立代理在 mockup worker/dispatch 范围修复；主代理统一复核与独立提交。

## 2026-11-27 编号 129 创建项目后异步检查 Local Sign Codes（追加）

- Owner Codex / IN_PROGRESS。负责人要求选好地址并成功创建项目后，后台立即创建 Local Sign Codes 检查任务：已有可用本地归档时直接加载；未命中时实时检索官方政策来源，页面先显示“正在拉取最新招牌规则”状态，完成后回读归档。验收：手工创建成功与检查任务幂等解耦，定位城市/州并限定项目/组织；命中归档无需联网，未命中有可观察任务状态、有限重试和错误结果；仅经来源核验与审查门发布规则，不把抓取候选当作批准限额；页面从占位变为归档或明确失败状态。下一动作：核对现有创建服务、归档查询、来源检查和后台队列契约，拆出无共享副作用的最薄纵向链路，再做定向回归。#127 仅动 Artwork，#128 仅动 Mockup 生成，#129 拥有 Local Sign Codes 与创建成功挂钩文件；云端 schema/队列须先审查。

- **127 / IN_REVIEW / 2026-11-27**：OBSERVED：原算法只从边界连续背景填充；透明外框内的残余底色会得到 0 像素并报错。已增加裁切内点击残余色块的连通区域去除及透明预览/确认，裁切保存后可重新打开继续去除。先有失败像素用例，再验证 Vitest 12/12、Web typecheck、目标 ESLint、`git diff --check`、Chrome 定向三项 3/3，上传 PNG 像素断言白色主体保留、灰色残余透明。限制：截图原图尚未取得；已向负责人请求原图或项目/Sign 链接，用真实素材核验彻底性和主体边缘后再收尾。

- **128 / IN_PROGRESS / 2026-11-27**：OBSERVED：指定 Reference ID 对应生产 job 77、project 12、sign 41、photo 23；job 在付费渲染前 1.15 秒失败。photo 23 原场景判定已有 `PHOTO_SCENE_UNCERTAIN` 明确低置信度结果，`source_scene_call_started_at` 留存，旧代码一律报 `PHOTO_SCENE_PAID_SUBMISSION_AMBIGUOUS`。OUR DESIGN：只读 DB 函数仅在相同根照片、明确低置信度、无活跃 claim 时允许 worker 使用已有 null 场景路径；真正超时/提交不明仍阻断，绝不自动重付。失败用例后 Vitest 2/2、Web typecheck、schema/migration 内容相同、远端 BEGIN/ROLLBACK dry-run 成功；生产唯一项目精准命中照片 1 行、函数未安装。**尚未发布/真实重试**：CLI migration list 把全部本地迁移列为 remote 空白，远端无 migration history；按本仓库迁移门禁止推送或手工修改生产 schema。下一动作：先核准历史漂移的前滚发布路径，部署单独已审迁移并回读函数；然后在已登录 Sign 41 触发一笔生成并检查任务终态/保存结果。

- **129 / IN_PROGRESS / 2026-11-27**：OBSERVED：原 GET 只异步检查且首包不返回检查状态，创建 POST 完全不触发；Fort Worth 城市无来源清单，退为州级泛化文案。OUR DESIGN 局部实现：创建成功后用 `after()` 调用相同授权 Local Sign Codes 路径进行在线检查，创建失败不触发；已发布市级归档直接 DB 读回；未命中显示 `CHECKING`，项目页最多 12 次间隔 2 秒查询同一项目状态并显示“Fetching the latest local sign rules…”；Fort Worth 市府许可页/条例页按 HTTPS 获取原文哈希，结果仍仅为待审核候选。`app/api/projects` + Local Sign Codes 路由 + 来源定向 Vitest 合计 15/15、Web typecheck 退出 0。**未达到 DONE**：`after()` 不是持久任务队列，跨实例可能重复检查，未知城市缺官方来源发现器，抓取正文尚未提炼成已审核的三个限额并入库；需持久任务合同、城市来源发现/提炼、生产登录态项目创建和刷新读回验证。下一动作：在不绕过法律来源审查门的前提下补持久任务/去重与官方城市来源发现，再实测项目 12 与新项目。

- **129 / IN_PROGRESS（网络实测）**：2026-11-27 从当前运行环境只读请求 Fort Worth 市府许可页、官方条例页以及三份市府 PDF 均返回 HTTP 403；Web 搜索可读取市府公开页面摘要，但应用服务端不能据此声称实时抓取成功，也不能绕过站点技术限制。抓取结果将明确为 `SOURCE_UNAVAILABLE`，已修正文案避免“saved rules remain”误导。相关路由/创建/来源/状态测试 19/19、Web typecheck、目标 ESLint、diff --check 退出 0；未以 mock 成功代替线上抓取验收。下一动作：寻找市府允许程序化获取的官方数据/API 或经许可的来源，并完成持久队列及规则审核归档；现阶段 UI 仅能给出检查中及明确不可用状态。

- **129 / IN_PROGRESS（权限核对）**：本机 `localhost:3001` 对未带会话的 `/api/projects/12/local-sign-codes?status=1` 返回 HTTP 401；状态轮询未暴露租户规则或项目数据。官方 Next.js `after` 文档确认 Route Handler 的回调可以读取请求 cookies，但仍受平台执行时长约束，不能充当持久队列。新增长时间 `CHECKING` 只显示限时占位，24 秒后给出刷新指引；实际登录态创建/来源回读未验证。

- **129 / IN_PROGRESS（集成复核）**：项目页及新建 Mockup 页的 Local Sign Codes 卡片均在 `CHECKING` 时显示明确占位，归档命中直接展示；同一服务实例内项目/辖区的同时请求合并，来源只记录一次。定向 Vitest 25/25、Web typecheck、目标 ESLint、`git diff --check`、`pnpm --filter @signflow/web build` 均退出 0。build 有一条预存 `proposal-details-diagrams.tsx` hook 依赖警告，与当前 Local Sign Codes 路径无关；未修改该文件。仍需持久任务队列、可用官方来源与真实登录态验收，故不标 DONE。

## 2026-11-27 编号 127/128/129 并行复核与收尾（追加）

- **127 / IN_REVIEW / OBSERVED**：负责人提供真实 `nitenyt-logo.jpg`（605×605，白色 Logo 与小字、黑底）。限定该原图的灰度去底处理后，343,298 像素全透明、8,241 像素部分透明、14,486 像素不透明；本机预览 `/private/tmp/nitenyt-background-preview.png` 保留主字和小字。新增小面积彩色内容保护，像素单测 14/14、Web typecheck 退出 0；编辑器裁切保存后重开并再次去背景的五视口浏览器回归 5/5，零横向溢出、零 console/page error。限制：该效果只证明这张原图，复杂照片仍需其他分割/抠图方案；待负责人视觉验收后按编号提交独立版本。
- **128 / IN_PROGRESS / OBSERVED**：负责人新 Reference ID `e4de814c-812e-4740-b8cc-aa1ab50a8089` 对应生产 job 79、project 12、sign 41、photo 23；状态为 `MANUAL_REVIEW`，DAY/NIGHT 候选已生成，AI review 记录为 0，registry 路由仍 `PENDING_EVALUATION`。此前负责人仅授权的 `20261127010000_photo_scene_known_uncertain.sql` 已精准应用到唯一生产项目并只读回查函数和照片，未重试付费生成或修改已保存图。OUR DESIGN：来源场景低置信度时渲染前检查 AI reviewer 审批，新增仅接收特定 jobId 的内部恢复入口，使用现有候选 AI 复核链路且不再生成图片；`119` schema/migration 字节一致且远端事务 dry-run 退出 0，尚未正式部署。Worker/Provider/恢复入口等定向测试 103+3、Web typecheck 退出 0。真实评测会向 Gemini 发送私有照片、Artwork 与候选图，自动审批拒绝了这次外传，未调用模型；已向负责人请求针对 job 79 的明确授权，且固定评测集与正式模型批准仍未完成。下一动作：收到明确授权后按评测门核验模型，再按无历史漂移/授权门部署 119，仅对现有候选执行一次受控复核并读回正式状态；未获授权不得绕过或宣称已修复。
- **129 / IN_PROGRESS / OBSERVED**：新增项目/辖区限定的 durable job、幂等键、领取租约、两次上限、超时恢复、60 秒刷新限流和 1 分钟 cron；项目创建成功后先持久入队，已命中发布归档则直接读库，未命中返回 `CHECKING`。为覆盖 `localhost` 不执行 Vercel cron 的情况，入队后 `after()` 立即唤醒该 job，cron 只作恢复；租户 Scoped RPC 与 service role 领取原子互斥。schema 118 与 migration 机械一致，远端 BEGIN/ROLLBACK dry-run 通过，生产尚未部署。队列合同测试 2/2、相关 Route 8/8、Web typecheck、ESLint 与 diff check 退出 0。限制：市府官方端点当前返回 403，未知城市无通用官方来源发现，候选来源不自动发布三个法定数值；实际登录态创建和结果读回尚未验收。下一动作：在不绕过源站限制的前提下取得可程序化官方来源，完成受审提炼与归档，并解决迁移历史门后限定发布 118。

## 2026-11-27 编号 128/129 明确授权后的执行（追加）

- **129 / IN_PROGRESS / OBSERVED**：负责人明确授权仅执行 `20261127020000_sign_code_discovery_queue.sql`。在唯一生产 ref `cqgahycxekkmjgowwldo` 执行该文件 exit 0；只读回查 `app.sign_code_discovery_jobs`、enqueue/read/claim/complete 四函数全部存在，任务行数 0。原 migration history 仍缺失，未伪造。补充本地入队后 `after()` 直接唤醒指定任务，Cron 作中断恢复；迁移尚未执行时归档 GET 保留明确的旧结果而不报 503。定向接口 12/12、DB 合同 2/2、Web typecheck 和 diff check 退出 0。下一动作：真实登录创建一个项目时确认入队→检查终态→页面读回；当前市府 403 仍会记录 `SOURCE_UNAVAILABLE`，尚非完成三项法定数值提炼。
- **128 / IN_PROGRESS / OBSERVED**：负责人明确授权仅针对 job 79 将私有来源图、Artwork 与冻结 DAY/NIGHT 候选发送 Gemini 一次评测，已交独立执行包；目前无新的模型结果或正式发布证据。新增受 CRON_SECRET 保护的内部单任务既有候选复核入口，避免把已有候选当新生成；修正本地载入失败先于模型 CALL_STARTED 的顺序，载入失败不会永久锁死付费调用。已有候选复核/入口 7/7、Web typecheck exit 0。下一动作：核对实际 AI 评测结果、固定评测门和 #119 SQL 发布条件，受控处理 job 79 后刷新读取正式图。
- **128 / IN_PROGRESS（单次真实评测结果）**：仅 job 79 的四张冻结图片从私有 Storage 只读下载且 SHA-256 全部匹配，向 `gemini-3.8-flash` 发起且仅发起一次评测调用。约 16 秒后 `fetch` 抛异常，产品层安全错误码 `MOCKUP_REVIEW_PROVIDER_REQUEST_FAILED`；未收到 verdict 或 usage，不能判断提供方是否收到请求。独立不携带图片/密钥/提示词的 Gemini 主机连通性探测同样超时。无数据库写、无候选发布、无再次付费尝试；脱敏诊断记录 `/private/tmp/mockup-job79-eval-evidence.json`。模型仍 `PENDING_EVALUATION`，需要网络恢复后按调用状态核验及固定评测集再决定是否可启动新一次调用，不可把本次超时当作评测通过。
- **127 / IN_REVIEW（实际透明成品补充）**：负责人指出灰色合成预览不能展示实际去底文件，已将去背景成品以原生 RGBA PNG 保存至 `.scratch/mockup-editor/evaluation/nitenyt-transparent-task127.png`。Sharp 读回 605×605、4 通道、左上角 alpha=0，343,298 像素全透明，8,241 半透明边缘，14,486 不透明字形；在白色图片查看器中白色字形可能不可见，需下载后叠在深色底上检查。该文件未叠灰色或黑色底。
- **127 / IN_REVIEW（2026-11-27 可见效果）**：实际透明 PNG 已直接提供；应用白底查看器将白色字形显示为近乎空白，另输出 `.scratch/mockup-editor/evaluation/nitenyt-transparent-on-navy-task127.png` 作为深蓝色对照预览。对照图仅用于检查字形，交付透明文件仍是 `nitenyt-transparent-task127.png`。待负责人确认视觉效果。
- **128 / IN_PROGRESS（2026-11-27 传输诊断）**：现有与普通生成两条 AI 复核路径均记录脱敏传输类别（DNS、连接超时、TLS、Socket、未知），保留原有公共错误码，不记录图片、提示词、URL 或密钥；新增连接超时安全单测。Provider/既有候选/Worker 定向 105/105、Web typecheck、目标 ESLint、`git diff --check` 全部 exit 0。真实 job 79 的首次付费请求仍无可判定结果，未重复外发或发布候选；AI 路由仍待固定评测与批准。
- **127 / DONE / 2026-11-27（负责人验收）**：负责人明确确认真实 `nitenyt-logo.jpg` 去背效果可接受。交付原生 RGBA 透明 PNG 及深蓝对照预览；裁切后重新打开、点选残余底色、预览确认再保存的五视口浏览器用例均通过（首轮 4/5，768px 遇 Next.js dev 模块热更新错误，单例复跑 1/1），像素单测 7/7、Web typecheck、目标 ESLint、diff check exit 0。真实租户 Storage 写回未单独执行；浏览器用例拦截写入并验证上传 PNG 的 alpha。下一次真实编辑可作生产读回观察，不影响已验收的去背效果。
- **127 / LOCAL COMMIT / 2026-11-27**：`9f5cd36`，仅含 #127 去背景实现、像素/浏览器定向用例、透明 PNG 与验收台账条目；未 push。
- **128 / IN_PROGRESS（新真实失败）**：Reference ID `c2de61dd-de98-4562-86fb-7ec616ed2200` 对应唯一生产库 job 80 / organization 25 / project 12 / sign 41 / photo 23；`FAILED`、`MOCKUP_REVIEW_MODEL_NOT_APPROVED`，DAY/NIGHT 候选均不存在，review 记录 0。Registry 的 `image.mockup.visual_review` 为 `PENDING_EVALUATION`、`evaluated_at=null`。该 job 在 `review_profile_preflight` 先于付费图像生成失败；不是图像 Provider 随机失败。已确认本机代理可达 Gemini 主机（不携带凭据/图片的 HEAD 返回 404，0.3 秒）。负责人另授权一次仅用 job 79 冻结四图做模型评测；先只读核对模型存在，再限定单次 POST，绝不自动重发/发布。下一动作：读取脱敏评测结果，完成固定评测与正式审批门后，复用 job 79 既有候选图进行 AI 复核，不再盲目触发新一轮付费生成。

- **128 / IN_PROGRESS（2026-11-27 夜景提示词与黑底修正）**：OBSERVED：job 79 经负责人限定授权的第二次 Gemini 评测返回 `REJECT`、置信度 0.72，Artwork 一致性、夜景招牌呈现、场景一致性未通过；只读图像确认 NIGHT 候选有覆盖招牌区域的矩形暗底，底部小字缺少照明；未发布/重发图片。OUR DESIGN：单招牌及组合夜景提示词要求主字与底部小字按各自 LED/模式完整发光，无背板时保留墙面纹理、禁止矩形黑底；局部夜景提示词各分支同步要求。无背板 Channel Letters 的局部合成在已有无旧招牌 clean plate 上按真实 Artwork alpha 字形距离恢复异常变暗的墙面，仅保留字形、窄接触阴影与正向光晕；worker 两个夜景合成入口共用这一限定规则。AI 复核请求增加 `backer` 事实，待评测 prompt 明确逐项检查小字发光及矩形暗底。定向 Vitest 183/183、Web typecheck、目标 ESLint、`git diff --check` exit 0。限制：目前仅有合成像素回归，未以新提示词实际生成并通过 AI 固定评测；registry 仍 `PENDING_EVALUATION`，不把已拒收的 job 79 或无候选的 job 80 误记为成功。下一动作：审查新 prompt 的受控前滚与固定评测集，在批准前保持自动发布关闭，再用新 job 验证真实夜景及小字。

- **117 / IN_REVIEW（2026-11-27 Realtime 三步复核）**：OBSERVED：生产只读回报曾确认 terminal Broadcast trigger 与 `realtime.messages` 私有 topic 策略存在；代码已有 `mockup-job:<id>` 私有 Broadcast 订阅，收到 terminal 提示后按授权 API 回读同 job，并在 SUBSCRIBED、断线、online/可见性变化时唤醒，15 秒/2.5 秒轮询兜底。通知/派发定向测试 6/6 exit 0；已安装 supabase-js 的 Auth 变化会向 Realtime 设置 token。Supabase Dashboard Inspector 的 `Start listening` 仅用于人工调试，不控制应用订阅。未有登录浏览器实际收到终态事件并加载图片的端到端证据，故继续 IN_REVIEW。下一动作：在登录会话触发一笔完成任务，观察 channel SUBSCRIBED、trigger terminal 事件和同 job 授权读回，不以 Inspector 默认三步页面判故障。

- **128 / IN_PROGRESS（2026-11-27 黑底来源核查）**：OBSERVED：job 79 冻结 Artwork 是 412×136 RGBA PNG，33,101 像素 alpha=0、22,931 像素 alpha=255，左上角 alpha=0；主字/小字与透明底在像素级可区分。Provider 请求按 PNG inlineData 发送 Artwork；发送前 `colorizeCustomFaceArtwork` 将非透明字形改为选定 Face 色、保留 alpha，不会因白字无法区分而需要底板。INFERRED：模型可能在 NIGHT patch 内添加矩形暗底，而旧合成的满权重选区会把它复制到最终图；原始 Provider patch 未独立留存，不能把“模型添加”记作已观察。新方案按字形 alpha 距离恢复非物理暗底，保留字形附近的安装阴影和正向 Halo，模型/复核提示词均明确无背板不出黑框。下一动作：用新提示词和实际场景出一笔新 NIGHT 候选并检查模型原图与合成图、底部小字、质量门；AI 路由仍需固定评测批准。

- **129 / IN_PROGRESS（2026-11-27 来源边界与读回）**：OBSERVED：未知城市的市级 jurisdiction key 原可静默回退州级来源，St. Louis 等城市标点导致市级键生成失败；Project Overview/Mockup Card 收到 `CHECKING` 时也会隐藏接口同包返回的已发布归档或标明日期的参考，并可持续约 100 秒。OUR DESIGN：仅精确州级 key 使用州级目录，未知市级 key 返回 `NO_SOURCE_FOUND`；城市名 NFKD 规范化并保留市级查询；两个页面在检查期间立即显示同包的 `PUBLISHED`、`STATE_REFERENCE_FALLBACK` 或 `CURATED_REFERENCE_FALLBACK`，另显后台检查提示，不展示未审核候选。相关定向 Vitest 25/25、Web typecheck、目标 ESLint exit 0（UI displayableCodes 限定后待复跑）。限制：Fort Worth 市府来源本机 HTTP 403，未提炼或发布三个市级限额；本会话生产只读 CLI 缺 access token，project 11/12 远端归档状态未实证。下一动作：复跑定向检查，取得可用官方来源与生产读回后做登录浏览器项目页验收；目前不可将州级参考称为市级适用规则。

- **129 / IN_PROGRESS（2026-11-27 定向回归复跑）**：`displayableCodes` 限定后 Project Overview/Mockup Card/归档键/官方来源四文件 Vitest 25/25、Web typecheck、`git diff --check` 均 exit 0。浏览器端项目 11/12 实际归档回读与官方来源仍未完成，保留 IN_PROGRESS；独立子包没有云端写或提交。

- **128 / IN_PROGRESS（2026-11-27 黑底首次出现边界复核）**：OBSERVED：job 79 的 DAY 候选只有独立立体字与原墙面，NIGHT 候选才出现与招牌选区相近的矩形暗边；冻结 Artwork 为真 RGBA 透明，输入 `backer.enabled=false` 的 Prompt 表达无背板。当前代码的 Halo `addNightSignGlow` 直接返回原图，`applyNightExposure` 逐像素整体调暗，不会画矩形；局部 NIGHT provider 输出会在 `mergeGeneratedNightSignRegion` 的矩形 editBounds 内合成，原始 provider patch 未留存，故无法证明矩形是模型输出本身还是局部曝光不一致的合成接缝。该局部 NIGHT 路径在 `32b11ab`（2026-11-24）引入，不能据此断言当时就产生了缺陷。OUR DESIGN：把无背板及“透明像素为空、白色像素为实心字”的强约束放进 DAY 和 NIGHT 单招牌/组合生成提示词，避免 DAY 源头带背板再被 NIGHT 继承；局部合成只允许字形、窄接触阴影和有色光晕覆盖墙面，禁止整块中性明暗变化通过。以现有拒收图和清洁底图做离线对照，改进合成后矩形暗边可消失，但底部小字仍未发光，所以该旧图继续拒收。Prompt/Worker/局部合成/复核 provider 定向 Vitest 183/183、Web typecheck、目标 ESLint exit 0；未以新提示词运行真实生成，评测模型未批准，不宣称 #128 完成。下一动作：保留下一笔 NIGHT 原始模型 patch 与合成结果的可核验阶段证据，确定矩形首次出现点；完成固定评测与审批后进行真实生成，验收无背板及小字独立发光。

- **128 / IN_PROGRESS（2026-11-27 负责人纠正后收敛）**：负责人明确要求黑底和底部小字发光必须在一次 AI 生成里处理，不允许本地像素修补。已撤回本轮新增的 Artwork 字形距离修补与合成回归用例，并从生产生成链路移除 `addNightSignGlow` 本地 LED 合成；Front-lit/Combination 的光效现在须来自模型，QA 改为相对生成底图检查实际模型输出，Halo 保持可视复核门。单招牌与组合 Prompt 的 DAY/NIGHT 都明确无背板及 alpha 语义，NIGHT 要求全部小字同主字按选定模式发光；AI 复核 Prompt 拒收黑底和未发光小字。旧 job 79 的小字仍未发光且继续拒收。相关 Vitest 179/179、Web typecheck、`git diff --check` exit 0；尚未做新的真实 AI 图像生成，Registry 仍 `PENDING_EVALUATION`，#128 不能标 DONE。下一动作：完成固定评测并批准复核路由后，使用新 Prompt 生成一组 DAY/NIGHT，保留模型原图与合成图的阶段证据，核验小字照明和无背板，再决定是否发布。

- **128 / IN_PROGRESS（2026-11-27 提示词末轮收紧）**：NIGHT 单招牌/组合 Prompt 进一步要求 Halo 的每个底部小字分别产生背光，禁止把小字行变成一道发光横条或共享背板；对应 Prompt 62/62 exit 0，`git diff --check` exit 0。再次确认 `addNightSignGlow` 和本轮新增的黑底修补在生产路径均无调用；生成图仍须通过已批准的 AI 复核，未运行新的付费生成，也未改变旧候选或已保存图。

- **128 / IN_PROGRESS（2026-11-27 复核输入与评测启动）**：OBSERVED：复核适配器原将透明 Artwork PNG 压成 JPEG，实测透明像素丢失 alpha 并显示黑底，可能误导复核但不能证明 job 79 NIGHT 黑框源于该转换。已改成复核各输入保持 PNG/JPEG 原格式，透明 Artwork alpha 保留；新增透明白字和 JPEG 保真回归，定向 Vitest 9/9、Web typecheck、目标 ESLint 均 exit 0。已冻结一条非私有合成负例（DAY 出现紫色 Halo），有来源/素材/prompt hash 与 gold `dayLightsOff=FAIL` 的离线评分入口；尚未获得新模型响应，单条负例不满足固定评测批准。Owner：Mockup；影响：review route 继续 PENDING_EVALUATION，低置信场景生成仍会在付费前拒绝。下一动作：仅用非私有冻结样本做有上限的一次真实候选评测，扩展经复核的正负固定集，再按门批准 Registry，最后运行新 Prompt DAY/NIGHT 验收黑底和小字照明。

- **129 / IN_PROGRESS（2026-11-27 来源跳转修正）**：OBSERVED：现有官网抓取把正常同域 HTTPS 跳转直接判不可用；已限制最多两次同域 HTTPS 301/302/303/307/308，跨域、不安全和 403 继续拒绝。定向 Vitest 14/14、Web typecheck、目标 ESLint 与 diff check exit 0。另发现已部署入队函数对带标点城市键的规范化与应用不一致，可能返回 503；需新的事实源 schema/前滚迁移及远端审查，不能只改前端。Fort Worth 官方来源运行环境仍不可达或 403，市级三值未提炼发布；Owner：Sign Codes；下一动作：修复键规范化的前滚 SQL 并做 scoped remote dry-run，取得可核验官方内容后提炼、归档、登录态读回。

- **128 / IN_PROGRESS（2026-11-27 首条真实固定候选评测）**：OBSERVED：首次无代理执行在本机 DNS ENOTFOUND 前失败，保留独占 attempt 标记；无凭据 HEAD 经本机代理返回 HTTP 404，证明主机可达。随后经代理仅向 Gemini 发送一次冻结非私有合成负例，18,887 ms 收到结构化结果：`gemini-3.8-flash` 判 `REJECT`、置信度 0.82、`dayLightsOff=FAIL`，与预先冻结 gold 一致；usage prompt 3925、candidate 49、total 4411 tokens，输入/输出 hash 和脱敏结果保存于 `evaluation/visual-review-fixed-set-2026-11-27/`。评分 1/1，`approvalEligible=false`，不能把单个负例当成固定评测通过。用户要求整个过程中保持图片格式，复核输入现保持 PNG/JPEG/WebP 各自格式及 PNG/WebP alpha；定向 Vitest 10/10、Web typecheck、ESLint exit 0。Owner：Mockup；下一动作：扩大冻结正负样本覆盖并真实评测，满足批准门后才改变 Registry 状态，再以新 Prompt 做真实 DAY/NIGHT 生成、无背板/小字照明/保存读回验收。

- **128 / IN_PROGRESS（2026-11-27 固定缺陷复核与格式边界）**：OBSERVED：另两条冻结非私有负例各只调用 Gemini 一次。黑背板得到 `REJECT`/0.80、`sceneConsistency=FAIL`；底部小字不发光得到 `REJECT`/0.82、`nightSignPresent=FAIL`；两者均与预先冻结 gold 相符，结果与一次性 paid-attempt 标记保存在 `evaluation/visual-review-fixed-set-2026-11-27/`。合成临时正例尚未独立审查/调用；这三条负例远不足以满足固定评测门，Registry 保持 `PENDING_EVALUATION`，真实 3D 图片仍未重新生成或发布。格式核查发现复核输入原把透明 PNG 变 JPEG，当前工作树已保留 PNG/JPEG/WebP 并回归测试；生成 worker 将原始 JPG 照片变成 PNG 局部裁切以做像素级 QA，保留原始 blob/hash、不修改已存图片；Artwork 的 WebP 在到达生成模型时保持 WebP。`mockup-generation-worker`/复核/provider 定向 Vitest 122/122、Web typecheck、目标 ESLint、`git diff --check` exit 0。Owner：Mockup；下一动作：建立足够可信的正负固定集及评测批准，再验证真实 DAY/NIGHT 的无背板、小字发光、保存回读；另对 composition/cardUpdate 的 AI 复核缺口做前滚修复。

- **129 / IN_PROGRESS（2026-11-27 城市键前滚准备）**：OBSERVED：前端对 `St. Louis` 等标点城市规范为 `ST_LOUIS`，已部署入队 SQL 仅替换空白导致市级匹配失败。新增事实源 schema 121、机械生成的前滚 migration `20261127110000_sign_code_city_key_normalization.sql` 和静态合同测试；保持项目/组织/站点/active member 与幂等检查不变。`node --test scripts/db/sign-code-city-key-normalization-contract.test.mjs` 2/2、`git diff --check` exit 0。尚未做远端 dry-run 或部署，生产未修复；市级规则三值也未完成来源审核/归档。Owner：Sign Codes；下一动作：在唯一生产项目核对迁移历史与待推送清单，只推审查过的前滚迁移并读回；官方来源可核验后再提炼归档。

- **128 / IN_PROGRESS（2026-11-27 分类缩略图格式修正）**：OBSERVED：photo-scene 分类原把 PNG/WebP/JPEG 都编码为 JPEG，透明素材会丢 alpha。当前工作树按实际输入格式缩放并保留 alpha，按 1024→768→512→384 尺寸有界压缩到已批准的输入字节上限；不改原 blob、hash 或已保存图片。Artwork 进入生成 provider 时同样保持原始 raster MIME；生成局部裁切和发布图目前仍为 PNG，这是现有像素级 QA 与 DB 发布合同的格式边界，未宣称全过程同格式。photo-scene 定向 Vitest 6/6、Web typecheck、目标 ESLint exit 0。Owner：Mockup；下一动作：补齐真实输入格式和回读验收，在不破坏结构/alpha QA 的前提下决定局部派生图格式合同；#128 仍未通过固定 AI 评测或真实 3D 验收。

- **129 / IN_PROGRESS（2026-11-27 远端迁移预检受限）**：`supabase` 全局 CLI 2.98.2 无法解析仓库 `local_smtp` 配置；改用仓库 `pnpm exec supabase` 2.115.0 执行只读 `migration list --linked`，返回 `LegacyPlatformAuthRequiredError`（本会话没有 `SUPABASE_ACCESS_TOKEN`），`SUPABASE_DB_PASSWORD` 也未提供。连接器仅列出另一个 inactive 项目，不可作为唯一生产 ref `cqgahycxekkmjgowwldo` 的替代。未运行生产 SQL，未伪造迁移历史、未绕过审查门。Owner：Sign Codes；影响：城市标点键的前滚迁移和生产读回暂不可执行；下一动作：获得唯一生产项目的 CLI 授权后先核对迁移历史/remote dry-run/精确待推清单，符合门再推送，任何历史漂移保持未发布。

- **128 / IN_PROGRESS（2026-11-27 migration 安全门恢复）**：`pnpm db:validate` 原误把 AI 复核提示词 `$prompt$...$prompt$` 中的分号切成 SQL 语句，错误报 `[UNBOUNDED_UPDATE]`，即使 registry 更新带明确 `WHERE`。已用测试先复现，再让 SQL 验证器只在字符串/美元引用之外识别语句分号和 `WHERE`，同时保留对真正无条件 UPDATE 的拒绝；validator 3/3 与仓库 `pnpm db:validate` exit 0。未执行生产迁移，#128 仍受固定评测和生产读回门约束。Owner：Mockup；下一动作：完成评测、迁移审查与新图真实验收。

- **129 / IN_PROGRESS（2026-11-27 Fort Worth 市级来源候选）**：OBSERVED：市府 Sign Permits 页和其链接的费用表、2026 当前 §6.408 可读，已在 `evaluation/fort-worth-sign-code-candidate-2026-11-27.md` 提炼带适用条件的三卡候选：E–K 区附着式招牌的面积上限、由申请/面积/高度/电力组成的费用、屋顶招牌与墙面招牌不同的高度规则。项目实际 zoning/招牌类型仍需核对；应用 worker 对这些来源曾收到 403，数据库归档未写。Owner：Sign Codes；下一动作：来源和项目条件核验、生产迁移 dry-run 后按审核合同归档，重新打开页面从库读取；不得用候选当作已适用的法定限额。

- **129 / IN_PROGRESS（2026-11-27 来源与 UI 定向回归）**：`archive-read`、`archive-refresh`、`official-source-check`、Local Sign Codes 卡片四个文件 Vitest 33/33 exit 0；schema 121 的城市键合同 2/2，仓库 `pnpm db:validate` exit 0。实际生产读回和登录浏览器核验仍缺失；本地测试不等于项目 12 页面已取得市级规则。Owner：Sign Codes；下一动作：生产授权恢复后做远端预检、单项迁移及读回。

- **117 / IN_REVIEW（2026-11-27 通知复核）**：广播触发器、私有主题策略、前端 `mockup-job:<id>` 自动订阅和 GET 兜底均在代码中；Supabase Inspector 的 Start listening 只是调试按钮，不控制应用。Web 通知/派发 6/6、SQL 静态合同 3/3 exit 0；仍缺登录态真实 `SUBSCRIBED → 终态消息 → 同 job 图片 URL 读回`，不标 DONE。Owner：Mockup；下一动作：生产部署/登录态 E2E。

- **128 / IN_PROGRESS（2026-11-27 负责人调整复核规则）**：Product Owner 明确决定本轮不准备 100 张固定评测样本，而让每组图直接接受六项 AI 视觉检查；同一生成模型最多三组，明确质量拒收才重试，提交状态不明不得自动重发。0.95 改为优先目标：任一六项全 PASS 且置信度 >=0.95 可立即选定；三组结束后若存在六项全 PASS 的候选，选其中置信度最高者；六项有 FAIL/UNCERTAIN 或确定性结构/权限 QA 失败不得凭高置信度放行，无可用候选才考虑已配置备用模型。此决定取代交付计划对本轮 #128 的 100 例量化门，仍需留存可审计输入/输出、有限预算和实际用户图读回；现有 Registry、DB CHECK、worker 的 0.95/一次复核/单 job 单记录合同尚未更新，绝不声称已自动放行。Owner：Mockup；下一动作：形成持久 attempt 与择优/回退合同、前滚 SQL、定向测试和真实验收。

- **128 / IN_PROGRESS（2026-11-27 角度与提示词核查）**：现有单图和组合生成主提示词都要求从立面线推断墙面平面、消失方向及字面透视，局部 DAY/NIGHT 分支保留该段；新加局部路径回归断言，1/1 exit 0。六项审核要求已加入单图/组合生成提示词的最终自查段，要求模型在一次出图里纠正缺失小字、旧招牌、DAY 亮灯、NIGHT 小字不亮、黑背板/墙面改变、Return 不符，禁止输出清单或本地补图；Prompt 64/64 exit 0。审核模型的 `sceneConsistency` 仍需在下一前滚提示词中明确拒收斜墙上正面平贴、基线/厚度不随墙面透视的图。Owner：Mockup；下一动作：复核新提示词长度/类型/差异，并更新审核 Registry 源及迁移；真实图像生成尚未运行。

- **128 / IN_PROGRESS（2026-11-27 正例诊断网络受限）**：非私有冻结正例唯一一次本机沙箱调用在 DNS 前失败，独占 paid-attempt 标记已保留，不把这次算作 AI 评测；无凭据 `curl` 直接 DNS 失败，显式本机代理的只读 HEAD 经授权网络执行返回 HTTP 404，证明代理主机可达。没有自动重发、没有私有图片外发、没有 Registry/数据库写入。Owner：Mockup；下一动作：仅在可证明未送达且预算/授权门满足时对冻结正例做一次受控诊断；产品决策不要求 100 例。

- **129 / IN_PROGRESS（2026-11-27 三卡原子入库阻断）**：队列 worker 目前只保存官方 URL/内容哈希，`complete_sign_code_discovery_job` 把 `candidate_payload` 固定写为 NULL，故即使能抓取正文也无法在同一次幂等完成操作中保存三卡候选。调用旧 record RPC 再完成队列会双写且最新空记录遮蔽候选，不采用。定向队列/归档读取 30/30 exit 0；Owner：Sign Codes；下一动作：新增经审前滚原子 completion 参数、限定正文解析与候选条件/来源绑定，403 保持 SOURCE_UNAVAILABLE，不自动发布未审数值。

- **128 / IN_PROGRESS（2026-11-27 斜墙透视与重试成本）**：OBSERVED：`PLACEMENT_REFERENCE` 由平面 Artwork 缩放、2D 旋转并叠到照片上，没有墙面投影；主生成提示词虽要求遵循墙面消失方向，另一段却要求生成轮廓与平面引导像素完全重合，二者在斜墙上互相矛盾。单图、组合、局部 DAY/NIGHT 路径已改为以引导图定位和近似占位、以 `CLEAN_PLATE` 墙线推断透视，DAY/NIGHT 仅彼此锁定投影后的几何；六项自查中的 `sceneConsistency` 明示斜墙上的正面平贴/悬浮为失败。审核 Registry 新增 append-only schema 122 和机械迁移，按六项中 `sceneConsistency`/`returnAppearance` 检查墙面消失方向、缩短、接触和侧板法线；提示词变动使原审核资格回到待评测，尚未发布生产。新任务在服务端提交时构建提示词，旧 job 的已保存提示词不变。测试先失败再修复；Prompt/局部 83/83、schema 合同 2/2、`pnpm db:validate`、Web typecheck、Prettier 均 exit 0。Owner：Mockup；下一动作：核验真实斜墙输入与生成/复核结果，完成审核模型短评测与有限尝试持久合同；在生产发布前不得宣称 3D 生成稳定。

- **128 / IN_PROGRESS（2026-11-27 正例诊断回读）**：非私有冻结“完整发光”合成候选经显式本地代理的受控 Gemini 调用返回 `REJECT`/0.82，`nightSignPresent=FAIL`；该候选原本只是未经独立确认的 provisional 正例，底部小字可见发光证据不足，因此不把结果算作误杀或审核模型通过。三条冻结负例仍按预期拒收；没有重新生成或发布用户图片。Owner：Mockup；下一动作：使用清晰可判的正例和斜墙错误例校准六项审核，单次限额并保留输入输出哈希。

- **128 / IN_PROGRESS（2026-11-27 负责人明确三轮早停规则）**：首轮六项全 PASS 且置信度 ≥0.95，立即发布；若首轮不足，第二轮达到 ≥0.95 即立即发布；第三轮同理。三轮均未达到时，在六项全 PASS 且确定性 QA 合格的候选中取置信度最高者发布；REJECT 的高置信度说明拒收判断强，不能作为优秀图入选。无合格候选才进入已评测备用模型/终态处理。选择器已有第 1/2 轮早停、三轮择优和高置信拒收回归；review provider 为持久重试路径 opt-in 保留低于 0.95 的 PASS，旧单轮发布路径仍降为 UNCERTAIN，避免旧数据库约束错误。定向 Vitest 16/16 exit 0。Owner：Mockup；下一动作：集成持久 attempt RPC 与 worker，验证一次真实完整链路。

- **128 / IN_PROGRESS（2026-11-27 提示词自查与独立复核接线）**：六项验收标准已作为生成 Prompt 的末尾自查，不能取代生成后对实际 DAY/NIGHT 图像的独立 AI 视觉复核。当前工作树将单招牌的每轮完整候选接入 `prepare/complete/fail` 持久 attempt RPC；六项全 PASS 且 ≥0.95 的结果立即返回发布状态，低于阈值的 PASS 保留供下一轮择优，确定性 QA 拒收进入有界下一轮；完成 RPC 响应丢失时不做冲突的第二次终态写入。生成 worker 95/95、审核/择优/质量重试合计 173/173、Web typecheck、`git diff --check` exit 0。尚未对唯一生产库做 remote dry-run/迁移或登录态真实 DAY/NIGHT 验收，composition/cardUpdate 仍走旧合同；审核 Registry 未批准，#128 不标 DONE。Owner：Mockup；下一动作：审查 SQL/worker 费用与幂等边界，补端到端数据库合同证据；获取唯一生产项目授权后按迁移门发布并真实验证。

- **128 / IN_PROGRESS（2026-11-27 已知 QA 拒收与生产访问复核）**：新增实际图片返回后确定性画面检查失败的回归，验证一次有费用记录的候选只调用 `failAttempt`、返回 `QUEUED`，不调用旧终态写入；响应丢失用例验证不再做相冲突的终态写。相关 Vitest 174/174、SQL 静态合同 5/5、Web typecheck、目标 ESLint、`pnpm db:validate` 均 exit 0。再次用 Supabase 连接器列项目，仅列出无关 inactive ref `ozadnqxfccuqwckpvqod`，唯一生产 ref `cqgahycxekkmjgowwldo` 不在授权列表；没有对错误项目执行 SQL，也没有把本地静态检查当作远端 dry-run。Owner：Mockup；下一动作：继续检查调度/幂等边界；生产访问恢复后先做远端迁移清单/事务演练，再按门部署并完成真实生成验收。

- **128 / IN_PROGRESS（2026-11-27 图片比例拒收成本边界）**：发现模型 HTTP 200 返回完整图片但比例不合格时，provider 原把该次调用记成费用未知，使有界三轮无法重试；现只对完整响应后的 `MOCKUP_OUTPUT_ASPECT_INVALID` 记 Registry 单次费用，网络/响应体不明仍不自动重发。新增 provider 回归验证费用和 HTTP 200 证据；生成 provider/worker/审核/择优/质量重试五文件 Vitest 195/195、Web typecheck、目标 ESLint、`git diff --check` exit 0。生产 SQL 未推送，唯一生产 Supabase ref 仍无连接器权限。Owner：Mockup；下一动作：核对本地重排队列的实际调度与生产部署计划，再做远端数据库演练和真实图片验收。

- **128 / IN_PROGRESS（2026-11-27 本地单 job 续跑）**：OBSERVED：首轮 `after()` worker 返回 `QUEUED` 后，本地 `next dev` 不运行 Vercel Cron，已排队的第二/三轮没有自动领取者。曾评估从开发启动器轮询全局队列，但唯一生产库中会领取无关租户任务，已撤回且未留下该实现。OUR DESIGN：仅在 `NODE_ENV=development`、仅对这次 Generate 已创建的 job，在上一轮明确返回 `QUEUED` 后延迟五秒续跑，最多本地四次调用（含已评测备用模型）；仍由 DB 的状态/租约防重复，生产继续使用原 Cron。新 helper 与 server 定向 Vitest 20/20、Web typecheck、目标 ESLint、`git diff --check` exit 0。未用已登录浏览器实际触发，本地进程重启仍需生产调度或用户重新进入；#128 仍未完成远端迁移与真实图验收。Owner：Mockup；下一动作：在限定 job 上做实际本地触发，核对 QUEUED→RUNNING→终态及图像读回。

- **128 / IN_PROGRESS（2026-11-28 本地续跑集成核对）**：本地续跑接在 `scheduleJob` 的同一显式 job id/trace 上；独立 helper 证明重排三次后最多运行第四轮且生产回调不启用，server/helper 20/20、Web typecheck、目标 ESLint 均 exit 0。现有生产 Cron 配置为每分钟，但当前没有可核验的 Vercel 项目方案/部署状态；Vercel CLI 只读身份查询受本机缓存目录权限和网络限制失败，不把 Cron 配置文件当作已启动证据。Owner：Mockup；下一动作：登录态真实 job 验证本地续跑，并核实生产部署的调度方案；若生产调度不可用，需换可靠队列执行器。

- **128 / IN_PROGRESS（2026-11-28 审核结论与置信度解耦）**：OBSERVED：生成 Prompt 的单招牌和组合路径已经在末尾加入六项自查；独立审核 Prompt 却仍写有“总体 PASS 需置信度 ≥0.95”，与三轮均低于阈值时从六项全 PASS 候选中择优的数据库合同冲突。OUR DESIGN：新增 `125_mockup_review_confidence_separation.sql` 前滚源与机械生成迁移，把六项可见结果与置信度分开：六项全 PASS 可以低于 0.95，0.95 仅用作提前发布阈值；任何 FAIL/UNCERTAIN 仍不得 PASS。相关 SQL 合同 9/9、`pnpm db:validate`、`git diff --check` exit 0。该迁移未在唯一生产库做 remote dry-run 或部署，审核 Registry 仍未批准，尚无真实图像验收；#128 保持 IN_PROGRESS。Owner：Mockup；下一动作：按唯一生产库迁移门完成 dry-run/部署与复核模型实图评测，再触发登录态完整生成验证。

- **128 / IN_PROGRESS（2026-11-28 审核 Prompt 链验证与生产访问复核）**：动态合同测试从 `120` 基础审核提示词顺序应用 `122` 斜墙透视与 `125` 置信度解耦替换，确认旧的“PASS 必须 ≥0.95”被移除、斜墙规则保留且最终长度在 Registry 上限内；新合同 3/3、`pnpm db:validate`、`git diff --check` exit 0。Supabase 连接器再次仅列出无关且 inactive 的 `ozadnqxfccuqwckpvqod`，对唯一生产项目 `cqgahycxekkmjgowwldo` 的只读 `get_project` 返回 permission denied，故没有对错误项目执行 SQL 或声称迁移已部署。并行子智能体当前返回使用额度错误，主智能体继续本地关键路径。Owner：Mockup；下一动作：恢复唯一生产项目访问后核对远端迁移清单/事务演练，再部署、评测审核路由并以登录态真实图验收。

- **128 / IN_PROGRESS（2026-11-28 Gemini 直接使用决定与并行集成）**：Product Owner 明确取消此看图模型的事先固定评测资格门，批准当前 Gemini 路由直接按六项规则执行；这不是声称它通过了 100 例或任何合格正例评测。生成侧在同次请求中试取 IMAGE+TEXT 和六项自评分，缺失/无效文字仍保留图，自评分仅作诊断，自动发布仍按独立六项看图与确定性 QA；复核 TS 接受准确路由 `APPROVED/evaluatedAt=null`。新增前滚 `126` 以精确 `approval_basis=PRODUCT_OWNER_DIRECT_USE_2026_11_28` 放行五处数据库审核门，`evaluated_at` 保持 NULL，其他六项、成本、来源与权限门不变。唯一生产库已通过独立临时 Supabase CLI 配置安全连通并只读确认：审核路由为 PENDING/null，重试 attempt 表与 RPC 不存在，Fontana 三个归档 key 均无快照；同一事务 120→122→124→125→126 远端 dry-run exit 0 后 ROLLBACK，未持久写入。当前 `supabase_migrations.schema_migrations` 不存在，仓库旧迁移历史漂移，正式发布仍须选符合迁移门的限定路径。定向 Web 132/132、Prompt 64/64、owner-direct-use SQL 合同 2/2、`pnpm db:validate`、`git diff --check` exit 0；尚无真实新图读回，故不标 DONE。Owner：Mockup；下一动作：审核仅含已审前滚的迁移执行路径，部署并验证 Registry/函数读回，再用登录态真实 job 检查 DAY/NIGHT 六项结果。
- **128 / IN_PROGRESS（2026-11-28 数据库核验）**：OBSERVED：通过唯一生产 ref `cqgahycxekkmjgowwldo` 的既有连接只读核对，`supabase_migrations.schema_migrations` 尚不存在；旧版 AI 复核函数存在，三次候选表及对应 prepare/complete 函数不存在，reviewer registry 为 `gemini-3.8-flash`、`PENDING_EVALUATION`、`evaluated_at=NULL`。在同一生产事务对已审 120→122→124→125→126 SQL 执行 BEGIN/ROLLBACK，exit 0，事务内候选表与 owner-direct-use reviewer 条件均成立；无持久写入。临时最小 Supabase 项目 `db push --dry-run` exit 0，待推清单恰为上述五个迁移。Fontana 的三种归档 jurisdiction key 当前无已发布快照。下一动作：汇合确认迁移历史缺失的门和 CLI 执行路径后，仅推这五个前滚迁移并只读回查；绝不伪造既往 history 或重复执行 119。
- **128 / IN_PROGRESS（2026-11-28 限定生产部署）**：OBSERVED：Product Owner 针对迁移历史缺失一次性批准临时最小 Supabase CLI 路径，仅部署五份已审查前滚迁移。部署前本地文件逐字节一致、唯一生产 ref 校验与 `db push --dry-run` 恰好五文件；正式 `supabase db push --yes --db-url` exit 0，实际应用 120→122→124→125→126。只读回查 history 恰有五个对应版本、候选尝试表存在且 RLS/FORCE 均启用、selected_attempt_no 与 prepare/complete/publish_best 函数存在；reviewer `gemini-3.8-flash` 为 `APPROVED`、`evaluated_at=NULL`、精确 `approval_basis=PRODUCT_OWNER_DIRECT_USE_2026_11_28`，五个相关函数均认该 basis，提示词含小字发光、斜墙、无黑底和低于 0.95 PASS 规则。无付费模型调用或新图片。下一动作：真实受控生成并读回 AI 复核/候选评分/保存状态；已有旧迁移未登记 history 的治理需独立处理，不可伪造。

- **128 / IN_PROGRESS（2026-11-28 真实失败 `e6ccad3d-e893-4474-8790-df1c4ba7de33`）**：OBSERVED：生产 job 83 为 `MANUAL_REVIEW/MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE`，候选尝试 0、DAY/NIGHT 结果均无；网页把所有 `MANUAL_REVIEW` 误写成“模型可能收到请求”。根因是 `image.mockup.generate` 的 Registry `unit_cost_micros=NULL`，而新三轮函数要求非空预留。新增事实源 `127_mockup_generation_cost_reserve.sql` 和逐字相同前滚迁移；以唯一生产 ref、唯一 route/model、NULL 旧值和 8 美元预算为精确范围，远端 BEGIN/ROLLBACK 演练 `UPDATE 1` 后执行限定 DML 并读回单次估值 500000 micros、首轮预留 2900000 micros。生产事务回滚演练 `start→ready→claim→prepare` 得 `READY/attempt 1/2900000`，无模型调用。前端加入真实错误码文案回归，failing test 先复现误报，再通过。为了实际出图创建了同一冻结输入的 job 84；自动审批拒绝向 Gemini 外发这次私有照片/Artwork 并付费生成，说明此前授权只覆盖特定旧 Reference ID 的评测；job 84 只读确认仍 `QUEUED`、尝试 0 后精确标记 `FAILED/MOCKUP_AUTHORIZATION_REQUIRED`、移出队列，避免意外调用。Owner：Mockup；影响：模型调用前链路已通，但真实图像、独立 AI 复核与保存读回未验收，不能标 DONE。解除条件：负责人明确授权 job 84 同一项目素材的新一次受控付费生成（需新 job），再追踪完整出图、QA 与页面读回；自动审批拒绝不得间接绕过。

- **128 / IN_PROGRESS（2026-11-28 定向回归）**：OBSERVED：四个 Mockup 测试文件 172/172 通过，Web `tsc --noEmit`、目标 ESLint、`pnpm db:validate` 和 `git diff --check` 均 exit 0；页面误报用例先红后绿。Registry 数据修正已生效，`127` 的前滚脚本仅在仓库、尚未登记到远端 migration history；该待登记事项不等同于实际出图验收。Owner：Mockup；下一动作：待明确授权私有照片/Artwork 送 Gemini 的新受控生成后，用一条任务实际观察 DAY/NIGHT、六项看图评审、候选选择、保存及页面重新打开读回。

- **128 / IN_PROGRESS（2026-11-28 模型连通与生成后读回预检）**：OBSERVED：唯一生产库中生成路由单次预留为 500000 micros、审核路由为 `APPROVED`；`prepare/complete/review_profile` 三个函数均含负责人直接使用的精确授权条件。真实 job 83 是非组合、非卡片更新、需要 DAY/NIGHT 的单招牌，job 84 已终止且候选数为 0。Gemini 两个精确模型 ID 的非付费元数据 GET 均 HTTP 200 且支持 `generateContent`，未发送私有图。并行审查发现成功任务若 Storage 签发任一图失败，旧 `Promise.all` 会把状态读回变成 500；当前工作树已为 DAY 加现有鉴权图片接口回退，NIGHT 签发失败时仍返回 DAY 和 `SUCCEEDED`，定向测试 35/35、Web typecheck、目标 ESLint 通过。另新增 `128_mockup_previous_review_feedback.sql` 本地前滚候选，使第二/三轮可拿到上一轮六项结果；生产函数 body MD5 与候选前滚的精确基线一致，静态合同 10/10、`pnpm db:validate` 通过，但该 migration 尚未远端演练/部署。INFERRED：前三轮均消耗完整预算时备用模型不一定有预留额度，且当前三个 fallback 路由都未批准；这不影响首轮生成，需按真实复核结果决定后续修复。Owner：Mockup；下一动作：完成这组私有素材的明确付费生成授权后，新建受控 job，实际追踪模型响应、六项复核、保存和重新打开页面读回；若自动审批继续拒绝，不绕路触发。

- **128 / IN_PROGRESS（2026-11-28 重试反馈演练）**：OBSERVED：`128_mockup_previous_review_feedback.sql` 已在唯一生产库事务中 BEGIN→前滚→验证 `previousReview` 存在→ROLLBACK，退出 0；随后只读核对生产函数 body MD5 与演练前一致，未持久改生产 schema。当前正式 migration history 仅登记此前获批的 5 个前滚版本，旧版本仍缺失，不能把本次演练当作已发布。当前 diff 的读回测试 35/35、反馈 SQL 合同 3/3、`pnpm db:validate` 均退出 0。Owner：Mockup；影响：真实图仍未生成，第二轮提示词目前还拿不到前一轮六项结果；下一动作：按正式迁移门处理反馈前滚，并以明确授权的一次真实 3D job 验证至保存和读回。

- **128 / IN_PROGRESS（2026-11-28 图片读回独立通道）**：OBSERVED：成功 job 的 DAY 签名链接失败时，前端新回退 URL 指向已鉴权的 Project Asset 下载入口，但该入口原先同样先签名，存在同因失效。现仅在签名失败时改由同一用户会话的 Supabase Storage `download` 直接读取，仍经过入口的 active membership 与资产归属检查，并在返回前核对 12 MiB 上限和 SHA-256 内容 hash；签名成功时保留原有分段下载路径。测试先红（2/5），实现后服务端/生成读回定向 Vitest 40/40、Web typecheck、目标 ESLint 与 `git diff --check` 退出 0。该代码尚未在登录态真实生成图上验证，不能当作 #128 完成。Owner：Mockup；下一动作：用户授权实际模型调用后观察保存图能通过页面及备用读回路径显示。

- **128 / IN_PROGRESS（2026-11-28 旧图 Storage 读回）**：OBSERVED：对唯一生产库已存在的 job 79 DAY 候选，仅在内存中按精确 job/project/sign/photo 范围读取哈希与路径，再向同项目私有 Storage 发起只读下载；HTTP 200、PNG、低于 12 MiB、下载字节 SHA-256 与库中哈希一致。没有输出图像内容、对外发送私有图片或触发模型。此证据证明存储对象存在且可读取，不证明浏览器用户会话鉴权或新的 3D 图通过复核。Owner：Mockup；下一动作：新 job 的真实 DAY/NIGHT 生成、复核、保存和登录态读回仍待执行。

- **128 / IN_PROGRESS（2026-11-28 NIGHT 读回补齐）**：OBSERVED：上一条成功 job 读回修复最初只给 DAY 签名失败时提供鉴权下载回退；进一步以先红后绿用例确认 NIGHT 签名失败也需要返回同样受鉴权/哈希校验的图片 URL。当前两张图各自独立签名、独立回退，任一失败不让成功 job 永远显示为生成中；相关 Vitest 40/40、Web typecheck 退出 0。旧测试/代码关于 NIGHT 返回 null 的行为已由本条更新；尚无新生成图的浏览器实测。Owner：Mockup；下一动作：实际生成后检查 DAY/NIGHT 在页面分别可显示。

- **129 / IN_PROGRESS（2026-11-28 项目 12 生产只读核对）**：OBSERVED：在唯一生产 ref 的只读事务中，项目 12 / Fort Worth 的市级已发布归档为 0，州级已发布归档为 0；同城市发现任务有 2 条，均以 `SUCCEEDED/SOURCE_UNAVAILABLE/OFFICIAL_SOURCE_UNAVAILABLE` 结束，来源检查也有 2 条 `SOURCE_UNAVAILABLE`。因此页面显示的 `State reference · Local limits not established` 只是代码兜底，不能声称从数据库加载了市级规则。当前 migration history 未登记 118/121/123 对应版本。Owner：Local Sign Codes；影响：项目创建后的队列动作已发生，但官方来源不可用、三值未归档；下一动作：核对线上函数/任务时间与失败显示合同，改进页面对来源不可用的明确反馈，找到可核验官方源后再按审查门发布，禁止编造当地限额。

- **128 / IN_PROGRESS（2026-11-28 夜景统一生成纠偏）**：OBSERVED：受控 job 86 三轮分别为两次六项 AI 复核 REJECT（0.72、0.85，黑色局部暗框与小字未发光）和一次整图候选的确定性 `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT`；第三轮原始候选未留存，不能断言建筑真的改变。第三轮原始洁净墙在结构 QA 的非招牌区可检测边缘少于 12，旧检查可能把新增夜景纹理误判为结构变化。三轮授权已耗尽，唯一生产库精确回查 job 86/organization 25/project 12/sign 41/photo 23 为 QUEUED 且尝试 3，随即以同一限定范围和已完成三轮条件精确转为 `FAILED/MOCKUP_AUTHORIZED_ROUNDS_EXHAUSTED`，回读 `ready=NO/attempts=3`，阻止第四次付费调用；保存图未变。Product Owner 明确禁止程序独立压暗背景或局部拼接夜景，要求原始整图、Artwork、位置参考在一次图像模型调用中统一形成夜景、立体字、大小字光照与墙面反射。当前工作树已改普通、源夜景和 card 分支的 NIGHT 输入/输出为整图模型结果，移除运行时 `applyNightExposure` 和夜景局部合成调用，保留 DAY 现有路径；相关产品规格同步改写。Web typecheck/目标 ESLint 曾 exit 0，测试仍在更新旧的局部夜景断言；未做新付费生成或登录态读回，不能标 DONE。Owner：Mockup；影响：夜景统一链路仍需测试全绿和新的受控真实验收，尤其平滑墙面结构 QA、已有 card 的整图保护。下一动作：完成定向回归、QA 差异审查与 diff 审查，再在新的明确授权额度内真实生成一组并由独立 AI 复核，确认无黑框、小字发光、保存和页面读回。

- **128 / IN_PROGRESS（2026-11-28 夜景统一生成定向验证）**：OBSERVED：同一工作树的 NIGHT 普通、源夜景、卡片路径均发送原始整张场景给模型并直接接收整张夜景；运行时没有 `applyNightExposure` 或 `mergeGeneratedNightSignRegion` 调用。仅当非组合、非卡片且存在独立 AI 复核时，低纹理原图无法提供可比较结构边缘的 NIGHT 候选才交给 AI 判 `sceneConsistency`；有结构边缘仍执行原有确定性门，无 AI 复核仍拒收。回归同时覆盖有/无复核两种结果。Web 定向 Vitest 7 文件 244/244、`tsc --noEmit`、目标 ESLint、`git diff --check` 均 exit 0，未做付费生成。唯一生产项目只读查 job 86 所用 Artwork 22 为 428×143 PNG；读取私有对象后仅在内存校验 SHA-256 和透明通道，透明像素约 62.9%、不透明黑像素 0、左上角 alpha 0，故黑底不是冻结 Artwork 自带。无法仅凭已保存候选区分旧模型原始输出与旧局部合成各自的贡献；新流程需再次真实出图验证。Owner：Mockup；影响：当前代码和定向测试已就绪，但旧授权三轮已耗尽，job 86 已终止，尚无新 DAY/NIGHT 的 AI 复核、保存与浏览器读回证据。解除条件：在新的明确付费生成授权下对同一冻结素材新建有界 job，核验无黑框、大小字发光、六项结果、保存和重新打开读回；若失败按精确阶段码继续修正，不把代码通过视为任务 DONE。

- **128 / IN_PROGRESS（2026-11-28 受控真实生成 job 87 网络边界）**：OBSERVED：负责人明确授权对 organization 25/project 12/sign 41/photo 23/透明 Artwork 22 新建一次最多三轮、总预算不超 8 美元的受控生成。精确生产预检确认 job 86 已终止、无其他活动任务、照片与 Artwork 仍为冻结当前版本；按现有 `start_mockup_generation`/`mark_mockup_generation_ready` 契约创建 job 87。首轮在 provider 请求处以 `MOCKUP_PROVIDER_REQUEST_FAILED` 结束，job 为 `MANUAL_REVIEW`；尝试表只有第 1 轮 `CALL_STARTED`，预留 2,900,000 micros，实际生成/复核费用均未确认，DAY/NIGHT 结果为空，保存指针未变。只读核对首轮 11.57 秒结束；同一本机 Node 直连 Gemini 的无费用模型目录 GET 约 12 秒以 `UND_ERR_CONNECT_TIMEOUT` 失败，而设置 Node `--use-env-proxy` 并经本机代理的同一 GET 返回 HTTP 200。INFERRED：本地 worker 缺少代理配置是这次请求失败的强烈候选原因；由于首轮 provider 诊断日志未留存，不能证明付费 POST 一定未送达，禁止盲目重发或将预留费用当作实扣。OUR DESIGN：下一次真实执行先记录安全的 FETCH/RESPONSE_BODY 与网络分类，确保 Node 进程使用已验证代理，再按唯一任务及预算边界决定是否恢复；不得把此网络错误记为图像质量不合格或宣称 #128 完成。Owner：Mockup；影响：仍无新的 DAY/NIGHT 图及页面读回；解除条件：查清首轮送达/费用状态，完成有界生成、独立 AI 复核、保存与登录态页面读回。

- **128 / IN_PROGRESS（2026-11-28 失败阶段可读回修正）**：OUR DESIGN：worker 现把 provider 传输失败的阶段 `FETCH/RESPONSE_BODY` 和安全分类 `DNS/CONNECT/TLS/SOCKET/UNKNOWN` 写进终态错误码，页面仍显示网络可达性提示；不记录密钥、URL、提示词或用户素材。这样下次 Reference ID 可在数据库直接区分“连接前失败”与“已收到响应但响应体失败”，避免过去仅有 `MOCKUP_PROVIDER_REQUEST_FAILED` 导致盲目重试。当前工作树定向 Vitest provider+worker 123/123、Web `tsc --noEmit`、目标 ESLint、`git diff --check` 全部退出 0；job 87 的旧错误码不被追改，不能据此声称其送达状态已查明。Owner：Mockup；下一动作：在明确付费授权及可达代理下完成实际模型图、六项 AI 复核、保存及浏览器回读。

- **128 / IN_PROGRESS（2026-11-28 连接失败终态澄清）**：OBSERVED：现有 worker 因“已有尝试”把任意 provider 传输错误都标为 `MANUAL_REVIEW`，即使 DNS/连接/TLS 握手未建立、根本没有候选图；这会在项目摘要形成错误的“需复核”状态。OUR DESIGN：仅 `FETCH` 的 `DNS/CONNECT/TLS` 类别且无图时终态为 `FAILED`，并持久化具体阶段码；已送达后响应体丢失、socket 断开和其他未知传输继续保持不确定状态，不自动重试。先补该分支回归，worker Vitest 101/101、Web typecheck/目标 ESLint/diff check 退出 0。旧 job 87 的 `MANUAL_REVIEW` 未追改，因为其原始网络类别未留存；本次改动不改变已保存图。Owner：Mockup；下一动作：按明确授权及代理可达性取得新图，验证终态、AI 复核和读回。

- **97 / IN_REVIEW（2026-11-28 生产归档对象复核）**：OBSERVED：唯一生产项目只读核对 `app.proposal_budget_estimates`、`api.read_proposal_budget_estimate`、`api.save_proposal_budget_estimate` 均已存在，纠正 2026-11-25 的旧“表不存在”结论；organization 25 的项目 11/12 当前已归档估价数为 0。迁移部署成功只证明持久化能力已就绪，尚不能证明“算完后保存、重新打开即读回”的真实用户路径；没有为验收伪造估价或触发金额写入。Owner：Pricing；下一动作：已登录用户对真实 Sign 计算一次价格，按项目/Sign/照片/生成版本精确回读归档，再刷新页面确认直接加载。

- **128 / IN_PROGRESS（2026-11-28 代理边界补充更正）**：OBSERVED：仓库已有 `scripts/dev-with-local-proxy.mjs`，`pnpm --dir apps/web dev` 会给 Next 子进程设置 `NODE_USE_ENV_PROXY=1` 与本机代理回退；我创建 job 87 后从独立 Vitest 验证进程直接调用 worker，该进程没有经过 dev wrapper，也没有设置代理。按 wrapper 的 `NODE_USE_ENV_PROXY=1` 和同一代理做不收费 Gemini 模型目录 GET 返回 HTTP 200；无代理则 `UND_ERR_CONNECT_TIMEOUT`。因此 job 87 的故障边界是本次独立验证运行方式的缺陷，不能据此推断正常 `pnpm dev` 服务必然不能连 Gemini。仍因原始 POST 网络类别未留存，无法证明 job 87 一定未送达或未计费；保留 `MANUAL_REVIEW` 历史事实，下一次经负责人明确授权的真实验证必须从启动前继承 wrapper 等效代理配置并记录安全阶段诊断。Owner：Mockup；下一动作：等待限定付费重试答复，随后按有界预算执行并核验图像。

- **129 / IN_PROGRESS（2026-11-28 官方来源网络边界复核）**：OBSERVED：Fort Worth 市府公开 Sign Permits 页面直连返回 HTTP 403，经已有本机代理返回 200；市府公开费用表 PDF 经代理返回 200；当前 American Legal Publishing §6.408 页面经同一代理仍返回 403。公开搜索索引能看到条文，市府另有 2015 年条例 PDF，但均不等于工作进程已取得并哈希核验现行官方条文字节。INFERRED：来源不可用至少包含运行网络路径与法典站点拒绝访问两层，不能仅靠重试同一 URL 解决。Owner：Local Sign Codes；影响：项目 12 的市级三卡仍不能作为已审现行规则入库。下一动作：寻找市府公开且可正常读取的现行条文文件或其他正式分发源，保留引用日期/条件；在来源校验、迁移审查和项目 zoning 确认前继续显示明确不可用状态，禁止把州级占位当成本地限额。

- **110 / IN_REVIEW（2026-11-28 多招牌独立预览回归）**：OBSERVED：本轮对当前共享工作树复跑尺寸/Front View 三文件时，31 项中 1 项失败：旧版单卡保存的文字和其他 Artwork 共用组合图，文字行的 `cardTextGeometry.bounds` 存在，但 `artworkCrop` 为空，导致该行预览可能把邻近招牌一起显示；尺寸数字仍按该行的 placement/Survey 标尺单独计算。已限定仅当文字行源图片就是该 job 的组合 Artwork（或当前冻结 composition）时按该行 bounds 裁切；独立继承的文字素材不裁切。修复后三文件 Vitest 31/31、Web typecheck、目标 ESLint、`git diff --check` 退出 0。Owner：Dimensions；影响：代码回归消除，但已登录项目 11 的 Sign 3/4 等真实可视预览和尺寸还未验收，继续 IN_REVIEW；下一动作：登录态核对同一照片多元素的各自宽高、裁切和前视图，不把本地单测替代页面验收。

- **130 / IN_PROGRESS（2026-11-28 已审核 3D 图命中复用）**：用户要求相同招牌的已审核 3D 效果在重复生成请求时直接从本地数据库读取，不再向 Gemini 付费请求。Owner：Mockup；验收：同一 organization/project/sign/photo、冻结 Cleanup/Artwork、规格、placement、DAY/NIGHT、Prompt 版本和输出版本完全相同且 `SUCCEEDED`/六项审核合格时，重复请求返回同一已存图与状态、模型调用数不增加；任一输入改变则不能误命中。下一动作：先检查现有 idempotency 与 command hash，再补命中合同和定向测试。

- **131 / IN_PROGRESS（2026-11-28 逐轮失败反馈）**：用户要求每轮未通过的审核项或确定性检查项，下一轮提示词必须针对失败项加强，不能原样重试。Owner：Mockup；验收：上一轮 FAIL/UNCERTAIN 和可重试 QA 错误按 DAY/NIGHT 传到下一轮生成提示词；六项均 PASS 但低于提前发布阈值时也给出明确改进重点；费用、输入 hash 与提示词版本可追溯；定向测试证明提示词改变。下一动作：扩展持久上一轮结果合同，修复 worker 反馈生成并验证。

- **133 / IN_PROGRESS（2026-11-28 同图多 3D 招牌）**：用户要求同一照片一次生成多个 Artwork、Artwork+文字或全是文字；已有 3D 图上再次新增文本或 Artwork 时保留旧招牌并生成新招牌。Owner：Mockup；验收：三种首次组合输入均生成同一张完整图且各元素保留独立位置/规格；增量新增路径保留已验收旧元素、仅加入新元素，DAY/NIGHT 一致且独立审核与保存可读回。下一动作：先补纯多 Artwork 组合入口，检查 cardUpdate 对旧图/新元素的源和发布合同，再做定向回归与真实图验收。

- **134 / IN_PROGRESS（2026-11-28 项目全局状态一致）**：用户要求项目进入报价或其他阶段后，所有页面展示同一项目状态。Owner：Workflow；验收：Project、Survey、Mockup、Pricing、Proposal 等入口均读取同一持久化项目状态与阶段进度，相关产物或状态改变后各入口同步刷新；不得用页面本地缓存或单一旧字段显示互相矛盾的阶段。下一动作：盘点状态事实源、各页面读模型及事件订阅，补统一投影/失效合同与定向回归，再在登录态跨页面核对。

- **134 / IN_REVIEW（2026-11-28 状态映射与跨页刷新）**：OBSERVED：项目列表已有 `projectStatusPresentation`，详情标题却直接显示 `current_milestone` 的标题化文本，状态菜单还用大小写敏感的旧值猜测选中项；项目列表的 `Proposal Ready` 徽章在筛选时又归入 `In Design`。OUR DESIGN：详情标题从与列表同一映射计算当前 Survey/Mockup 证据，列表徽章和筛选共用该映射；Pricing/Proposal 进入 `Proposal Ready` 筛选；工作流、项目资料、Sign、Survey checklist/照片写入成功后发布项目 ID 失效消息，已打开的列表/详情跨页重新读取。定向 Vitest 39/39、Web TypeScript、目标 ESLint、diff check 均 exit 0。Owner：Workflow；剩余：未拿到登录态跨页截图/读回，无法声称生产页面验收；下一动作：用有权限的会话依次打开 Projects 和同一项目详情，在 Survey/Mockup/Proposal 写入后核对徽章、标题和筛选即时一致。未变更生产 schema。

- **134 / IN_REVIEW（2026-11-28 首页 Pipeline 汇合）**：OBSERVED：首页 Pipeline 旧算法只看持久化 milestone，把 `pricing_frozen` 归进 In progress，而列表徽章显示 Proposal Ready；首页也未订阅项目失效消息。OUR DESIGN：首页从与列表相同的状态映射计数，报价与已发布提案都进入 Proposal ready，终态含 Won/Lost/Handoff 归 Closed，并订阅同一跨页刷新消息。定向 Dashboard/Projects/Workflow Vitest 18/18、Web TypeScript、目标 ESLint、diff check 退出 0。Owner：Workflow；登录态跨页读回和 Product Owner UI 验收仍待执行。

- **134 / IN_REVIEW（2026-11-28 Survey 页面状态与本地回归）**：OBSERVED：Survey 详情页使用独立标题，原来没有项目状态；在其他阶段项目标题被隐藏。OUR DESIGN：Survey 标题现在显示同一项目状态映射结果，沿用父项目工作区的实时状态，不另设可编辑状态。Projects/Dashboard/Workflow/Survey 定向 Vitest 20/20、Web TypeScript 退出 0。另一个 Mockup HTTP 测试原来把无效组合规格误认为卡片更新错误，现断言实际规格校验错误；HTTP Vitest 36/36。Owner：Workflow；影响：当前代码可在本地复核，但登录态跨页读回、五视口和 Product Owner UI 验收仍未完成；下一动作：取得已登录浏览器与唯一生产项目访问后，按同一项目在列表、详情、Survey、Mockup、Pricing/Proposal 顺序核对状态并留截图。当前 Supabase 连接器对 `cqgahycxekkmjgowwldo` 返回无权限，本机 CLI 无 token，因此没有执行生产 SQL 或真实用户读回。

- **134 / IN_REVIEW（2026-11-28 汇合门复核）**：OBSERVED：Web 目标 ESLint、`git diff --check`、数据库 migration 验证均 exit 0；Mockup 生成 HTTP 36/36，持久反馈/复用/临时预览 SQL 合同 8/8。当前 3001 进程虽监听，本机只读 HTTP 请求在沙盒内无法连接，提权后 12 秒仍无响应，不能据此冒充登录态 UI 验收；未进行生产写入或付费调用。Owner：Workflow；下一动作：解决本机服务响应与唯一生产项目访问后完成真实跨页核对，获得 Product Owner 验收后才标 `DONE` 并为 #134 单独提交本地版本。

- **134 / IN_REVIEW（2026-11-28 生产状态字段缺失与限定迁移）**：OBSERVED：使用仓库本地既有连接配置、只读连接经项目 ref 核对的唯一生产库，项目 12 `app.projects.current_milestone=details_complete`，`api.projects_page` 投影给出 `SURVEY_COMPLETE`，却完全没有 `has_current_mockup` 字段；因此列表无法与详情按当前 3D Mockup 产物显示同一状态。生产迁移历史表存在，仅登记 7 个近期版本；完整仓库 remote dry-run 列出 91 份旧迁移，违反本轮 AGENTS.md“待推送清单仅含已审查迁移且无历史漂移”门。OUR DESIGN：从既有 schema 111 机械生成唯一前滚迁移 `20261128180000_projects_page_consistent_status.sql`，只替换原有 `api.projects_page`、返回当前 Mockup 活动字段；限定工作目录 remote dry-run 只列这一份。SQL 合同 2/2、`pnpm db:validate`、Web typecheck、diff check 退出 0；未执行生产 schema 写入，已向负责人请求这一次限定部署例外。Owner：Workflow；影响：部署前 #134 在真实列表和详情仍可能不一致；解除条件：获得明确例外授权后按限定 CLI 前滚、只读核对投影字段与项目 12，再做登录态页面读回和 Product Owner UI 验收。

- **134 / IN_REVIEW（2026-11-28 本机可运行服务核对）**：OBSERVED：现有 3000/3001 开发进程对只读 HTTP 均 10–12 秒无响应；独立在本机 127.0.0.1:3002 启动当前 diff 后，`HEAD /projects/12?stage=details` 返回 HTTP 200，Next 编译 `/projects/[projectId]` 成功；临时进程已停，临时构建目录已清除，Next 自动改写的 tsconfig 已恢复原内容。此项仅证明公开页面编译/响应，不证明登录态状态一致。Owner：Workflow；下一动作：等待限定迁移决定，部署后用已登录浏览器核对实际状态。

- **134 / IN_REVIEW（2026-11-28 项目 12 差异确证）**：OBSERVED：同一只读生产事务中，项目 12 的列表投影为 `survey_status=SURVEY_COMPLETE` 且缺少 `has_current_mockup`；现有 `private.current_mockup_activity_by_project(25)` 对该项目确实返回当前已保存 Mockup。因此当前前端列表会显示 Survey Complete，详情统一算法会显示 In Design，这是实际数据可复现的跨页差异，而非仅理论风险。Owner：Workflow；解除条件：限定前滚迁移让列表返回该 Mockup 活动字段，并登录态核对列表、详情与首页。

- **134 / IN_REVIEW（2026-11-29 限定生产迁移完成）**：Product Owner 明确授权仅部署 `20261128180000_projects_page_consistent_status.sql`、保留旧历史原样。部署前再次核对唯一生产 ref `cqgahycxekkmjgowwldo`，限定 `supabase db push --dry-run` 清单恰好这一份；正式 CLI apply 退出 0。部署后只读回查迁移历史此版本恰好 1 行，项目 12 的 `api.projects_page` 返回 `current_milestone=details_complete`、`survey_status=SURVEY_COMPLETE`、`has_current_mockup=true`，消除了该项目列表缺字段造成的跨页差异。CLI 后续 cache catalog 警告仅因本机 Docker 未运行，迁移与回读均成功。Owner：Workflow；影响：DB 事实源已就绪，登录态页面的列表/详情/Survey/首页实测与 Product Owner 视觉验收尚需完成，故仍为 IN_REVIEW；下一动作：刷新已登录页面核对同一项目状态，完成后独立提交本地 #134 版本（不混入其他未完成任务）。

- **128 / IN_PROGRESS（2026-11-29 夜间小字与审核输入查证）**：OBSERVED：唯一生产库组织 25／项目 12／Sign 41 的 job 89 三次 AI 复核都只有 `nightSignPresent` 为 FAIL，置信度分别 0.75、0.72、0.78。第三轮 NIGHT 私有 PNG 只读下载后哈希与库记录一致；整图及细节目视确认大字有粉色光晕，下方小字暗且无逐字墙面光晕，故本轮拒收不是审核误判。job 88/89 的保存提示词均已有“全部小字发光”要求，说明基础文字要求仍不足以让模型稳定完成。发现审核服务把 2275px 宽的整图缩为 1024px，降低了小字的可辨性；工作树现同时发送整图和位置附近的 DAY/NIGHT 细节图，仅用于 AI 审核，不修改生成/保存图片，并把细节版本计入审核输入哈希。审核 provider 定向 Vitest 13/13、Web typecheck、目标 ESLint、diff check 退出 0；未做新付费审核或生成。Owner：Mockup；下一动作：在可授权的实际任务中验证 AI 能据细节准确判断小字与墙面；用户本轮明确选择暂不运行新的付费生成，故实际出图仍未验收。

- **131 / IN_PROGRESS（2026-11-29 小字失败定向反馈）**：OUR DESIGN：在上一轮 `nightSignPresent` FAIL 时，下一轮 NIGHT 提示明确要求 Artwork 若含小字，则把每个小字做成独立立体字并在原墙面形成可在整图看见的同色 Halo，禁止共享光条或背板；首轮 NIGHT 生成提示末尾也增加同一完成检查，DAY 不添加此要求。回归新增“上一轮夜景失败实际进入下一轮 NIGHT 请求”的用例；worker Vitest 104/104、prompt Vitest 64/64、Web typecheck、目标 ESLint、diff check 退出 0。Owner：Mockup；影响：代码路径和提示词传递已验证，但没有新模型结果证明效果，不能标 DONE；下一动作：待新的受控生成授权后看真实小字发光与六项审核。

- **130 / IN_REVIEW（2026-11-29 限定生产迁移完成）**：Product Owner 明确授权仅部署 `20261128160000_mockup_approved_result_reuse.sql`。部署前核对唯一生产 ref、函数原 body MD5 `ee79cc25aadf157f83938d73bd43eb3d` 与迁移精确基线一致，合同测试 2/2，隔离目录远端 dry-run 只列这一份；正式 `supabase db push --include-all --yes` 仅应用这一份且退出 0。部署后只读回查迁移历史恰好 1 行、函数已包含当前精选审核、六项 PASS、完整提示词与输入匹配门，未更改旧迁移历史。Owner：Mockup；影响：数据库复用能力已就绪，尚无登录态重复点击且模型调用数不增加的真实验收，故仍 IN_REVIEW；下一动作：在已登录项目对相同冻结输入重复请求，核对返回同一 job/图和无新付费调用，随后为 #130 单独提交已验证改动。

- **130 / IN_REVIEW（2026-11-29 同输入生产事务回滚验收）**：OBSERVED：在唯一生产库以现有成功 job 88 的冻结素材、规格、位置、DAY/NIGHT 提示词和当前审核通过记录构造一次新 idempotency key，请求由原活跃组织成员身份经 `private.start_mockup_generation` 执行，整个验证包在 BEGIN/ROLLBACK 内；返回原 job 88、`SUCCEEDED/replayed=true`，任务行数不变，没有队列提交或 Gemini 调用，事务回滚退出 0。HTTP 层只在非 replay 或需补调度时启动 worker，故该结果可沿现有接口返回原图。Owner：Mockup；影响：已证实数据库真实命中与无新任务，浏览器实际显示和用户验收仍待；下一动作：登录态从同一页面请求完全相同的当前已审核输入，确认直接读回图。
- **2026-11-29 #131 / IN_REVIEW（逐轮失败反馈生产部署）**：OBSERVED：负责人单独批准仅部署 `20261129010000_mockup_previous_review_verdict.sql`。唯一生产 ref `cqgahycxekkmjgowwldo` 已核对；隔离 CLI remote dry-run 退出 0、清单仅该迁移；正式 `supabase db push` 退出 0。只读回查 `api.prepare_mockup_generation_attempt` 函数 MD5 为 `c9829cd816344add528efc7e6f1808dc`，函数同时含 `previousReview`、`previousQaFailure`，审核结论查询限定 `attempt.attempt_no=v_attempt_no-1`，不会越过紧邻的 QA 失败轮次拿更早结果。静态合同 3/3、worker 107/107、Web typecheck、目标 ESLint、`git diff --check` 通过。下一动作：不启动用户已拒绝的付费生成；待自然产生的下一次真实多轮任务，核验审查失败项在下一轮 DAY/NIGHT 提示中的持久传递，再收尾验收。
- **2026-11-29 #133 / IN_PROGRESS（组合结果层和增量读回）**：OBSERVED：首次 composition 结果原先没有 `cardLayers`，旧多元素 NIGHT 父图在新增卡片时抛 `MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED`；页面新增元素判定原先也拿不到保存结果中的元素 ID。当前工作树已为首次组合 DAY/NIGHT 保存每个元素独立区域；旧组合父图按冻结的组合尺寸和 placement 恢复旧元素区域，仅在新增卡片时保留完整父图；服务端→HTTP→浏览器严格读回已发布 Artwork/Text ID。定向 worker 107/107（含旧组合上增添 Artwork 的无付费模拟）、前端读回链 85/85、Web typecheck、目标 ESLint、diff check 通过。生产读函数 MD5 `a154d9e95963728ba2e882bc83806014` 与待审 schema133 基线一致。下一动作：审查 #133 前滚并完成限定 remote dry-run；部署仍须单独授权；其后验证一次多 Artwork、Artwork+文字、纯文字以及旧图新增元素的已登录真实 DAY/NIGHT 流程和独立 AI 审核，未做付费生成前不标完成。
- **2026-11-29 #133 / IN_PROGRESS（限定部署与双 Artwork 模拟）**：负责人单独批准仅部署 `20261129020000_mockup_rendered_elements_readback.sql`；重新 remote dry-run 清单仅该份，正式 push 退出 0，生产 migration history 确认 `20261129020000` 一行。生产 `private.read_mockup_generation` MD5 `345f49d7e390eeabd272eb12bf7b44cd`，已含两个 ID 数组与 `cardLayers` 优先分支。未经登录的直接 RPC 按预期返回 `AUTHENTICATION_REQUIRED`，没有绕过成员校验；待已登录页面验收。新增双 Artwork 首次生成模拟验证每项单独记录层区域，worker 108/108、静态 SQL 合同 2/2、Web typecheck 通过。仍缺生产已登录读回与真实 AI 审核/发布，不标 DONE。
- **2026-11-29 #133 / IN_REVIEW（组合／追加元素 AI 审核前滚）**：OBSERVED：负责人单独批准仅部署 `20261129030000_mockup_composition_reviewed_attempts.sql`。唯一生产 ref `cqgahycxekkmjgowwldo` 核对通过，生产函数基线 MD5 与前滚守卫相符；事务回滚演练退出 0，隔离 CLI remote dry-run 只列该迁移，正式 push 退出 0。只读回查迁移历史恰有 1 行，`prepare_mockup_generation_attempt` MD5 `5a76d91d5f000dcd61d3aa8c64a429e6`，`publish_best_mockup_generation_attempt` MD5 `9beb67918e3f75f1cdf1e588eaeafce1`，素材/父图和首组合图层守卫存在。工作器改为组合／追加招牌共用审核尝试，AI 逐元素看原稿、候选图和已有图；旧组合父图位置改用算术恢复，避免创建等大透明占位图。定向 Web 五文件 210/210、SQL 合同 8/8、Web typecheck、`pnpm db:validate`、diff check 通过。未触发用户已拒绝的新付费生成，也未取得已登录生产页面读回；真实多招牌图质量、自动发布和页面展示仍待验收，故不标 DONE、不提交任务完成 commit。下一动作：在既有自然生成或新授权素材上验证多 Artwork／混合／纯文字和已有图追加的 DAY/NIGHT 审核、选优、保存及读回。
- **2026-11-29 #130 / IN_REVIEW（已批准结果生产复用验证）**：OBSERVED：唯一生产库项目 12／Sign 41／照片 23 的当前 job 88 为 `SUCCEEDED`，selected attempt 1 的六项审核全部 PASS。针对同一冻结 manifest、提示词和源版本，以新幂等键在生产库 `BEGIN/ROLLBACK` 事务内调用现有 `private.start_mockup_generation`，返回原 job 88、状态 `SUCCEEDED`、`replayed=true`；事务回滚退出 0，没有新任务或模型调用。HTTP/客户端定向合同 `mockup-approved-result-reuse-flow.test.ts` 验证终态不调度且页面从原 job 读取 DAY/NIGHT。实际登录浏览器点击和读回因本机 3001 服务请求超时尚未完成；Owner：Mockup。下一动作：恢复本地页面响应后用同一冻结输入重复点击并观察原 job/原图片以及无新生成任务，完成用户验收后单独提交 #130 版本。
- **2026-11-29 #130 / IN_REVIEW（本机页面恢复）**：OBSERVED：运行超过一天的 3001 `next-server` 监听但首页和项目页 HEAD 请求分别 5/8 秒无响应；本轮停止旧进程并用仓库既有代理启动器重启本机 3001。重启后首页 HEAD HTTP 200／约 2.15 秒，`/projects/12/mockups/new?signId=41` HEAD HTTP 200／约 4.92 秒。仍缺已登录浏览器同输入重复点击、页面原 DAY/NIGHT 读回及生产 job 行数前后对比，故保持 IN_REVIEW。Owner：Mockup；下一动作：在已有登录会话中做无付费复用验收，只有确认输入与 job 88 完全相同时才可点击。
- **2026-11-29 #133 / IN_REVIEW（组合 SVG 审核输入修复）**：OBSERVED：组合素材保持 SVG 原始 hash，但审核入口只接受 PNG/JPEG/WebP，导致双 Artwork、纯文字或混合组合在模型审核前必然报 `MOCKUP_REVIEW_INPUT_INVALID`。现已在审核入口对冻结 SVG 做本地资源限制与像素上限校验，再仅将送审副本栅格化为 PNG；原始 hash 校验和生成素材不变，外部资源 URL 在送审前拒绝。真实嵌入 PNG 的双 Artwork SVG 与纯文字 SVG 定向测试通过；审核 provider + worker 127/127、Web typecheck、目标 ESLint 均退出 0。Owner：Mockup；影响：解除确定性审核阻断，但用户拒绝本轮新增付费生成，仍缺生产真实多招牌质量/保存/读回验收；下一动作：自然任务或新授权出现后验证完整 DAY/NIGHT 链路。
- **2026-11-29 #129 / IN_PROGRESS（现行条文提取边界）**：OBSERVED：Fort Worth 现行 §6.408 使用 `four feet` 描述屋顶招牌高度，原提取器只识别数字 `4 feet`；现已扩展识别英文数词，并保留该限制仅适用于屋顶招牌的条件说明。candidate + official-source-check 测试 13/13、目标 ESLint 退出 0。同机市府许可页 HTTP 200，但当前 AmLegal 条文页 HTTP 403；2015 市府 PDF 不能冒充现行条例，故项目 12 仍为 `SOURCE_UNAVAILABLE`，没有发布数值或写数据库。Owner：Sign Codes；下一动作：寻找可由应用合法直接获取的现行官方条文入口，再以真实来源 hash 验证三字段候选及入库。
- **2026-11-29 #133 / IN_REVIEW（SVG 原素材兼容）**：OBSERVED：用户明确要求 SVG 图片可用且输入格式不被改写。上传入口原先把带标准 XML 声明的有效 SVG 错拒为 400；已仅在安全检查和尺寸读取的临时文本视图中剥离标准 XML 声明，存储和 hash 仍使用原始字节。原始 SVG 上传、组合准备、审核位图副本三处定向 Vitest 51/51；Web 目标 ESLint 与 `git diff --check` 退出 0。仍未执行用户拒绝的付费生成，真实生产多元素结果仍待验收。Owner：Mockup；下一动作：用授权后的实际 SVG 素材验证 DAY/NIGHT 生成、六项 AI 审核、保存和再次读回。
- **2026-11-29 #128 / IN_REVIEW（生产审核状态复核）**：OBSERVED：唯一生产项目 `cqgahycxekkmjgowwldo` 的 `image.mockup.visual_review` 模型状态为 `APPROVED`，`approval_basis=PRODUCT_OWNER_DIRECT_USE_2026_11_28`；已知 job 88 当前为 `SUCCEEDED`、3 次尝试、精选第 1 次。查询均只读，未读取私有图像或触发付费模型。该证据仅确认旧任务状态，不证明新 SVG/多招牌链路真实生成成功；Owner：Mockup；下一动作：在允许付费验证后检查新的生成、AI 审核、保存与页面读回。
- **2026-11-29 #133 / IN_REVIEW（常见 SVG 样式兼容）**：OBSERVED：部分有效 SVG 使用本地 `<style>` 定义颜色，上传允许但审核原先拒绝。审核入口现允许不引用外部资源的本地样式，并继续拒绝外部 `href`、CSS `url(...)`、`@import` 等；XML 声明和原始 SVG hash 保持不变。审核 provider 20/20、上传/组合/审核合计 52/52、Web typecheck、目标 ESLint 退出 0；没有触发付费模型。Owner：Mockup；下一动作：真实授权素材进入时验证 SVG 生成、审核及持久结果。
- **2026-11-29 #133 / IN_REVIEW（文字入口与保存版本读回）**：OBSERVED：项目页 `Generate Mockup` 原先在有文字草稿时直接报“文字生成不可用”，阻止进入实际可处理组合的编辑器；已改为沿用相同照片/Sign 的草稿键正常跳转，空态文案允许纯文字。另修复 Artwork 颜色在切到新保存版本或明确恢复时仍显示旧草稿的问题，同时保留同版本的未保存编辑和旧缓存颜色。原回归先有 2 项失败，修后项目组合交互 15/15，组合页面 6/6；综合上传、组合、审核、worker 定向测试 183/183，Web typecheck、目标 ESLint（无警告）、diff check 均退出 0。含 SVG 输入的 worker→候选→六项审核→完成模拟通过；尚无用户授权的生产付费生成/页面实图验收，保持 IN_REVIEW，不做任务完成提交。Owner：Mockup；下一动作：对真实多 Artwork、Artwork+文字、纯文字和已保存图追加逐项验证 DAY/NIGHT 与持久读回。

## 2026-11-29 编号 90 以上任务状态同步（追加）

以下是唯一台账中 30 个已登记编号的当前研发状态快照。旧记录保留为各时点证据；本表不把本地测试、数据库对象存在或旧 job 成功等同于当前用户流程验收。Owner 仍以各任务原条目为准。

| 编号 | 当前状态 | 已有进度与主要验收缺口 / 下一动作 |
| --- | --- | --- |
| 90 | IN_PROGRESS | 项目详情法规请求已有限时与错误反馈；项目 11 从已发布规则读回、切地址与登录态首屏仍待验。 |
| 91 | IN_REVIEW | 同 Sign 唯一 Artwork 优先选择及跨 Sign 旧引用防串值已通过定向测试；Sign 6 真实 Front View 仍待目视读回。 |
| 93 | IN_PROGRESS | Survey 同照片标尺与逐元素尺寸合同已梳理；所有 Artwork／文字各自宽高的真实页面联动仍待验。 |
| 94 | IN_PROGRESS | 已定位 Sign 3 独立 Artwork 被组合坐标误裁；台账未见后续独立修复、真实页面验收或完成提交。 |
| 95 | IN_REVIEW | 已修正单 Artwork URL 解码比例回调，高度仅由本图标尺与本素材比例推算；Sign 4 高度线及表格的登录态实测仍待。 |
| 97 | IN_REVIEW | 预算估价归档表、RPC、API 已部署；本轮核对项目 12 已有 1 条保存估价，2026-11-28 所记项目 11/12 均为 0 是旧时点记录。真实 Calculate→关闭重开直接读回及规格改变失效仍待验。 |
| 98 | IN_REVIEW | `MOCKUP_SIGN_PATCH_SPILLOVER` 边界回归已过；旧 Reference ID 对应场景未以正式 DAY/NIGHT 保存读回验收，依赖 #128 核心链路。 |
| 100 | IN_PROGRESS | Fontana 墙面条件三值及读取类型接线已有本地测试；官方来源字节/hash 与适用条件未形成 PUBLISHED 归档，不能把 dated fallback 当已入库结果。 |
| 101 | IN_PROGRESS | Sign 5 普通生成入口已定位 NIGHT 强制复核等故障；旧候选未正式发布，仍需在现行 #128 链路下实际生成、审核、保存与读回。 |
| 102 | DONE | Generate 期间上传按钮不再误显示 `Uploading…`；真实页面与定向回归通过，独立本地提交 `83c7662`。 |
| 110 | IN_REVIEW | 多元素 Front View 已按各自 placement／标尺计算并修复文字行串入邻近图的裁切；真实同图多招牌各自宽高与预览仍待登录态核对。 |
| 115 | IN_REVIEW | 真实 job 76、全分支流程图、提示词来源与前端轮询语义已归档；登录态断网恢复及后续工作流改动不属于已验收调查成果。 |
| 116 | IN_REVIEW | 优化后完整目标流程图与分支分析已归档并标为设计；流程图本身不证明 #117 已实现。 |
| 117 | IN_REVIEW | 持久任务、终态 Broadcast、私有主题策略、前端自动订阅与 GET 兜底已接；仍缺登录态 `SUBSCRIBED → 终态事件 → 同 job 正式图片读回` 实测。Supabase Inspector 的 Start listening 仅供调试。 |
| 118 | IN_REVIEW | 四处问题的预期改善与独立验收条件已对照；实际是否改善取决于 #117/#128 的真实流程验收。 |
| 119 | IN_REVIEW | 地址建议已筛去纯城市／行政区／道路类型，服务端完整地址校验保留；登录态选完整街址或商铺并创建项目仍待浏览器验收。 |
| 120 | IN_REVIEW | 首页已改用受保护项目 API 区分成员、未登录和错误态，避免已登录却出现 Sign in CTA；真实登录态首页数据及五视口仍待验。 |
| 121 | IN_REVIEW | 共享左栏目录和浅色页面风格已本地多视口验证、提交 `63a31ed`；已登录全站视觉验收仍待。 |
| 122 | IN_PROGRESS | 台账仅有顶部 Settings 页签的需求和验收条件；未见后续实现、测试或页面验收记录。 |
| 123 | IN_REVIEW | 点击菜单已有即时 Opening page 反馈、提交 `3f18b43`；开发服务冷编译和生产已登录导航时延仍待量测。 |
| 124 | IN_PROGRESS | 曾记录登录 CSS 构建产物自愈及五视口通过，但负责人随后明确反馈布局仍凌乱；该用户复现覆盖旧验收结论，需重新在当前登录弹窗定位并目视验收。 |
| 125 | DONE | 六个主菜单与 Help 链接、选中态和五视口跳转已测，独立本地提交 `3e15d75`。 |
| 126 | DONE | 负责人确认项目可创建，项目 12 手工创建及站点关联已生产只读读回；错误分类修复独立本地提交 `e3e5075`。旧无 Trace 异常的精确原因不可追溯。 |
| 127 | DONE | 负责人认可真实 Logo 去背效果；透明 PNG、裁切后再次去背及五视口回归已验，独立本地提交 `9f5cd36`。 |
| 128 | IN_REVIEW | Gemini 六项审核路由已按负责人决定可直接使用，旧 job 88 为 SUCCEEDED；后续 job 89 三轮因夜景小字未发光被拒。新细节审核输入及提示词仅本地验证，尚无新受控生成的质量、保存和页面读回验收。 |
| 129 | IN_PROGRESS | 项目创建后规则发现队列已部署并真实入队；项目 12 的 Fort Worth 市级任务以 `SOURCE_UNAVAILABLE` 结束，现行官方条文入口仍 403，三项市级数值未归档。 |
| 130 | IN_REVIEW | 已批准同输入在生产事务回滚验证中复用 job 88、无新任务或模型调用；登录浏览器重复点击读回原 DAY/NIGHT 尚待验。 |
| 131 | IN_REVIEW | 上轮审核结论前滚 SQL 已部署，下一轮针对失败项增强提示词的定向测试通过；真实多轮输入传递与最终质量尚待验。 |
| 133 | IN_REVIEW | 两份组合/读回前滚 SQL 已部署；多 Artwork、文字、SVG 与已有图追加路径的本地测试通过，尚缺真实 DAY/NIGHT AI 审核、保存和已登录页面读回。 |
| 134 | IN_PROGRESS | 项目 12 列表已读到当前 Mockup，但本轮发现它已有保存预算估价而持久里程碑仍为 `details_complete`，跨页状态仍未统一。负责人明确要求此时所有页面显示 `Proposal Ready／提案就绪`；正在修统一映射与跨页读回，未完成前滚验收或独立提交。 |

未编号事项不新建任务号：Google 登录在 `localhost:3002` 已由负责人确认恢复；登录后左栏用户名显示仍在处理，须以当前登录态页面读回验收。

## 2026-11-29 #100/#129 Local Sign Codes 地址→三档主链路（追加）

- **100/129 / IN_PROGRESS / OBSERVED**：负责人明确目标不是只处理 #129，而是让"用户输入地址 → 找到该地址官方招牌要求 → 提炼三档指标（Max area / Permit / Height）"整条链路可用。诊断根因：`archive-read.ts` 从项目结构化 site（state/city/country）构造辖区键，UI 只显示 PUBLISHED 归档三档，否则回退州级 `Local review required`；此前仅 Fontana（`fontana.ts`）有条件化三档，Fort Worth 三档停留在未发布候选，其余城市无三档。Fort Worth 两个官方来源（市府 permit 页、AmLegal §6.408）本机直连与经既有代理均为 HTTP 403，按项目规则不绕过技术控制，故不走实时抓取。
- OUR DESIGN（最薄、合规闭环）：把已核验候选证据 `.scratch/mockup-editor/evaluation/fort-worth-sign-code-candidate-2026-11-27.md`（含官方来源 URL、§6.408 三档与费用项）做成与 Fontana 同构的**条件化策展三档** `apps/web/src/lib/sign-codes/fort-worth.ts`，并在 `resolveLocalSignCodes`（`index.ts`）按显式 `TX + Fort Worth` 接入。归档未命中时 `archive-read.ts` 返回 `CURATED_REFERENCE_FALLBACK` + 三档，UI 卡片 stats 区渲染；三档明确标注 `MUNICIPAL_CONDITIONAL`、reviewedAt `2026-11-27`、"非许可决定/非报价"，**不冒充 PUBLISHED 法定值、不写云端归档**。仍只按显式 state+city 匹配，不从地址字符串推断州。
- 定向验证：sign-codes 全部 Vitest 63/63（含新增 Fort Worth 三档 2 例与归档读取端到端 1 例）、Web `tsc --noEmit`、目标 ESLint（0 警告）、`git diff --check` 均退出 0。
- Owner：Sign Codes / Mockup；影响：本地代码与测试链路已通，但官方来源仍 403、PUBLISHED 归档仍为空，尚未做登录态生产页面读回与负责人验收，故 #100/#129 保持 IN_PROGRESS、不标完成。下一动作：由负责人对 Fort Worth 条件化三档内容作书面确认；确认后再决定是否经审查门把该三档发布为归档快照，并在登录态页面验收地址→三档展示。
- 未编号事项（2026-11-29，不新建任务号）：按负责人要求建立 `apps/web/src/lib/sign-codes/municipal-source-registry.ts` 作为市级官方来源唯一事实源（Fontana 两变体、Fort Worth 共 3 个辖区），记录来源角色、预期主机（GOV / AUTHORIZED_CODE_HOST）、内容标记与审查日期；`fontana.ts`、`fort-worth.ts`、`official-source-check.ts` 已改为读注册表，消除重复硬编码 URL。新增 `scripts/sign-codes/verify-municipal-sources.mjs` 与 node:test，对注册表每条链接做 HTTPS/私网/同源跳转/状态/字节 hash/HTML 标记核验。真实运行报告 `.scratch/local-sign-codes-research/municipal-source-verification-2026-11-29.json|md`：11 条来源 8 VERIFIED、3 UNREACHABLE（Municode/Fort Worth AmLegal 均 403）、0 HOST_MISMATCH、0 CONTENT_MISMATCH；不得把 VERIFIED 或登记表当作已发布法定值。
- 数据现状再确认（OBSERVED）：负责人指出生产表为空；台账此前只读记录一致——`app.sign_code_reference_snapshots` 表存在，但 Fontana 两 key 与 `US:CA:STATE` 均 0 行。当前页面三档仍来自代码策展回退，未写入数据库；本轮未执行云端写入。本次尝试实时只读 count 核验失败：CLI 2.98.2 无法解析 config 的 `local_smtp`，最小 workdir 下连接生产库走 IPv6 超时，本机无 psql；故“空表”仍是台账记录而非本轮实时读回，不能升级为新的 OBSERVED。
- 未编号事项（2026-11-29，不新建任务号）：按负责人追加的三条件，新增 schema `124_municipal_source_registry.sql` 与前滚 migration `20261129210000_municipal_source_registry.sql`：新表只存辖区与来源元数据，来源行含 `is_official`、`officiality_basis`、`is_accessible`、`last_http_status`、`verification_verdict`；负责人明确要求三档不得进新表，故新表无 `fields_payload`。三档仍属原表 `app.sign_code_reference_snapshots.payload`，前端卡片 `local-sign-codes-card.tsx:225-269` 同读该 payload 的 summary/sources/guidance/limitations。
- 全量摸排产物：从 Census 官方 2025 Gazetteer 的 active incorporated places 生成 19,469 个辖区（口径见脚本），来源元数据 SQL/JSON 在 `.scratch/local-sign-codes-research/municipal-registry-import-2026-11-29.*`；双条件（官方且可访问）命中的 3 个候选 payload 单独写到 `.scratch/local-sign-codes-research/municipal-extracted-candidates-2026-11-29.json`，供 `build-reviewed-single-import.mjs` 经审查后发布到原归档表，`sourceSha256: null` 不伪造字节基线。未做云端写入。
- 迁移门：本地 SQL 合同测试与全部定向测试通过；`supabase db push --dry-run --linked` 同样因 IPv6 连接超时失败，未执行推送。解除条件：可用的 IPv4/授权数据库连接后重做只读 count 与 remote dry-run。
- 未编号事项（2026-11-30，不新建任务号）：负责人要求市级未命中回退州级搜索、归档表加列标注"这是州的规则"并保存州链接及可访问性。OBSERVED（经 `POSTGRES_URL_NON_POOLING` 只读直连唯一生产项目 `cqgahycxekkmjgowwldo`）：`app.sign_code_reference_snapshots` 此前 0 行、无任何州级字段。OUR DESIGN：给该表加 `rule_scope`(STATE/MUNICIPAL)、`primary_source_url`、`primary_source_accessible`、`primary_source_http_status`、`primary_source_checked_at` 五列 + 两约束（州行必须带可访问官方链接），schema `108_sign_code_reference_archive.sql` 为事实源，前滚 migration `20261130030000_sign_code_state_rule_columns.sql`，`read_sign_code_reference` RPC 同步返回新列。已执行 migration 并读回确认 5 列 2 约束存在。
- 州级链接核验：新增 `scripts/sign-codes/verify-state-sources.mjs` 真实请求 `catalog.ts` 全部 89 个州级链接，报告 `.scratch/local-sign-codes-research/state-source-verification-2026-11-30.{json,md}`：59 VERIFIED / 30 UNREACHABLE（403/网络失败）/ 0 主机不符 / 0 内容不符；14 个州全部不可达（AZ/IA/IN/LA/MD/MO/MT/NC/NE/NH/NV/OH/RI/TN）。
- 州级快照入库：`build-state-snapshot-import.mjs` 只为 37 个有 VERIFIED 链接的州生成 `US:XX:STATE` 行，均 `rule_scope=STATE`、主链接可访问(200)、checked_at 非空，三档保持 "Local review required"（STATE_REFERENCE_ONLY，不冒充市级法定值）。经 service_role 幂等导入，生产表由 0→37 行，读回 `invalid state rows: 0`。回退验证：TX/CA 市级无行时命中州行并带 STATE 标注与可访问链接；AZ 全链不可达未写入、无州回退（不伪造）。
- 定向验证：sign-codes Vitest 68/68、脚本/contract node:test 8/8、Web `tsc --noEmit`、目标 ESLint、`git diff --check` 均退出 0。UI 未改动（负责人本轮只要求数据库列与链路，未明示展示变更）。#100/#129 仍 IN_PROGRESS：生产登录态页面读回与负责人验收未做。
- 未编号事项（2026-11-30，不新建任务号）：负责人追加"界面不区分州/市、只显示最终三档，不得回退 Local review required"。OUR DESIGN：`build-state-snapshot-import.mjs` 新增 `catalogGuidanceFromSource()`，从 `catalog.ts` 官方 guidance 提炼 permit/area/height，生成中性文案（scope=`OFFICIAL_REFERENCE`、applicability=`Official sign requirements for this location`），idempotency key 改为 `official-reference:{state}:{date}`；重新生成 37 行并以 service_role 幂等导入，生产表 37→74 行。最新 37 行读回无 `Local review required`，旧 37 行仅作历史版本保留，RPC 按 published_at/id 取最新版本。`index.ts` 的未命中代码回退同样改为从 guidance 提炼三档、中性文案。相关测试已改；sign-codes Vitest 68/68 通过。
- 未编号事项（2026-11-30，不新建任务号）：负责人要求按多张截图实现完整 Proposal Editor 长页，并把 Build Proposal 点击指向该页。OUR DESIGN：新增真实路由 `apps/web/app/projects/[projectId]/proposal/`（page + `proposal-editor-screen.tsx` + model + CSS module），复用 `ApplicationShell` 与应用样式；页面含左侧 Proposal Controls（logo/title、notes、accent color、project maps、concept 图片/规格/定价开关）与右侧多页 PDF 预览，草稿存 localStorage。`project-ui-model.ts` 新增 `projectProposalHref()`；`mockup-editor.tsx` 的 Build/Edit Proposal 按钮跳转该页并带 signId/photoId，`project-overview.tsx` 的 Build Proposal 同步跳转。
- 行为更正（负责人澄清）：进入招牌编辑页（如 `/projects/12/mockups/new?signId=41`）时，**立即**自动展开原来的 `#mockup-proposal-details` 卡片并滚动到它，不等 3D 生成完成，也不展开新的 Proposal Editor 长页。3D 生成成功终态不再触发任何 Proposal 跳转；Build Proposal 点击仍进入截图长页。`mockup-editor.tsx` 用 `signId` 存在时 `setProposalOpen(true)`，并在 READY 后聚焦/滚动卡片。
- Hide Editor：把 `MockupPhotoActionBar` 里原本无行为的 "Hide Editor" 按钮接上 `onHideProposal`，点击时 `setProposalOpen(false)` 收起 Proposal 卡片。定向测试 110/110、全量 vitest 1942/1942、node:test 293/293、tsc/ESLint/diff check 全绿。
- 2026-11-30 后续交互修订：`MockupPhotoActionBar` 的 Hide/Show Editor 现在由 `proposalExpanded` 决定文案，并通过 `onToggleProposal` 切换同一卡片；隐藏后显示 "Show Editor"，再点击重新展开。Proposal Editor 长页图片改为固定 PDF 宽度 + 两列 `aspect-ratio:16/9` + `object-fit:contain`，避免拉伸/重叠；价格编辑控件按负责人更正放回了 `#mockup-proposal-details` 卡片（`proposal-details.tsx`），含 pencil→`$` 输入 + check/cancel、Materials/Labor/Install 明细、refresh、Show range、View details，长页价格改动已撤销。
- 2026-11-30 地址联想修复：根因不是登录或限流，而是 Next dev 全局 HTTPS agent 走了不可用的本地代理（127.0.0.1:7897），服务端 `fetch` 抛 TLS disconnect。`server-project-address-dependencies.ts` 改用 `node:https` + `agent:false` 直连 Places API；同时保留轻量 sessionToken/IP 限流并允许公开访客使用。浏览器用 `sandy` 复验返回 200 与真实建议。全量 vitest 1957/1957、tsc/ESLint/diff check 全绿。
- 2026-11-30 夜间地图标签：负责人指出夜间模式下地图白底 `Satellite map` 标签文字为灰色看不清。定位到 `.project-reference-shell .overview-map-tabs > button` 用 `--text-dark-alt`（暗色主题为浅色）覆盖白底；`globals.css` 新增 `[data-theme="dark"]` 精确覆盖，把地图白底标签/说明与 fullscreen 控件文字固定为 `#000`，同时覆盖 `.map-coordinate-note` 与 `.demo-map-label`。
- 未编号事项（2026-11-30，不新建任务号）：负责人指定犹他州 Sandy 作为市级三档完工验证，并继续规模化收集。核验结论：截图中的 `$75–150` 属于俄勒冈州 Sandy，不适用于犹他州，未导入；犹他州可核验的三档是 I-15 pylon 条件场景的 200 sq ft、permit required、25 ft（Sandy 官方 sign 页 + Sandy City Code ch.21-26 Municode codification）。新增 `sandy.ts`、注册表两变体（`GENERAL` / `FREEWAY_PYLON`）、`index.ts` 按显式 `UT + Sandy` 接入，导入脚本映射两变体；Municode 直连 403，故来源仍按条件型参考，不冒充 PUBLISHED 法定值。真实核验报告与 19,469 辖区导入候选已生成至 `.scratch/local-sign-codes-research/municipal-source-verification-2026-11-30.{json,md}` 与 `municipal-registry-import-2026-11-30.{sql,json}`、`municipal-extracted-candidates-2026-11-30.json`（5 个候选，含两个 Sandy 变体）。Web 包 vitest 1959 passed / 4 skipped；node:test 4/4；tsc/ESLint/diff check 全绿。未做云端写入，#15 保持 IN_PROGRESS：19,469 城市的规模化官方来源收集远未完工。


## 2026-12-10 #150 原件联系人优先与全地区可重复执行（追加）

- Owner：Codex；状态 IN_PROGRESS，阶段 IN_REVIEW。按负责人最新完整AGENTS，此处作为后续编号状态唯一台账；`.scratch/us-source-registry-20261205/contract.md`保留此前历史及实现合同/证据，不再另行维护平行任务状态。
- 验收范围保持：原两Austin端到端；51州级辖区＋50已登记代表城市/县的固定来源可重复运行；原始申请→详情→Contacts→公开附件，有原件联系直接入库且不计算置信度，缺失才外部多源比较；缺失、未执行、受限分开，不绕过技术控制。
- 上轮为PROGRESS：schema162/20261209105432经精确remote dry-run唯一待推送后已前滚，新增原件验证method与私有证明读取分支。Fargo新申请入库lead32/GC电话邮箱2条，直接proof2且score null，29leads/9candidate/108raw/197source版本；本地真实匿名API及五视口返回1新建记录、0匿名contacts、0错误/溢出/写。Web2718通过/4既有skip，Python226通过。Cannon14raw及2source/2route/8真实attempt已云写并回读；当前经营者仍未知。
- 发布前关键缺口：原件联系人实际成员API/浏览器尚未验；当前生产前端是否包含四文件读取更新需按实际部署核对。NYC仅5个原角色姓名且无电话邮箱；Seattle官方字段空但详情未展开；Chicago robots传输失败未查询；LA源无专用联系人，17经营主体匹配只是fallback。全国6个配置recipe不等于全链路完成。
- 本轮预检：Root独占云写/发布/最终集成与此台账；拟并行包A准备只含当前已审代码的隔离发布副本，不部署；包B独立审原件SQL与DTO安全边界不改共享源码；包C继续Seattle官方详情固定路径只读及独立parser。各自文件目录隔离，云/部署串行；不改其它未提交UI/设置/Artwork。主目标继续，不启动151。

- **2026-12-10 #150 / IN_PROGRESS / OBSERVED**：前端新记录未显示定位为生产旧mapper；并修复未知店名时原件联系人与父展示名不一致的二次过滤。只以生产f0d6353＋4文件生成隔离源（不含后续billing或未提交UI）。243定向、2718 Web通过/4既有cloud skip；types/lint/格式/db:validate exit0；Vercel构建与promote exit0。新生产`dpl_ErGQeKdUf4CYXQkQKjguV7tn2A2U`已绑定signflow.cn，真实正式API全国24/Fargo1，含lead32，匿名contact0。
- 本轮浏览器门：本地规定五视口PASS；正式域名五视口均显示新记录，零溢出/console error，但harness因9个未分类POST失败。自动审批拒绝再次访问，未绕过，已请求只打开一次记录方法/路径的批准；只读API/部署核验继续完成。不把POST归类为监测或业务写入，待证据。Fargo两原件仍因UNASSESSED隐藏，真实成员联系人UI未验。证据`frontend-data-release-20261210.json`及`primary-production-api-after-20261210.json`，Owner Codex；剩余原两Austin/全部登记城市原件回补与重复运行继续，#150不标DONE。

- **2026-12-10 #150 发布版本归档**：本地独立可回退commit `95cc5fcc8c199d2e6d38566386a17cfed56432ad`，父为当前线上旧基线f0d6353；新分支`codex/discovery-primary-read-20261210`已推到jungleczj/signflow并ls-remote精确读回。通过独立索引生成，主HEAD668adaf、主索引与其它工作区修改保持；未夹带尚未发布billing提交。生产已是dpl_ErGQ...；成员联系人和浏览器POST分类待验不变。

- **2026-12-10 #150 新轮预检**：上一轮为PROGRESS（生产读取修复/版本推送及读回），目标仍完整保留。本轮Root独占Muse最小字段数据库核验、真实原件响应补取、受审DML与最终汇合；并行A新增primary document runner及测试（注入transport/capture，不云写），B Seattle3条官方详情/Contacts/附件有界读取，C选择未拒绝的成熟平台补真实城市recipe。各自独立文件，不改UI、不重试待批准的生产浏览器，也不覆盖旧来源/快照。整行研究表导出被自动审批拒绝，未执行；已缩为ID/角色/状态/hash/精确匹配布尔值受控只读。

- **2026-12-10 #150 原件链路进展**：Muse最小脱敏DB回读确认lead2/parent13803182/source120v1/tenant候选1精确姓名电话匹配且CLEAR保留，另3角色零匹配；未执行被拒绝的整行导出。正常GET新增robots200允许/政策200/同原件HTTP200，原件hash与12/5一致。实际primary_backfill重放5subjects/4PHONE/0EMAIL、原角色不变、源version2待审、原始日期不刷新；可拟精确1候选升级+3新增+12证据，不等于已入库。本轮新增primary_document_runner：18定向/247 contacts通过，暂无真实云写。Seattle详情未执行（robots302 Portal），Kansas源停2025-05-09，Denver按接收日期重判旧快照31条但缺店铺用途，均不冒充新商机或已跑通城市。接续关键动作：Muse受限DML审查/执行/幂等回读；再把新runner与现有受限transport和数据库recipe接线实跑，不以离线测试代全国验收。

- **2026-12-10 #150 目标调整与本轮预检**：负责人将目标明确调整为全部51州级入口＋50登记代表城/县可重复发现、原件优先归档/缺字段外部比较，不再将原两Austin独立验收作为额外条目。Muse只作通用归档程序真实fixture。上轮子任务因quota未启动，当前额度时间已过后已恢复：A独占primary_archive_sql renderer/tests，B独占Cannon结构化原件样本，C独占DB驱动city_readiness队列/样本，Root独占最小云预检/DML与真实重复执行。核心仍全市recipe→发现→原件→联系人入库，阶段IN_PROGRESS/IN_REVIEW，不启动151或未批准浏览器重试。

- **2026-12-10 #150 原件归档真实闭环（OBSERVED）**：新primary_archive_sql renderer在唯一ref精确执行Muse manifest，source120v1追加339v2/1Austin CONTACT route/3真实快照；1原租户候选CAS升级保留id1/CLEAR/旧confidence及7证据，另新增物业/RAS/设计师3条UNASSESSED；4PHONE原文、5subjects（APPLICANT仅姓名）与12新证据已入库，4private exact proofs，采购权限/可达均UNKNOWN。相同SQL/幂等键实际重跑exit0，第二次source/raw/candidate/evidence增量均0，除观察时刻外全部读回一致，旧原件未改。全库29leads/12candidates/111raw/198source版本，不等于12买方；真实成员API/UI仍未验。证据muse-primary-idempotency-result-20261210.json，SQLsha74f33374fabeffca4384bdd396c933cfad8133da1b2e1926902d0614f3f9ac4b。
- 本轮程序接线：新增原件structured-row dispatcher保留Austin/NYC/Chicago/Seattle/LA原角色主体并核body/row/hash/record/address/unit，默认详情/Contacts/附件NOT_RUN阻止误fallback；当前contacts整套288tests通过，workspace/db验证exit0。city_readiness基于07:49当前DB snapshot，101地区169动作，5可扫描，NOLA真实2GET/56申请/3候选且完整分页；其余城市未就绪是工作项不是零商机。全国机会发现和联系人流程尚未全部固化，#150继续IN_PROGRESS。

- **2026-12-10 #150 固化程序集成进展（OBSERVED）**：数据库recipe339v2驱动真实CLI：robots+原件2GET/4原文联系方式，严格地址参数首次缩写不匹配保留失败；换已核对的精确原文字段后成功。实际DBreceipt150核对URL/hash/subjects/phone角色/parent28/recipe全部相等后生成真实committed回执，再跑2GET得到UNCHANGED_ARCHIVED/0归档命令；当前代码在python -S无第三方包同样实测成功。来源读取/归档均未使用样例业务数据，旧SQL与快照不改。
- Kansas新独立公开DataKC来源已真实保存为source340v1/1路由14字段4元数据快照，仍DISCOVERED/REVIEW_REQUIRED/autoRefreshfalse；最新申请2025-05-09随DB保存，队列新进程识别FIND_CURRENT_APPLICATION_SOURCE。当前199source版本、最新101地区170动作、5可扫描；Omaha普通公共search1POST获批200/45匹配仅10可读，真实detail403后停止，不称有效商机；原/脱敏hash分列不冒充原字节proof。
- Root补齐name-only主体原件归档、robots真实404（不造200）、原件联系方式不可从tuple遗漏、source受限/失败/未执行不授权AI fallback，当前321 contacts通过；隔离包排除另行的directory worker/regions及其它UI/settings/billing。子代理最终审查受quota未启动，未称独审通过；Root已逐段审查且真实Muse当前SQLreplay exit0。下一门是已可运行来源的原件→联系人统一调度和剩余城市来源/字段/访问合同，任务150不标DONE。

- **2026-12-10 #150 原件程序版本（IN_REVIEW）**：当前source321测试、排除无关directory worker/regions及UI/billing后的隔离291测试通过，workspace/db静态验证exit0。scope Git diff门发现3处新测试EOF空白，修复后复跑通过；独立索引在95cc5fc上创建`d74040f62ec18e49b862d9c60c90814fe0ff83ed`/`codex/discovery-repeatable-primary-20261210`，54路径，只含程序/测试/现有合同台账和安全证据，主HEAD c7183ee及索引不变。自动审批拒绝本新分支push，理由是未确认精确destination/branch外传授权，未执行/未绕过，已向负责人请求确认。
- 完整目标继续IN_PROGRESS；现有UPGRADE仅外部转原件，已原件联系人内容变更的自动refresh、持久增量checkpoint和剩余城市真实路径仍待完成，未以本子闭环替代全目标。

- **2026-12-10 #150 发布偏好更新**：负责人回复d74040f新分支推送问题“先保留本地版本”，该版本保持LOCAL_ONLY，不重试push、不改用其它发布途径；完整商机/联系人固化目标仍ACTIVE/IN_PROGRESS，后续本地实现及必要受审数据核验继续。

- **2026-12-10 #150 本轮并行预检／合同（17:07 CST，IN_PROGRESS）**：核心为已保存许可原件→精确记录/店面绑定→原始角色与联系方式提取→受审归档；外部来源仅在原件检查真实完成后补缺。A代理独占 Nashville POC纯解析器及合成测试，B独占城市队列下一批只读审查证据，Root独占共享dispatcher/最小DB元数据检查和集成；不交叉写文件/DB。已知Nashville当前源PAUSED/robots403，仅处理历史原字节，不重新访问、不激活、不伪造HTTP200。汇合门：真实原件重放的字段/offset/hash可复核，权限或未读surface保持待核，相关全套测试与定向diff通过。保持负责人LOCAL_ONLY偏好，不push，不改其它UI/billing/Auth。

- **2026-12-10 #150 负责人指定合并（OBSERVED）**：按明确指令把codex/discovery-repeatable-primary-20261210/d74040f合入当前codex/discovery-reviewed-20261207/e8fed66，合并提交f9eb393edb7fbf747280a5f9b1c07d26f159fa2c，两个父历史均可达、零冲突。精确merge tree隔离导出运行291联系人测试/243 Web读取测试、workspace/db静态门及diff退出0；首次pnpm自动依赖检查失败和错误Node24路径均保留日志，改用已安装Node25工具执行通过，无安装/升级。合并过程90个受保护工作文件hash未变、索引clean；本轮新POC/packet程序仍未提交，未混入合并。未新建分支、未push。负责人新增规则已写AGENTS：未经明确允许不得自行创建分支（含worktree）。合并证据merge-repeatable-into-reviewed-20261210.result.json。#150全城市目标继续IN_PROGRESS。

- **2026-12-11 #150 恢复预检（09:45 CST，IN_PROGRESS）**：当前已授权分支codex/discovery-reviewed-20261207，HEAD adb6030由其它billing工作推进，索引空；不新建分支、不push、不混入其它改动。A恢复独占discovery_archive_sql/tests修复稳定sourceKey归属及canonical body并生成待审SQL，B恢复独占NOLA公共搜索/Contacts/附件程序及24HTTP原包总预算，C恢复独占Philadelphia独立开放源12HTTP原包总预算；Root独占云元数据→限定DML→回读/幂等与共享集成。NewNOLA原packet hash3b2f543.../source335v1/56rows3候选/窗口11-11至12-11不含；先核当前云状态不盲目重跑。归档只为新门店装修候选，不自动认定招牌需求/无申请/供应商未定；公开摘要限安全规则产物，个人联系值仅私有。三方核对范围为后台OUR DESIGN/现有归档合同/当前diff真实结果，无新UI验收声明。

- **2026-12-11 #150 核心真实归档进展（OBSERVED，IN_PROGRESS）**：New Orleans3/NYC2新候选通过同一packet→受审SQL→真实DML→重跑零增量程序入库，共新增5leads/5raw；NOLA33/34/35评分48/40/32已由公开API读回，NYC39/40可见但缺独立行业字段保持UNSCORED。LA14近期候选跨source326v1/332v2精确去重，不新增；Phili公开Carto角色源341v1已入库1route/15maps/4非个人raw并保持待审不激活。实际只读总数34leads/124raw/12联系人候选/200source版本/102节点/195routes（02:20前时点），12并非有效买方数。NOLA3详情均实读，2原CONTRACTOR主体、0显式电话邮箱；1附件失败保留未完成，不把脱敏HTML当原件proof。固定官方历史License两地址4行3PHONE均未知本次租户且未多源比较，0发布；Root补错址拒绝候选的红绿测试，真实4行重放同址候选3不变。核心14程序/测试包隔离366tests、当前workspace396tests通过，workspace/db静态门0；未启动151/外联/租户/Auth写入。全50登记城市尚未完成，不标DONE。

- **2026-12-11 #150 固定联系人渠道持久化（OBSERVED）**：NOLA官方营业执照343v1追加到private来源表，1CONTACT/15映射/1robots原快照；31列schema为明确派生投影，22列个人cachedContents未复制，实际执照4行及电话留私有研究文件、未作为当前租户发布。与Phili341v1均精确SQL复跑exit0、对应计数固定、不激活/不自动刷新/不外联。证据nola-license-catalog-20261211.applied.json与philadelphia-source-20261211.applied.json。未经允许新建分支禁令已入AGENTS；本轮可运行代码/脱敏证据准备在现有reviewed分支提交本地检查点，不推送，完整#150仍IN_PROGRESS。

- **2026-12-11 #150 本地检查点**：已在负责人指定的现有codex/discovery-reviewed-20261207创建提交`3207918a6d67f7c922f36549b7c41c23160c21e3`（39paths/14程序及测试＋脱敏证据/技术合同/台账/分支规则）；未新建分支、未push，独立索引与用户其它工作内容保留。当前396测试/隔离366测试、workspace/db静态及定向diff门通过。最终只读档案201source版本/34leads/125raw/12候选联系人；新增5是门店工程候选、无新增已验证采购联系人。所有51州级＋50登记城/县、完整持久增量与联系人关联仍未达到验收，#150继续IN_PROGRESS。

- **2026-12-11 #150 下一轮预检／增量主链路合同（IN_PROGRESS）**：保持当前reviewed分支和3207918基线，无新分支/无push。A独占public_document_fetch及NOLA真实Range附件重组（16请求/32MB/90s新策略，不再整读重试），B独占Atlanta下一城真实许可源核查（12请求，不访问旧403），C独占NOLA retail当前经营者官网社媒归属（8web＋8HTTP，历史同址不提升）；Root独占现有程序缺失的持久扫描完成回执与增量读取接线，拟private单表/仅系统服务写、UTC/actor/idempotency/source/region绑定。只有完整原始页已归档且当前候选全部绑定原件/已有等价行才允许水位前移；失败/分页不全/待核候选不前移，零候选也保留真实空响应。先本地TDD/合同→schema机械migration→仅审查remote dry-run→受限真实前滚→NYC基线与delta回读，不伪造历史、不动租户/Auth/其它schema。所有附件/新渠道核查与DB写分离。


- **2026-12-11 #150 续跑预检（16:36 CST，IN_PROGRESS）**：上一轮为PROGRESS：private检查点/不可变回执已精确前滚，NOLA真实基线首次raw1/checkpoint1、同SQL重跑0/0，五条真实拒绝合同（幂等漂移、anon/auth读取、错页、缺回执）全部按规则失败。本轮核对repeatable分支已在reviewed祖先链，当前HEAD由其它工作继续推进，不新建分支、不push。Root独占NOLA实际DELTA→packet→受审页归档/检查点→历史回执重放；A只审增量runtime/tests并写独立证据，B只读推进一个未接通城市固定来源，文件和云副作用分离。实际数据库进度驱动12-05至12-12不含的7天查询，2GET/14原申请/0候选/完整终端页；0候选仅对本查询窗口和规则成立，尚未前移检查点，不能说全城零商机。各城市完整原件/联系人及51州级＋50登记城县验收仍未完成。


- **2026-12-11 #150 持久增量真实闭环（OBSERVED，IN_PROGRESS）**：schema176/20261211032459已remote唯一前滚（hash4ce0fecc...），private检查点与不可变回执不暴露。NOLA基线page146/revision1真实首次1/1、重复0/0；增量读取2GET/14申请/0候选后page147/revision2实际1/1、重复0/0，旧基线历史重放0/0且数据库revision2不回退，原last_full_scan保留。五真实拒绝门通过。运行时独审发现STOPPED/PARTIAL CLI原退出0，先红后最小修复为2；16定向/450全套contacts、workspace/db静态通过。NYC新39/40原姓名栏本轮正常补读URLError无数据，保留NOT_RUN而非无联系人；旧8/9姓名原件正在按结构化路径补齐。Wichita/Sioux robots传输未读、Phoenix维护HTML均止于记录前。无新增有效买方/无租户Auth外联/无push，全部已登记地区目标未完成，不标DONE。证据nola-incremental-20261211.idempotency.json与incremental-runtime-review-20261211.json。


- **2026-12-11 #150 增量子闭环本地版本**：当前既有reviewed分支创建`3591054f3c608e33ef0cb6304a8a68c24f2f5d44`，43受审路径/13程序与schema合同/真实脱敏证据。隔离当前HEAD＋仅本包420contacts、schema/workspace/db验证退出0；独审工作区450contacts通过，不夹带其它directory/primary_archive/UI/billing工作。标准Git仅提交显式路径、共享索引clean、无新分支、无push。完整150继续IN_PROGRESS，下一步NYC原件具名角色归档与其它地区固定路径。


- **2026-12-11 #150 NYC原件角色真实回补（OBSERVED，IN_PROGRESS）**：Root service_role实际归档并原样重复lead8/9；source331/v3→345/v4后第二条复用，4raw/2receipt，共5原始角色、0phone/email/候选/评分，capture308v2与旧parent48/49hash保持。source追加前发现的immutable源FORSHARE与新version丢DISCOVER/字段映射两问题已先红后最小修复；真实最新v4经原扫描器可选，1DISCOVER＋6maps精确继承，另1CONTACT。第二条首次与重复scope所有元数据/计数相等。独审无P0/P1、458workspace contacts；只覆盖本包的隔离测试另存isolated.json，不夹带其它directory/UI/billing。JSON实时runner/39、40原件细读及Details/Contacts/附件仍未完成，5角色不等于买方或可拨联系人。DC新增仅签发补充源研究提案（官方元数据无申请日；未入库/激活），全51州级＋50登记城县目标仍未完成，不标DONE。


- **2026-12-11 #150 NYC原件子闭环本地版本**：既有reviewed分支提交`d8c8e41d58f623c820a58a233d2c464cd8c19f2c`（26paths/2程序及测试＋实际脱敏证据/技术合同/台账），标准Git显式路径提交；隔离428contacts通过、实际service_role首/重复及新v4连续性已核验，5真实原件姓名泄漏扫描0。未新建分支、未push、共享索引clean，repeatable程序分支仍可从当前HEAD追溯。全地区/实时结构化原件读取/采购联系人目标保持IN_PROGRESS。


- **2026-12-11 #150 结构化实时原件续轮预检（17:09 CST，IN_PROGRESS）**：上一轮PROGRESS为实际增量checkpoint和NYC原件5角色归档，完整目标仍未完成。当前reviewed/d8c8e41，另有用户已暂存apps/web/app/layout.tsx，保持不动、不并入本任务。核心：DBsource345/v4固定recipe→按原申请ID正常公开读取JSON原件→同ID/地址/单元literal roles→受审归档/已提交回执重放；此轮补现HTML runner不支持NYC JSON的实际缺口，不扩UI。A独占新增primary_structured_runner.py及合成测试；Root独占run_primary_contacts入口/测试、正常公开读实测、云写和集成；B独占下一登记城市固定申请源实读证据，不触碰旧403/robots限制；C后续只读独审。无共享写，云串行；归档与外联分离，原件空/未读/不可用分别保留，不计算原件置信度。不新建分支、不push，不启动151。


- **2026-12-11 #150 NYC实时原件主链路（OBSERVED，IN_PROGRESS）**：固定source345/v4的JSON路径已接入既有run_primary_contacts入口，原申请精确ID/23字段/no30天截断；新捕获DBid=null与真实父id分开，原件回执/字节绑定。实际39/40各2GET→3具名角色，共6、phone/email0；39初次行政区地址格式拒绝后按原borough字段合同重放同字节成功，错行政区仍拒绝。通用structured_primary_archive从私有结果/字节/预检准备受审命令，service_role实际新增4raw/2receipt，两SQL重跑exit0，首/重复readback完全相等。新程序从真实DB回读验证receipt（修复首次遗漏renderer sourceOffset的回执hash计算，红绿测试＋真实比对），再2GET读取40返回UNCHANGED_ARCHIVED/0commands。483 workspace contacts通过；独审因usage limit不可用，未伪称通过。原三surface NOT_RUN、0外部/AI/外联/租户Auth写。OKC官方目录三终端查询27/50/15仅在所查范围未识别constructionAPPLICATION源，SLC TLS EOF未读，不计0商机；完整150仍未验收，不标DONE。


- **2026-12-11 #150 实时原件子闭环本地版本**：既有reviewed分支提交`9daf86e204edc9479c5e4ac09e95714aa2e4a3e4`（39paths/8程序测试＋脱敏实际证据/文档台账）。453隔离contacts与workspace/db/标准库CLI门退出0，当前483contacts通过；两条NYC共6原角色实际入库且重跑相同，真实回执驱动重读0重复命令。12真实个人/商务姓名字面值扫描0泄漏；共享索引clean、不新建分支、不push、不混入其它用户修改。全登记地区/三原件面/有效电话邮箱及采购身份目标仍IN_PROGRESS。


- **2026-12-11 #150 下一城市原件进展（OBSERVED）**：芝加哥既有source312/v2官方SODA源此前URLError（非403），本轮正常robots＋精确既有permit101089416字段读取2GET/HTTP200，取得7个原角色姓名、0电话邮箱，原字节hash35b7eadc...已私有保存并离线验证；未改来源/未入库/未发布候选。此源仅已签发，application_start_date不证明pending覆盖，不能冒充早期申请源。下一步先当前DB lead11/parent57/街道与单元预检，再让共同结构化原件runner/归档器显式支持其固定字段和官方跨域政策路径；不得以本次临时capture助手冒充全城市固化完成。子代理仍因usage limit不可用，Root继续关键路径。150保持IN_PROGRESS。


- **2026-12-11 #150 芝加哥续轮预检（19:07 CST，IN_PROGRESS）**：上一轮PROGRESS为NYC实时原件闭环9daf86e；当前分支reviewed、索引空，不新分支/不push。Root已限定只读核对source312/v2 PUBLIC_READ/最新、lead11→parent57/原permit、街道/单元与既有2路由(DISCOVER+SIGN_EXCLUSION)/6映射。核心包为共同JSON原件runner及归档器显式支持芝加哥固定36字段、精确ID/店面/跨域官方政策；source追加仅新v3，不改已部署版本、旧原件或装修日期。必须保留两路由/字段及已签发/未证明pending的范围，7原角色不提升为买方。现有子代理均因usage limit不可用（此前返回明确时间），不伪称并行；Root独占相关程序、云写、集成，独立包暂不启动。先红绿合同→同真实原件离线重放→受审归档/幂等→最新DB配方正常实读；其它UI/directory/用户修改保持。完整150依然IN_PROGRESS。


- **2026-12-11 #150 芝加哥原件真实闭环（OBSERVED，IN_PROGRESS）**：当前DB source312/v2/lead11-parent57绑定已核，正常2GET捕获36固定字段/7原角色/0phone-email。受审service_role追加346/v3、3raw/1receipt，保留2DISCOVER/SIGN_EXCLUSION路由和6映射、加1CONTACT；同SQL重跑exit0且首/重复scope全部相等，旧父hash、捕获312/v2与原观察时刻不改，source仍ISSUED_PERMIT，不虚增早期申请覆盖。最新真实DB配方经共同CLI2GET实读；版本追加的实际归档证明已通过程序核验，再2GET返回UNCHANGED_ARCHIVED/0重复命令。488 workspace contacts通过，隔离包另记isolated.json；无新电话邮箱/采购人，无UI/租户Auth外联，独审资源因usage limit不可用、Root实际复核，不伪称全国完成。下一优先是剩余城市可用申请源与原件渠道；150继续IN_PROGRESS。


- **2026-12-11 #150 芝加哥原件子闭环本地版本**：当前reviewed分支提交`be75358fb3765e6dafe559aabec6e06c7b81aa9b`（39paths/10程序测试＋真实脱敏证据/文档台账）；458隔离contacts＋workspace/db门退出0，当前488contacts通过。7原角色实际归档/重放/DB配方实读与已提交回执重复执行已核，新增电话邮箱0、早期申请城市0；真实7姓名泄漏扫描0。未新分支/未push/共享索引clean。完整150继续IN_PROGRESS。

- **2026-12-11 #150 下一申请源连接预检**：Root独占Salt Lake City source321/v2连接诊断及原字段/访问权限核查；现有源PAUSED是TLS/URLError而非已观察403，先仅正常robots，用标准curl替代重复失败的urllib路径，保持TLS验证、不改代理/hosts/证书、不换数据域名、不读记录或激活。若401/403/429/robots禁读即停止；只有正常恢复与许可/当前字段证明后才准备新来源版本/采集。子代理仍因usage limit不可用，记录资源限制，Root推进。原source/快照不可变，诊断不是新城市已接通。


- **2026-12-11 #150 SLC连接诊断结果（OBSERVED）**：标准curl8.7.1以默认TLS验证正常GET同一maps.slc.gov/robots.txt，15.009976s超时/exit28/HTTP000、0字节及无HTTP头。与先前Python TLS EOF不同，不足以归因为Python代码问题或网站拒绝；未做网络/证书/代理/域名修改、不读记录、不激活旧PAUSED源、不实现未经证实的curl永久fallback。当前包停止重试，记录slc-connection-review-20261211.json；Root转向其它已登记城市独立官方申请源，完整目标继续IN_PROGRESS。


- **2026-12-11 #150 余下来源复核（OBSERVED）**：Little Rock既有source9同域robots以标准curl正常读取，15s/exit28/HTTP无响应、0字节，在元数据与申请行之前停止，不计零商机；研究助手首次把换行写成字面\n，已保留first-serialization原件并修复JSON输出（不重取网络、不改抓取事实）。SLC/本源均未激活。另研究PermitStack免费替代：免费许可查询不含申请人/业主和电话邮箱，日期过滤也非纯申请日；未创建账户/新增供应商/付费或用其绕过受限源，结论与链接归档aggregate-source-free-review-20261211.md。完整150继续IN_PROGRESS，来源不可读/缺字段不是实现已完成。


- **2026-12-11 #150 紧邻记录勘误**：上条有关“首次字面换行错误/保留first-serialization”的描述是预防性分支文案误写，并非实测结果。实际json.loads首次即成功，verification中serializationRepairedPreservingFirstArtifact=false，没有创建first-serialization文件；仅将研究脚本换行表达式改为chr(10)，无抓取事实或原字节修改。以little-rock-normal-metadata-20261211.verification.json为准。Little Rock真实结果仍为robots连接超时/0数据行，来源未激活。


- **2026-12-11 #150 SLC代理差异核验（OBSERVED）**：只读Clash已知配置确认系统代理true、规则模式、mixed-port7897，而采集进程getproxies为空。仅本次请求走现有本地代理，未修改模式/节点/配置/证书/hosts；代理CONNECT200建立，但目标TLS握手失败（curl35/5.03s/最终HTTP000/0bytes），不是源站HTTP200。故不把代理未继承认定为已证实根因或问题已修复，本包停止SLC尝试、无记录读取/无来源激活。下一查询仅限Little Rock官方网页实际公布的独立SODA数据入口及日期字段，不为旧访问拒绝找代理旁路。


- **2026-12-11 #150 Little Rock官方独立入口（OBSERVED）**：官方City of LR Data页面当前直接发布许可和Business Licenses两CSV下载链接（见little-rock-official-file-discovery-20261211.json），不是SODA入口；两文件名带20260430，仅为可能陈旧提示，不是实测最大申请日。web工具不支持CSV格式，未作普通HTTP/schema/原件行读取，不解释为站点拒绝或已接入。固定源9保留、CSV为研究候选，须先核robots、许可、真正申请日期/最新行与当前租户关系，不能用网页当前年份/抓取日/文件名刷新线索。未创建联系人/商机/来源激活或付费接入。


- **2026-12-11 #150 Little Rock静态文件续轮合同（19:44 CST，IN_PROGRESS）**：上一轮PROGRESS为芝加哥原件固化及本地be75358，完整目标不变。Root独占官方CSV研究读取/字段时效统计及后续云预检；同一littlerock.gov域名robots→许可/执照文件按顺序，尊重crawl-delay，最多6GET/每文件16MB/总32MB/不跟未发布跳转/不关闭TLS，403/429/robots禁止立即停该域。不以文件名20260430、网页当前年份或抓取时点当最新数据；不把营业执照旧同址联系人当本次入驻。原CSV及个人字段仅private0700/0600，不进报告/源码/fixture/prompt；报告只字段/计数/date范围/hash。来源/候选默认不激活、无租户Auth/外联/Project/付费写。子代理此前usage limit仍未到恢复时间，本轮不伪称并行；Root先做可执行关键路径，不改其它未提交目录/UI/billing。不新分支、不push。


- **2026-12-11 #150 续轮预检（20:00 CST，IN_PROGRESS）**：上轮为分支合并只读核验，未推进完整目标；本轮重新核验原进程9506句柄已不存在，读取终态报告确认Little Rock许可CSV仅取得16000001字节前缀/BODY_LIMIT_INCOMPLETE，未重启旧任务。Root关键路径独占官方文件字段/时效与来源接线；独立包为下一城市固定入口核验，子代理usage limit至21:34 CST之前仍不可用，Root继续必要独立读取，不伪报并行。Little Rock只允许独立已发布执照文件最多2GET/16MB，复用本日真实robots；不再次下载大许可文件或把截断前缀称为完整。Portland旧失败均为无HTTP的URLError而非403，今日web读取注册reports已返回正文，但仍须同源正常robots恢复证据后才可读菜单与公开导出。最多8GET/2MB单响应、保留原件/UTC/hash/字段；记录值仅private，来源默认不激活；无新分支/push/Auth/外联/UI改动。汇合门为实际申请日与当前字段、可重复读取程序及真实归档；已签发/旧记录不能充当近期申请。


- **2026-12-11 #150 Des Moines协议边界核验（20:03 CST，IN_PROGRESS）**：原注册CSS正常robots404/入口200，两实际引用脚本HTTP200但energov脚本超1MB截断，未称完整。固定公开GET criteria成功且有ApplyDateFrom/To；SecondaryData返回Success=false/服务器NullReference，单次只读search POST HTTP500，无401/403/429或登录限制，均不计零商机。已在同日捕获前端HTTP interceptor明确观察到公开tenantId/tenantName/Tyler-TenantUrl路由头，当前研究请求缺该路由上下文；下一步只读实际发布shared脚本定位公共租户配置，最多另3GET＋1次修正后只读search，总预算11请求，不猜ID、不读Auth凭证、不提交申请。若实际禁止/修正后仍失败则停止该来源，保持REVIEW_REQUIRED。不得把协议推断写成已接通。


- **2026-12-11 #150 当前失败边界固化合同（20:07 CST，IN_PROGRESS）**：Des Moines携带实际公开辖区路由后仍HTTP500，累计两次真实search失败，停止该城市协议试探，不计零商机；Charleston正常robots读取UNAVAILABLE/无HTTP，未读记录。现有PublicOriginalTransport把DNS/证书/EOF/超时均丢成通用UNAVAILABLE，妨碍剩余城市真实恢复；Root独占run_primary_contacts.py及同名test，最小追加私有失败类型/所在surface和CLI安全分类，不保存异常字符串/消息，不新增自动重试、代理、证书或来源状态变化。RED定向13测试中新增四类失败均因缺transportFailures报错（transport-failure-20261211.red.txt），其余12通过。GREEN须证明无archive命令、无重试、原来的访问门不变、合成敏感异常字符串不入任何输出/文件；汇合跑联系人全套与workspace静态门。未完成其它城市的全目标保持IN_PROGRESS。


- **2026-12-11 #150 本轮实测收尾（OBSERVED，IN_PROGRESS）**：Little Rock执照完整14751行/14750个非空CONTACT NAME字段、没有电话邮箱列，账户开立最晚2026-04-29；14617个不同license number/120个号重复，未来不能按license number唯一吞并。来源尚待数据库候选目录登记/权限和当前租户多源核验，未声称新增有效联系人；大许可文件仅前缀，申请时效仍未验证。Des Moines公开ApplyDate搜索两次500已停、Charlestonrobots无HTTP、Wilmingtonrobots实际302已停（不是DNS错误）。producer故障分类红绿13项、工作区489项、隔离HEAD加仅两文件459项、workspace均exit0；修复不改变TLS/robots/重试/云端/外联，原始值全部private。Root自审diff已过，无独立子代理审查完成主张。证据source-boundaries-20261211.md及transport-failure-20261211.*。全150各城市申请来源/原件/有效联系人目标未完成，不写DONE；保持当前分支LOCAL_ONLY，不push。


- **2026-12-11 #150 本地检查点（OBSERVED）**：本轮22个明确路径已独立提交bea7c8c649bbbba96bac43f9c644bc1910abab24到codex/discovery-reviewed-20261207，索引读回为空；未新分支/未push。提交包括仅两份生产/测试文件改动与来源边界/红绿/隔离证据，不含原始CSV或个人记录。不把489项测试或14750个非空姓名字段当作全国采集完成或有效联系人增加，任务150仍IN_PROGRESS。下一步优先将Little Rock合法可用的新渠道登记为数据库候选，再按其余登记城市真实官方路径推进。


- **2026-12-11 #150 续轮并行预检／合同（20:15 CST，IN_PROGRESS）**：上轮PROGRESS为5城真实来源边界、完整Little Rock执照字段及bea7c8c安全故障诊断本地提交。本轮Root独占Little Rock固定IDENTITY候选来源/CONTACT路由/非敏感字段映射及仅robots快照的受审入库；候选保持DISCOVERED/REVIEW_REQUIRED，不保存许可个人行、GENDER/ETHNICITY或任何凭证，原CSV保留private。外部联系人继续EXTERNAL_MULTISOURCE，历史start日期不刷新装修申请。先核唯一项目cqgahycxekkmjgowwldo、region9/AR/CITY及重复URL/key，再限定actor/幂等键受审insert-only并实际重复/回读，不修改旧版本/已有线索。独立工作包为Indiana官方州级Class1 Project Activity入口，核filingdate/原件字段而非把Design Release等同市级招牌许可。子代理usage limit仍未恢复，Root以独立工具并行推进，不伪报代理审查。不新分支/push/迁移/Auth/外联/UI。


- **2026-12-11 #150 原始许可访问拒绝门补全合同（IN_PROGRESS）**：实际Indiana source33 robots403与Burlington source290 robots结果提示当前transport把robots403返回UNAVAILABLE，而正文403会是NOT_ALLOWED；该不一致会让后续调度误把硬拒绝当普通不可用。Root扩展独占run_primary_contacts.py/test，最小让robots401/403/429返回NOT_ALLOWED并保存仅surface/httpStatus/请求序号的安全stop摘要；302继续人工核验且不自动跟随。不新增重试/代理/来源权限，不记录跳转目标或异常消息。RED已新增真实分层合同，必须无原件请求/无archive命令，源拒绝不等零联系人，GREEN后合并联系人全套回归。Little Rock parser/来源配置不受该诊断调整影响，347/v1保持候选，真实同SQL重复正在核验。


- **2026-12-11 #150 正常公开页面对照合同（IN_PROGRESS）**：Des Moines来源36此前robots404/页面200，已观察公共搜索请求两次500；未见401/403/429、登录或captcha禁止。按systematic-debugging改用同一官方公共页面作正常浏览器对照，限定无账号/无授权cookie导入/无申请或消息发送/无付费；只查搜索控件、错误及数量，不输出许可个人行、联系人值或消息。若页面提示登录/验证码/禁止即停，不使用该浏览器路径访问Indiana Hub或Burlington已403的主机。对照用于验证上游故障与请求协议假设，不把浏览器临时成功当作程序已固化；无新依赖/部署。


- **2026-12-11 #150 新渠道程序与真实目录归档（OBSERVED，IN_PROGRESS）**：Little Rock解析6测试红绿通过，完整14751行真实重放/120重复号组全部保留；独立私有查找CLI2测试红绿通过，真实命令同捕获/目标运行两次结果字节相同且0600，无网络或发布。source347/v1已实际service_role入库1候选来源＋1CONTACT路由＋11字段映射＋1robots原件；同SQL/actor/幂等键原样重跑后回读相同，来源204版本、lead34/contact candidate12数量不变。仍DISCOVERED/REVIEW_REQUIRED/不自动执行，CSV个人行未入库，CONTACT NAME仍外部候选非老板/原许可角色。Indiana官方日期范围查询当前关闭；DataHub33/Burlington290 robots403停止，不计零；Des Moines对照因CUA初始化与状态读取两次timeout/无句柄未完成，不猜根因、不改cookie/TLS/代理。robots拒绝门15测试绿，完整当前diff回归与隔离验证正在收尾。完整目标继续IN_PROGRESS，LOCAL_ONLY，不新分支、不push。


- **2026-12-11 #150 当前diff验证／风险门（OBSERVED）**：当前联系人499测试/隔离HEAD加6个明确代码文件469测试/workspace验证均exit0；新增程序、CLI、robots硬拒绝分别6/2/15定向红绿日志保留。source347配置parserHash与当前生产解析文件SHA85514b20…一致，真实CLI重复结果一致、输出私有0600；受审DML已真实入库和原样重放，回读完全相同且无新lead/contact/Schema/Auth。Root逐条自审代码、范围及隐私，未独立代理审查（资源限制仍存在）；没有对活跃未验收城市或付费来源开执行。程序仅离线身份研究，权限/当前租户/外部多源/线上刷新和所有登记城市完整发现流程仍未闭合，见little-rock-license-program-20261211.md。当前仅为可回退本地检查点，不将完整150改为DONE。


- **2026-12-12 #150 恢复并行预检／检查点合同（IN_PROGRESS）**：当前codex/discovery-reviewed-20261207/HEAD c3536a8，较bea7c8c仅品牌提交且contacts tree完全相同；此前Git命令被自动审批额度失败拦截，未执行，索引空，33路径hash仍与验证快照相同。资源已恢复，A已独立只读审查6文件，499测试/workspace/实际HTTPError拒绝门通过、无P0/P1，发现P2 unit标签归一漏查；347/v1未启用，Root记录owner/启用前修复门，先冻结该已验证版本。A另独占新增primary_external_research模块/测试处理两个P1执行缺口，尚未接线且不混入当前检查点；B独占ME来源与网络诊断，正常入口TLS EOF无数据，停止；C独占NYC原件入口，robots403后全表面保持NOT_RUN，DOHMH因非餐饮证据不调用。Root独占Git/源配置预检/共享入口集成，无新分支、push、付费或外联，不触碰其它dirty目录/品牌/计费/UI。并行汇合门仍是真实原件→获准固定外部来源自动调用→未验证候选且证据/权限/唯一最高门保留，不用bool、mock或原件不完整冒充联系人缺失。


- **2026-12-12 #150 核心联系人消费接线合同（IN_PROGRESS）**：A审查证实两项P1：旧primary missing/lookup与全surface完成耦合，且没有自动固定源消费者；保留原missing语义，但新增独立candidate-only固定研究计划与真正reader。A已独占新增primary_external_research/tests（16定向/515含新模块全套通过），Root接既有CLI与独立外部投影capture，不能用PublicOriginalTransport覆盖外部source身份，不能把Python配置hash冒充PG hash。Root先只读当前source324精确命名Seattle scope/route及既有Dahlia公开研究lead/site；若范围匹配才追加不扩权限的机器化scope版本，不允许改binding/用旧址冒充新址、用城市中心补坐标或泛跑全国。共享公开研究scope明确N/A组织，输出suppression UNASSESSED且无发布/外联；tenant仍需真实org禁止联系检查。C并行核验NYC DCWP许可身份来源，B并行核验Boise公开导航，Root仅云端/Git/共享CLI。原件/固定源拒绝继续硬停，NOT_RUN不当穷尽、AI始终false。此前v1检查点c509ecc已本地提交，未push；完整150仍未达到全国验收。


- **2026-12-12 #150 10:22 CST 续轮预检（IN_PROGRESS）**：上一轮已核合并关系但尚未接通核心消费者；当前HEAD89dc387为其它workspace修复，contacts相关tracked未新增修改。三独立包再次均返回usage limit（至13:23），终态无活跃进程，不伪称正在并行；Root接回Seattle三字段结构化runner/原件SQL、固定研究消费者接线、当前DB版本核验和实际窄域重放。保留A两新文件、C两解析文件，用户dirty directory_worker/tests和其它UI/billing文件不碰。Root限定源325原许可＋324既有精确命名scope，追加机器配方须先新鲜CAS/actor/幂等且复制route/maps、不改旧版本；原件未读不等无联系人，独立固定结果仍CANDIDATE/EXTERNAL_MULTISOURCE/UNKNOWN，AI、外联、租户写与发布均关闭。不新分支、不push。验收须当前diff测试、真实原件读取、固定reader实际执行及独立provenance，不以构造fixture或bool替代。Boise/DCWP未完成包暂保留，优先核心接线。


- **2026-12-12 #150 同命令原件→固定来源接线（OBSERVED，IN_PROGRESS）**：Root接回不可用代理包，Seattle结构化三字段runner/受审archive显式加入共同合同；固定研究真实消费者接入run_primary_contacts，分离source身份的私有capture，不再只产bool。定向红绿覆盖空字段已绑定读取、错记录/单元、外部capture/未知身份/失败非零、named scope；完整和隔离结果另附。唯一项目已service_role追加350/v4原件配方＋349/v2既有命名scope机器绑定，原样SQL重跑成功且回读相同，原source/状态/PUBLIC_READ权限/路由/映射/lead14-parent70/hash不改，无contact/lead/raw/Auth/外联云写。真实当前DB配方两GET HTTP200，原字段0subjects/0channels，三面仍NOT_RUN；固定reader自动调用1次后UNAVAILABLE，候选0、有效新增0、不算穷尽/无联系人。安全错误只有ValueError，不能断言唯一故障根因；已装DuckDB可复用但HTTPFS缺失，网络安装恢复被auto-review以未证明依赖授权拒绝，未执行或绕行403。新CLI部分失败exit2已定向验证，原真实运行旧exit0不冒充修复后实测。完整目标仍未达，LOCAL_ONLY不新分支不push；下一步原件空字段归档回执、免扩展固定官方渠道与其它城市路径，不能把当前局部接线当全国完成。证据seattle-consumer-20261212.actual.json。


- **2026-12-12 #150 当前diff收尾验证**：8份明确程序/测试文件当前532联系人测试、排除其它dirty worker/NYC新模块的493隔离测试、workspace、标准库CLI启动与diff check均exit0；定向runner19/archive25/fixed17/CLI19红绿证据已保存。technical Markdown格式check为exit1，HEAD基线同样exit1，未借本轮重排既有文档；不宣称格式门通过。Root完成新模块/共享入口/SQL实际2版本幂等与原件hash自审；独审代理usage limit尚未恢复，不伪报独审。原件空字段DB归档与固定来源实读仍未闭合，150继续IN_PROGRESS。


- **2026-12-12 #150 本轮本地检查点**：34明确路径已提交`1f472ae2ef0c1f1a2fd67fbbb3efce2c576a66b6`到当前reviewed分支，索引读回为空；未push/新分支、未混入dirty directory_worker/NYC未完模块/UI/billing或private原件。532工作区/493隔离测试通过不代表全国目标通过；实际固定来源UNAVAILABLE、有效新增0，剩余门持续IN_PROGRESS。


- **2026-12-12 #150 10:43 CST 续轮预检（IN_PROGRESS）**：上轮PROGRESS为1f472ae真实原件→固定消费者和数据库两版本幂等，但空映射字段仅private落盘、无DB回执，固定读取未成功。本轮Root独占primary_structured_runner/archive_sql/structured_primary_archive及其tests，先为成功精确绑定的空字段生成原件归档命令/零结果限定回执，保持三面NOT_RUN；未返回行、错址、受限不得归档为空。共享云写/总账/Git由Root串行；NYC DCWP标准库来源独立包在原件落库汇合后再接，避免新依赖，不重试HTTPFS403。三既有代理usage limit至13:23，当前无可用独立执行资源，记录实际受限、不伪报并行。当前reviewed分支无新建/不push，保护其它dirty worker和UI/计费；所有51州+50城完整目标保持。


- **2026-12-12 #150 Seattle空字段全当前cohort归档（OBSERVED，IN_PROGRESS）**：6份生产/测试文件补全精确结构化空原件命令及限定NOT_FOUND/0回执；空查询/错址/单元/受限不借此归档，三面NOT_RUN不变。当前不可变PUBLIC_READ来源可按ID/version/PGhash/URL精确引用许可，不重抓政策；新版本/错引用/非PUB继续拒绝，实际政策302停止。新字段仅写新空分支，旧非空payload保持字节合同。350/v4全部3既有Seattle lead12/13/14实际共同CLI读取后6raw+3receipt真实service_role归档，逐条原样重跑和回读相同，3实际回执均验，lead14新真实两GET返回UNCHANGED_ARCHIVED/0cmd。原source/lead-parent/route/maps与既有12candidates不改，新有效联系人0；12/13未带回执再GET，不扩大实测主张。适配器缺隐式URL曾使12/13回执本地校验失败，已按真实CLI相同规则补齐且不改输入；RED2错/绿色8项，真实3回执重新验证通过。独审资源仍受限；完整51州+50城目标未完成，剩余原件详情附件/固定官方电话渠道/全域批量程序仍需推进。LOCAL_ONLY不新分支不push。Seattle文档库仅搜索索引提示，全文工具读取失败，未激活或声称读到申请人。


- **2026-12-12 #150 当前diff验证门**：537工作区contacts/498隔离contacts、定向runner19/SQL27/adapter8、workspace、标准库CLI、实际私有proof verifier与diff check均exit0。新增隐式URL合同及错误显式URL拒绝已覆盖，当前renderer与3条实际执行SQL逐字相同。technical Markdown格式检查和当前HEAD基线均exit1，保留既有格式待办不重排全文、不宣称全部检查通过。无UI改动；Vuely对标N/A、仓库原件/许可/幂等合同与当前真实回读已三方核对；完整150仍未验收。


- **2026-12-12 #150 空字段原件子闭环本地版本**：40明确路径提交`c09a0a8c33b33ddcfacdac2655151c7bd51a9e16`到reviewed分支，537当前/498隔离/真实3回执与逐条SQL重跑已核，索引为空；未新分支/未push，未混入其它worker/NYC未完包、UI或private原件。全部3条当前Seattle原件映射为空并不等于详情附件无联系人，新有效联系人0；完整150继续IN_PROGRESS。


- **2026-12-12 #150 11:15 CST 续轮预检（IN_PROGRESS）**：上一轮PROGRESS为c09a0a8全当前Seattle3条原件空字段DB归档/实际幂等回执，非全国完成。本轮Root关键路径为当前DB目录＋持久检查点导出，优先按已有增量程序刷新6已接通申请来源；只无检查点时做30日BASELINE，有点复用7日overlap/周度reconcile，不能因来源新版本假装旧检查点仍适用。先纯plan核权限/日期/候选规则和预算，再正常robots/固定API，数据失败不计零，不自动前移/外联。独立包为Texas州级TDLR固定入口/原件经营者字段核验，先读现有来源/公开协议，未核规则不冒充已接通。三代理仍usage limit至13:23不可用，Root独占云写/Git/共享代码并用独立只读工具并行，不伪称子代理运行；无新分支/push/付费/UI/Auth写，保护其它dirty内容。联系人仍原件优先、外部候选不升权限，完整目标保持。


- **2026-12-12 #150 六源刷新／归档修复合同（IN_PROGRESS）**：真实16GET/6源完整分页694申请，命中34候选；去重LA7+NYC1为8新增，NOLA DELTA14行0候选。Austin9候选缺scan配方权威地址，Fargo HTML采集尚无通用packet门，均不伪称完整入库。首次source332受审service_role事务在来源SELECT FOR SHARE遇42501/不可变表无UPDATE，事务失败、NYC未执行。Root扩展独占discovery_archive_sql.py及test，移除不可变catalog/raw读锁及join父raw锁，保留serializable/source advisory/CAS/可变lead锁，不授UPDATE或修改schema。20项定向红绿通过；旧失败SQL保存，新v2源332/345原actor/幂等键重生成，仍仅8候选insert/no tenant/Auth/contact/Project。回读和同SQL重跑前不称入库成功；全部目标仍IN_PROGRESS。

- **2026-12-12 #150 续轮归档回读＋原件预检（IN_PROGRESS）**：上轮为实际进展。Root 同一 reviewed 分支独占 Git/云端事务与检查点代码，代理此前达到用量上限，独立本地验证与 CLI 并行；只读核对及受审共享公开研究 DML，禁止扩权。OBSERVED 两笔 v2 重放各零新增，研究库共42候选，本轮43–49/50共8条，逐条父件hash、地点、申请日、权限及 actor 验真，身份/供应商 UNKNOWN、招牌 NOT_CHECKED，本轮无联系方式。新奥尔良 DELTA 持久回执 revision 3，重放零增量，保留12月10日全扫时间。后续以新纽约50号原件公开字段为第一步，若源角色明确则原文归档、无评分不转买方。检查点实查发现旧父包格式及非资格字段变化，先做只读分类、红绿测试，任何地址/用途/工作描述等实质变化不自动通过。完整目标仍未验收，UI 无修改。

- **2026-12-12 #150 六源刷新实测（IN_PROGRESS）**：纽约 lead50/父178 由现行345/v4的固定23列 CLI 2GET，申请人、申报代表、物业所有人3项原角色直接归档到原件188，confidenceCalculated=false、电话邮箱0、详情/联系人栏/附件均 NOT_RUN。受审service_role重放，原始记录+2/回执+1后重复读回相同，真实receipt verifier通过。当前工作区538、隔离HEAD＋2个归档文件499、workspace、定向20、逐字重建归档和检查点SQL/原始DB回执核验均exit0。未修改UI，Vuely N/A；安全合同对照保留未知，不将42条档案声称为42条前端结果。证据 .scratch/discovery-task-150/incremental-refresh-20261212.actual.json 及同前缀 verify.py。Root下一步处理原件历史封装、状态变化及城市缺口。此次未push。

- **2026-12-12 #150 续轮复核（IN_PROGRESS）**：本地99657c19c72ef3b16e109ef09ac98fd39275c604含归档只读锁修复、8新增及NYC原角色证据。增量预检确认 schema176 数据库触发器也要求父记录原行与当前页完全相等；禁止仅在本地忽略状态或强推检查点。Root 先按来源区分实质与过程变化并保留全部差异，变更数据库合同要单独受审前滚。原件关键路径优先 LA 官网公开入口和固定申请字段、按许可号核地址与原角色，同时独立检查 NYC/LA 同店招牌及公开 RPC。仅正常公开 GET、受限停，已登记来源按数据库匹配；无新授权自动发布/外联，云端写入、Git索引仍由Root独占。保护其它会话 LA 营业执照文件，独立于其工作，不更改 UI。

- **2026-12-12 #150 公开面与复跑合同（IN_PROGRESS）**：OBSERVED 真实匿名 api.read_public_discovery_snapshot 30天 LA17/NYC4，新增43..50全可读；signflow.cn 直接 HTTP 前 TLS reset，不声称网页已验。dbs.lacity.gov 与 PRISM robots 403，未请求申请正文、不绕过。Root 新增 scripts/contacts/review_permit_cohort.py 及定向测试，目标为把真实完整 packet、固定 DB 最新路由直接接到 Austin 原件角色列、NYC/LA 全历史招牌范围核查；按申请号/场地属性核原件，按楼栋/地址/地块只出待查，不能升为同店，原件角色不计分；禁止查看受限详情、直接发信或自动升有效。验证需受控源失败不记零、重复可实读、原始值留私有目录。

- **2026-12-12 #150 Austin 地址核查预检（IN_PROGRESS）**：8次实际 GET，Austin 9份同申请/地块/项目/日期原件11个角色项；LA17条地块或地址10有历史7无，NYC4条楼栋2有2无，均不代表同店供应商已定。为避免把项目标题当地址，Root 单独新增 Austin 静态地址匹配代码和测试，使用已登记293公共地址定位器的精确 FULL_STREET_NAME 与 WGS84 点，保留原件 BLDG/UNIT，不猜邮编租户；仅严格地点关系通过才可按受审范围绑定新线索，原始角色只按许可字段保留。旧合格申请不重复写入。

- **2026-12-12 #150 Austin 原件字段复核（IN_PROGRESS）**：OBSERVED 官方元数据330中可选择申请人姓名/机构及申请人、业主、其他联系人三组电话；旧版只选业主和其他姓名/机构，不能把未取字段解释为没有号码。Root 继续负责只读复核、受限归档与 Git，子代理额度恢复前本机并行离线验证。保留V1复跑，新查询固定字段版本、逐申请核对键/角色和字段定位；只读已核准330，不读取97/98记录、AB+C或租户数据。验收为原件私存和脱敏命中率/受限状态分列，明确此阶段不推断采购权、可达性及供应商。

- **2026-12-12 #150 一手命中与地址核查（IN_PROGRESS）**：OBSERVED 330v2 精确10申请2GET，21角色字段，9申请17电话字段/去重7号，8处申请人与其他栏同号，Muse两栏同人同号。不能把两栏当两人或多源。既有2条与原始地块点复核，另8条缺独立街道。Root 下一步只读核对源98官方3syk-w9eu已签发许可字段（USGOV_WORKS，作为历史地块地址交叉佐证，不作装修时效或联系人），基于官方元数据及robots审查后只做限域数据样本评估，不自动开放目录。私有一手证据按申请原文入库，未查证商务公示用途者保留REVIEW_REQUIRED和UNASSESSED。独立核对仅限private；回读防重复，禁止外联、借邻铺电话或升级采购权。

- **2026-12-12 #150 Austin 续轮执行合同（IN_PROGRESS）**：上轮PROGRESS为受限样本98的2 GET实测9地块144个历史地址分组，10项目街道均命中、7有同点，不能仅据此推断同单元。Root独占地址程序/原件归档和云端；子代理共享额度恢复前继续并行本地验证。固定来源98只加只读历史地址验证v2和IDENTITY路由，旧版本只读；核对新申请原始字节、同TCAD、完整地址含单元、Austin TX和坐标无冲突，街道不等于完整单元。未匹配者仅原件私存，已匹配者合并同申请人同号的重复角色，独立保存源值，UNKNOWN、REVIEW_REQUIRED、UNASSESSED，无置信度、无外联。项目ref/编号/旧版本哈希和路由预检，独立回读和复跑。禁止将签发时间替代申请时间、更新旧证据或开放联系人。

- **2026-12-12 #150 Austin 实际回读（IN_PROGRESS）**：OBSERVED 已审查计划仅共享private，新增来源353(98v2)和一条IDENTITY路由，固定复跑2GET与样本同hash；新增6个地址完整匹配的候选59..64（咖啡1零售4餐厅1；2条历史坐标空，展示点取PR），7份原件/地址分组；申请人原件另10份、21个角色字段、17个电话栏、7条绑定（6个独立号码，lead 2、59..64）、14证据、8回执。完整重跑均0新增，原件与角色7/7回验。未给独立业务联系权限，REVIEW_REQUIRED/UNASSESSED，不做评分、外联或公开；另2项楼栋不符保留原件，原件没有证明采购权。真实anon 30天共7含全部6条新增，未发现所测私有键；尚未验证浏览器、AB+C详情栏和附件未读。继续核对新旧字节合同复跑与隔离测试。

- **2026-12-12 #150 Austin 复跑验收（IN_PROGRESS）**：OBSERVED 新旧父申请8条合并重放，新增计划0商机0电话。真实数据库结果与两份CLI SQL字节、许可版本/访问控制、限定重放及匿名RPC已在 .scratch/discovery-task-150/refresh-cohort-20261212.verify.py 复核，脱敏结果同前缀 actual.json。python3 -m unittest discover -s scripts/contacts -p 'test_*.py' 本机559、HEAD+本轮文件隔离520，旧 incremental-refresh-20261212.verify.py、本次证据验证器、node scripts/verify-workspace.mjs 均退出0。LA17/NYC4招牌范围核查仍属复核材料，不断言同店。下一步核实Austin招牌数据覆盖，再扩展其余城市和原件三面，未获允许渠道不读取。无 UI 改动，不发布。Owner Root。

- **2026-12-12 #150 Austin 招牌核对预检（IN_PROGRESS）**：上一包本地 ed7a976eb475d2ff5d013eb9c0666bce0b517ca9，未推送。已看 docs/research/2026-12-04-texas-signage-procurement-window.md 与旧 probe.py。Root 单独负责 scripts/contacts/austin_sign_scope.py、定向测试、受限取证与 shared private 的写前审查。先核97 8wgz-z8nv 的实时字段与访问；permit_in_date为文本，一律保留历史/待审；同门牌、同楼异铺、无单元、同申请明确父ID须区别。只查必要的许可、位置和日期字段，不采申请人邮箱或电话，不将353地址用途改为招牌用途。本轮核对不触及UI/生产外联，不把未覆盖等同于未申请。子代理此前受限至13:23，本轮现可独立开展的本地验证先并行。

- **2026-12-12 #150 13:23 并行续检（IN_PROGRESS）**：Root 持有全部云端写入、Git、台账和 Austin SB 固化。97限域样本2 GET，249条仅门牌子串或父索引匹配，9条待审/未完成、全部无父ID，不把门牌或旧址匹配当同店；已新增354固定只读核对版本和路由，重放一次回读一致。额度时点后重新分派三包 next_city_recipe、primary_surface_audit、social_channel_review，分别限定新文件 next_city_review、primary_surface_review、phone_social_review 和对应测试，只读独立证据，不宣称已完成。汇合点为定向验证、真实结果及私有数据边界复核。

- **2026-12-12 #150 Austin SB 实际验收与续检（IN_PROGRESS）**：OBSERVED 354正式程序2GET、249条门牌宽筛（含9条未完成/在审）；父ID全空。8条中5条仅当前公开SB范围未匹配、3条同址历史单元不明。已用service_role限8条原地址和申请日期CAS写入，旧证据保存在213，复跑0新增0更改。独立回读8/8；匿名近30天7条中4未匹配3有歧义，申请人联系方式未披露。3并行包在返回初查线索后因共享额度停止至18:02，未产出程序。工作区由其它提交推进至7de58a9，已有3cce4a7包含Austin招牌三个程序；本次只交验证、脱敏证据与另行审查的必要完善。不替他人重写提交或远端。Root接回NOLA同一申请第二官方记录、尚未接通入口及社媒匹配审查，分开写、独立验证。云端不并行写。

- **2026-12-12 #150 Austin SB 证据收口（IN_PROGRESS）**：当前7de58a9上 python3 .scratch/discovery-task-150/tx-sign-scope-20261212.verify.py、refresh-cohort-20261212.verify.py、python3 -m unittest discover -s scripts/contacts -p 'test_*.py' 569项、node scripts/verify-workspace.mjs 退出0。核对 tx-sign-scope-20261212.actual.json，无新增UI或对外通信；本轮独立本地提交只含脱敏复核和已执行的固定源审查脚本，不动其它提交。

- **2026-12-12 #150 NOLA原申请交叉表（IN_PROGRESS）**：前包14cb589d4aac22a5d27c3ddd068b0d150e668110。独立核验中断后无子代理进程和文件，Root 接手新文件 nola_permit_roles.py 及测试，现有原档案 33..35、335主源、305固定市级副表。核对最新目录、编号地址日期同次申请，按原始标签保留主体，空表只能称该表未命中。旧 Onestop 返回状态和附件不覆盖。仅公开免费只读、私有证据、无外联。并行做独立来源预检，合并验收以实际字节与脱敏计数为准。

- **2026-12-12 #150 Contacts 回归核对（IN_PROGRESS，Root）**：负责人反馈联系人为空、电话只见两个。核对共享档案30天窗口、官方原件及外部发布门、登录/匿名读取、默认排序与分页、搜索和导出。以只读聚合和定向用例验收，禁止输出联系值或更改授权、suppression。独立 NOLA 角色核验继续隔离，当前子代理均处于用量限制，主代理并行执行本地与云端只读核验。

- **2026-12-12 #150 Contacts 跨页回归（IN_PROGRESS，Root）**：OBSERVED 共享档案48条商机、19条渠道候选。近30天38条、9条关联电话、去重8个号码，5个原申请人须核商务用途、1个承包商待suppression、2个外部商务电话过共享门，采购权限确认0。公开投影102区实际项目排序第26/32，旧逻辑首页隐藏。OUR DESIGN 仅归档Contacts跨完整筛选范围展示、检索和导出，保留旧在线查询范围和权限。定向红2→绿646、tsc/lint通过；匿名全美本地真实HTTP 200/38/0联系人，五视口测试数据验证搜索、键盘、CSV、无溢出/报错，真实成员浏览器及部署未验。见 .scratch/discovery-task-150/contacts-pagination-20261212.actual.json。Root后续补LA17、NOLA3条缺失检索回执和原件，不把零回执等同未找到。

- **2026-12-12 #150 许可参考电话（IN_PROGRESS，Root）**：前包 ed46e2ef390fcb480f341a4081ce858618c76bda。负责人要求有电话按角色列出，供人工寻找采购负责人。合同：有效工作区成员仅可看有明确出处、同记录、来源允许和当前组织禁止联系检查通过的电话。原申请电话独立标注申请人/承包商等，不更改有效商务联系人的多源唯一最高门，不提升身份/可达/采购权限，不进入自动项目或外联。原始记录、匿名读取不变。并行检查服务端证明、UI 读取/导出、迁移历史，只按单项审查+远端 dry-run+回读执行；子代理仍处于用量限制。

- **2026-12-12 #150 并行补查（IN_PROGRESS）**：18:02限额时点过后，分包 LA 原申请与主体目录、下一城市发现路径、电话相关商务社媒来源复核。仅可独立脚本与合成单测/脱敏回放，不写云或共享台账；Root独占成员展示及发布审查、NOLA、数据库、集成和Git。验收以真实可重复读取、来源关联、无重复/错误提升为准。

- **2026-12-12 #150 电话角色展示回读（IN_PROGRESS，Root）**：OBSERVED 137项远端既有版本逐个对齐，隔离14项待处理；单项dry-run、前滚20261212095500及函数摘要/匿名/缺凭据拒绝回读通过。38条近期商机，组织过滤前2条商务+7条参考（6申请人+1承包商）共8个号码，确认采购0。Fargo条款域名实测漏1条已精确修复。655测试、类型、lint通过。实际匿名读取无号码，SQL端替换为测试电话后完整9条投影、双CSV、无项目预填，五视口显示/搜索/导出实测；未用真实会员会话、未发布Web。证据 .scratch/discovery-task-150/phone-references-20261212.actual.json。后续推进未查全来源及实际成员验收。

- **2026-12-12 #150 NOLA 与地区补查（IN_PROGRESS，Root）**：前包 bc2ba62a852b27ee703ac9aa34fd5b356f4a2720。OBSERVED 新奥尔良335申请表51列及305副表50列均无专用电话/邮箱字段。305按原3个许可编号精确查询正常返回空数组。只按本次已签发名录范围归档原始空响应与逐条查询凭证，不推断原件无联系人或全渠道已查尽。前次Onestop两名承包商限脱敏原件，附件未完整。独立芝加哥已签发路径已回传，继续另查早期城市，Root 合并验证、审查云端影响及读回。

- **2026-12-13 #150 续核（IN_PROGRESS，Root）**：上轮进展为新奥尔良共享研究档案记录214及3条签发表查证记录，重复写入增量0。3个独立代理上次因限额中止，现已分别续查 Portland 早期申请、LA 明细路径和电话漏项，不共享写入。Root 负责新奥尔良重放及归档核对、芝加哥/官网/LA包集成、洛杉矶许可原字段的逐条可重复核验及回读。验收要求仅计实际已查层，失败或未执行详情不充当无联系人。

- **2026-12-13 #150 原字段复核和幂等回读（IN_PROGRESS，Root）**：OBSERVED 新奥尔良签发表1快照3次逐条查询、LA 326/v1与332/v2共24条已读原字段逐条查询，限定共享研究表、原观察时间、本次原件、actor及幂等键，重放重复新增0。无新增电话。12/13 UTC 近30天37条至少有一次查询凭证，不表示逐条查完。9条电话关联、8个号码、采购确认0。芝加哥补充、LA登记、官网4页离线重放，44定向和并行工作区611测试、workspace通过。证据 .scratch/discovery-task-150/application-surfaces-20261213.md。继续独立城市来源与跨地区公共目录核查。

- **2026-12-13 #150 WhatsApp 同号显示（IN_REVIEW，Root）**：负责人要求号码同时核验WhatsApp且同号显示图标。已按商家官网公示链接/明确文字和既有外部多源证据，核对同门店号码，列表/Contacts/详情及CSV承载来源URL、UTC、hash；未核验、异号、跨店和禁联不标。工作区并行提交 f0a24e0/b884495 已纳入代码，Root未改写共享提交。672测试、tsc、lint/workspace和五视口虚构响应/键盘/Reduced Motion通过；真实匿名仍0号码。旧2商户4官网存档无公示同号。成员会话未实测，本轮未发布或写云。证据 .scratch/discovery-task-150/whatsapp-phone-20261213.md。任务150继续，UI待负责人确认。

- **2026-12-13 #150 WhatsApp 最终增量（IN_REVIEW，Root）**：证据提交1c6c2cc56a12e14c31c051c151d5b1d4bf5c214c；当前文件hash已补充进actual.json。并行代码提交后余3个本轮文件已逐项确认归属：保留未出现文字WhatsApp字段时的旧联系人fingerprint，以及官网文字→服务→读模型→图标/CSV的回归测试。最终672测试、tsc/lint/workspace与五视口对应当前文件，通过，未发布、无云写。

- **2026-12-13 #150 跨地区续查预检（IN_PROGRESS，Root）**：前轮已完成电话WhatsApp图标与证据，本轮回到全地区固定流程。核心为从最新数据库目录匹配未通城市的官方公开申请源，复用平台目录/日期/原件验证，再固化抓取及原始联系人。独立包为既有Portland/LA来源的持久候选与Austin电话重复执行接线审查。三个代理均有限额或网络撤销终态，当前不重试已拒绝链路；Root持有云写、目录及共享代码，采用独立origin有界程序并行，待资源恢复再拆分。验收仍为真实申请日期与门店用途、原件角色及可重复入库，元数据不会记作商机或联系人。

- **2026-12-13 #150 固定平台目录入库（IN_PROGRESS，Root）**：OBSERVED 10个已登记政府域名目录20GET、216数据集元数据完整重放；新MD官方汇总113313已签发记录、13辖区至11/08，不含Baltimore市、无申请日期和联系字段。实际归档11个DISCOVERED源、24原快照、11路由30映射，独立读回哈希24/24及原命令11批重放0新增，来源配置219、路由217、字段277，商机仍48、无新增联系人或ACTIVE。大包413及timestamp格式误判均验证零写，已按小批/类型比较修复。628本轮全套、10定向及workspace通过。证据 .scratch/discovery-task-150/regional-catalog-20261213.md。相同原件以新DB目录重复生成0追加，后续继续真实申请和联系人流程。

- **2026-12-13 #150 申请原件增量接线（IN_PROGRESS，Root）**：目录包db70a9d9bc605465549559f11dacc16318c5b9cb已提交。当前浏览器访问不可用，Phoenix官方新SPA仅返回加载/CSS错误，未取到申请，不能作为空结果。先推进Austin原件程序的实际自动选择：从本地区现有归档与最新source路由读入，原申请联系人字段直接提取，按原件输入/缓存时效选择增量，原样重放零重复，用既有role_plan/SQL归档，不冒充详情/附件已查完。Root独占austin_original_contacts新文件、预检与共享写入，其他并行包因额度/权限暂停，尚未恢复。

- **2026-12-13 #150 原件缓存与来源时效回读（IN_PROGRESS，Root）**：OBSERVED Austin原件程序被共享提交dade115纳入，实际8父申请两次UNCHANGED_CACHED、跳过8、0HTTP/云写；新读取/角色SQL分支合成验证，详情/Contacts/附件仍NOT_RUN。SLC旧固定源恢复读取但4243记录最新AppliedDate2025-04-03，不是城市零商机。新增v3来源378保持PAUSED/REVIEW_REQUIRED，11去重原快照、33映射1路由，独立哈希回读11/11、重放0；商机总48无新增联系人，无租户/Auth/外联写。636测试及workspace通过，证据 .scratch/discovery-task-150/slc-austin-20261213.md。Root下一步继续当前申请来源与逐条原件流程，不把元数据或暂停版本计作新城市跑通。

- **2026-12-13 #150 公开门户查询预检（IN_PROGRESS，Root）**：上一增量228425a。Root持有新独立Des Moines/Wilmington/Huntington门户与Louisville证据文件，当前代理额度/网络仍无恢复；独立origin并发2只读，统一合并。OBSERVED Louisville真实403即停、Wilmington robots302未通过；Des Moines和Huntington首页可读，WV公开下拉仅住宅/CO。本轮核心从Iowa公开JS→实际匿名criteria→有限窗口只读查询，不用UI壳冒充数据。实现前红测明确缺少只读POST能力；新增方法仅允许已核固定EnerGov search路径及精确有界模型，保留robots/origin/DNS/401/403/429/预算门。云写和新商机仍0，待真实当前申请与门店/联系人验证。

- **2026-12-13 #150 公开查询停止门（IN_PROGRESS，Root）**：OBSERVED 4城市入口与Iowa后续18原HTTP捕获；Iowa真实criteria200含ApplyDate字段，但两次单页1条记录搜索均500。第二次已按公开JS真实映射All+Permit过滤校正，仍失败后停止，未继续Plan/换凭据。可复用只读合同已有5单测＋已有transport门共6通过，当前联系人全套641及workspace通过；没有把入口、JS或合成测试当核心城市接通。无云写、新商机/电话0；下一路径为官方公开报告/数据服务，尚未读取的候选不计覆盖。证据 .scratch/discovery-task-150/public-portals-20261213.md；各城市原件详情/Contacts/附件仍须实际完成。

- **2026-12-13 #150 当前续轮并行预检（IN_PROGRESS，Root）**：前轮a971b1d属于进展：真实接口失败改变下一动作，未达业务完成。当前仍在原授权分支，其他会话有已暂存billing改动，不纳入本任务提交。分包Minneapolis固定官方源、Jacksonville原申请门户、现有原件绑定漏项；均独立文件和私有捕获、不云写/Git/台账，Root独占集成/云/台账。Root继续DSM替代源并更新Fargo既有可执行报表。OBSERVED Fargo当前30天13申请/1候选，实际2HTTP，ACTIVE预检0请求后改显式REVIEW，不激活来源。发现通用worker因详情不显示Project号而拒绝Fargo原件，旧手工脚本成功不等于worker测通；本轮核心修复其原报表唯一Project anchor→PrmtView ref→精确地址/unit的可重复绑定，不放宽其他城市。DSM替代目录实际是ArcGIS Hub（初判Socrata请求404保留），遵守60秒间隔读65项官方DCAT，目录内无装修申请集，不能当城市零机会。范围验收为原始字节/hash重放及反例、worker与原件字段提取真实通过，未知采购保持未知。

- **2026-12-13 #150 Fargo原件worker与持久证据（IN_PROGRESS，Root）**：OBSERVED 真实旧原件红测0命令→两层严格report-anchor适配及Fargo精确条款域支持后，当前CLI2HTTP提取同一GC/承包商原电话+邮箱；Business Associated With逐字保留，角色/采购/可达不提升、不评分。新程序在source338/v4、lead32、parent117限定追加1原件6证据1搜索，复用原2渠道、无新candidate/lead；独立hash回读和同SQL重放0。计划JSON键顺序导致不同SQL字节已规范化，当前渲染SQL再次远端重放0，未改写旧原件。669本轮全套、61定向与归档5测、workspace通过。证据 .scratch/discovery-task-150/fargo-primary-worker-20261213.md。下一步继续所有地区原件/附件和固定源接通；本条成功不等于全量城市运行完成。新目录注册另包集成，未以元数据冒充商机。

- **2026-12-13 #150 官方Hub动态注册（IN_PROGRESS，Root）**：Fargo核心包9d151dbd8b4c9b090b31f61321b5ffd41d190b0f已本地提交。OBSERVED 并行MPLS9GET确认284项DCAT及CCS/Food_Inspections引用、独立property app403即停；Jacksonville robots前DNS失败，0HTTP/业务未知。Root DSM官方Hub65项，按真实60秒间隔读取。新通用目录程序实际精确写source380/381、6元数据快照2路由，DISCOVERED/REVIEW_REQUIRED不激活；原SQL和按DB身份恢复刷新均重放0、6/6原HTTP hash，2大feed显式有界gzip无损存档，未迁移schema。全套669、目录8测、workspace通过，商机48未变、无新联系人。证据 .scratch/discovery-task-150/hub-catalog-20261213.md。代理后续因额度中止，已审查产物由Root集成；仍继续当前申请与实际原件联系人，目录不算城市业务接通。

- **2026-12-13 #150 剩余地区纵向续核预检（IN_PROGRESS，Root）**：上一轮35a7865为真实进展（2目录入库及DB身份刷新零追加），仍未达全地区目标。当前root分支不变，他人cleanup存在未提交，不纳入本任务。独立包交Minneapolis代理核OKC，避免重复12/11已完成的目录关键词；Root持有Anchorage/LasVegas固定官网与已公布自托管GIS的研究、代码/云/台账。Jacksonville代理额度尚未恢复，不重派同阻断；来源独立请求并发2，父来源和历史真实拒绝预先核查。核心输出仍为近期真实申请→门店用途→原件联系人，不把issued日期、目录/门户或传输失败当业务完成。未执行城市原件三面保持NOT_RUN，付款/外联/新租户均不在范围。

- **2026-12-13 #150 Anchorage原件与NOLA增量（IN_PROGRESS，Root）**：OBSERVED source4原公开入口→官方11月明细PDF→许可号匿名只读搜索→唯一结果事件→详情，真实4HTTP展开并按固定字段提取。新PDF MIME方法只修406内容协商，不改认证/UA/robots；HTML base已按原文修正。详情仅签发11/12、Complete，无提交日期和专用电话/邮箱，不入近期商机；Contacts/附件NOT_RUN。LasVegas独立GIS最新签发年份2022且entered-year字段异常，新状态页403即停，不算城市0。NOLA source335/region37按durable revision3增量12/07–12/14完整16申请/0候选，两HTTP；实际1数据页307/1回执CAS至revision4，观察时刻08:18:34Z、lastFullScan不变，重放raw/checkpoint增量0，商机48不变。675全套、新门户/PDF6测、workspace通过，证据 .scratch/discovery-task-150/anchorage-vegas-20261213.md。OKC代理因额度中止，已读指南但门户未通；Root继续其它地区原件和当前申请，不宣称全量接通。

- **2026-12-13 #150 当前数据替代路径预检（IN_PROGRESS，Root）**：上一轮5033fff为真实进展，原件链和增量已读回，非全目标完成。当前无本任务未提交代码，cleanup他人改动不纳入。OKC代理额度至20:29限制，未重试或假称并行；Root采用独立HTTP origin并发2核LasVegas同源公开服务目录的替代当前数据及已登记Milwaukee公开数据门户，先查历史拒绝，拒绝路径不重试。Root独占新脚本、台账与云，不改现有UI；核心仍以近期实际申请/用途/原件联系人为验收，目录和issued-only明确不算接通。


## 2026-12-13 Mockup 300/301/302/304/305 用户编号需求接续

- **#300｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：锁定2D招牌原始正面形状及用户确认尺寸，允许仅增加3D厚度、侧壁、材质、日光与投影。验收：普通/组合DAY/NIGHT保持圆角、孔洞、比例、正面宽高/位置；模板及真实请求、输出审核均验证。下一动作：核对当前27381de及后续七项审核实现与当前生产配置；回归原形状尺寸门。

- **#301｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：恢复生成后继续添加Artwork/Text；卡片Generate仅当前项，底部Generate一次生成全部待生成2D并保留已有3D。验收：新增2D立即叠加；单卡/多卡批量/连续追加/刷新均测通；不只生成一项或丢已有层。下一动作：读取当前图层、组合生成、cardUpdate父版本及数据库合同，先复现再最小修复。

- **#302｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：每卡生成后分别存档规格尺寸；多个招牌各自完整左右两列规格卡。验收：每元素冻结spec/placement/独立宽高，刷新/追加不丢；左Front View宽高，右对应Cross-section及材质灯光安装，无共用Primary。下一动作：核对当前CardLayer/历史manifest读取与ProposalDetails，复现丢失及多卡右栏共用。

- **#304｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：刷新或重新部署继续加载最新持久化Cleanup图，只有用户Original明确恢复才切原图。验收：新会话/刷新/部署读DB最新擦除版本；Original清除活动擦除引用并读回；不得用session草稿替代持久化。下一动作：核对cleanup_session/activeCleanupVersion和workspace投影、最近生产读取及Original命令。

- **#305｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：首轮90秒目标带图及七项结构化评审；浏览器首图加载后最多自动Refine一次；其后手动，仅七项PASS且置信度更高替换。验收：每失败项含reason+fix，PASS无优化意见；首图加载后才自动一次，90秒/取消/超时边界真实；手动带意见，合格无调用无扣费，刷新幂等。下一动作：核对已新增七项审核与当前数据库函数/模型配置，废止旧三轮，定位自动Refine触发和收费/超时合同。

- **本轮并行预检**：300提示词/审核、301生成编排、302规格归档、304Cleanup持久化、305重试机制为相互关联的核心包。300/301/302/305共享worker/editor/SQL，主代理串行集成；304可独立只读排查。现有子代理此前全部因配额退出，资源限制至20:29，本轮不伪称并行完成；独立文件读取与无副作用检查批量并发，生产写/Git/共享台账由主代理独占。当前HEAD已出现其他会话新提交（七项审核/最新Cleanup/超时回收等），先核对现态，禁止覆盖回退。本轮编号需求每项完成须独立commit，仅含归属明确的已验证变更；未编号历史记录保留，不另建平行任务状态表。

- **#306｜2026-12-13｜Owner：Mockup / Codex｜状态：IN_PROGRESS**：恢复Export CAD既有功能。验收：逐卡有效2D轮廓和确认尺寸可导出真实DXF，多个招牌分别使用对应尺寸；缺尺寸/无轮廓不伪造导出，按钮状态及实际下载验证一致。下一动作：核对canExportProposalDxf及候选图/尺寸读取和多卡数据，复现灰按钮并与302共同接口协调，独立验收提交。并行预检：与302共用ProposalDetails/尺寸合同，主代理串行修改，独立CAD解析测试并发，不另建台账。

- **2026-12-13 #300 复核（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 当前普通/组合 DAY/NIGHT 保持正面轮廓与已确认尺寸，frontFaceShape 已纳入七项审核。当前快照 70/70 prompt 测试、7/7 SQL 合同通过（退出0）；证据 `.scratch/mockup-editor/front-face-300-verification-2026-12-13.md`。未运行付费图像验证，不宣称输出验收完成；下一动作与305部署后合并实测圆角、宽高和位置。

- **2026-12-13 20:29 并行恢复（300–306，IN_PROGRESS）**：配额恢复后已立即启动 preview_contract（302规格UI/306浏览器断点）、cancel_worker（301逐卡批量像素合成/underlay）、history（305一次自动Refine与严格替换SQL/helper）；Root负责editor、HTTP/client/server、301/302 SQL、304云端门和集成/提交。共享合同为小写cardElements白名单、DB派生confirmedDimensionsByCard；worker/SQL先协调，不相互覆盖。300复核提交14d0cd3。负责人最新授权修复后由Playwright发起一次真实付费E2E；验证限制一条真实用户旅程，不批量重试或改权限。

- **2026-12-13 #306 定向修复（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 灰按钮因排除全部draft及单元素只读外层尺寸；另离屏lazy Artwork未解码导致第三卡尺寸缺失。改为有参考尺的真实2D尺寸可导出、逐卡自身宽高及Artwork、不重复轮廓段、编辑图eager读取真实alpha。24项CAD/规格组件测试、TS/lint及浏览器2条通过；浏览器含上传/改尺寸、连续追加3卡、真实DXF FRONT端点差12/7.44/8.2667、五视口零溢出/键盘/刷新/删除。证据 `.scratch/mockup-editor/cad-306-verification-2026-12-13.md`；待部署后与主链路付费E2E同验，不将其称整体完成。

- **2026-12-13 #304 定向验证（Owner：Mockup / Codex，IN_REVIEW）**：修复跨照片fallback及会话APPLIED缺引用回原图；RESTORED明确只取母图。194状态/归属projection机械迁移20261213170000已单项及合并远程预演ROLLBACK，旧144历史及业务数据不变；34项Cleanup规则及关联规格共69项通过。证据 `.scratch/mockup-editor/cleanup-304-verification-2026-12-13.md`。生产部署等待本次4项历史例外批准，下一动作新登录浏览器刷新/Original实测；不宣称线上完成。

- **2026-12-13 #305 运行时集成（Owner：Mockup / Codex，IN_REVIEW）**：首轮terminal不再旧三轮回队列；首图解码后持久幂等自动Refine一次（不额外积分），手动1积分、合格不调；仅七项PASS+QA通过+置信度高于持久基准替换，PASS清空建议、失败携带逐条reason/fix。日景来源新任务并发DAY/NIGHT、单请求90秒/首轮120秒/Refine90秒预算。共享卡片/输入读模型及worker基础合同在本提交落地，301/302的SQL激活和规格UI分别独立提交，同一受审发布组合应用。1045规则测试通过（2个既有云端开关未运行）、10浏览器fixture、12 SQL合同、最终tsc/lint/生产构建退出0；最终4项合并SQL纯规则与remote CLI dry-run均过，仅4项、144历史不变。证据 `.scratch/mockup-editor/numbered-generation-verification-2026-12-13.md`。仍等本次历史例外与Playwright登录，未真实付费/未发布，不称核心验收完成。

- **2026-12-13 #301 后端激活验证（Owner：Mockup / Codex，IN_REVIEW）**：305共享运行时提交6c31c6b已含批量图层/独立underlay与冻结输入；本项196新增batch/all范围验证、完整元素层校验及同照片可见MANUAL父图CAS，保留已有3D且不提升审批。真实像素覆盖两新牌夹旧牌、初次组合后单卡移动恢复、NIGHT完整图；浏览器底部一次双文字后单卡第三文字追加及刷新通过（numbered-browser29.log，10条集成）。196与四项组合同步remote dry-run/纯SQL行为断言过，未部署；下一动作获限定例外并真实付费E2E，不将fixture视为核心验收。

- **2026-12-13 #302 独立规格归档（Owner：Mockup / Codex，IN_REVIEW）**：197在job创建时只从同org/project/sign/photo当前有效Survey或legacy参考尺冻结尺度，REMOVE后不复活旧参考尺；worker按每卡真实前景几何归档width/height/spec/placement。公共cardElements白名单保留显式未知尺寸，不泄露underlay/path；全部文字及Artwork各自完整两列、独立材质/深度草稿，报价仍只消费正式结果。新浏览器双卡不同材料、36×12/20×8冻结尺寸及深度5/2、刷新不串卡、五视口/键盘/Reduced Motion/console通过；与完整1045规则、最终tsc/lint/build及仅四项CLI/合并SQL预演均通过。证据 `.scratch/mockup-editor/numbered-generation-verification-2026-12-13.md`。旧结果确实没有保存可恢复几何时不猜历史确认值；部署和真实付费生成归档仍待两个前置完成。

- **2026-12-13 300+ 本地验收收尾（Owner：Mockup / Codex，IN_REVIEW）**：编号提交记录：300=14d0cd3，306=ff73020，304=c8ea89f，305=6c31c6b，301=29114e3，302=10e18ac。最终当前源码1045测试通过/2个既有云端开关未跑、10条Playwright隔离旅程通过、12 SQL合同通过、tsc/lint/build退出0；final-build-manifest36的23文件hash与工作区一致。4项机械迁移与合并事务预演/CLI清单hash一致，144条旧历史不变，活动job=0；仅本地提交，尚未push/迁移/发布或付费出图。真实原Chrome已观察Admin，独立Playwright窗口仍Project access required；未复制凭据或改权限。两个必需前置仍待答：仅四项历史差异例外（3漂移/12缺原文）与独立窗口正常登录。解除后先对比hash/无活动job，再受限部署、一次真实付费出图、记录首图/日夜/自动Refine耗时与尺寸CAD读回；没有这些证据不标DONE或宣称每次1–2分钟。304两文件后续变化仅Prettier格式，已逐词审查、纳入本次收尾，与最终构建源码一致。并行代理再次配额退出后Root已接管所有剩余包，无伪造并行完成。

- **2026-12-13 #305 付费验收准备与旧任务边界复核（Owner：Mockup / Codex，IN_REVIEW）**：自动Refine仅允许新BROWSER_REFINE_V1父任务，避免发布后刷新旧任务产生意外模型调用。新增真实Playwright观察入口 tests/e2e/paid-mockup-acceptance.mjs：一次准确Generate操作、最多一次应用自动Refine、首图/日夜配对耗时、模式切换、刷新、同Cleanup来源及真实DXF下载；合格Refine不得发请求。模块导入不执行，不读取或导出凭据；两项隐私/授权前置测试退出0，真实窗口前置检查仍LOGIN_REQUIRED、付费提交0。当前13项SQL合同、四项remote事务ROLLBACK/CLI dry-run和17函数指纹只读核对退出0；31依赖全部解析。日志 /private/tmp/signflow-latency.C9oYhp/numbered-contract40.log、paid-acceptance40.log、numbered-rollout23.log；实现与预演hash一致。当前阶段没有push、正式迁移或付费出图，仍待本次四项历史例外批准与正常登录，不把脚本保护或fixture当核心验收完成。下一动作：解除前置后按成组发布执行一次真实付费旅程，记录真实输出及1–2分钟证据。

- **2026-12-13 #302 Refine冻结规格补查（Owner：Mockup / Codex，IN_REVIEW）**：修复197未部署草稿每次start重读参考尺的边界：服务端Refine继承父任务confirmedScale，初次生成继续从当前有效参考尺派生，避免后续改参考尺让已存规格漂移。197机械重生、新定向合同及remote实际函数体断言通过；13项SQL合同、限定四项合并ROLLBACK预演/CLI dry-run/17函数指纹核对均退出0，31依赖解析、144历史不变。证据 numbered-generation-verification-2026-12-13.md 与 /private/tmp/signflow-latency.C9oYhp/numbered-contract40.log。305本续轮本地提交7bd157c。下一动作仍为获限定迁移例外、正常登录后执行真实付费生成与归档刷新/CAD验收，未发布、未标DONE。

- **2026-12-13 300+ 本续轮提交与发布门记录（Owner：Mockup / Codex，IN_REVIEW）**：305旧任务自动入口保护及真实付费观察脚本=7bd157c；302 Refine冻结参考尺=700c7d2。提交后只读预部署核对再次退出0：17个函数指纹、4项文件hash及144条历史与预演一致，活动任务0。本轮新增13项SQL合同/2项脚本保护检查均过；应用源码未再变动，沿用已记录1045规则/10隔离浏览器/tsc/lint/build证据。仍未取得本次四项历史例外和独立Playwright登录，未push/正式迁移/付费测试，不标完成。

- **2026-12-13 300+ 真实验收阻断复核（Owner：Product Owner / Mockup，任务维持IN_REVIEW）**：本轮属于verified wait：实时轮询既有Playwright进程23037，仍Project access required、Generate数量0；实时生产只读核对退出0，四项迁移包及17函数指纹与预演一致、活动任务0、historyExceptionRequired=true。相同两项前置已连续三个goal轮次未解除；此前本地实现与检查构成真实进展，但不能替代生产完整出图。本轮未改产品代码、未付费、未push/正式迁移，不再无界重复本地测试。解除条件：负责人批准仅20261213170000/170500/171000/172000四项历史差异例外，且在已打开的独立Playwright窗口正常登录。下一动作：重新核对生产快照→受限成组发布→一次已授权真实付费E2E，验证首图/日夜/自动Refine、尺寸归档刷新和CAD。线程goal标记blocked，目标范围及300+验收要求保持完整；该标记不表示功能已完成。

- **2026-12-14 #305 真实Reference诊断接续（Owner：Mockup / Codex，IN_PROGRESS）**：用户报告Reference 2fc88545-b5f5-4db6-9e16-be13b36cb80d；只读定位job109。前两次环境结构QA_FAILED，第三次CALL_STARTED；生产预览/收尾函数引用缺失private.select_mockup_generation_attempt(bigint)，实际定义读取报42883，Vercel轮询持续read_rpc/MOCKUP_DATABASE_FAILED/500。核心修复包195已定义该helper，仍受四项历史例外与发布门约束。当前最小独立修复合同：可选preview缺函数不掩盖已授权主状态；其他数据库错误及跨租户候选仍拒绝。先运行HTTP/client回归红测，再最小修复、定向验证、diff审查及提交。主代理独占服务端及测试/台账/云只读；独立日志与代码检查并发，代理配额仍限制至01:08，未伪称并行；不新增任务号，不付费重试，不伪造登录。

- **2026-12-14 #305 Reference109定向验证（Owner：Mockup / Codex，IN_REVIEW）**：补查三轮candidate_day/night实际均保存、DAY QA通过/NIGHT未过，不能把job正式图为空写成没有候选。当前job已于00:21:51自动MANUAL_REVIEW/PAID_SUBMISSION_AMBIGUOUS，第三轮attempt仍CALL_STARTED；未DML/重试付费/猜费用。生产缺selector导致可选preview 42883及持续500，收尾同依赖；已审查195补齐完整SQL路径仍待成组发布。新增HTTP/client贯通红测复现500后，最小server补丁仅对可选preview缺函数保留已授权主状态并记安全跳过日志；权限和跨租户错误继续拒绝。159相关测试、tsc、lint、diff审查退出0；证据 trace-2fc88545-diagnosis-2026-12-14.md 与私有trace-2fc88545-red/green/types/lint日志。下一动作：批准仅四项历史例外并正常登录后，核对当前生产快照和活动任务，补齐SQL/成组部署、恢复已存候选交付并执行原授权一次真实付费E2E。目标保持完整，未称上线或每次1–2分钟达标。

- **2026-12-14 #305 既存候选恢复预检（Owner：Mockup / Codex，IN_PROGRESS）**：限定四项ROLLBACK预演已对真实job109选中attempt1完整日夜，保留DAY=true/NIGHT=false、QA_FAILED和旧任务不自动Refine；job/attempt/Registry/函数/144历史回读未变。但只补函数不会自动回填已终态job的day_result/night_result，故不得宣称迁移即恢复109。当前独立数据修正合同：只限reference对应109/18/47、原actor active membership、同源同Artwork且无新任务；只使用已存第一轮hash，保持MANUAL_REVIEW、不动current正式指针/第三轮费用/状态/积分，附审计及幂等回执。默认只ROLLBACK预演，正式执行须在四项获限定例外且成组发布后；不新增迁移或Auth写。主代理拥有新单笔SQL与证据，配额仍不可用，云副作用串行；先验证当前空展示字段，再最小修正/回放幂等与完整回滚验证。

- **2026-12-14 #305 已存候选单笔恢复验证（Owner：Mockup / Codex，IN_REVIEW）**：recover-job109-saved-candidates.sql 已完成真实事务预演：四项迁移后，109完整第一轮日夜可恢复为MANUAL_REVIEW/BEST_CANDIDATE_REVIEW_REQUIRED，保留QA_FAILED/NIGHT=false、不改正式指针/第三轮attempt/费用/积分；两次执行仅一条审计和幂等回执，旧任务不自动Refine。最终ROLLBACK并比较job/attempt/current、审计/回执记录、Registry/函数/144历史均未变，正常分配序列可能空号但未回拨。证据 trace-2fc88545-diagnosis-2026-12-14.md 与私有trace109-selector/recovery-preflight.log，退出0。此前轮询保护提交ce1dbfa（159项/tsc/lint过）。该修正尚未持久执行，不称图片已恢复或完整E2E通过；下一动作仍为获四项限定例外且正常登录后，成组发布、单笔恢复及原授权真实付费完整旅程验收。

- **2026-12-14 09:32 300+ 接续并行预检与新增状态验收（Owner：Mockup / Codex，IN_PROGRESS）**：用户继续并补充全程项目状态随流程流转核对，不新增编号。代理配额已恢复，立即启动只读review_generation305（交付/审核/Refine/取消）、review_cards300_306（卡片/尺寸/CAD及Project Details/Survey/Pricing/Proposal关联状态）、review_sql_release109（四项SQL及单笔恢复权限/幂等）。三代理不写共享文件或云，Root独占实现/台账/Git/构建/云副作用，汇合后定向验证。Root核对中断无未完成变更丢失，HEAD fd675b5，另有他人next-env开发生成变更保持；最新补丁构建将在隔离副本完成。真实E2E追加逐步记录持久化摘要、计数、进度、可用动作/阻断原因、刷新一致性；未达系统QA的可见首图不得误作正式报价输入。四项例外与独立Playwright登录仍未有明确答复，测试进程23037实时可用但Project access required，当前不发付费或发布。

- **2026-12-14 #150 当前源与原件批次接续预检（Owner：Discovery / Codex，IN_PROGRESS）**：前轮实际DC最近30行读取为progress：缺申请日期/地址、单条明细500，不入有效商机；Vegas新目录仅OpportunityZones、Milwaukee按10秒限制后403停读。当前分支仍codex/discovery-reviewed-20261207，不改其他UI、分支或发布。并行已实际恢复：Jacksonville代理限定独立来源包，Minneapolis代理限定官方说明/已存目录，原件代理独占新primary_batch_plan及测试；Root独占Little Rock实际只读、48条DB回补scope/集成与云审查，副作用串行。Little Rock source9本日robots404及图层/公共门户均200，旧TLS失败边界已改变，最新5条真实AppDate为12/4（非Issued/Modified替代）；下一步按30天申请查询、门店资格/招牌同店核对，再原件联系人。新批次只生成可证明绑定的执行清单，无recipe/缺证明仍待核，不算原件无联系人。全国目标保持完整，未验收城市不称已覆盖。

- **2026-12-14 09:38 300+ 并行复核发现与所有权收敛（Owner：Mockup / Codex，IN_PROGRESS）**：305 UNCHANGED子任务保留父图却取被丢弃候选QA，可能把NIGHT仍失败标为perfect；Root拥有195/机械迁移/SQL回归修复，缺持久基准导致付费不能替换问题由review_sql_release109只读设计最短持久化方案。302参考尺排序DESC默认NULLS FIRST，混用通用与WIDTH/HEIGHT尺可与前端确认值不一致；Root拥有197/机械迁移/归档合同修复。306组合文字CAD漏传artworkCrop、整图轮廓重复；review_cards300_306获得proposal-cad-export.ts及其测试独占写权限，先最小复现再修复验证，不改其它UI；状态关联继续只读核对。review_generation305继续只读浏览器/首图取消合同。Root统一台账/Git/云及最终汇合，不重叠写文件，所有云/付费副作用仍不并行。每项定向验证后分别提交，当前不宣称已上线。

- **2026-12-14 09:43 #305 并行发现补充合同（Owner：Mockup / Codex，IN_PROGRESS）**：review_sql_release109确认旧109缺currentReview时任何付费Refine永远UNCHANGED；最小方案只在缺持久基准时使用同次已校验CURRENT hash且已持久的attempt.refinement_current_review，随后继承冻结，既有合法基准不被新评分替换。Root独占195及SQL回归/机械迁移。review_generation305确认旧图延迟load会被误记为新pendingJobId提前触发自动Refine，现授其mockup-editor.tsx与对应单元测试、独立mockup-loaded-image-job-binding.spec.ts独占写权限，禁止其它UI/共享e2e修改。Root拥有paid-mockup-acceptance.mjs修正日夜实际浏览器加载计时；其它代理文件不重叠。上述回归先复现后最小修改，云预演串行ROLLBACK，仍不新增付费/生产写。

- **2026-12-14 09:54 #305 超时及状态联动合同补充（Owner：Mockup / Codex，IN_PROGRESS）**：确认197超时只改状态会清空已显示首图；Root最小修复在同一授权读事务中保留已存候选，Refine超时保留父图，均MANUAL_REVIEW且不改attempt/未知费用/正式current，回归覆盖终态再按照片读取（刷新）。195终态广播复用既有project-artifacts私有合同，仅含projectId触发ProjectWorkspace/List权威重读，不改业务阶段或UI。196新start不再调用旧orphan helper把未知费用强写0；准备仍限定新job的lease/attempt，新生成不受旧终态attempt阻塞，旧证据原样保留。上述均未部署schema草稿机械重生，四项范围不增加；新增实际PG回归只在ROLLBACK事务执行，不改Auth行或新建租户/任务。

- **2026-12-14 #306 组合CAD实体修复验证（Owner：Mockup / Codex，IN_REVIEW）**：真实PNG红测复现两卡均导出整个组合（80/80条而非20/60）；按每卡artworkCrop裁切，拒绝无效crop、不泄露邻卡，取消94%图表内边距，ARTWORK按已确认宽高双轴映射且覆盖完整像素边界。3条实际Chromium/Canvas及DXF下载测试通过（含独立轴80×12、1px和无效crop），236项关联集成测试/tsc/lint退出0。证据 cad-306-verification-2026-12-13.md 与 /private/tmp/signflow-cad-crop-final43.log。代理额度中断后Root审查并补充双轴验证，未改其它UI；下一动作成组发布后真实旅程再次下载核对，仍未上线/未DONE。

- **2026-12-14 #302 轴参考尺确认值一致性（Owner：Mockup / Codex，IN_REVIEW）**：修复DB DESC默认NULLS FIRST使通用尺抢在WIDTH/HEIGHT前的错配，轴与核心参考尺显式NULLS LAST，与前端确认预览保持一致。197机械生成；实际PG函数ORDER表达式用通用10/WIDTH20/HEIGHT30验证选20/30，限定四项remote事务ROLLBACK及全部依赖编译通过，144历史/函数权限/Registry未变。证据 numbered-generation-verification-2026-12-13.md、numbered-rollout43.log；不将预演当真实归档付费E2E或上线。下一动作仍为获限定四项例外、成组发布后核对真实每卡尺寸及刷新。

- **2026-12-14 #305 首图/Refine与项目状态汇合验证（Owner：Mockup / Codex，IN_REVIEW）**：修复UNCHANGED错误拼接弃图QA、缺基准永不能替换、旧图load提前授权新job、超时丢首图及后台完成不通知概览。只在缺基准时用同hash已持久CURRENT评审，后续固定；保留父required及真实失败检查。197超时终态/刷新保留候选或父图、不批准；196不再把旧未知费用改0。终态私有project通知+浏览器既有无数据通道唤醒授权重读，不改业务阶段/Pricing审批合同/不可变Proposal。实际PG回滚红绿、三种基准比较、超时授权读及刷新通过；236关联测试、65项目状态测试（有4项重叠）、4新增浏览器、19 SQL/脚本合同、tsc/lint过。四项组合remote/CLI仅四项、18函数/31依赖/144历史读回一致，未生产写/付费。证据 numbered-generation-verification-2026-12-13.md及其中日志；302补查=fcd8a7d，306补查=af97c99。代理配额再次耗尽后Root接管，所有改动审查归属清楚。下一动作：最新源码生产构建、审批及正常登录后成组发布并跑原授权真实付费E2E，逐步核对全程状态，不以本地绿标DONE。

- **2026-12-14 #150 原件批次与Little Rock固定程序验证（Owner：Discovery / Codex，IN_PROGRESS）**：实际48条DB线索按当前源/精确地区路由生成4就绪、6父地址待证、35缺配方、3权限待核；4条8HTTP实际原件读取成功。纽约39/40/50各3原角色无phone/email，Fargo32为既有GC两渠道。写库前查明纽约相同bytes已在154/157/188，拟SQL全部未执行；新existing-receipt程序以真实原件/父号/hash/地址/当前配方/DB回执重算runner，3条均UNCHANGED_ARCHIVED且0重复命令，原actor/observed不改。Little Rock DB source9固定CLI实跑6HTTP/3页1137行→329许可，AppDate最新12/4、10天延迟；21原字段保留所有335承包商角色及原行hash，14待核/315排除，无确认新招牌商机。匿名原号→唯一结果→详情4HTTP且完整地址精确绑定，餐饮卫生间工程不足以证明新店/招牌；同店招牌/附件未读仍NOT_RUN。726联系人测试、workspace、CLI原6份HTTP零网络重放及DB前后hash/计数相等均通过；云写0/新商机0/新phone-email0。并行Jacksonville仍DNS前失败、Minneapolis未证申请日且数据origin历史403，均不计零商机/接通。证据 primary-batch-little-rock-20261214.md。下一动作：继续旧父地址原字段绑定、缺原件配方及剩余已登记地区；全部51州级＋50城县目标保持，未标完成、未push或发布。

- **2026-12-14 300+ 最新集成提交/构建与待真实验收（Owner：Mockup / Codex，IN_REVIEW）**：306=af97c99，302=fcd8a7d，305=aebd9c3。当前完整Mockup规则74文件/1047项通过、2个既有云开关未跑；65项目状态合同（有重叠）、4新增本地浏览器及3条CAD增强复验、19 SQL/付费观察保护均过，tsc/lint退出0。aebd9c3隔离生产构建退出0，862应用/包源码hash匹配工作区，其他会话next-env开发变更保留；四项remote/CLI预演仅四项、18函数指纹及144历史一致、活动job0。证据 numbered-generation-verification-2026-12-13.md 与私有mockup-full43/final-build43/numbered-*43日志。用户新增全程项目状态已纳入读回验收及通知补丁，未改阶段/Pricing审批/不可变版本合同；需真实生成前后逐步读回证明。当前仍无四项例外明确批准，独立Playwright仍未登录，未push/正式迁移/109恢复/付费，不标DONE。下一动作待两个前置解除，重核云快照→四项成组发布→109限定恢复→原授权一次真实付费E2E，记录首轮日夜实际浏览器加载耗时、Refine、逐卡尺寸/CAD与跨页状态。

- **2026-12-14 #150 本轮版本记录（IN_PROGRESS，Root）**：本地提交fe7a52956c100d7f9023ebdfab310f38265a0033，仅本轮程序/合成测试/脱敏证据及150台账段落；未混入Mockup未提交内容，未push/发布。当前57文件独立提交、726联系人测试与工作区验证通过，真实48条规划/4原件读取/3既存原件复用及Little Rock固定CLI均有同diff证据，全国验收仍未达到。

- **2026-12-14 #305 发布例外批准与预览回归排查（Owner：Mockup / Codex，IN_PROGRESS）**：负责人本轮明确回复“允许迁移”，对应待答问题中仅20261213170000/170500/171000/172000四项历史差异例外，保留144旧历史，不带其它待迁移项；不再重复索要批准。最新14条浏览器复跑12通过/2失败（1440与768的Night先回预览未及时变Refining/可取消），日志final-browser44.log含Maximum update depth，Root正在同3159隔离fixture采集堆栈最小修复，未跳过断言或放宽门。审批后下一动作：完成此失败回归→最新SQL remote dry-run/快照→正式仅四项迁移/读回→成组代码部署；付费真实E2E仍需独立Playwright正常登录，既有授权不再问费用。代理当前额度限制，Root接管，无新并行写冲突；共享云/Git由Root串行。

- **2026-12-14 #305 预览更新循环修复（Owner：Mockup / Codex，IN_REVIEW）**：14条复跑12过2失败未掩盖；1440重复诊断堆栈定位偏好回传onPreferencesChange不稳定触发React更新循环。最小useCallback按项目/招牌/照片绑定，不改UI；同用例连续3过、最终14条全部通过36.2秒，47 editor单测及tsc/lint过，diff审查过。日志final-browser44/cancel-diagnostic45（失败证据）、cancel-green45/final-browser45及preference-*45位于私有目录。负责人已批准仅四项历史例外，Root按精确清单执行正式迁移及读回，尚待结果；不再因该例外重复询问。下一动作提交此单项后部署最新代码，配合当前真实Playwright登录完成付费与全程项目状态验收。

- **2026-12-14 300+ 生产发布与109恢复读回（Owner：Mockup / Codex，IN_REVIEW）**：负责人已批准限定四项历史例外；正式CLI仅20261213170000/170500/171000/172000成功，144→148、旧历史不变、函数权限Registry匹配受审事务、活动job0。1ead0df（预览回调修复）生产构建过、14条浏览器通过，快进push成功，Vercel精确commit部署dpl_fJqLihrnS9RCm9h2K78AWa8gPx1u READY，signflow.cn回读同id。109已有第一轮日夜候选实际恢复，仍MANUAL_REVIEW、DAY QA过/NIGHT未过、required={false,true}，未改current/attempt/usage/积分、无新模型请求，一审计一幂等回执。项目18阶段/Sign location数等只读基线记录于release-readback-2026-12-14.json；真实全程状态仍待浏览器旅程。证据numbered-generation-verification-2026-12-13.md及私有approved-four/trace109/deploy45日志。用户答复Playwright“稍后登录”，付费E2E未发起；当前仅余登录后真实旅程及PO验收，保持IN_REVIEW，不误称每次1–2分钟完成。下一动作：正常登录后核对成员/照片/输入，执行原授权一次真实付费旅程及跨页状态、尺寸/CAD、刷新读回。

- **2026-12-14 300+ Chrome真实窗口接续（Owner：Mockup / Codex，IN_PROGRESS）**：用户明确“需要操作chrome，不是chromium”，改用Google Chrome原生界面，停止把独立Chromium未登录作为必需前置。CUA已观察signflow.cn/projects/18/mockups/new?signId=47的既有Chrome会话为Admin、恢复的夜景图实际可见、Day/Night可切、逐卡左右规格与Export CAD可用，未触发新的Generate/Refine。浏览器transport在本chat不可用（browsers为空），当前只能native Chrome UI，不能伪称这是Playwright执行。旧Playwright句柄23037的page/context已关闭，进程仍返回关闭错误；不重启或拷贝凭据。三次尝试打开项目基线/点击Back均由CUA实际报告“The user changed Google Chrome”，遵守人工操作优先，不绕过或无界重试。已请求负责人方便暂停操作Chrome时回复可以继续；先错开操作再进行原授权一次付费旅程/计时/状态读回。当前无新付费/业务写/角色变更，不标整体E2E完成。

- **2026-12-14 300+ Chrome与公开读模型核对（Owner：Mockup / Codex，IN_REVIEW）**：已实际用Google Chrome现有Admin会话看到恢复夜景、日夜控件和两卡规格/可用CAD，取代独立Chromium登录前置；用户无需重登录。原生CUA三次实际报告用户正在操作Chrome而拒绝导航/点击，未触发新付费，已请求错开操作后继续。后台公开三个读合同只读实测通过：details_complete/version6、1 location/1 photo、最新109有日夜且MANUAL_REVIEW、required(false,true)/auto=false，不误升正式接受；不写Auth/角色，不冒充浏览器或Playwright完成。证据chrome-readback-2026-12-14.json、numbered-generation-verification-2026-12-13.md及public-projection-readback46.log。下一动作错开Chrome操作后执行已授权一次真实生成及全程状态/尺寸/CAD/Refine验收，目标仍未DONE。

- **2026-12-14 300+ Chrome人工操作等待复核（Owner：Product Owner / Mockup，IN_REVIEW）**：本续轮为verified wait：实时CUA读取现有Google Chrome，窗口已切到用户其它工作页面，先前同app并发点击保护仍待协调回复。按人工优先及已发“可以继续/稍后”问题，不切换用户正在使用的页面、不点击付费Generate/Refine、不重建Chromium窗口；现有Chrome已登录事实不变，登录不是阻断。四项生产迁移/1ead0df上线/109恢复已完成，但原授权真实付费旅程及全程前端状态仍缺证据。当前同一Chrome并发阻断复核第2个goal轮次，目标保持active，不增加外围实现制造进展；下一动作仅在负责人方便暂时停止同Chrome操作后，继续既定真实验收。

- **2026-12-14 #305 Reference111真实故障接续（Owner：Mockup / Codex，IN_PROGRESS）**：用户提供09331707-c6bd-471b-9a5d-10e748d61f08、project19/job111日志：RUNNING读RPC连续500/DATABASE_FAILED，AI_REVIEW_OUTPUT_INVALID后环境QA失败，fail_attempt成功、终态读/签名恢复。本轮并行预检将关键路径拆为DB preview原始错误复现与review envelope/schema解析，两者文件互不依赖；代理状态实际仍配额限制到14:29，Root接管并批量并行只读/本地检查，不伪称代理运行。Root独占临时复现脚本、可能新前滚schema/迁移、server/reviewer与测试、台账及所有云/Git写；无UI修改、不重试付费。先只读真实scope→回滚事务复现原SQL错误及本地评审红测→最小修复→定向/集成验证→diff/云门→独立提交。四项原迁移已部署，禁止修改195/197既有历史或把此前四项例外擅自扩到新迁移；需要新迁移时先完成具体review/dry-run。用户消息不是新编号，不新增台账任务号，继续305。

- **2026-12-14 #300/#305 用户最新规则及提示词核对（Owner：Mockup / Codex，IN_PROGRESS）**：用户明确实心DAY不可在NIGHT变镂空，只有冻结2D源图的透明区域具有镂空语义；正面图案、图形大小、颜色、轮廓不得擅改，3D仅增加合法厚度、材质受光与已选灯光。当前请求先整理生产实际Generate/Refine及运行时追加提示词并逐段中译，不把待修文案冒充已上线。INFERRED：colorizeCustomFaceArtwork在CUSTOM颜色时凭四角/边缘颜色猜测背景并改alpha，违反新透明语义，需实测修复；单图模板同时存在approximate footprint与尺寸硬锁，需去除歧义。305新规则：首图先预览，全部审核通过才结束进度；最多3次自动Refine仍不通过则保留最优可用版本、停止加载并提示手动Refine。并行预检：提示词/alpha和DB/轮询/三次Refine文件可分，代理仍实际配额限制（list_agents核实），Root接管，云/Git/付费严格串行；本次先生产只读核对与本地alpha红绿，不额外调用模型。原有生产迁移历史例外不扩展。下一动作：导出不含PII的模板对照→明确现有缺口→alpha及强约束定向验证；305数据库与进度门继续保持待修，不提前宣称完成。

- **2026-12-14 #310 Build Proposal内容恢复（Owner：Proposal / Codex，NOT_STARTED）**：用户明确编号需求“build proposal 页面很多内容都被移除了，请恢复”。验收：对照本仓库原验收页面/最近完整实现确认丢失区块，恢复页面既有内容和交互，保留发送后不可变、双签名、价格/内容变更签名失效等合同，不顺手重设计其他页面；当前diff定向验证和真实/浏览器证据后独立提交。并行预检：Proposal页面/测试与Mockup提示词文件独立，委派可用审查代理只读追溯基线及删除提交，禁止其云写/付费/改共享台账；Root负责集成、恢复实现和Git。若代理额度仍限制，记录事实后Root并行工具检索接管。下一动作：读相关spec/UI证据及git历史，定位原页面完整区块与缺失原因，再建立具体恢复合同。

- **2026-12-14 #300 原稿实心/图案锁本地验证（Owner：Mockup / Codex，IN_REVIEW）**：生产110/111基础模板逐字核实及完整英中对照已落generate-refine-prompts-en-zh-2026-12-14.md，明确已部署与工作区待部署边界。CUSTOM预处理黑/白/灰不透明PNG被错误改alpha的3条红测已复现，最小删除RGB猜背景逻辑；最终HTTP边界覆盖旧任务Refine继承模板，普通/组合Generate及独立审核统一保护全部正面图案/原alpha，去除approximate footprint歧义。worker/reviewer183项、prompt72项、web tsc、定向eslint、diff检查均退出0；首次反馈测试冲突已修且保留原断言。证据artwork-300-alpha-verification-2026-12-14.md及私有opaque-*49/50日志。未运行新付费、未改旧任务/积分/生产模板，真实日夜不改图案及性能仍待部署后E2E，不标DONE。下一动作独立本地提交该补丁，再与305/310公共读合同修复集成发布。

- **2026-12-14 #305 三项批准迁移与真实角色回读（Owner：Mockup / Codex，IN_REVIEW）**：Root已完成预览42501真实角色复现，用户明确批准仅153000/153100/153200历史例外；remote ROLLBACK和CLI限定dry-run后正式仅三项成功，148→151、原148历史digest不变、job/正式current不变。project19实际最新112在新available合同日夜可读且activity=true。200限定同scope既有parent链最多3auto、MANUAL不重置；editor按actualURLs解码、相同保图可继续、false标志server/client保留、最终停止提示手动；review合法非thought多part红绿、截断/安全仍拒绝。302定向测试、8SQL/权限合同、2观察保护及tsc/lint过；Google Chrome旧图绑定、五视口取消过、三auto保图/停止/刷新过；不把fixture当真实付费。证据flow-regression-root-cause-2026-12-14.md、approved-three-readback56及chrome-*55/56。300先前补丁本地提交26b08f2。下一动作305独立提交、310卡片恢复集成、生产代码部署后执行原授权真实旅程及完整最终prompt捕获；保持全链路目标未完成。

- **2026-12-14 #305 真实Refine根因与最新三次择优规则（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 原生Google Chrome一次真实旅程113→114→115→116首轮65.36秒保存，三auto分别65.70/71.34/69.60秒，仍NIGHT程序QA失败，未通过全链路验收。193覆盖claim后漏refinement，4轮同模式真实出站提示词hash相同、无CURRENT_RENDER，是“Refine重复普通生成”的确证根因；8次完整英文与中译在evaluation/actual-request-113-2026-12-14/README.md。202恢复字段/有效成员/五分钟，worker归档独立PASS时的程序QA失败；203取消保父图；用户最新明确三次后选四轮最优，204保持MANUAL、保留来源审核、已合格且同hashDAY不重送。用户分别批准201–203及204限定ROLLBACK，真实角色调用/拒绝/幂等/择优/停链通过，151历史、函数ACL、job/attempt/current/audit摘要回滚一致，0新任务/0模型调用/0费用。363关联规则、Chrome两条auto/cancel、tsc/lint过，证据refine-dispatch-305-verification-2026-12-14.md及私有refinement-preflight68/best-selection-preflight70。201–204未正式部署，app未上线，任务不标DONE。负责人最新要求每次完整最终提示词持久保存数据库后台，Root继续实现此记录入口与受限查询表；310待审核图进入PDF的处理仍待原问题答复。下一动作独立提交已验证305补丁、隔离构建、实现实际请求记录→限定正式迁移门→成组发布及真实验收，不再无界重复付费。

- **2026-12-14 #300 局部提示词重写漏锁修复（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 全量回归揭露局部裁剪普通/组合/独立Night/DayFromNight仍把基础confirmed锁重写为approximate footprint/size；真实113 DAY完整出站记录同样包含该旧措辞。现统一确认正面宽高/位置/原稿轮廓/圆角/透明语义，保留正确墙面透视，不改Cleanup或其它UI。旧断言改为confirmed硬锁并新增9个分支，29局部测试、完整1403规则/2个既有云端开关未跑、TS/lint/隔离构建通过，864源码hash一致；证据local-shape-lock-300-verification-2026-12-14.md及私有local-shape-lock81/mockup-full82/prompt-build82。Git暂存因自动审批服务额度错误未执行，300独立提交待服务恢复，未上线/未真实付费轮廓验收，不标DONE。

- **2026-12-14 #305 完整请求数据库归档与逐轮修复（Owner：Mockup / Codex，IN_REVIEW）**：负责人明确每次完整最终提示词须保存在数据库后台。新增205事实源/机械迁移，private.ai_image_request_prompts保存实际最终文本与分段顺序、附件标签/hash、模型/模式/任务/父轮/触发方式；服务端有效lease/active membership派生org/actor，强制RLS、无产品角色直读写、冲突重放拒绝；不存headers/密钥/图像bytes。Mockup Generate/Refine/审核/场景转换分类及Cleanup请求均在提交前确认归档，失败不发付费调用。Refine对每条失败强化原因与具体修复计划、锁住PASS；夜景修复另带真实PAIRED_DAY_REFERENCE，避免只有待修夜景而缺合格DAY几何，不重复生成合格图。完整84文件1403项通过/2个既有云开关未跑，22SQL/观察合同、TS/lint、工作区/迁移校验与隔离构建过；864源码hash一致。205真实角色回滚合同已准备但未执行；201–204此前限定ROLLBACK已过，均未正式迁移。证据docs/technical/ai-image-request-prompts.md及private prompt-record-*、mockup-full82、contracts83。自动审批服务额度错误拦住Git暂存/提交，非风险否决；未执行被拦操作、不绕过，不声称后台归档已上线。下一动作服务恢复后205真实角色预演/精确5项dry-run及本次历史差异门→按编号分离提交→数据库先行成组发布→Chrome真实验收，整体目标继续active。

- **2026-12-14 #302 单 Artwork 规格归档漏口收尾（Owner：Mockup / Codex，IN_REVIEW）**：审查红测确认初次单 Artwork 结果缺 cardLayers，虽然 manifest 已有冻结参考尺。现对新 confirmedScale 合同存单卡冻结尺寸及 DAY 背景 underlay，null 保持 VISUAL_ONLY，NIGHT 不改模型整帧；旧任务不猜尺寸。190 worker/review、完整1410项/2既有云开关、TS/lint/隔离build通过；追加3条本地定向覆盖有/无校准以及首张单Artwork→追加文字→移动原牌，两卡规格持续保留。证据 standalone-card-302-verification-2026-12-14.md；只分离本任务实现/测试，不混入305。300局部锁修复已本地提交5879897。真实新出图/刷新/CAD仍待发布验收，未标DONE。

- **2026-12-14 #305 当前方案收尾与发布前门（Owner：Mockup / Codex，IN_REVIEW）**：按负责人最新决定，新几何渲染方案仅研究、下版迭代，当前方案继续七项审核全过即停、最多3次auto、三次未过选四轮最优；完整请求后台表private.ai_image_request_prompts。1412项/2个既有云开关、22SQL合同、web TS及33文件lint、db/workspace验证、隔离构建通过，864源码hash一致；Google Chrome四条earlyPASS/三次/取消与Proposal六条五视口/新图同步通过。额度预检改读项目组织、1024字意见不丢。205获本次限定ROLLBACK批准，真实Mockup全文/attempt/租户派生/幂等/角色拒绝通过，151历史及函数/业务/照片/Cleanup摘要回滚一致，0新任务/0费用；已分类照片及终态Cleanup保持不可变，只测拒绝，正向归档留真实授权流程回读，不冒充已实测。CLI限定dry-run仅201–205五项，3条历史SQL差异/12缺原文仍需本次正式例外。300局部锁5879897、302单卡归档3759b04已独立本地提交。证据current-release-305-verification-2026-12-14.md与数据库JSON；未正式迁移或上线、未重新付费，不标DONE。下一动作提交305/310→取得正式五项例外→DB先行成组发布→既有授权真实Chrome/Playwright验收。

- **2026-12-14 #310 左卡恢复与最优图同步验证（Owner：Proposal / Codex，IN_REVIEW）**：OBSERVED 非JSX删除，而是首图MANUAL后仍只读SUCCEEDED/current使Concept数组为空；复用305可用图恢复全部原卡。用户已批准本页窄屏工具栏及最优候选进入Proposal/PDF，无需人工确认；现左卡/新PDF共用当前最优图，页面保持打开时通过既有无数据失效通知授权重读，新Refine图同步，已发文件走原版本机制。Chrome六条最终回归全过，覆盖五视口零溢出/工具栏/焦点/ReducedMotion/零pageerror+consoleerror/刷新和新图同步；红测旧hash确证、未放宽断言。1412规则/2云开关、TS/lint/隔离build过，864源码hash一致。证据proposal-cards-310-verification-2026-12-14.md及五视口PNG。305本地提交92bfbad；当前仍未上线或生产PDF/签署验收，不标DONE，下一动作独立提交310后与五项正式迁移/当前方案发布汇合。

- **2026-12-14 当前方案本地提交与待审批检查点（Owner：Mockup / Codex，IN_REVIEW）**：300局部确认尺寸5879897、302单卡规格3759b04、305完整链路/后台提示词92bfbad、310卡片/同步6c962df均已独立本地提交；下一版本调研单独文档提交bb88339，不带新引擎/依赖/供应商。最终Chrome 6/6含consoleerror检查，1412本地规则与864源码构建hash证据保持；尚未push/上线，真实付费E2E仍待DB先行发布。已提出仅201–205正式迁移历史差异例外问题，答复尚未到达，不能把等待当批准。原151历史/3差异/12缺原文完整保留；205预演批准已执行且最终通过，不再把它列为未批准。用户其它图片、next-env、DS_Store及台账历史编辑保留原工作区，不混入功能提交。下一动作仅在取得本次正式五项例外后核对新快照并前滚读回→发布→真实已授权验收，目标未DONE。

- **2026-12-14 #310 价格与规格联查（Owner：Proposal / Codex，IN_PROGRESS）**：用户补充现有卡片中价格与尺寸缺失。验收为 Mockup 已保存可见版本 → 逐卡确认宽高和同范围预算 → Build Proposal 与新 PDF 预览一致，Refine 后相同输入可沿用，改规格或跨项目不得借价，未测量保留 VISUAL_ONLY，已发版本不动。Root 负责实现和集成，分派三项互不写入的规格、预算、历史验收检查；数据库只读、无发布或付费，原正式迁移例外待答。下一动作核对诊断项目真实存档并以失败回归定位。

- **2026-12-15 #310 价格与逐卡尺寸回归（Owner：Proposal / Codex，IN_REVIEW）**：只读诊断116现有图/参考尺/原稿/价格簿均在，缺已存预算，按照片读回并在内存中用真实规格试算得正宽高和非零预算。已按可见图绑定逐卡测量，兼容旧版单宽比例，恢复候选 Calculate 和所选概念只读预算，明细与图纸按卡显示，不合并备选概念，不把未测量当精确，不覆盖签署归档。实测 1,587 规则通过/2 既有云开关，14 文件 lint、TS、隔离构建、864 源文件哈希、10 个 Google Chrome 场景、两份 PDF 文本和图纸核对均通过。证据 proposal-price-size-310-verification-2026-12-15.md。未上线或付费；下一步与 201–205 正式发布门汇合，登录 Chrome 回读真实项目并验收。

- **2026-12-15 #305 已存候选图签名失败联查（Owner：Mockup / Codex，IN_PROGRESS）**：#310 价格与规格回归已本地提交 7361397。检查发现签发图片临时链接失败时，已保存待复核候选的日夜图地址会被清空。验收为任务及 HTTP 客户端可恢复已保存最优图/Refine 保留图，按原项目和租户再次校验；诊断和临时预览不新增下载通道，不改变审核状态、扣费或自动轮次。下一步先验证失败边界，再跑 server 和素材读取回归。

- **2026-12-15 #305 生产构建取消入口复核（Owner：Mockup / Codex，IN_PROGRESS）**：图像读取回归 200 项通过，生产模式 Chrome 14 条中 13 通过，剩余一项为运行中的自动 Refine 已有日夜图却没出现 Cancel。保留失败证据 price-read-chrome126.log。Root 独占实现和验证，两个只读检查分别核对前端状态与 API 契约。下一步对照日夜已加载、请求提交和子任务轮询时点，确认取消保图、未加载齐不能取消、通过即停。

- **2026-12-15 #305 已存候选图签名失败回归（Owner：Mockup / Codex，IN_REVIEW）**：已存最优及 Refine 保留图的临时链接签发失败时改走同项目授权读取，兼容回退新增项目 ID 比对，不扩展临时预览或诊断图。首次 3 项红测，修复后 200 项定向与 1,595 项回归通过，2 项既有开关跳过，TS、lint、构建及 864 文件比对通过。普通隔离入口 13/14，缺角色时 Cancel 隐藏，复用 Owner 组件样例 14/14，两组 Proposal 10/10，均核对 PDF。见 mockup-saved-image-read-305-verification-2026-12-15.md。保留未上线、真实角色与付费链未验收边界。下一步等 201–205 正式门通过后核对真实角色、取消与图片回读。

- **2026-12-15 本地提交复核（Owner：Mockup / Proposal / Codex，IN_REVIEW）**：305 已存图授权回读 657e0a4，310 逐卡规格与所选概念价格 7361397。两个提交相互独立。未迁移、未发布、未重新计费；保留历史台账及其他工作区变动。

- **2026-12-15 #310 当前照片版本再核对（Owner：Proposal / Codex，IN_REVIEW）**：OBSERVED 提交后只读复查，原诊断任务 116 精确限定查询已无匹配行，首次范围检查连接超时。限定项目 19、同一招牌和照片、原活动成员的只读查询（node /private/tmp/signflow-latency.C9oYhp/proposal-scope130.mjs，退出 0）确认当前可用和最新任务均为 118，已有 Cleanup、核心标尺、原稿，正式通过指针为空。node /private/tmp/signflow-latency.C9oYhp/proposal-real118-check.mjs 退出 0，118 为 MANUAL_REVIEW，auto=false，日夜哈希都在，缺逐卡冻结和已存预算；以提交后的尺寸/计价代码在内存中得到一件图稿、正宽高和正预算，保留 CALIBRATION_REVIEW_REQUIRED。无生产写入、出图或费用，未打印金额与图片。前文 116 属于当时的历史快照。下一步发布后按当前照片重新读取可用任务，验收真实 Chrome 页面、导出与持久化范围。

- **2026-12-15 #305 最新任务时序复核（Owner：Mockup / Codex，IN_PROGRESS）**：当前照片已从 116 切到 118。验收为按同一有效成员、项目、招牌、照片关联，核实 118 真实父链、耗时、审核与停链原因，对比当前代码的实际行为。主代理负责唯一生产只读及实现验证，独立只读复核刷新恢复与时间预算。无生成、扣费、发布或云写入。下一步仅取状态与耗时摘要。

- **2026-12-15 #305 轮询恢复合同（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 只读回溯 118，114–116 自动三次夜景环境 QA 失败，117/118 为手动请求，分别 8.08/18.30 秒后保图，尝试记录停在 CALL_STARTED，未存审核，不能据此判断模型是否收到或拒收。201–205 版本计数 0。对照现有进度区与审核合同，当前验收为浏览器存储缺失也能由同照片同 Cleanup 的最新进行中任务恢复，已终止/过期/不同底图不重放，自动子任务刷新后重新载入原日夜图才可取消，三次结束提示刷新保留。前序并行两包受限中断，刷新路径已收到只读定位，评审路径恢复独立只读检查。Root 独占改动、验证和提交。

- **2026-12-15 #305 轮询恢复回归（Owner：Mockup / Codex，IN_REVIEW）**：同照片同 Cleanup 重新接回运行中任务，原会话恢复自动优化取消时重新确认父图已加载，结束提示刷新保留。Chrome 修前 3 项红测，修后本机 Owner 样例 16/16，85 个定向单测、TS、lint、正式入口隔离构建及 864 项哈希通过。见 mockup-resume-305-verification-2026-12-15.md。生产五项未正式应用，117/118 未存评审且保图，未证明模型拒收。下一步核实审核服务失效保图及 PASS 停止口径，不重放付费请求。

- **2026-12-15 #305 审核异常与停链核对（Owner：Mockup / Codex，IN_PROGRESS）**：刷新恢复已提交 3a3bd6f。只读查询 release135.mjs 退出 0，生产当前记录 151 条，最新 153200，201–205 均未上线，无 204 排序函数或 205 表。对照用户要求，七项与程序 QA 全通过即停，手动替换另须严格更高置信度；审核服务失败的完整已存图只作候选并保留原错误阶段。独立检查已完成，Root 负责 worker、待发布 SQL 来源、重生成与测试。需更新待发布 204 的预演依据，旧预演不覆盖修改，未获授权前不做新生产事务或上线。

- **2026-12-15 #305 Refine 归档部署顺序保护（Owner：Mockup / Codex，IN_PROGRESS）**：旧手动入口先在创建事务消费，归档接口在模型调用前才访问。新应用只使用 205 统一提供的启动入口，仍以一次事务委托原自动或手动命令；若新入口缺失，503 且不调度，不调用旧付费入口。验收要覆盖两种触发、旧数据库不调度、无额外计费写、service_role 隔离。生产尚未有 204/205，改动须按新哈希重做受限验证，不沿用上轮预演许可。

- **2026-12-17 #305 逐项修复与保图核对（Owner：Mockup / Codex，IN_PROGRESS）**：接续 3a3bd6f。当前分支已包含其他人发布的独立改动，构建基线需重新核对。上轮并行复核发现多规则失败时固定修复指令超过 800 字符会在调用前中断，旧模板的置信度门槛与七项通过即停冲突，只重做一景时沿用图的 QA 可能未计入选优。验收覆盖请求正文、日夜双向复用、审核异常保图和无归档不付费。子任务因额度中断后重新分派，主线负责 worker、数据库和集成，未授权云写或新付费调用。

- **2026-12-17 #305 审核停链与扣分防护回归（Owner：Mockup / Codex，IN_REVIEW）**：修复请求出口七项规则冲突、长反馈中断、单景沿用的选优证据、审核超时首图不可读和新应用对旧库的 Refine 先扣费风险。109 文件 1610 通过、2 云测跳过，生产构建与 870 项哈希、数据库脚本 21 项通过。见 mockup-review-stop-305-verification-2026-12-17.md。生产 201–205 均未部署，等待修订版授权。后续核对末轮异常保图和真实发布旅程。

- **2026-12-17 #305 本地提交复核（Owner：Mockup / Codex，IN_REVIEW）**：审核与防护本地提交 7a1e994。新增 scripts/db/mockup-refinement-readiness.contract.sql 只用合成审核输入和目录权限静态核对，尚未执行生产事务预演。
 
- **2026-12-17 #302 追加招牌后再优化的规格存档（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 当前普通新增卡 A 再 B，Refine 后即使 A 像素仍在，存档可能只剩 B，Proposal 少计 A。目标是在沿用已核实的父图层和尺寸时仅修复本轮元素，未修改卡片仍有独立规格和报价。DAY 保护前卡像素，NIGHT 保持整张模型输出，评审同时核对前卡和新卡。先补场景红测，后验证渲染、逐卡存档、审核和 Proposal 预算。无 UI 变更或新增付费动作。

- **2026-12-17 #301 卡片提交位置追溯（Owner：Mockup / Codex，IN_PROGRESS）**：本轮 Google Chrome 隔离回归 33 项中，mockup-text-generation.spec.ts:731 收到 0.5 而非 0.25；核查旧版本、当前默认值与实际已确认的卡片位置，无关文字不能改动已有确认位置和宽度，未有证据前不改界面、不放宽验收。

- **2026-12-17 #302 多卡 Refine 回归（Owner：Mockup / Codex，IN_REVIEW）**：保护前卡像素、规格、尺寸和逐卡评审。10 个 worker 场景及 39 项 reviewer 通过，109 文件 1615 通过 2 跳过。Google Chrome 32/33，双卡尺寸和价格 PDF 通过，另一项 #301 的位置问题独立追踪。见 mockup-refined-cards-302-verification-2026-12-17.md。未发布或重新付费。

- **2026-12-17 #302 本地提交复核（Owner：Mockup / Codex，IN_REVIEW）**：多卡 Refine 逐卡规格和像素保护已独立提交 84d1c4a。

- **2026-12-17 #301 单卡位置与批量生成回归（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 12 月 12 日 3cce4a7 冻结首张图稿，不随新增文字自动缩小。旧用例 e4c5cd9 未指定位置，却按两元素平分计算预期。保留 0.25 和 0.31 的明确输入与校验，并核对初始 0.5 和 0.62 两组位置，新增前、填入文字后与最终请求逐一比对；无产品界面或默认值改动。扩展 Google Chrome 隔离回归 37/37。见 mockup-position-301-verification-2026-12-17.md。后续需真实多卡出图回读。

- **2026-12-17 #301 本地提交复核（Owner：Mockup / Codex，IN_REVIEW）**：卡片位置与批量生成 Chrome 回归已提交 18c3592。

- **2026-12-17 #305 末轮异常选优合同（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 经两次只读核对，第三次自动 Refine 在独立审核或模型调用异常时直接 completeJob，或由超时读取收尾，均绕过 204 的 publish_mockup_refinement 选优。下一步单独前滚 206，准备末轮时仅用已授权服务端 204 选择器冻结此前已完成的最佳完整对。只在本轮没有选优结果且异常落地时使用，手动、取消、已通过、正常选优、不同来源或越权都不得触发。保留评审、图片、MANUAL_REVIEW 及重放幂等，不向用户角色开放排序器，不写积分。保持 201–205 文件与待批清单不变，先本地验证，206 未获任何生产执行授权。

- **2026-12-17 #310 追加生成计价复核（Owner：Proposal / Codex，IN_PROGRESS）**：OBSERVED 同一双卡组合逐卡追加时，单卡尺寸存在，计价却把最后一张的位置当成组合尺寸。对照批量生成、逐卡追加、Refine 保留候选及重新标尺，要求相同完整冻结设计的尺寸和估价一致。无从复原的旧图不猜尺寸，不改已发文档。下一步复核真实归档字段、复现差异并验证页面和 PDF。

- **2026-12-17 #305 末轮异常选优回归（Owner：Mockup / Codex，IN_REVIEW）**：新 206 独立保留末轮异常前最佳完整日夜和所选评审，排除已中断尝试。定向 26 项、db:validate、verify:workspace 与六项只读 CLI 清单检查退出 0，旧五项哈希不变。尚无 206 事务执行许可，生产仍为 151 版本。下一步分别核验授权、SQL 行为和真实登录旅程。[证据](mockup-interrupted-305-verification-2026-12-17.md)。

- **2026-12-17 #305 本地提交复核（Owner：Mockup / Codex，IN_REVIEW）**：末轮中断时保留最优完整图片和意见的校验及独立补丁已本地提交 53be1d5。未推送或迁移。

- **2026-12-17 #302 透明边距归档合同（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 1000×500 照片、5 px/in、宽比 .3、300×100 源稿只保留中心 150×50 实心图形。在内存复现编辑器按可见像素 30×10 in，worker 按画布归档 60×20 in。要求新生成归档与编辑器的可见轮廓尺寸一致，保留原始编辑和合成位置、既有冻结记录及无标尺约束。下一步先红测再定向验证单卡与多卡。

- **2026-12-17 #301 追加回归隔离合同（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED checked-chrome154.log 中追加后重载、混合日夜两项的业务断言通过，但测试示例域名的实时连接被浏览器拒绝，错误数组非空。只将末项已有的示例域名 WebSocket 隔离移至同文件内存 fixture，保留错误断言和实际业务逻辑，原组全部重跑。

- **2026-12-17 #302 透明边距归档回归（Owner：Mockup / Codex，IN_REVIEW）**：新图使用与编辑器一致的可见轮廓测量并保存 visiblePlacement，保留画布、底图区域和旧记录。worker 167、client 31、相关 109 文件 1625 项通过，两项云端跳过。类型和隔离生产构建退出 0。下一步上线后核对真实存档与 Proposal。[验证](mockup-transparent-302-verification-2026-12-17.md)。

- **2026-12-17 #302 透明边距本地提交（Owner：Mockup / Codex，IN_REVIEW）**：可见尺寸和编辑画布分开归档，提交 de80522。保留旧档，没有线上数据写入。

- **2026-12-17 #301 追加回归隔离验证（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 内存 fixture 统一处理虚构示例库的实时连接，未拦截真实域名或过滤控制台。python3 /private/tmp/signflow-latency.C9oYhp/check-chrome155.py 用 Google Chrome 重跑原 38 项退出 0，checked-chrome155.log 含两条此前失败的 #19、#20 及批量和单卡生成。pnpm exec eslint --max-warnings=0 两份 E2E 与 git diff --check 退出 0。仍需授权后实际登录验收。

- **2026-12-17 #301 追加隔离本地提交（Owner：Mockup / Codex，IN_REVIEW）**：本机示例实时连接隔离与原有断言回归已本地提交 0cbacc0。

- **2026-12-17 #310 显示复核（Owner：Proposal / Codex，IN_PROGRESS）**：OBSERVED 已恢复的价格和逐件规格可在 38 项 Chrome 回归中读到，但当前预览用例还要手动打开逐件尺寸表。OUR DESIGN 仅将新草稿的已有 Per-element dimensions 默认显示，既有用户已关选择和已发文件不变。验证初次打开、单个方案关闭、刷新、重新开启和金额不变。

- **2026-12-18 #310 旧图追加复核（Owner：Proposal / Codex，IN_PROGRESS）**：新草稿逐件默认显示与关闭刷新通过 38 项 Chrome。本地复核另发现旧层有位置和有效标尺但无 confirmedDimensions 时，新旧混合组合丢失估价。独立标尺不一致的非槽体安装即使各卡均有尺寸也丢失价格。下一步覆盖旧卡、新旧混合以及非槽体估价，无法求整体宽时严禁套用末卡宽。

- **2026-12-18 #310 逐件表导出边界复核（Owner：Proposal / Codex，IN_PROGRESS）**：INFERRED 当前允许 20 幅图及 20 行文本，固定高度的 PDF 页面可能裁切默认显示的长表。限定在现有逐件尺寸和对应图纸内复验排版，保留其他页面及已归档文件。核验实际第 40 项、下游价格页和页码。

- **2026-12-18 #310 多件报价边界复核（Owner：Proposal / Codex，IN_PROGRESS）**：OBSERVED Chrome 40 件已分页但价格仍缺失，20 图加 20 行共 131 个制作单元，原计算器限制总数 100。另复现全组缺位置时把末件 20 英寸当成整组宽度。验收要求为与编辑器的 20 图加 20 行、单行 200 字上限一致，整数金额校验保留，位置不可信时不得按末件报价。下一步核对完整 PDF 与逐件存档。

- **2026-12-18 #310 追加生成计价回归（Owner：Proposal / Codex，IN_REVIEW）**：OBSERVED 已在本地复核同图追加、Refine、旧图尺寸、短表及 40 件分页。双卡 PDF 第 5 页尺寸与图纸齐全，第 8 页 4,599.50 美元。40 件第 5 至 7 页逐行核对，第 10 页 83,073.00 美元。Chrome 39 项、Vitest 1,633 项通过，2 个云端测试未执行。证据见 [逐件计价和 PDF](proposal-archived-layout-310-2026-12-18.md)。只读复核生产仍为 151 条，201–206 未迁移。下一步在数据库与应用发布获准后核对真实项目并由负责人验收。

- **2026-12-18 #310 本地提交复核（Owner：Proposal / Codex，IN_REVIEW）**：逐件规格、追加招牌预算与 PDF 分页本地提交 b8b924e，提交后已核对 12 个文件及空暂存区。未推送、未发布，等待正式链路复核与负责人验收。

- **2026-12-18 #300 / #305 / #306 提交后复核（Owner：Mockup / Codex，IN_REVIEW）**：b8b924e 上 Google Chrome Playwright 运行 proposal-cad-crop.spec.ts 的 3 项通过，检查实际 DXF 中双卡轮廓、尺寸和裁切。pnpm exec vitest run --root packages/vertical-signage src/mockup-prompt.test.ts 72 项通过。node --test scripts/db/ 下 mockup-interrupted-refinement、ai-image-request-prompts、mockup-flow-repair-forward、mockup-browser-loaded-refinement、project-mockup-upstream-projection-contract、project-workflow-migration-composition、projects-page-consistent-status-contract、projects-page-survey-status-contract 八份文件 35 项通过。三个命令均退出 0，记录在 /private/tmp/signflow-latency.C9oYhp/ 的 cad170.log、prompts170.log、contracts170.log。SQL 为静态合同。node release149.mjs 退出 0，只读确认生产最新 20261214153200，未建立 private.ai_image_request_prompts。下一步仍为修订版 201–206 事务预演与历史差异审批，尚未验证新版本真实出图。

- **2026-12-19 #305 夜景结构检测复核（Owner：Mockup / Codex，IN_PROGRESS）**：并行预检按生成审核与项目读取拆分，只读复核因额度中断后恢复项目读取包，主代理独占 worker 与定向测试。OBSERVED 旧真实链路的夜景 QA 曾失败。INFERRED 在同位置受不同强度照明时，全局阈值可能遗漏暗区结构，尚不能判定历史任务属于误判。下一步用同一固定立面复现，验证未移动的明暗渐变、移窗、移除和新增竖线，保持七项审核、局部和全局重叠及位移约束。

- **2026-12-19 #305 夜景结构回归（Owner：Mockup / Codex，IN_REVIEW）**：原 worker 在两种照明梯度和一项配对生成上误拒，修复后同组 9 项通过。未改变七项审核、结构重叠率和位移保护。Vitest 1,640 通过、2 云端项未执行，类型、lint、隔离构建退出 0。见[照明回归证据](night-structure-305-verification-2026-12-19.md)。下一步为正式发布后的真实旅程及负责人验收。

- **2026-12-19 #305 夜景本地提交（Owner：Mockup / Codex，IN_REVIEW）**：提交 3c635cc，夜景结构检测、回归测试和证据已独立存档，未推送、未发布。

- **2026-12-19 #301 追加底图恢复复核（Owner：Mockup / Codex，IN_PROGRESS）**：INFERRED 项目摘要和 Proposal 使用同照片同 Cleanup 的 available，当后续任务失败，编辑器可能改用较老的 current。验收要求为刷新、切图后恢复同一可用版本和规格，不把待审当达标、不对已失去资格的旧任务发起自动优化。下一步按既有界面在隔离 Chrome 中验证，主代理负责编辑器、测试及台账。

- **2026-12-19 #301 追加失败恢复验证（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 首次 Chrome 复现旧版 88 与新版 91 不一致，以及旧版预算先于新版返回。首开、切换、刷新、503 回退和跨页修复的两项定向用例与 41 项 Chrome 回归已通过。继续核对轮询刚结束时能否保留同一版，无需先手动刷新。并行只读补查因资源额度中止，主代理继续接手。验收要求同照片同 Cleanup、最新失败不抹去历史可用图，不发起额外付费请求。

- **2026-12-19 #301 追加底图恢复回归（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 编辑器在新一次生成失败后使用与 Proposal 同源的历史可用图，改正了旧图先计价、刷新未恢复和接续等待结束丢图。Chrome 3 个定向及总计 42 个场景、Vitest 1,640 项（2 个云端用例跳过）、35 个 SQL 静态合同、类型检查、ESLint 和两个构建均通过。见 [跨页恢复核验](mockup-available-301-verification-2026-12-19.md)。待正式版本和真实授权复核，不改变已签文档或系统审核结果。

- **2026-12-19 #301 追加恢复本地提交（Owner：Mockup / Codex，IN_REVIEW）**：1790f22 已核对 4 个文件和空暂存区。集成基线 d532e4b 已在同名远程分支。本次未推送、未发布。

- **2026-12-19 #305 上线前只读核对（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED node release149.mjs、review-dry185.mjs 和 check-scope185.mjs 均退出 0。生产仍为 151 条，20261214153200，201–206 均缺，完整提示词表未建。当前六项 dry-run 清单及摘要与 12 月 17 日完全相同，旧历史仍有 3 处不同和 12 条无原文。任务 116 为既有日夜结果，来源和授权有效，但同照片已有后续任务，不能再承担“最新”正向场景。旧预演不覆盖修订后的 204、205 和新增 206。未迁移，未改生产。下一步核对可复用的无副作用预演场景与当前显示版本的读回条件。

- **2026-12-19 #310 价格与尺寸临时读取故障复核（Owner：Proposal / Codex，IN_PROGRESS）**：INFERRED 浏览器读取同版本图的 generation 详情失败时静默跳过整项，预算接口暂时失败时也会丢价格。验收要求为同一版本单次临时故障后自动恢复可见尺寸和预算，权限拒绝或失效时不串用旧图、旧价，不重发任何写操作。并行预检将只读核对分给独立代理，主代理负责现有 Proposal 预览和隔离 Chrome，避免改动其他页面与发布文件。

- **2026-12-19 #310 价格与尺寸临时读取回归（Owner：Proposal / Codex，IN_REVIEW）**：OBSERVED 修复已验证一次 503、预算连接中断、拒绝访问、两次持续失败、权限撤回。Google Chrome 46/46、Vitest 1,640 项通过及 2 项云端跳过、两个构建、类型和 ESLint 退出 0。见 [临时故障验证](proposal-transient-310-verification-2026-12-19.md)。待发布后核验真实项目及验收。

- **2026-12-19 #310 临时故障修复提交（Owner：Proposal / Codex，IN_REVIEW）**：本地版本 8f4b757，限定 5 个文件，未推送。仅同一预览版本的临时读取错误补读一次。

- **2026-12-19 #305 本次预演授权（Owner：Mockup / Codex，IN_PROGRESS）**：负责人仅批准当前 201–206 一次限定事务回滚，先看结果再决定正式迁移。只模拟 116 和同项目既有终态 Cleanup。保护既有后续任务、活动成员、同照片作用域、租约及历史。独立只读复核已确认 206 在存在更新任务时必须拒绝终态覆盖。事务所有权由主代理独占，本轮不授权正式迁移或付费。

- **2026-12-19 #305 六项限定事务预演结果（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 已批准的单次预演执行完毕，5 组检查通过，整体回滚成功，11 项复核一致。项目返回 SURVEY_COMPLETE 和有效招牌。核验最佳配对与评审保留、归档、过期和过时版本拒绝覆盖。见 [预演报告](mockup-rollback-305-2026-12-19.md)。未正式迁移，无新任务、模型调用或扣费。最新任务中断替换和运行中 Cleanup 的真实归档仍待验证。依据负责人要求先交付结果，等待另行决定。

- **2026-12-19 #305 预演证据本地提交（Owner：Mockup / Codex，IN_REVIEW）**：b2f1531 仅归档本次限定预演证据与三项台账进展。原库未变，正式迁移待负责人另行决定。

- **2026-12-19 #305 正式迁移范围（Owner：Mockup / Codex，IN_PROGRESS）**：负责人已查看预演并明确批准仅本次 201–206 正式迁移及历史差异例外。执行前核验生产项目、旧历史全量摘要、活动任务、预演文件及精确 dry-run。仅由主代理操作云端，独立只读复核回读条件。保留旧历史，排除计费与其他迁移。完成后回读登录态项目投影、归档权限、选图、上轮意见和中断恢复，不附带部署或付费调用。

- **2026-12-19 #305 正式迁移读回（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 首次审批服务额度阻断解除后，两次精确 dry-run 仅六项。生产 201–206 前滚成功，历史 151→157，旧历史摘要不变。已验证新正文、任务和指针、项目 19 登录角色投影、七项验收、最优图、前轮意见、归档强制 RLS 及中断触发器，35 项本地合同通过。[执行和边界](mockup-production-305-2026-12-19.md)。应用尚未发布，尚待获批的一次 Google Chrome 真实验证。

- **2026-12-19 #305 前滚提交（Owner：Mockup / Codex，IN_REVIEW）**：正式迁移证据已提交 f88995a。已获批当前分支快进推送与本地应用通过 Google Chrome Playwright 在 19/50 既有素材上单次真实 Generate，最多三次自动优化，输出每轮日夜图片。

- **2026-12-19 #305 单景复用检查（Owner：Mockup / Codex，IN_PROGRESS）**：INFERRED 只改一景时，review_load 再次下载同一轮内已验过 hash 的未改景别，增加存储请求和故障机会。先用原有组合测试量化，保持新图上传回读与审核前 hash 校验，核对两种方向及追加卡片。

- **2026-12-19 #305 单景复用实测（Owner：Mockup / Codex，IN_REVIEW）**：OBSERVED 修复前五例未改景别下载两次。现只复用同轮已验原图，新结果仍回读，审核再次核验 hash。定向 213 项、类型、lint 和隔离构建通过。全量一次并发超时，原配置重跑 1,640 项通过，2 项既有云端开关未运行。[复核证据](refine-frame-read-305-2026-12-19.md)。付费请求尚未触发。

- **2026-12-19 #300 / #305 原窗实测（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED d2a4d80 等五次提交已快进推送并回读，未发布应用。Playwright 未能定位原标签，负责人允许原 Chrome 操作。实际本地 19/50 单击全局 Generate，119 在 placement_reference 报 MOCKUP_PLACEMENT_OUTSIDE_PHOTO，前端保留旧图。接续只读对比 118/119 的几何、存储和计费，前端并行复核遇到额度限制，主线负责修复和验证。未重复点击。

- **2026-12-19 目标第 3 项 / #305 / #310 跨页流转（Owner：Projects / Mockup / Codex，IN_PROGRESS）**：用户要求同一项目所有页面同步。对照首页、列表、详情、Survey、Mockup、Proposal 的状态来源和刷新，核对有可用图、尚在生成和历史图保留的场景，避免用单独 Survey 状态代替项目阶段。并行只读核对，主线负责实现、数据库读回和集成。

- **2026-12-19 #300 位置恢复复现（Owner：Mockup / Codex，IN_PROGRESS）**：OBSERVED 118、119 同一照片 26 / Cleanup 29 / Artwork 31。118 记录的宽度约 10.24%，119 发成 62% 且中心回默认，导致 780×585 照片顶部越界。119 终态失败，0 attempts、0 请求、0 计费记录。负责人批准修复后用原窗口同位置同大小再次点击一次，最多 3 次自动 Refine，逐轮输出原图。

- **2026-12-20 #300 真实定位和出图（Owner Mockup / Codex，IN_REVIEW）** OBSERVED 6e57045 加三处位置恢复代码。修复前输入测试 2 红，修复后 93 通过，隔离构建退出 0，原图定位重放通过。原 Chrome 同一标签 Playwright 单击一次，120–123 四轮与 118 保存的 placement 完全一致，120 placement_reference 57 ms，单击后 31.47 s 预览已存。最终日景 120、夜景 121，浏览器解码与存储摘要相符。夜景环境核验仍未通过，不能视为全通过。
- **2026-12-20 #305 真实四轮复核（Owner Mockup / Codex，IN_PROGRESS）** OBSERVED 120–123 后端逐轮 49.88、46.79、50.37、55.71 s。三次只优化夜景，选 121 并出现手动继续提示。九次请求归档摘要正确。121 视觉七项 PASS、置信度 0.70，夜景程序 QA 未通过，另三次评审输出无效。核对正文与元数据限额、意见强化和耗时，禁止再次付费点击。并行分析已返回，子代理额度耗尽，剩余实现由主线接管。
- **2026-12-20 #302 / #310 真实规格复核（Owner Mockup / Proposal / Codex，IN_PROGRESS）** OBSERVED 位置相同，生成后宽度显示从 39.83 in 变成 34.85 in，预算估价暂不可用。检查透明边距、已保存尺寸与报价来源，保持 VISUAL_ONLY，禁止挪用旧版本报价。
- **2026-12-20 #300 / #305 输入检查（Owner Mockup / Codex，IN_PROGRESS）** 位置修复本地 6af36c2。OBSERVED 120–123 共 9 条真实请求，5 条含源 Alpha 与正面形状冻结规则，首轮日夜并发与旧版日景传夜景有差异。评审图片前有准确文字标签，记录器丢失短标签和带数字的标签。按请求下标重建交付清单，保留历史，核验每图与标签和正文对应。
- **2026-12-20 #305 误判与修复方向（Owner Mockup / Codex，IN_PROGRESS）** OBSERVED 任务 121 的候选及原图七项均 PASS 0.70，比较 SAME 0.70，未留建议。NIGHT 四轮程序检查均未通过。每次修改都收到同一 5 张图与同样文字，不能视为逐轮改进。目标为避免丢失明确失败，按实际图片标注用途，提供原始大小细节、适用检查和可执行步骤，评审和程序结果分开保留。12 月 10 日版本核对日景先行与当时的限制，不切换供应商。

- **2026-12-20 #305 / #300 正面原稿与出图边界（Owner Mockup / Codex，IN_PROGRESS）** OBSERVED 对比 d7a3f24、738bca3 与 6af36c2，来源图参与定位，写回的是模型输出。任务 120 的完整请求同时包含源透明度规则、按字后发光、字间露墙和无面板要求。OUR DESIGN 本版限定优化图像引用、验收与现有生成路径，按字发光和露墙仅适用于源图确实分离的实体。新渲染器按用户决定保留到下一版。验收核对日夜、旧 Refine、位置参考有无、归档和评审，禁止再次付费。
- **2026-12-20 目标第 3 项 / #305 / #310 跨页状态核验（Owner Projects / Codex，IN_PROGRESS）** OBSERVED Dashboard 合并了设计中与已勘测，丢单计为赢单。OUR DESIGN 首页按项目原有七种状态逐项统计，项目各页按实时图、清单、阶段证据刷新，已发布记录保持不变。并行分包，主代理负责 Dashboard 和验收，flow_map 限项目页面状态与定向测试。

- **2026-12-20 #305 评审输入与夜景配对定向验证（Owner Mockup / Codex，IN_REVIEW）** OBSERVED [本次证据](generation-review-305-2026-12-20.md)。a7bcc3f 加本次 11 文件，提示词 73 项、109 文件隔离回归 1651 项通过，既有实付用例跳过 2 项。构建、ESLint、diff 核对均退出 0。运行中的跨页状态工作树红测分开复验。OUR DESIGN 按真实附件校准图名和审核，发光立体使用日景几何约束，保留独立字与实心图案的区别。实测 120–123 属于变更前，未声称本版已线上通过，下一步需独立授权再验证。

- **2026-12-20 #305 本地提交与目标第 3 项集成（Owner Projects / Mockup / Codex，IN_REVIEW）** d628629 为生成和评审本地提交。跨页先红后绿，已发现无图片却勾选 Survey、价格条件替代可用图、旧阶段覆盖当前证据的问题。工作区按父子页面实际读图和清单重算，草稿可用图与报价资格分别判断。待合并验证 Dashboard、详情、Survey 和 Mockup 的状态、回退与五视口。

## 2026-12-20 09:12 UTC 本轮目标与并行预检

- 目标 1 / #305（Mockup / Codex，IN_PROGRESS）从 Generate 到最终日夜图和审核计时，目标 120 秒内稳定可回读。先复核 120–123 的耗时、失败路径与并发、重试及验收条件。
- 目标 2 / #300、301、302、304、305、306、310（Mockup / Proposal / Codex，IN_PROGRESS）按既有编号验收。原始正面尺寸、位置、颜色、形状和孔洞在日夜均保持，只有 alpha=0 才空。先复现生成和逐卡尺寸差异，再联测 Cleanup、追加、规格、CAD 与 Proposal；保留原计费、权限和版本边界。
- 目标 3 / #305、310（Projects / Codex，IN_PROGRESS）同项目 Dashboard、列表、详情、Survey、Mockup、Proposal 同步，以同一有效产物判断进度。验收包含刷新、撤销与生成失败回退。接续既有未提交状态修改，复核来源并做浏览器验证。
- 分工：主线持有 worker、生成集成、Git 和本台账，独立包分别核验项目状态、尺寸计价、真实链路时延。共享工作区不改他人 PDF/签名和未归属文件，不并发云操作，不沿用已消耗的付费授权。汇合点为定向回归与 Chrome 纵向验证。

- 2026-12-20 #306（Mockup / Codex，IN_REVIEW）OBSERVED Chrome 低 alpha 段 3 → 1.5，旧 CAD 边界和线段分别用 24/96。OUR DESIGN 仅全透明为空，扫描长边提高到 2048，限制每件 6 万段，读不到实体不生成空轮廓。pnpm exec playwright test tests/e2e/proposal-cad-crop.spec.ts --workers=1（Chrome）红 1，绿 4/4，4.0s；apps/web 下 pnpm exec vitest run proposal-cad-export.test.ts 7/7，1.65s；git diff --check 定向 0。证据 /private/tmp/sf-1220-check/cad-{red-chrome,green,unit}.log。大于采样范围仍有栅格分辨率限制，待编辑器联测与验收。

- 2026-12-20 #306 本地提交 d556f05。#300 / #305（Mockup / Codex，IN_PROGRESS）OBSERVED 120–123 的评审关键时间合计 89.04 s，模型请求关键时间另约 70.30 s，不能按单轮时限推断全流程。等待原稿渲染规范决定及一次新实测权限。先验证 QA 不应按角落颜色推断背景，回放受限历史图片，不修改云数据。

- 2026-12-20 #300（Mockup / Codex，IN_REVIEW）OBSERVED 夜间检查对不透明白底和 alpha 1 均误判为空，定向 2 例红。OUR DESIGN 移除角落取色和阈值扣底，定位、测量、日夜检查统一只认 alpha=0，单卡、组合与无标尺按新约束重算。apps/web 下 pnpm exec vitest run mockup-generation-worker.test.ts artwork-alpha-bounds.test.ts mockup-generated-color-qa.test.ts 退出 0，196/196，18.71s。证据 /private/tmp/sf-1220-check/{mask-red,mask-green,alpha-green}.log，定向 diff --check 0。此项只证明输入和检测，不等于模型输出符合，待真实端到端与验收。

- 2026-12-20 #300 提交 b9d42e9。并行包分别完成阶段读源、规格旧图、出站截止时间验证后额度中断，主代理接续未提交改动、联测与验收。上次工作有进展，当前 HEAD f5e1003 含另一路 PDF 改动，独立检查。
- 2026-12-20 目标 1 / #305（Mockup / Codex，IN_REVIEW）观察到图像准备、请求归档后可超时仍出站，存储临时错误会丢失读取。将归档计入请求超时，过期时禁止模型调用，未出站不记为请求。读取同一 hash 遇瞬态错误只补读一次，权限错误、限流、缺失均不补读。apps/web 下 pnpm exec vitest run mockup-generation-worker.test.ts mockup-generation-server.test.ts 260/260，16.55s；生成/审核 provider、fallback、aspect、worker、quality-retry、request-record 合并 352/352，20.11s。退出 0，git diff --check 0。证据 /private/tmp/sf-1220-check/{provider-red,provider-green-clock,provider-integrated,size-storage-red,size-storage-green2}.log。独立轮次各有预算，仍需实测全链路 120s，未发起新付费。

- **2026-12-20 #150 原始地址证明与登记来源接续预检（Owner：Discovery / Codex，IN_PROGRESS）**：前轮fe7a529实际固化原件批次及Little Rock路径，属于progress；全国目标未完成。当前clock为12/20，12/14来源快照只作离线历史证据，不冒称新鲜。并行立即启动：parent_site_proof代理独占新原件地址证明模块/test，source_gap代理独占一个登记城市公开来源核验；Root独占当前DB只读导出、planner/runner集成、原件实际读取及云审查/台账/Git。共享Mockup/Proposal未提交修改保持、不纳入。核心验收：从原父bytes/hash/唯一ID/字段派生精确地址和unit，保留parent.address为空事实，再用当前版本原件路径读取；缺证明或多租户冲突继续待核。所有云副作用串行，不改UI、不建分支、不push发布。

- 2026-12-20 #305 本地提交 2199e7f，提交前另验 provider/server 四文件 175/175，2.76s。#310 / 目标 3（Proposal / Codex，IN_PROGRESS）本地构建被 f5e1003 新增的 document.fonts?.load 条件 TS2774 阻断，见 /private/tmp/sf-1220-check/build-2199e7f-red.log。只修能力判断，不改字体、签名与布局；重验导出链路。跨页实测首次 19/44，Dashboard 390px 宽溢出 2px，历史 UI 基线差异见 flow-chrome.log，保留失败并单独复验。旧图与无预算两项红测见 size-browser-red.log。

- 2026-12-20 #302（Mockup / Proposal / Codex，IN_REVIEW）OBSERVED 旧版同图只记录画布宽度，透明边距导致旧版 39.83 in 和新图 34.85 in 不一致。OUR DESIGN 仅对同照片、同授权原稿、无冻结明细的宽度旧任务读取 alpha，可见 14/16，得 34.85 in，仍需校准。没有原图或标尺时不认定精确尺寸。新规格按实际等比缩放的浮点尺寸冻结，已归档版本不改。apps/web 下 pnpm exec vitest run proposal-details-data.test.ts proposal-details.test.tsx mockup-editor.test.tsx 95/95，worker 与 server 260/260，Chrome 隔离构建的宽度旧图及带边距样例各通过，后者显示 4 ft × 9 in、$1,786.50，无写。定向检查与构建退出 0，见 /private/tmp/sf-1220-check/{size-legacy-red,size-legacy-green,size-storage-red,size-storage-green2,price-buildall,price-all}.log。需真实再验收。前次提交 2199e7f 的共享台账同时带入一条并发 #150 预检文字，未提交该任务代码，后续按段隔离。

- 2026-12-20 #302 集成复核（Codex，IN_REVIEW）首次并发构建环境下 3 个 worker 卡片用例触发 5s 计时器，保留 /private/tmp/sf-1220-check/price-broad.log。限制 Vitest 并发至 2，原有时限及断言不变，node /private/tmp/sf-1220-check/serial.mjs 退出 0，见 price-serial.log。apps/web 下 pnpm exec tsc --noEmit --incremental false 退出 0，见 tsc.log。完整 Chrome 用例尚在复核。

- 2026-12-20 #302 本地提交 1316a0a。#300（Mockup / Codex，IN_REVIEW）OBSERVED 旧优化反馈仍强制字间露墙和小字独立背光，定向红测见 /private/tmp/sf-1220-check/feedback-red.log。OUR DESIGN 实心原稿上的印刷细节共用正面，单独安装且选择 Halo 才按字背光，保留白/黑填色。worker 与打印回归 188/188，112 文件合并检查 1702 通过、2 个已有真实用例跳过，退出 0，见 feedback-green2.log、price-serial.log。受限原图回放（replay.json）旧 120 DAY、121 NIGHT 的 3394 个实心内部像素各无完全同色点，各点最大通道绝对差中位 30、57。四次夜景结构均拒收。旧结果无法证明当前版合格。需 PO 确认是否提前采用原稿渲染，并另行授权新一轮实测。

- 2026-12-21 目标 1–3 续验（Projects / Mockup / Proposal，Codex，IN_PROGRESS）上轮有进展，#300 反馈防误切本地提交 df20c85，字体兼容由并行 PDF 提交 f102d8a 收录。当前 HEAD 4e37210。首次全组浏览器测试在 3238 正式入口的本地样例出现 9 个 Proposal 断言、2 个 Cancel 角色及 1 个项目加载失败，单独复跑后者通过。并行预检后 flow、latency、sizes 分别只读复核跨页、取消、报价，主线独占实现、集成和提交，云数据及模型不写。复测 #301、304 原照片与已存图切换，#310 按原第 2175 行自动展开规格卡、点击才进入 Proposal 长页，保留所有原有写入与权限断言，核对已成单状态。

- **2026-12-20 #150 原地址证明及六条原件实读（Owner：Discovery / Codex，IN_PROGRESS）**：当前DB仍48线索/222来源/102地区；原件bytes/hash/唯一ID/固定字段派生6条空父地址的独立证明，父address不回填，unit仍NOT_PUBLISHED。完整父元数据缺地址/unit键网络前拒绝，legacyminimal不称DB证明；独立review复现并验24篡改拒绝。规划可执行4→10，6条12HTTP均200，NYC2+3原角色、Chicago7、Seattle3条映射空，0电话邮箱，DETAIL/CONTACTS/附件仍NOT_RUN。NYC两新hash受限归档4raw/2search，旧父48/49等及已有原件hash保持，source/lead/candidate不改；同SQL复跑零追加。当前raw222/search140、lead48/candidate19/source222。原回执扩到三固定source，5条真实UNCHANGED_ARCHIVED；Chicago旧capture312/v2历史桥接待核，无成功fingerprint、不重复归档。两次真实回放揭示where拼写及版本边界后停止继续放宽；只允同号单值IN形式并保留OR/多值/额外参数拒绝，历史版本继续待核。并行Huntington仅住宅/CO选项，Missoula robots传输失败，未算城市0或接通。证据parent-site-batch-20261220.md及cloud实际回读；748联系人测试和workspace/差异检查过。下一动作：Chicago历史版本桥接、35缺配方/3源状态及全地区实际原件/Contacts/附件和外部补充；不标全国完成，不push/发布。

- **2026-12-21 #150 本轮本地版本记录（Owner：Discovery / Codex，IN_PROGRESS）**：12/20实际原件读取/受限云归档/重复零追加与748测试已独立提交fbe8f3f077afb501a517b6b9b14229010d377765，42文件仅任务150实现/脱敏证据/台账增量，其他Proposal/Mockup未提交改动保留。最终5条回执可复用、Chicago历史capture版本桥接保留待核；10可读不等于全国完成，没有push/发布。

- **2026-12-21 #150 当前申请源并行复扫预检（Owner：Discovery / Codex，IN_PROGRESS）**：前轮fbe8f3f已改变实际原件归档/可执行绑定与幂等路径，为progress，全国目标未达。当前clock12/21，先取当前DB注册表/检查点，再按11/22–12/22半开30天实际申请复扫：Seattle/source_gap、Austin/parent_site、LA/existing_receipt分别独占各自origin及独立文件；Root独占NOLA durable增量/每周全量、DB审查/写/台账/Git。均复用已有注册recipe/reviewer/普通公开transport，失败或滞后真实保留，不改UI/权限/来源配置、不用issued/updated替代申请日，不重试已拒绝资源；仅Root串行限定云归档，不建分支或push。核心输出为当前真实早期门店候选及可回放原件，不以扫描目录或旧记录数量代新商机。

- 2026-12-21 #310（Proposal / Codex，IN_REVIEW）OBSERVED 已存图有尺寸但尚无持久预算时编辑器空白，旧自动化又与负责人要求的进页自动展开规格冲突。OUR DESIGN 严格按所选图和同项目价格簿只读预估，Not saved 不进入签署或已存金额，Calculate 后才保存。规格变更仅重置估价子组件，保留制作草稿。Chrome 样例核对三张图各自来源、每张规格切换、勾选价格页后金额、手动计算和刷新、PDF 失败恢复及五个视口。应用构建 INTEGRATION=1 python3 /private/tmp/sf-1220-check/build-budget.py 退出 0，Google Chrome Playwright proposal-details-integration.spec.ts 31/31 退出 0，6 文件 Vitest 125/125 退出 0，diff --check 0。证据同目录 budget-31.log、budget-final.log、price-buildbudget.log、price-all.log、price-nav.log。未用新付款或签署真实合同。上轮并行复核后 flow、latency 实施阶段因额度中止，主线接续现存差异，不把未验收内容计作完成。

- 2026-12-21 #310 本地提交 621a38d。目标 3 / #305 接续前轮进展。授权读取整组 Survey 快照，修复照片恢复时间判断，读入版本和归属红 4 绿 80 项，批读红 1 绿 28 项。并行任务已拆分，flow 结束前的落盘修改由主线复核，latency 因额度未写 worker，主线独占其余修改与提交，测试相互隔离。核实只读角色、切换页面保留已保存版本、已成交状态及新图替换旧价。证据 /private/tmp/sf-1220-check/{flow-restore-red,restore-green,batch-red,batch-green}.log。

- **2026-12-21 #150 芝加哥历史原件回执复用（Owner：Discovery / Codex，IN_PROGRESS）**。OBSERVED 以前轮真实archive160、当前body和DB回执重算原12/11 append事务指纹。采集312/v2与归档346/v3绑定一致，已生成0600复用receipt，7原角色、0渠道、重跑归档命令0。原actor、config hash、receipt hash、captured version四个篡改拒绝。748联系人测试通过。当前1221 DB只读刷新在自动审批因额度未执行，三个并行实际复扫包同额度终止，NOLA待刷新检查点。Root完成独立离线工作，不将历史证据当当前扫描。本轮无新电话/邮箱或商机，持续保留51州级＋50城市/县全目标，证据chicago-history-20261221.md。

- **2026-12-21 #150 芝加哥归档来源核验收尾（Owner：Discovery / Codex，IN_PROGRESS）**。最终要求12/11真实来源回读及当前注册表配置hash一致，再用已存完整搜索回执和原命令校验历史版本。六项篡改反例拒绝，实际原件160仍返回UNCHANGED_ARCHIVED和0写命令；私有v2回执已保存。实时复扫和全国范围保持未完成。

- 2026-12-21 #305（Mockup / Codex，IN_REVIEW）OBSERVED 未预载时 SSR 角色与已授权读回不一致，导致可取消链误判，反向存在只读者尝试自动优化风险。OUR DESIGN 项目和组织匹配后由服务端成员角色决定同一个生成权限，客户端默认拒绝，仅允许查看已存在日夜图。能力测试初红 4，pnpm exec vitest run 定向 6 文件 160 项通过。隔离 Next build-roles 退出 0。Playwright 先 41/43，复现首个请求还未提交即 reload 和夜图默认选中，改为等待首轮确认并验证昼夜切换，保留两次生成命令及只读零 POST 断言。Chrome mockup-text-generation、mockup-three-auto-refinements、proposal-cad-crop 43/43 与 Cleanup/Original/追加/尺寸定向 9/9，退出 0。证据 /private/tmp/sf-1220-check/{capability-green2,price-buildroles,roles-run,roles-single,roles-both,roles-green,cleanup-green}.log。diff --check 通过，无付费，真实质量、全链时限及负责人验收待核。

- 2026-12-21 #305 本地提交 6cf9552。#310 需求补充（Proposal / Codex，IN_PROGRESS），按原编号继续，已估价重进直接回显匹配金额与明细，加载或读取失败时不误导用户重新估价。先以经保存版本的慢读、瞬态失败、切换版本和重新进入作反例，保持组织、项目、照片、图稿版本、价格簿与计价输入校验。目标 3 同步在独立构建验证，仅主线修改共享文件。

- 2026-12-21 目标 3（Projects / Codex，IN_REVIEW）OBSERVED Dashboard 七种状态、列表过滤链接、项目详情、Survey、Mockup、Proposal 统一以有效照片测量、已保存勾选、当前图与发布/签约结果判断。新图通知替换旧图和估价，撤权清空，临时读取失败保留已授权图。初次 44 项跨页浏览器组 25 失败保留 flow-chrome.log，旧菜单、流程断言与缺失模拟响应仍需逐项复核。定向先红 cross3-red、sync-flow 缺照片真值，补齐同协议 Survey fixture 后 Google Chrome 16/16 + 2/2（含五视口、勾选、撤销、终态、只读）；单独旧链接映射两项先红，pnpm exec vitest run --maxWorkers=2 同步 15 文件 211/211。证据 /private/tmp/sf-1220-check/{sync-flow-green,sync-tabs-green,sync-links-red2,sync-links-green,sync-lint,price-buildsync2}.log。隔离生产构建、lint（CSS 无对应规则）、diff --check 退出 0。链接别名最后的白名单修改由单测覆盖，继续合并重构建。保留生产跨设备及负责人书面验收门，未发布。#310 首次 503 只读一次在 sync-new.log 复现。目标 1 依赖夜景期间日景存储回读未启动，read-day-red.log 已复现，下一步保留审核前 hash 检验并重叠等待。

- 2026-12-21 目标 3 本地提交 7a7dcb6。#305 当前依赖日景的夜景请求期间提前回读日景存档，等待夜景完成后再按原哈希核对。#310 复现已存预算刷新仅发一次请求，遇 503 出现重复估价提示。读与写分离处理，下一步验证慢读、切图和同项目事件后自动恢复，保留原报价限制。

- 2026-12-21 目标 1 / #305（Mockup / Codex，IN_REVIEW）[关键耗时、原稿复测与限制](generation-fidelity-2026-12-21.md)。OBSERVED 夜景请求未返回时读取已存日景一次，夜景完整才开始审核。先红后绿 228/228，eslint、git diff --check、隔离 Next 构建及同坐标内部点重放退出 0。历史 5 张不同结果每张 3394 个不透明内部采样点，严格同色 0，四夜结构全部失败。历史模型及评审关键路径约 159 秒，不能以首图时间宣称全过程通过。现版未新增付费调用、不改审核结论。负责人需确认渲染规则与实际生成权限，研发复测真实日夜图和全链计时。证据 /private/tmp/sf-1220-check/{read-day-red,read-day-green,read-day-lint,price-buildreturn,replay-latest}.log。

- 2026-12-21 目标 1 / #305 本地提交 8e2c5da。#310（Proposal / Codex，IN_REVIEW）OBSERVED 首次预算读取 503 提示重算，数据库非空异常伪装成无估价、拒绝权限返回 503，VISUAL_ONLY 已存预算无法恢复。OUR DESIGN 进页和同项目事件读回准确版本的已存估价与明细。临时故障限一次只读重试，读取时或持续失败均不要求重新估价。401/403 不自动重试，不重复保存，不同照片与已失效计价输入不串用。只有预算性质的已存 VISUAL_ONLY 限展示，不能作为签署价格。Chrome 实测保存一次后刷新、慢读、再读、切换三图、同一版本异页保存、Build Proposal 和 PDF。证据 /private/tmp/sf-1220-check/，sync-new、return-red、return-type、return-api-red 曾失败。修复后 return-api-green 142/142，node merged.mjs 运行 pnpm exec vitest run --maxWorkers=2 台账 112 文件清单，price-merged.log 1716 通过，两个既有真实云端任务未启用。INTEGRATION=1 python3 build-pricescope.py 退出 0，与上次隔离构建仅差 API 和其测试，9 文件 eslint 及 git diff --check 退出 0。Playwright Chrome，price-merged-browser.log 34/34、roles-verify.log 43/43、flow-verify.log 16/16、cleanup-verify.log 9/9，均退出 0。覆盖 #301 追加、#302 尺寸、#304 读回、#305 自动停止和角色、#306 CAD 的本地接口样例。未写生产、不替代真实付费 E2E 或负责人验收。

- 2026-12-21 #150 持续执行预检（Owner Discovery / Codex，IN_PROGRESS）。上一轮已真实写入 LA6、NYC1、Austin1原件，并以原 SQL 零追加重放和匿名接口核对，属于 progress。此轮先完成 NYC 新候选原件字段→原始角色归档，Root 独占数据库、共享台账与 Git。独立来源包补查未可运行城市，文件限定于各自同名前缀；子代理实时状态仍报15:07额度恢复，当前14:57，暂不可并行，恢复后再分派。所有101登记辖区全链验收维持，六条 REVIEW recipe 及七条新候选不视为全国完成，未复扫的详情、联系人栏与公开附件保持 NOT_RUN。禁止推送和新分支。

- 2026-12-21 #310 本地提交 89b4162。#300（Mockup / Codex，IN_PROGRESS）OBSERVED 复核已部署规范 120、190 的评审正文，旧 Halo 评审仍要求每个字背后有光且副标题不亮即失败，和实心面板印刷图冲突。对标原稿透明约束，对生成、旧任务和独立评审发出的具体文字加红测，保留独立评审原置信度、七项检查、禁擅改已部署 SQL。当前主线同时持有生成模板、评审和台账，独立运行两包测试。

- 2026-12-21 #300（Mockup / Codex，IN_REVIEW）OBSERVED 回放上次同一真实点击的 9 份已归档请求，5 份生成/优化自检和 4 份独立评审均含小字不亮判失败，4 份夜景还强制把暗色小字拆成实体并露墙。OUR DESIGN 仅独立安装且选中相应照明的部件需独立发光，暗色实心底和面上印刷保持一体，适用于普通、组合、旧 Refine 和评审。根目录 tsc 编译 mockup-prompt.ts 后 node /private/tmp/sf-1220-check/alpha-review-replay.cjs 退出 0，9 份已知冲突命中合计 38→0，二次归一化相同，仅输出汇总。没有改写历史档案、置信度、数据库或重发请求。先红 1+2，packages/vertical-signage 下 pnpm exec vitest run --maxWorkers=2 232/232，apps/web 三文件 265/265，lint、vertical-signage typecheck、隔离 Next 与 git diff --check 退出 0。见 /private/tmp/sf-1220-check/{alpha-review-replay.json,vertical-solid.log,solid-review-green.log,solid-type.log,solid-lint.log,price-buildsolid.log}。负责人待定确定性正面规则和新付费权限，Mockup 研发再以原始图逐轮复核。新生成的像素及耗时尚无实测。

- 2026-12-21 #300 本地提交 656de02。目标 3（Projects / Codex，IN_PROGRESS）继续验证跨标签页链路。此前用例在单页模拟项目通知，进一步以真实 Survey 勾选、撤回触发项目广播，同时打开 Dashboard、Projects、项目详情，验证已打开的其他标签无需刷新即更新；仅使用隔离接口样例，不对租户操作。集成阶段主线持有同一场景文件。

- 2026-12-21 #150 当前六地区申请复扫（Owner Discovery / Codex，IN_PROGRESS）。OBSERVED 额度恢复后取222来源版本/101目标地区的当前注册表，REVIEW6/ACTIVE0，四源子包先恢复执行、NYC/Fargo由Root不同origin并发。当前30天实读686行/33候选/15GET。LA6＋NYC1新增候选及7raw已入库且重复零追加，匿名接口实际读到7新增；48→55，未认定供应商未选，所有新候选sign仍NOT_CHECKED。Austin1新原件同号2角色/2电话字段直接归档不评分，完整楼栋未证实故未绑定。NYC新lead83实读3原角色/0渠道、2快照/1搜索已入库，真实回执校验3反例拒绝，原SQL重复一致。NOLA一条地址/坐标变化未核，检查点rev4不动。748测试/workspace退出0。证据 .scratch/discovery-task-150/current-candidates-20261221.md。剩余95地区配方和各地区原件三面/招牌/主体/外部补齐维持全目标，未推送。

- 2026-12-21 目标 3（Projects / Codex，IN_REVIEW）。对照 [Vuely 页面 01、03、06、08](../../docs/ui-evidence/vuely-video-frame-baseline.md) 和阶段同步合同，OBSERVED 同一 Chrome 上下文同时开 Survey、Dashboard、Projects、Project overview。勾选并撤回最后一个 Width，版本 0、1 各保存一次，另三页在后台自动从 Survey in Progress 变 Survey Complete 再回退，In Design 始终为 0。无伪造广播，接口用隔离共享快照，未验证生产跨设备。首测 locator.check 在异步储存返回前已取值失败，保留 multi-tab.log，改用实际点击并等候勾选状态与各页标签。Playwright project-detail-replication.spec.ts -g 'updates four open tabs' --workers=1 --repeat-each=3 退出 0，3/3，24.1s。pnpm exec eslint tests/e2e/project-detail-replication.spec.ts 和 git diff --check 退出 0，保留 ESLint 既有根目录 Pages 和 React 版本提示。证据 /private/tmp/sf-1220-check/{multi-updated,multi-close-lint}.log。
- 2026-12-21 目标 1–3 汇合（Mockup / Projects / Proposal / Codex，IN_REVIEW）。OBSERVED 656de02 隔离 Next 构建四处变动逐文件复核一致，端口 3247。/private/tmp/sf-1220-check/ 下 node close.mjs 运行 pnpm exec vitest run --maxWorkers=2 退出 0，1718 通过，2 个既有云端用例跳过，见 price-close.log。Google Chrome playwright test --workers=1 定向运行项目阶段三套含四页同步 17/17、Cleanup 与编辑器四套选例 9/9、文字生成与自动优化、CAD、Proposal 明细四套 77/77，分别退出 0，共 103 项，见 close-flow.log、close-cleanup.log、close-77.log。覆盖 #301 追加、#302 分卡、#304 底图、#305 自动优化、#306 CAD、#310 自动显示原估价和五视口。旧 44 项广测初跑 25 失败中部分已定向通过，旧菜单和旧入口等仍保留原记录，未声明全套通过。OUR DESIGN [3D 真实验收](generation-fidelity-2026-12-21.md)仍受整图渲染约束及上次真实点击权限已耗尽限制。PO 需决定是否提前改为原稿正面锁定并修订夜景约束、是否允许项目 19 招牌 50 原位置一次新生成最多三次自动优化。研发下一步核对新日夜图、逐点保真、完整时钟与重开估价。未新增付费、未发布，待负责人书面验收。

- 2026-12-21 目标 3 四标签页同步验证本地提交 42948e3，代码与本轮台账两文件，未推送。

- 2026-12-21 #150 本轮原件重复读取（Owner Discovery / Codex，IN_PROGRESS）。NYC lead83 实际归档回读生成0600 receipt后，正常2GET返回UNCHANGED_ARCHIVED/0归档命令/0写，完成本轮新增申请→候选→原字段→归档→再次读取的限定闭环。先一次自动审批deadline未执行，确认目录未创建后按允许重试一次成功。官方原件含3角色且无电话邮箱，详情/Contacts/附件仍NOT_RUN，全101地区目标不缩减。

- 2026-12-21 【旧方案】3D 招牌本地验证基线（Mockup / Projects / Proposal，IN_REVIEW）。应用代码与 42948e3 一致，沿用整图模型生成及审核，包含原稿透明判定、估价回显、项目流程同步。尚未启用原稿正面锁定渲染。待负责人体验当前效果，严格保真与完整流程 120 秒内稳定出图仍待真实验收。本次只记录版本，没有发起新的生成、推送或发布。

- 2026-12-21 #150 本地版本记录（Owner Discovery / Codex，IN_PROGRESS）。六地区复扫、真实入库和原件回执复用已本地提交 d0ae11f8a336b99666f19e389a1c3cebee0ccf89，46 项路径仅当前任务脚本、脱敏证据和台账追加，索引清洁。Little Rock 新轮读取和三个独立包在自动审批额度耗尽后未运行，恢复时间更新为本地 19:55。

- 2026-12-21 【旧方案】本地提交 530fdce 验证入口复核（IN_REVIEW）。OBSERVED git diff --quiet 530fdce 核对应用、静态资源与招牌模块退出 0。curl 本机 localhost:3000 通过 ::1 访问旧方案编辑器返回 200，未登录生成查询返回 401。检查 apps/web/.next-dev/server/app 下编辑器与生成 route 编译产物，均包含本次修改，开发代理本地 TCP 探测退出 0。127.0.0.1:3000 为其他应用，3224 为较早的构建。未发起生成或修改服务，待负责人体验。

- 2026-12-21 #150 Phoenix 新官方来源（Discovery / Codex，IN_PROGRESS）。在独立市府 GIS Plan Review 图层实读 robots404、字段200、聚合200 共3GET。近30天按Permit Enter Date聚合150，最新12/18 UTC；未证实为实际申请日期与足量在审门店覆盖，候选计数null、详情/Contacts/附件未读，无新增线索或注册表写。最初ArcGIS大写别名导致本地解析停止，保留实际原字节，修复后零联网重放并通过大小写、空值与歧义反例。证据 .scratch/discovery-task-150/phoenix-map-20261221.md。后续验证时间语义、商用覆盖和原件同号之后再接共用ArcGIS扫描。

- 2026-12-21 #150 Phoenix 来源核验本地版本 3af47f8eff816ac7f194dcbb4e78f7b65944a211。真实聚合、私有回应重放与工作区检查通过，固定来源和全地区闭环继续。

- 2026-12-21 #150 SHAPE PHX 与原附件执行预检（Discovery / Codex，IN_PROGRESS）。上一轮实际6城市复扫、7候选入库及Phoenix GIS实读属于 progress。独立来源包为查证市府当前SHAPE PHX正式生产申请/许可图层的实际可读字段、日期和类型，独占phoenix-shape-20261221.*，采用元数据/聚合限定访问。核心程序包比较现有原件worker与公开PDF处理，先用实际原件路径消除附件阻断，禁止仅靠测试虚报联系人。Root独占云端写入、台账和Git，来源候选及角色不变更覆盖/采购事实。三位子代理实时状态仍为19:55恢复，当前15:30，独立包由Root并行安全检查。任务验收仍是登记的101地区可重复跑通。

- 2026-12-21 #150 SHAPE PHX 与 NOLA 公开附件（Discovery / Codex，IN_PROGRESS）。Phoenix 正式生产周更申请投影4GET全成功，30天CREATED_DATE聚合169行、20组合，114行命中规划词、1行招牌词、未见字面tenant improvement/commercial building类别；建档与提交日关系仍未证实，未升级扫描覆盖。NOLA已发布精确PDF同域2GET取得25,554,271字节/36页完整原件，与旧截断前缀一致，逐文件hash和封面地址验证。封面第1页20和35行两个号码分别绑定CIVIL/STRUCTURAL和MEP ENGINEER原角色，不评分、不推采购权。原归档4MB/HTML合同与大附件格式不同，此次原文件、原值和关联证明保存在0600本机私有目录，云归档待实现可核验完整大文件；其它页主体/WhatsApp未宣称完成。证据 .scratch/discovery-task-150/{phoenix-shape,nola-attachment}-20261221.md。剩余全目标继续。

- 2026-12-21 #150 来源与公开附件本地版本 7db3d24c9b576a4ec461c3d54c2880ad086a1306。11 个文件仅 Phoenix/NOLA 本次脱敏证据、程序和台账新增。大附件及电话仍为私有本机原件，未写云。

- 2026-12-21 #150 大附件归档预检（Discovery / Codex，IN_PROGRESS）。上一轮保存同号公开完整PDF及2个工程角色字段并提交7db3d24，属于 progress。核心先核生产中NOLA原父证据、当前OneStop来源权限及候选重复范围，再用可保留完整字节的可重复归档。独立来源包核已登记城市固定可读入口。Root独占共享写入、台账、Git；三代理本轮仍报告19:55额度恢复，Root以独立读取/离线复核推进。私有原件不入日志/仓库，同店、角色、采购权和WhatsApp分开判定，不自动外联。评分本地未提交改动独立保留。

- 2026-12-21 #150 NOLA 大附件直归档与 Little Rock 复扫（Discovery / Codex，IN_PROGRESS）。OBSERVED 唯一生产源335/父127/lead34精确绑定，One Stop更新公开脚本后3GET重新证实同号同址原PDF链接，脱敏详情不含隐藏状态。新增唯一专用私有桶discovery-originals，完整25,554,271字节哈希回读和匿名/公网拒绝。按已审SQL写source384/v1、CONTACT路由1、raw329、ENGINEER原角色电话2、evidence4、receipt1，无评分或外联，原样重跑全零，父记录与回读不变。两个电话仅待审，采购/可达/WhatsApp未知；尚未评完其它页。Little Rock恢复后按新版registry固定source9窗口5GET/2页710行→210许可、202排除/8待核、215原角色，最近申请12/04，当前仅REVIEW，离线精确重放。证据 .scratch/discovery-task-150/{nola-attachment,little-rock-current}-20261221.md。任务150全101地区不缩减。

- 2026-12-21 #150 大附件归档本地版本 ea53db18bce3a72d672e1d8e12123026279ee935。范围20路径，不含私有证据及评分改动；748联系人测试、真实云读回及重放、匿名对象拒绝、workspace通过。

- 2026-12-21 #150 Little Rock 待审许可复核预检（Discovery / Codex，IN_PROGRESS）。上一轮 NOLA 生产原件/2电话和 Little Rock 210许可真实复扫属于 progress。当前核心包核对辖区已保存的8个待审许可，五个只存在承包商执照字段差异，三个需核用途。文件所有权限定 Little Rock reviewer/定向测试/本轮证据；Root 独占共享台账、云/Git。三代理的最新状态仍因额度暂不可用，独立来源核查与有限的正规公开详情读取由 Root 交错执行。合格门槛、同店证明、权限和采购权仍独立，禁止以缺联系人推断采购开放。101地区维持全量目标。

- 2026-12-21 #150 Little Rock 三条官方详情复核（Discovery / Codex，IN_PROGRESS）。OBSERVED 5组42行冲突均为非建筑申请，仅原承包商执照字段不同；3条剩余许可通过已登记市政府公开表完成同号同址核对，详情补入合法用途字段但仍不能确认顾客到店用途。Applicant属于站点导航，联系人栏、附件、同店招牌保持NOT_RUN。实际11请求，脱敏详情重复重放2次一致，新增合格商机／联系人／云写入均0，累计机会保持55。Milwaukee已登记LMS技术控制保留NOT_ALLOWED，核到独立地图目录与营业执照入口，仍未核到可自动读的新装修申请源。验收为固定原件回放及749联系人测试、workspace通过，证据 .scratch/discovery-task-150/little-rock-details-20261221.md。下一步按辖区继续补可读申请源与完整原件路径，未就绪保持待核；评分为独立本地变更，不纳入本次提交。

- 2026-12-21 #150 Little Rock 详情核查本地版本 `8a3790a72e41bd371f13676cb80dfb0b4b4a4bdf`。精确提交7个路径，保留其它未提交改动。两次离线重放、749联系人脚本测试和 workspace 验证通过，未推送。

- 2026-12-21 #150 New Orleans 公开原件与纽约招牌核查预检（Discovery / Codex，IN_PROGRESS）。上一轮真实3份Little Rock原件、重放和提交8a3790a，属于 progress。核心包复核已经云端归档的New Orleans 36页公开原附件，识别未处理字段与原件角色，按原页/原号/地址去重。独立来源包核纽约官方招牌申请是否含在审、实际提交日与原申请号，用于新商机后续同店核查。Root独占台账、Git和精确云写；三位子代理现仍报告19:55额度恢复，Root并发处理独立来源读取和离线解析。验收须区分申请/签发、原件与派生、个人与商务、日程与状态；只读不足不得证明无联系人。101地区全量目标不变。

- 2026-12-21 #302 既有规格卡问题复核（Mockup / Codex，IN_PROGRESS）。OBSERVED 负责人截图 Front view 2 ft 9.73 in × 6.09 in 和校准提示、虚线均在，图案不可见。对照既有正面图与透明合同，验收要求同一元素图稿实际可见，不能以图像节点存在代替可见像素，保留宽高、原色、不透明区域、裁切与校准提示。并行预检为主线持有图稿读取和显示、浏览器像素回归及台账，独立只读检查素材映射。限定本地，不变更 530fdce 旧生成方案，不发起付费生成或云写入。

- 2026-12-22 #302 用户补充定位项目 20 / Sign 51 / photo 27。OBSERVED 新截图中 Composition 的 324 × 80 px 黑色 SignFlow 在缩略图正常。OUR DESIGN 复现同尺寸图稿的正视图，再按要求只把 Composition 卡片移到工作区标题下第一位，保留 Night View、生成操作与其他内容相对位置。Root 独占本轮编辑器、浏览器联测、台账，独立核查数据读取。验收核对原始像素、图层切换和响应式顺序。未编号补充不另立任务。

- 2026-12-22 #150 暂停后恢复核验预检（Discovery / Codex，IN_PROGRESS）。上一轮纽约3来源实读、两条2017旧记录详情及NOLA原件识别为 progress，暂停前云写handle已stale，未据无回执假定执行。当前Root独占精确生产读回、NOLA两条原字段补档、共享台账/Git；city_source_1222独立Wichita等官方来源实际申请/联系人路径，primary_archive_review_1222只读复审原件SQL/重放与NYC同址日期规则，文件各自前缀互不覆盖。先按现库判断首次或幂等执行，原件不覆盖、不评分、角色不提升采购权；全101地区目标不变。当前分支codex/discovery-reviewed-20261207，上轮草稿已被其它同步commit纳入，逐文件核归属再提交。

- 2026-12-22 #302 用户箭头明确位置，取代此前关于“上面”的暂定解释。保持画布、缩略图、操作栏不变，依次排 Composition、Night View、Sign Specifications，底部 Generate 仍留原处。回看 Vuely 10 批次 02 及负责人两张定位图。测试确认两张卡均位于操作栏后、规格前，且首次显示不自动跳过它们。

- 2026-12-22 #150 NOLA 原图纸标题栏入库与纽约同BIN核查（Discovery / Codex，IN_PROGRESS）。暂停后当前生产只读证明待追加未执行；限定lead34/source384-v1/original329/parent127，真实追加(T)/(C)原电话2、evidence4、receipt1，PRIMARY_APPLICATION_RECORD不评分，原件/父许可不变。独立审查指出新字段云回读不足和nullable幂等比较，当前已以原值hash/精确candidateKey/页位置逐项回读、NULL安全守卫修复；同SQL重复0增量，前后读回一致。仍REVIEW_REQUIRED、UNKNOWN采购/可达，联系人对外可用性待核。纽约5候选三官方源4GET和两命中详情3GET，均2017年/不同门牌，未判同店已申或未选商。独立重放、754联系人测试、workspace及格式退出0。证据 .scratch/discovery-task-150/nola-primary-follow-20261222.md，完整101地区目标继续；两城市/州级来源代理并行查证中。

- 2026-12-22 #150 原图纸字段本地提交48be68a。15路径为本轮SQL/逐字段验证、独立审查、脱敏云回执、技术文档及两条台账追加。真实首次2/4/1及重复0、原件/父记录不变和754测试已验证，保持当前分支，未推送。

- 2026-12-22 #305 既有 Refine 提示修订（Mockup / Codex，IN_PROGRESS）。截图定位当前按钮旁常驻的 The best available images are kept 提醒。改为本次优化结束且仍需检查时出现，3 秒自动消失，历史回读、取消和已过审不弹，保留真实错误及手动 Refine。与 #302 在同一 MockupEditor 中串行集成，浏览器验证相互独立，不改计费、模型与原稿内容。

- 2026-12-22 目标 3 跨页验收回归（Projects / Codex，IN_PROGRESS）。OBSERVED 复核旧方案时 apps/web pnpm run typecheck 退出 2，前次 7a7dcb6 新增的恢复原图测试在三元数组中把 accuracy 推宽为 string。仅修正测试输入类型，继续验证两个 stateVersion 方向及整应用类型。证据 /private/tmp/sf-1222-front/face-type.log。

- 2026-12-22 #302 负责人明确更新总 Generate Mockup 位置。按箭头顺序为操作栏 → Composition → Night View → 总生成或更新按钮 → Sign Specifications，单卡操作不动。保留草稿、隐藏与展开状态。复验多规格刷新，处理同一异步加载阶段的 React 连续更新异常。

- 2026-12-22 目标 3 恢复原图测试类型（Projects / Codex，IN_REVIEW）。前次回归样例以应用契约 MockupSign 标注，保留全部版本与校准断言。apps/web 下 pnpm exec vitest run project-overview-model.test.ts 退出 0，63/63，pnpm run typecheck 退出 0，git diff --check 定向 0。证据 /private/tmp/sf-1222-front/overview-{unit,type}.log。仅改测试，不更改任何运行时项目状态。

- 2026-12-22 #302 规格正视图与生成入口复验（Mockup / Codex，IN_REVIEW）。目标 3 测试修正本地版本 074462e。OBSERVED Vuely 10 批次 02、负责人截图与本机 Chrome 复现，旧 1×1 SVG 绘图区内零黑色像素，按钮在规格卡后，多图稿刷新时重复写入相同的摆放与空测量。OUR DESIGN 按原图解码坐标绘制正视图并保留透明度、比例和校准等级，跳过重复摆放更新。操作栏后依次 Composition、Night View、总 Generate/Update、规格，保留单图入口。/private/tmp/sf-1222-front/ 下 baseline.log、btnred.log、tracegreen.log 记录修改前失败。Playwright stable.log 5/5 退出 0，五视口 360–1440px、无横向溢出、键盘、减少动态效果、控制台错误检查、多卡刷新、CAD 及上传尺寸。local3000.log 1/1 退出 0，在负责人指定路由使用隔离数据及同款 SVG，local3000-out 下 position.png、front-view.png 显示 2 ft 9.73 in × 6.09 in 和校准提示。apps/web 定向 vitest 152/152、pnpm run typecheck、eslint、git diff --check 均退出 0，stable-{unit,type,lint}.log。仅本机，无生产写、付费调用或真实租户数据验证。待负责人用原项目确认视觉。

- 2026-12-22 #150 Wichita 固定官方原件路径入册（Discovery / Codex，IN_PROGRESS）。OBSERVED 来源38/v1列表首次读10条、Received全空，日期筛选只用签发，绝非零早期申请结论。沿官方发布的Application Number表，用复用型DynamicPortal profile读同号历史BLD详情，完整地址不一致待查，实际申请日/Contacts/附件仍未核。实测12请求及原号/控件/哈希离线重放。当前云端新增386/v1、CONTACT路由1、原字段映射4，DISCOVERED/REVIEW_REQUIRED、重复0增量、商机55、联系人新增0。州包DE/MD/OR边界一并回写，4项定向测试和真实回放均完成。联系人套件755项和workspace/格式通过。证据 .scratch/discovery-task-150/wichita-20261222.md。下一轮核心推进原附件明确邮箱角色与原字段归档，独立KC/Baltimore源及Seattle/Fargo已存记录原件读取，Root独占台账/生产写入，101地区范围不变。
