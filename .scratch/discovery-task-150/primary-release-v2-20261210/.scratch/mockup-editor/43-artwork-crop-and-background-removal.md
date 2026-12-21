# 43 — Artwork 裁切与移除背景

状态：`IN_REVIEW`  
Owner：`Codex / Mockup frontend`  
需求来源：Product Owner 于 2026-11-02 提供的 Edit Artwork 截图。

## 用户动作与验收输出

- 用户点击当前照片 Composition 中某张 2D Artwork 的 Crop 图标，打开 Edit Artwork 对话框。
- 用户可以拖动/调整裁切框；`Apply Crop` 将裁切结果保存为该照片当前 Artwork，其他照片的 Artwork 与已保存结果不改变。
- `Remove Background` 将裁切范围内、与图像边缘背景色连通的像素设为透明并保存更新后的 Artwork。
- `Reset Crop` 恢复当前编辑中的完整原图范围；`Cancel`、右上角关闭按钮、Escape 放弃未应用的编辑并回到原图。
- 弹窗具备焦点管理和键盘操作；桌面与窄屏均可见全部操作，不造成页面横向溢出。
- 操作是本地确定性图像处理与既有 Artwork 上传持久化；不触发 Gemini/Mockup 生成，也不改变未选照片。

## 标签与实现边界

- `OBSERVED`：当前 Crop 图标尚无点击处理；当前 Artwork 已有照片级 id、asset URL、尺寸与上传覆盖/追加管线。
- `OUR DESIGN`：裁切范围使用归一化坐标；Canvas 导出为不改变原图宽高比的 PNG。背景移除用边缘连通的颜色容差填充，避免抹掉与边缘不连通的白色内部区域。
- `OUR DESIGN`：应用操作前保留原始资产；裁切/去背景经当前照片已有 `replace` 上传合同保存为新不可变资产，且必须与任务 42 的已有 3D 确认/停用事务一致。若该上传链路尚不能安全处理活动 3D，Crop 应在保存前复用同一确认阶段，不得静默保留过期 3D。
- 未经用户要求不加入智能对象检测、付费模型、批量替换或 Artwork Library 行为。

## 验收测试

1. 组件测试：Crop 打开/关闭、Escape、Reset、裁切范围拖动/缩放、Apply Crop 输出正确像素区域、边缘连通背景透明、内部区域保留、透明 Artwork 不被意外破坏；若去背景输出完全透明，则必须停止保存并保留旧 Artwork。
2. 持久化测试：Apply Crop 与 Remove Background 只对当前 `photoVersionId` 执行一次 replace 上传；失败时不更新画布当前 Artwork/选择；取消不发上传请求。
3. 端到端：五视口检查弹窗完整可见；键盘焦点、Escape、无横向溢出和控制台错误；用本地图片 fixture，阻断真实写入、Supabase 和 Gemini。
4. 当前照片已有生成 3D 时，执行保存沿用任务 42 的预览/确认/照片级 3D 停用合同；不得覆盖其他照片或保留引用了旧 Artwork 的活动 3D。

## 当前实现与验证（2026-11-03）

