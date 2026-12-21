# 第 45 项：2D Logo 双击尺寸编辑与可见内容边界

- 状态：`IN_REVIEW`
- Owner：Mockup UI
- 记录日期：2026-11-03
- 来源：Product Owner 2026-11-03 反馈及截图 `codex-clipboard-0965727d-1910-4f85-badc-1c2f40d6b6da.png`、`codex-clipboard-5305b6fa-a134-4982-9097-6303fc093f78.png`

## 需求

双击当前照片上的 2D Logo 后，截图中的蓝色尺寸胶囊（显示长、宽和面积）进入可编辑态，Logo 周围同时出现蓝色选中框。选中框应紧贴 Logo 的可见像素范围，而不是整个透明画布或错误的图片比例。尺寸编辑、拖动与缩放继续绑定当前 Logo。

## 验收标准

1. 真实 Mockup 页面双击 2D Logo 会选中它并显示蓝色选中框、缩放手柄和蓝色尺寸胶囊编辑态。
2. 选中框尺寸跟随图片实际加载的宽高比，并按透明像素边界收紧；不使用与图像文件不一致的存档宽高比。
3. 蓝色尺寸胶囊的数字由 Survey Core measurement 推出；没有 Core measurement 时不伪造物理尺寸。
4. 可见边界与拖动、缩放、删除叉、尺寸估算使用同一组实际图像几何；修改后刷新仍保留照片级位置与宽度。
5. 定向 Playwright/E2E 与当前登录页面验证通过；不调用 Cleanup、Gemini 或 Generate。

## 当前诊断

- `OBSERVED — Product Owner clarification (2026-11-04)`：所有照片都有 Core measurement。缺少 Core 不能作为胶囊不显示的解释；诊断需检查运行时字段映射、当前照片与 measurement 的绑定，以及 artwork/selection/render 条件。
- `OBSERVED — Project 11 live read-only check (2026-11-04)`：Sign 1 的 Core photo 和 Composition Logo 均存在，照片级选择在本地存储中为已选；最初画布没有 2D artwork 节点或尺寸 marker。修正后同一页面显示 2D artwork；双击显示蓝色胶囊、八个缩放手柄及尺寸输入，值为 `4.7 × 1.0 IN`。没有编辑数值，也未触发写请求。
- `INFERRED`：父组件的画布预览依赖 Composition 子组件在 effect 中回传当前选择；该回调尚未登记时，父组件的照片级预览列表为空，即使当前照片已分配并默认选中 Logo。这个渲染时序会漏掉 2D Logo，与 Core measurement 无关。
- `OUR DESIGN`：父组件尚无该照片选择回调时，以当前照片分配的 artwork 作为首屏预览；该照片的选择状态回传后，照片级选择成为权威状态，显式空选择仍会隐藏 Logo。不同照片的回调按 Sign 与 photoVersion 分开存放，迟到回调不能覆盖另一张照片。
- `OBSERVED`：登录页面 Sign 1 选中的 Logo 图片已能加载，浏览器读到的自然尺寸为 `195×41`。
- `OBSERVED`：修复前同一 Logo 的外层移动/缩放框使用图片记录的 `1000×400`，实际图片加载为 `195×41`，双击后外框高于 Logo 可见内容。
- `OBSERVED`：当前登录页面 Sign 1 双击 Logo 后，蓝色尺寸胶囊显示宽、高输入及面积，并出现蓝色选框与八个缩放手柄；实时 DOM 显示加载比例 `195 / 41`，截图中边框贴合可见 Logo。没有调用 Cleanup、Gemini、Generate 或写 API。
- `INFERRED`：不同素材可能在图像画布内带透明留白；外层存档尺寸不能用于显示比例或实际可见范围。
- `OUR DESIGN`：加载图像后，以自然宽高驱动显示与缩放比例，再从当前用户有权读取的原图计算透明像素 alpha bounds 收紧选框。物理尺寸仍只由 Core measurement 决定。

## 验证

