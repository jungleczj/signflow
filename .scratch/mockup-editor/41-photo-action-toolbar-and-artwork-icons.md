# 41 — 照片缩略图操作栏与 Composition 图标

状态：`IN_REVIEW`
Owner：`Codex task41_action_toolbar`

## 合同

- 在新 Mockup 页面照片缩略图条正下方增加一排操作按钮，顺序和颜色对标负责人提供的图 1：Download、Close Deal、Share、Edit Proposal、Hide Editor、Refine、New Mockup、Delete。
- 操作按钮保持可聚焦且不置灰。本任务只补 UI；不添加未定义的业务动作、不执行删除、外部分享、下载、生成、付费模型或项目阶段变更。
- Composition 每个 Artwork 行中的 Crop 与删除按钮改为图 2 的图标控件：裁切图标为深色线条，删除为柔和红色叉号；保留当前照片级删除绑定和无障碍名称。
- 只修改新 Mockup 页面组件、其专属样式/测试与本合同；不修改旧 Project Mockup Workspace、后台或路由。

## 验收标准

1. 缩略图行后出现八个顺序正确的按钮；所有目标视口保持单行，不出现横向滚动条；按钮按视口收缩，文案完整、不换行、不裁切，Delete 按钮完整可见。窄屏隐藏装饰图标，完整保留标签。
2. 八个按钮均为启用的原生按钮并具有可见键盘焦点；本轮点击不会触发未定义业务副作用。
3. Crop 与 Remove Artwork 使用各自图标，无“Crop”文字替代图标；删除仍只移除当前照片上的 artwork 关联。
4. 新 Mockup 组件定向 Vitest、类型检查和 `git diff --check` 通过。

## 当前验证

- `OBSERVED`：目标页面的缩略图和 Composition 实际都由 `mockup-editor.tsx` 渲染；共享 `project-mockup-composition.tsx` 只服务旧 workspace，所以本任务只改新页面。
- `INFERRED`：新工具栏的业务动作尚无已确认合同；控件因此保持可用外观，但不接未定义的删除、分享、下载、生成、提案编辑或阶段变更。
- 本地定向 Vitest：`pnpm --filter @signflow/web exec vitest run 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx'`，12/12 通过。
- 单行无滚动 CSS 合同：`mockup-bottom-layout.test.ts` 验证 `nowrap + flex-shrink + min-width:0 + responsive typography + no horizontal overflow rule`。
- 复测：两个定向组件测试文件共 15/15 通过。
- Web TypeScript：`pnpm --filter @signflow/web typecheck`，exit 0；定向 `git diff --check`，exit 0。
- `OUR DESIGN`：目标视口按全局 Shell 与 `.workspace` padding 推算的工具栏宽度为 1440→1124px、1280→964px、768→644px、390→366px、360→336px。Canvas 测量八个英文标签合计约 310px（9px 字号）；360px 视口隐藏装饰图标和下拉符号，使用至少 9px 标签、零内外间距和 1px 按钮边框，预计总宽约 326px。平板和桌面保留图标，并随可用宽度逐步放大字号与间距。
- CSS contract 测试确认工具栏不配置横向滚动且允许按钮收缩。
- `2026-11-03 OBSERVED`：`E2E_BASE_URL=http://127.0.0.1:3018 PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep 'Task 41'` → exit 0，五视口通过。测试逐个检查 8 个标签的实际包围盒都在按钮内、按钮均启用、动作栏与页面无水平溢出；截图保存到 `.scratch/mockup-editor/evaluation/task41-toolbar-{width}x{height}.png`。
- `2026-11-03 OUR DESIGN`：在 900px 以下隐藏装饰图标、保留完整标签并按标签自然宽度收缩；374px 以下额外使用 `-0.15px` 字距，消除 360px 宽度下观测到的 1px 溢出。
- 仍待 Product Owner 对照参考图验收颜色、间距与图标视觉；浏览器几何与启用状态已有运行证据。