- `OBSERVED`：[`artwork-crop-dialog.tsx`](../../apps/web/app/projects/[projectId]/mockups/new/artwork-crop-dialog.tsx) 已接入 Crop 图标；确认按钮使用与 Apply Crop、Remove Background、Reset Crop 相同的圆角按钮、图标、间距和键盘焦点样式。等待 3D 替换确认时编辑动作锁定，但关闭、Cancel、Escape 仍可放弃本次编辑。
- `OBSERVED`：裁切读取 `originalProjectAssetUrl`，不是低清 display 变体；归一化裁切范围先计算像素边界，超过 8 MP 在分配 canvas / 像素缓冲前失败，允许从更大的原图裁出低于上限的区域。拖拽、八个手柄和方向键调整范围；Reset 恢复完整范围；Canvas 只复制已选区域；背景移除仅擦除边缘连通的近似同色像素。
- `OBSERVED`：替换确认读取按当前 `signId + photoVersionId` 限定的 current generation；`SUCCEEDED + dayUrl` 即识别为该照片已有 3D，包含 `cleanupVersionId = null` 的未擦除直接生成场景。运行中任务阻止上传；确认保存传入 generation ID 并走照片级 `REPLACE_ASSIGNMENT`，取消不上传。真实 generation 读接口以照片当前指针为准；本地回归覆盖无 Cleanup 结果。
- `OBSERVED`：裁切/去背景后的 PNG 仅以当前照片 active Artwork assignment 为目标上传；`replaceArtworkVersionId` 只在 `REPLACE_ASSIGNMENT` payload 中发送。幂等键由项目、Sign、照片、待替换 Artwork、期望 generation、文件类型和文件字节哈希构成；同一内容/目标重试复用同一键，文件或期望 generation 改变会换键。
- `OBSERVED`：POST 成功即先清理该照片旧 3D 指针、仅替换当前照片的本地 Artwork 预览并保留 placement，然后读取 workspace。GET 失败不回报“未保存”，保留 Blob 本地预览并提供 `Retry refresh`；该重试只做 GET，确认 workspace 含目标照片新 assignment 后才切换为服务器资源。确认型 HTTP 失败（包括 generation conflict / job running）显示明确错误，不提供盲目 `Retry save`。照片/Mockup 并发冲突返回 409 后先重读当前 workspace：Artwork 仍有效时允许按最新 3D 状态重新确认；Artwork 已被替换时提示从最新 Artwork 重新打开 Crop；若刷新失败则锁住修改动作并提示刷新页面。网络不确定、AbortError 或 2xx 上传响应无法解析时，允许复用同一文件和幂等键安全重试。旧 Artwork 不在提交成功前被本地替换。
- `pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/artwork-crop-dialog.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-save.test.ts' 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' 'app/projects/[projectId]/mockups/new/mockup-artwork-overlay-removal.test.tsx' 'src/lib/projects/artwork-image-processing.test.ts' 'src/lib/projects/mockup-client.test.ts' 'src/lib/projects/supabase-mockup-port.test.ts' 'src/lib/projects/project-assets.test.ts' --reporter=dot` → exit 0，8 files / 59 tests passed。
- `node --test scripts/db/mockup-artwork-replacement-contract.test.mjs scripts/db/mockup-generation-without-cleanup-contract.test.mjs` → exit 0，11 tests passed；`pnpm db:validate` → exit 0。
- `pnpm --filter @signflow/web typecheck`、目标 ESLint、目标 Prettier check 与 `git diff --check` → exit 0。
- `E2E_BASE_URL=http://127.0.0.1:3018 PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts` → 当前实现未完成浏览器验收：Chromium `browserType.launch` 在测试启动前以 `SIGABRT` / `kill EPERM` 失败，未运行断言。此前记录的 E2E 通过属于上一轮代码，不能作为本轮验收证据。
- 截至 2026-11-01 的记录：未调用真实 Supabase、写入云端 Storage 或 Gemini；当时云端实际保存和浏览器 UI 验收仍未完成。当前状态与负责人最新部署反馈见下方 2026-11-03 记录。

## 2026-11-03 后续缺陷修复

- `INFERRED`：项目 Artwork 原图 URL 会由同源 API 重定向到 Supabase Storage 签名 URL，而裁切/去背景随后调用 canvas `getImageData()`。若 Storage 未允许当前应用 origin，浏览器会污染 canvas 并在处理阶段抛错；此前代码没有经同源二进制路径读取 Artwork。现在图片编辑改走同源授权 `?download=1`，服务端先核验项目与资产归属、校验字节哈希与大小，再返回原图；SVG Artwork 通过同一通道读取，并加上 `nosniff` 与 CSP 限制。
- `OBSERVED`：新增 `projectAssetDownloadUrl()` 与读取 URL、SVG、非图片拒绝测试；定向 vitest 当前通过 3 files / 33 tests。`pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts -g 'Task 43 crops artwork|Task 43 removes edge-connected background'` 在启动浏览器时被 macOS `bootstrap_check_in ... Permission denied` 拦截，E2E 断言没有运行，不能据此声称真实按钮链路已验收。
- `OBSERVED`：本地 Next 服务已启动于 `http://127.0.0.1:3000`；对 `/` 和 `/projects/11/mockups/new?signId=39` 的只读 HTTP 请求均返回 200。
- `OBSERVED`：真实登录态 Project 11 / Sign 5 上 Crop 按钮打开 Edit Artwork 弹窗；Cancel 关闭后回到同一张照片，未执行保存。
- `OWNER REPORTED`：负责人于 2026-11-03 表示相关 SQL 已全部部署；本地代理未查询或写入云端，照片级真实写回、替换当前 3D 和 A→B→A 仍需运行时验收。