- `PASS`：`vitest run apps/web/src/lib/projects/artwork-alpha-bounds.test.ts 'apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx'`，23/23。
- `PASS`：目标 ESLint 命令及 `git diff --check`，退出码 0。
- `PASS`：已登录 Chrome 当前页面双击 Sign 1 的 2D Logo；AX 树出现 `Edit sign dimensions inline` 和 `Sign width/height`，截图确认胶囊显示 `4.7 × 1.0 IN · 0.03 sq ft`，选框贴合 Logo。
- `OBSERVED`：Task 45 Playwright 夹具首次运行发现边界仍是整图。浏览器 console probe 确认原实现的 `createImageBitmap(SVG Blob)` 在当前 Chrome 抛 `InvalidStateError`；进一步检查后，替代解码代码调用了被 `next/image` 同名导入遮蔽的 `Image`，导致 `new Image()` 异常被 catch 吞掉并返回整图边界。现已使用原生 `window.Image` 解码 Blob，再读 Canvas alpha bounds。
- `PASS`：`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses loaded artwork bounds' --workers=1 --reporter=line`，1/1 通过。夹具带 200×40 SVG、透明留白和错误存档宽高；断言当前加载宽高比、20%/25%/60%/50% 可见边界及首次双击尺寸编辑。所有 API 写由夹具阻断。
- `PASS`：修复后目标 Vitest 23/23 与目标 ESLint 通过；Web typecheck 当前只剩共享工作树既有 `src/lib/projects/mockup-generation-provider.test.ts:124` 两项类型错误，`cleanup-controls.tsx` 不再报错。
- `PASS`：2026-11-04 将隔离 Playwright fixture 扩为两张照片各自有有效 Core measurement；Photo A、切换 Photo B 后分别双击 2D artwork，均显示蓝色尺寸胶囊编辑态。命令 `E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses loaded artwork bounds' --workers=1 --reporter=line`，1/1 通过；fixture 阻断 API 写入，不调用 Cleanup、Gemini 或 Generate。
- `PASS`：修复后的隔离 E2E 覆盖 Photo A→Photo B→Photo A，并在各张照片上双击选中 artwork、断言尺寸胶囊编辑态；两张照片各有有效 Core measurement。命令 `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL='http://127.0.0.1:3000' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 45 uses loaded artwork bounds' --workers=1 --reporter=line`，1/1 通过。fixture 阻断 API 写入，不调用 Cleanup、Gemini 或 Generate。
- `PASS`：定向 Vitest 4 个文件 47/47；`pnpm --dir apps/web typecheck`、目标 ESLint、`git diff --check` 退出码 0。
- `PASS`：真实登录 Chrome 在 Project 11 Sign 1 只读验证，画布出现 `2D artwork on cleaned photo`；双击后 AX 树出现尺寸胶囊、宽/高输入和 8 个缩放手柄。随后恢复到 Sign 5。没有调用 Cleanup、Gemini、Generate、上传或保存。

## 下一步

Product Owner 报告图片上的蓝色尺寸胶囊/紧贴 alpha 边界仍需目视验收。2026-11-05 已修正 alpha 元数据读取请求并在 Sign 1 实际资产验证尺寸胶囊及自然比例；但该资产自身 alpha 可见范围接近全幅，不能证明报告截图中的更紧红框边界已复现或解决。任务保持 `IN_REVIEW`。下一步由 Product Owner 对原问题报告图片进行目视核对；如该素材仍显示无胶囊或过宽边界，再采集该素材的无敏感加载尺寸、alpha 下载响应状态与返回 bounds，定位其具体路径。整个任务没有调用 Cleanup、Gemini、Generate、上传或保存。

## 2026-11-04 并行复核补充

- `OBSERVED`：蓝色胶囊由 `selected && dimension && !generatedSignPlacement` 控制；alpha bounds 在图片加载后通过原始下载图解码并更新选框。`window.Image` 已修复此前 SVG `createImageBitmap`/全局 `Image` 遮蔽导致的整图回退。
- `PASS`：修正旧断言以接受编辑器实际显示的 `variant=display` URL，并单独断言 alpha reader 请求原始 `download=1` 图；alpha bounds 的透明区域收紧断言保留。Task 45 相关 3 个 Vitest 文件 / 29 项通过。
- `INFERRED`：alpha reader 在下载、Canvas 或解码失败时仍静默回退为整图边界；现有代码中没有证据表明 Project 11 的当前加载会触发该回退。若真实页面仍出现过宽边界，下一步需记录该照片的显示 URL 与 alpha 下载响应状态，再定位具体失败点，不应无证据更改测量规则。
- `OBSERVED — Product Owner report`：本地 fixture/此前 Sign 1 检查通过后，实际使用仍反馈双击没有蓝色胶囊、框线没有贴合 Logo；用户明确所有照片均有 Core measurement。Core 缺失不是当前待查原因。
- `INFERRED`：当前 fixture 的图片/照片级保存状态与用户这次看到的实际页面不一致，或真实 alpha 请求命中了静默 full-bounds fallback。尚未拿到该次运行的 DOM/网络证据，不能断言具体根因。
- `OBSERVED — 历史阻塞已解除`：2026-11-04 曾因 Chrome bridge 返回的 browser surface `capabilities` 为空，无法读取已打开的登录态 tab；这不是当前阻塞状态。2026-11-05 已通过 Chrome executable 与 3000 本地服务完成真实登录态页面验收，不能继续将“Chrome bridge 无法读取页面”描述为当前阻塞。

## 2026-11-05 最新实证