## 2026-11-03 后续验证

- `OBSERVED`：组件将 Crop 源图切换为经过项目资产归属与内容哈希校验的同源 `?download=1` 原图；资产读取接口支持 PNG/JPEG/WebP/SVG，SVG 响应增加 `nosniff` 和受限 CSP。裁切和去背景不再依赖跨域 Storage 重定向的可读 canvas。
- `INFERRED`：之前的处理失败风险来自把跳转到签名 Storage URL 的图片绘入 Canvas 后再读像素；若 Storage CORS 未包含本地应用 origin，会得到污染 Canvas。当前同源下载路径消除了该跨源边界；尚未获得用户报告失败时的浏览器异常栈，因此根因证据仍标为实现推断。
- `OBSERVED`：alpha 边界单测、同源下载 URL、SVG 安全响应和非图片拒绝测试通过；本轮定向 Vitest 为 7 files / 51 tests 通过，目标 ESLint、Prettier 与 `git diff --check` 退出码 0。Web TypeScript 检查仍被既有 `mockup-generation-provider.test.ts:124` 类型错误阻断，与本次改动无关。
- `OBSERVED`：提升本机浏览器进程权限后，`E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 35 frames the visible|Task 43 crops artwork|Task 43 removes edge-connected background' --reporter=line --workers=1` 退出码 0，3 tests passed。包含：编辑框五视口无溢出且四个按钮可见；裁切/取消与 Escape 不发上传；边缘背景去除只向选中照片发一次 PNG 替换请求；带透明留白的 200×80 SVG 将 20%/25%/60%/50% 的可见区域作为选框；首次双击打开原位宽高输入框。测试拦截网络写操作，不调用 Supabase 或 Gemini。
- `OBSERVED`：当前 Chrome 登录态只读打开 Project 11 / Sign 5 的 Crop 弹窗后截图确认完整显示；按 Cancel 关闭，没有上传或保存。该照片当前显示已生成 3D，故不能用它验证透明 2D logo 的双击编辑交互。
- `IN_REVIEW`：fixture 覆盖了界面动作和上传请求形状，但未完成真实照片的持久化写回、数据库回读、跨照片 A→B→A 和已有 3D 替换后的恢复验证。不得把模拟上传视作云端数据验收。

## 后续验收

- 由 Product Owner 对照提供的弹窗参考图验收 Crop 视觉与操作。
- 在不调用 Gemini 的情况下，安排可恢复的真实照片数据验证，确认照片级 Artwork 写回、重新加载、切换照片 A→B→A，并确认已有 3D 的替换/回退行为；不得将当前 Sign 5 已保存效果直接覆盖作测试。

## 2026-11-03 Task 43 非云端按钮链路复核

- `OBSERVED`：`Crop artwork` 打开同一张 Artwork 的 Edit Artwork 弹窗。拖动选区、八个 resize handles 和方向键只修改归一化裁切范围；`Reset Crop` 将该范围恢复为整张原图并清理本地错误，不提交文件。
- `OBSERVED`：`Apply Crop` 在选区不是整图且原图已加载时可用；按选区读取同源原图像素、生成 PNG，检查当前照片是否有生成任务/已保存 3D，再进入对应的阻止或替换确认流程，最终只调用当前 `photoVersionId` 的 Artwork 替换上传。
- `OBSERVED`：`Remove Background` 对当前裁切范围生成 PNG，仅把与边缘连通的近似背景像素设为透明；若找不到可移除像素，显示局部错误并停止上传。该操作同样经过当前照片 generation 检查和替换确认。
- `OBSERVED`：`Cancel`、右上关闭、Escape 在非处理中关闭弹窗；未调用 `onApply`，组件卸载后丢弃未保存的裁切状态，并将焦点恢复到打开弹窗的 Crop 按钮。处理中禁用这些关闭入口以避免中断正在提交的本地操作。
- `OBSERVED`：现有 Task 43 Playwright fixture 覆盖选区拖动/键盘调整、Reset、Cancel/关闭/Escape 不上传、Apply Crop 单次 PNG 当前照片替换、照片切换 A→B→A、已有 3D 的 Keep/Replace 确认，以及 Remove Background PNG 上传；网络请求由 fixture 拦截，不会写入 Supabase 或调用 Gemini。
- `OBSERVED`：本轮定向验证 `pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/artwork-crop-dialog.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-save.test.ts' 'src/lib/projects/artwork-image-processing.test.ts' 'src/lib/projects/project-asset-url.test.ts' --reporter=dot` → exit 0，4 files / 21 tests passed；目标 ESLint → exit 0；目标 Prettier check → exit 0。
- `OBSERVED`：本轮没有运行 Playwright 断言。测试前 `127.0.0.1:3000` 不可连接；Next dev 服务启动受当前进程端口权限 `EPERM` 阻止。随后负责人要求不要启动服务以避免与 Task 45 验收争用状态；等待负责人确认可复用的本地服务后再运行既有 fixture-only Task 43 E2E。
- `INFERRED`：按当前源文件与合同，未发现 Task 43 owned 文件中 Crop/Apply Crop、Remove Background、Reset Crop、Cancel/关闭功能缺实现的具体缺陷，因此本轮未改源代码。真实 Artwork 上传/数据库回读、活动 3D 持久替换与人工照片验收仍不是上述模拟上传测试的证明。

## 2026-11-04 刷新持久性夹具补强

- `OBSERVED`：扩展 Task 43 Playwright fixture：裁切上传后先切换照片 B 再切回 A，随后整页刷新，再次验证 A 显示新 Artwork、B 仍显示原 Artwork；刷新和切换没有重复上传。
- `PASS`：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 crops artwork' --workers=1 --reporter=line` → exit 0，1/1；夹具拦截所有 API 写入，不触发 Gemini。
- `PASS`：相关 Vitest 3 files / 26 tests、Web typecheck、目标 ESLint 与 `git diff --check` 通过。
- `NOT VERIFIED`：fixture 的上传与 workspace 回读在测试进程内模拟；真实 Storage/RPC 持久化、真实刷新/A→B→A 仍需指定可恢复照片的实际数据验收，不能由 fixture 代替。

## 2026-11-04 Task 43/45 fixture rerun

- `PASS`：同一 Chrome 命令筛选 Task 43/45 共 4 个 fixture E2E 全部通过（Task 43 三例，Task 45 一例）。API 写入被测试路由拦截；结果只证明页面交互与请求形状，不证明真实 Storage/RPC 持久化。
- `NOT VERIFIED`：真实照片的 Storage/RPC 持久写回仍未验收；fixture 未修改 Project 11 数据，也未调用 Gemini。

## 2026-11-04 并行复核与端到端验收

- `OBSERVED`：复核了当前 Crop → Apply Crop、Remove Background、Reset、Cancel/关闭/Escape 和已有 3D 的确认流程；发现弹窗的本地确定性处理与照片级上传调用都已接入，没有确认到需要修改的弹窗源代码缺陷。
- `PASS`：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 crops artwork|Task 43 asks before replacing|Task 43 removes edge-connected background' --workers=1 --reporter=line`，3/3 通过。覆盖裁切后当前照片 PNG 替换及取消不上传、已有 3D 的 Keep/Replace 提示、边缘背景去除 PNG 保存。API 由 fixture 拦截。
- `PASS`：定向 Vitest 4 files / 21 tests，目标 ESLint 通过。`pnpm --filter @signflow/web typecheck` 仍被 `mockup-generation-provider.test.ts:124` 的既有测试类型错误阻断。
- `OBSERVED`：该 E2E 只证明本地前端交互、像素处理和请求形状，不证明真实 Storage 写入、云端回读、刷新/A→B→A 持久性；这些仍按照片级真实数据验收门保留。没有调用 Gemini。

## 2026-11-04 代码路径复核