- `OBSERVED`：真实 Project 11 Sign 1 artwork 的 HEAD 在默认 Brotli 响应下没有 `Content-Length` / `Accept-Ranges`；同一资源请求使用 `Accept-Encoding: identity` 后元数据齐全，Range 请求返回 HTTP 206。`project-asset-read.ts` 已让 HEAD 与 Range 请求都发送 `Accept-Encoding: identity`。
- `OBSERVED`：直读 Sign 1 artwork 原图（`download=1`）返回 HTTP 200、10678 bytes，内容 SHA-256 与已登记资产 hash 匹配；此检查只读取图片，没有写入或调用模型。
- `OBSERVED`：真实登录态 3000 页面双击 Sign 1 artwork 后显示尺寸胶囊；图片自然尺寸为 `195×41`，可见选择框约为 `469×100`，宽高比例与自然尺寸一致。截图：`.scratch/mockup-editor/evaluation/task45-live-sign1-after-fix.png`。
- `OBSERVED`：当前 Sign 1 live asset 的 alpha 可见范围接近整幅图片，因此本次 live 证据只证明胶囊与自然宽高比例的显示路径可用；没有复现 Product Owner 报告截图所示的更紧红框 alpha 边界问题。不同素材的透明留白行为尚未由这次资产验证。
- `PASS`：`project-asset-read` + `cleanup-controls` 定向 Vitest 40/40；Task 43 + Task 45 Playwright fixture 2/2（Chrome executable、3000 本地服务）。`typecheck`、目标 ESLint、Prettier 与 `git diff --check` 均退出码 0。
- `OUR DESIGN`：任务保持 `IN_REVIEW`，待 Product Owner 对同一问题报告图片进行目视验收；在那之前不把当前 Sign 1 live 结果扩展为“所有素材的 alpha 紧边界均已验证”。

## 2026-11-05 alpha bounds 失败路径复核

- `OBSERVED`：读取透明像素边界的 403、图片解码失败或 Canvas 像素读取失败会返回 `null`；此时不显示依赖几何的选框、尺寸胶囊、缩放手柄或删除叉，图片本身、拖动和 Composition 操作仍可用。读取恢复后按测得的 alpha bounds 显示控件。
- `OUR DESIGN`：忽略 alpha ≤16 的边缘残留，避免几乎不可见的像素把 Logo 选框扩到无意义的全幅；低透明内容在真实用户素材上仍需确认阈值表现。
- `PASS`：Task 45/35 定向 Vitest 3 文件 / 34 项通过；目标 ESLint、Web typecheck、Prettier 与 `git diff --check` 通过。
- `IN REVIEW`：真实 Sign1 页面已验证胶囊和自然宽高比，但该素材可见 alpha 接近全幅；用户报告的实际 Logo/紧红框素材仍未复现。Task 35 move 后选择/缩放回归测试已补齐；独立 fixture E2E 由并行代理执行 1/1，通过拖动后选中并呈现缩放柄。主代理复跑时浏览器启动 SIGABRT，真实同图验收仍待完成。

## 2026-11-05 PNG/SVG alpha fixture 补充

- `OBSERVED`：对真实编码透明 PNG 与由多个分离图形构成的透明 SVG，解码后统一按 RGBA alpha 扫描；紧边界取可见像素并归一化，未发现算法缺陷。
- `PASS`：`artwork-alpha-bounds.test.ts` 8/8（含透明留白与多个分离图形）；完整本轮 Task43/45 四文件 25/25，Web typecheck、目标 ESLint、Prettier 与 `git diff --check` 通过。
- `NOT VERIFIED`：用户报告的 DeepSeek 原始透明 PNG/SVG 仍不在仓库中。合成 PNG/SVG 和近乎全幅的 Sign1 不等价于该素材；任务仍为 `IN_REVIEW`。

## 2026-11-05 同图素材复核

- `OBSERVED`：继续搜索 `.scratch/mockup-editor/`、仓库文本/资产路径、`private/`、任务附件临时目录及 Downloads 中与 DeepSeek/Logo 相关的 PNG/SVG，没有找到原始透明 artwork。能找到的 `codex-clipboard-9aef4b5a-8f38-4e92-9c38-0d86a291dde8.png` 与 `codex-clipboard-0965727d-1910-4f85-badc-1c2f40d6b6da.png` 都是 772×310 的店面截图，不能作为源 Alpha 输入。
- `INFERRED`：截图中的红框可证明用户期望 Logo 可见内容落在较紧的区域，但扁平截图无法区分是源图 alpha、加载比例，还是页面运行状态导致外框偏大；不能据此安全修改阈值或忽略小的 alpha 连通区域，因为这可能裁掉 Logo 内分离的图形部分。
- `PASS`：再次运行 `pnpm exec vitest run apps/web/src/lib/projects/artwork-alpha-bounds.test.ts 'apps/web/app/projects/[projectId]/mockups/new/mockup-artwork-overlay-removal.test.tsx' 'apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx'`，3 文件 / 36 项通过。
- `IN REVIEW`：保留现有 alpha >16 紧边界逻辑；仍需原始透明 DeepSeek PNG/SVG 才能对用户报告的具体 bounds 做像素级验收。本轮没有浏览器操作、上传、生成或云端写入。