- `OBSERVED`：并行复核了裁切、边缘连通背景去除、Reset、关闭/取消、generation 安全检查及照片级保存/回读；未找到可证实的核心组件缺陷，因此没有改动这些文件。
- `PASS`：Task 43 定向 Vitest 6 个文件 / 56 项通过；本轮 Task 43/44/35 聚焦 Playwright 6/6 通过，Web typecheck 通过。所有浏览器 API 写入均由 fixture 拦截。
- `NOT VERIFIED`：真实 Storage/RPC 持久写入、整页刷新及真实照片 A→B→A 仍未验收。该外部数据门不由 fixture 测试替代；本轮没有访问云端、上传真实 Artwork 或调用 Gemini。

## 2026-11-05 Remove Background 上传像素断言

- `OBSERVED`：只更新了 Playwright fixture 测试，捕获 Remove Background 请求中的 multipart 文件并解码实际上传 PNG；断言输出为 200×80 RGBA，边缘背景像素 `(0, 0)` 的 alpha 为 `0`，Logo 圆形中心 `(40, 40)` 与文字笔画 `(100, 40)` 的 alpha 均大于 `0`。
- `OBSERVED`：同一测试断言只发出一次 `POST /api/projects/project-assets`，上传模式为 `replace-assignment`，目标为当前 `photoAId` 与 Artwork `13`，文件为 PNG，且当前照片没有活动 generation。断言不依赖上传响应或 mock artwork 元数据替代文件像素。
- `PASS`：`pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 removes edge-connected background' --list` → exit 0，Playwright 成功加载并列出该测试；`pnpm --filter @signflow/web exec vitest run 'src/lib/projects/artwork-image-processing.test.ts' --reporter=dot` → exit 0，1 file / 4 tests passed；目标 ESLint、目标 Prettier check 与 `git diff --check` → exit 0。
- `PASS`：随后复用已运行的 3000 服务执行 `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 removes edge-connected background|Task 45 uses loaded artwork bounds' --workers=1 --reporter=line` → 2/2 passed。Task 43 用例实际读取 multipart 中上传的 PNG 并断言边缘背景 alpha 为 0、Logo 前景 alpha 大于 0，同时验证只发一次请求且绑定当前 photo；另一个用例验证 Task 45 已加载 artwork bounds。较早一次尝试在 Chromium 启动阶段被权限拦截，之后在已有服务和 Chrome 路径下重跑成功。
- `NOT VERIFIED`：上述 E2E 通过本地 fixture 拦截上传和 workspace API，只证明浏览器中的像素处理、请求次数/照片范围及 fixture 回读；不证明真实 Storage/RPC 写入、云端回读或真实照片的 A→B→A 持久性。
- `IN_REVIEW`：Task 43 仍待真实 Storage/RPC 写入与回读验收。本条不把 fixture 上传标记为云端持久化或 Task 43 完成。

## 2026-11-05 聚焦回归复核

- `PASS`：裁切弹窗、Artwork 保存和像素处理定向 Vitest 4 files / 21 tests passed。
- `NOT RUN`：本轮针对 Crop 与 Remove Background 的 Playwright 2 项均在 Chrome 子进程启动阶段以 `SIGABRT` 退出，未执行任何测试断言；此前已有 Task 43/45 fixture 2/2 通过记录仍保留，但这次无法复核。
- `NOT VERIFIED`：真实 Storage/RPC 写入与云端回读仍未验证。当前仓库规则要求负责人执行云端数据库写操作；本轮没有发起上传、Cleanup、Generate 或模型请求。

## 2026-11-05 端到端覆盖缺口复核

- `OBSERVED`：已有 fixture 覆盖裁切后照片级替换、A→B→A/刷新、Apply/Cancel/Escape、已有 3D Keep/Replace、去背景 PNG alpha 像素、键盘和窄屏。
- `OBSERVED`：只读审查识别两项尚未由 E2E 证明的路径：Apply Crop 实际上传 PNG 的选区像素范围；replace-assignment 保存失败/冲突后旧 artwork 保留、错误提示和安全重试。
- `OBSERVED`：新增两项只用 fixture 的 E2E：Apply Crop 解码实际 multipart PNG 并核对选区尺寸和源像素；保存失败注入两次中断并验证旧 Artwork 保留、错误/重试入口、取消安全及成功重试后才替换。
- `PASS`：Playwright `--list` 可发现整文件 10 项用例；目标 Prettier 和 ESLint 通过。
- `NOT RUN`：Chrome 子进程启动时报 `SIGABRT`/`kill EPERM`，新增两项没有进入浏览器断言。此前通过的 fixture 结果保留为历史证据，不能替代这两项新覆盖的实测。
- `NOT VERIFIED`：真实 Storage/RPC 持久化和真实照片验收继续开放。
- `NOT VERIFIED`：真实 Storage/RPC 持久化和真实照片验收继续开放。

## 2026-11-05 全透明结果保护

- `INFERRED`：若裁切范围本身是整块不透明纯色，边缘连通算法会将所有像素判为背景。组件此前只拦截“没有移除任何像素”，可能把全透明 PNG 上传并覆盖旧 Artwork。
- `OBSERVED`：新增保存前检查去背景输出是否至少保留一个可见像素；当移除结果为空或所有像素透明时复用现有“未找到可移除边缘背景”错误并终止上传。Crop 操作、弹窗外观和错误文案未改变。
- `PASS`：新增单测覆盖无移除像素、全透明输出被拒绝，以及有可见内容且移除了背景时允许继续；Task 43/Artwork 像素处理定向 Vitest 17 tests passed。
- `NOT VERIFIED`：此边界的浏览器端 fixture E2E 与真实 Storage/RPC 写回未验证；本轮 Chromium 启动在 macOS Mach port 权限检查失败，尚未执行浏览器断言。

## 2026-11-05 隔离 Playwright 重跑与裁切偏移像素覆盖

- `OBSERVED`：审查发现 Apply Crop 的 multipart PNG 断言此前虽检查了输出尺寸与 Logo 像素，但选区只从右侧收窄，未覆盖非零裁切 `left/top` 的源像素映射。
- `OBSERVED`：扩展 Task 43 fixture 用例，收窄右/下边缘后平移选区；确认计算出的裁切起点 `left` 和 `top` 均大于 0，并从上传 PNG 取样验证这些位置映射回原始 Logo 圆形区域。未改生产实现。
- `PASS`：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 crops artwork|Task 43 keeps the old artwork|Task 43 removes edge-connected background' --workers=1 --reporter=line` → exit 0，3/3。覆盖真实上传 Blob 的裁切像素映射、Reset/Cancel/Escape、上传中断后的旧 Artwork 保留与安全重试、去背景 PNG alpha；所有网络写入由本地 fixture 拦截。
- `PASS`：定向 Vitest 4 files / 23 tests；Task43 保存测试新增小数边界的 floor/ceil 像素覆盖，以及上传失败不触发本地 `onCommitted`/保留旧 Artwork 的回滚检查。目标 ESLint 和 Prettier 检查通过。
- `NOT VERIFIED`：Playwright 仅使用 fixture 回应；真实 Storage/RPC 持久化、云端回读及真实照片的刷新/A→B→A 仍未验收。没有上传真实 Artwork、执行云端写或调用 Gemini。

## 2026-11-05 再次闭环复核

- `OBSERVED`：按本轮任务 40 已批准的 elevated Playwright 方式复用 `127.0.0.1:3000`，Task 43 的 Crop、保存失败安全重试、已有 3D 替换确认、Remove Background 四项 fixture E2E 全部执行完成。
- `PASS`：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 43 crops artwork|Task 43 keeps the old artwork|Task 43 asks before replacing|Task 43 removes edge-connected background' --workers=1 --reporter=line` → exit 0，4/4 passed；所有 API 写入均由 fixture 拦截，不访问真实 Storage/RPC、不调用 Gemini。
- `PASS`：裁切弹窗、保存合同和像素算法 Vitest 3 files / 18 tests；资产读取、URL 与上传适配器 Vitest 3 files / 41 tests；Web typecheck、目标 ESLint/Prettier、`git diff --check` 均 exit 0。
- `OBSERVED`：只读审查未发现 Task 43 范围内需要修复的主代码缺陷；本次没有改生产源码。
- `NOT VERIFIED`：fixture 证明 UI 操作、上传 PNG 像素与请求照片范围，以及模拟失败/刷新行为；不证明真实 Storage/RPC 持久写入、真实数据库回读和真实照片 A→B→A。Task 43 继续保持 `IN_REVIEW`，下一步需在明确可恢复且无既有 3D 风险的照片上验证一次真实 Artwork 保存、刷新读回和照片切换；不要覆盖 Sign 5 当前已保存的 3D 结果作测试。
