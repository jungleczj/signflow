# Export CAD 修复证据

范围：用户 #306。状态仅在唯一编号台账维护。

OBSERVED / 当前 diff：
- 按钮原来排除了全部待生成2D元素，即便已有参考尺及真实像素尺寸；单元素导出又错误读取外层尺寸。
- 离屏画布Artwork默认lazy，第三卡未解码时无法计算真实alpha尺寸；编辑图改为eager，并保留像素测量，不猜尺寸。
- CAD现使用各卡自己的有效尺寸和Artwork；无参考尺的draft/缺尺寸卡片不虚构导出。生成DXF时每段轮廓只写一次。

验证：
- `apps/web`: `pnpm exec vitest run 'app/projects/[projectId]/mockups/new/proposal-cad-export.test.ts' 'app/projects/[projectId]/mockups/new/proposal-details.test.tsx'`，退出0，24项（302合入前快照）。
- `apps/web`: `pnpm exec tsc --noEmit`、四个CAD相关文件eslint，退出0（302合入前快照）。
- 追加eager后：`pnpm exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' 'app/projects/[projectId]/mockups/new/proposal-cad-export.test.ts'`，退出0，29项。
- 根目录：`E2E_BASE_URL=http://127.0.0.1:3047 pnpm exec playwright test tests/e2e/mockup-artwork-interactions-task35.spec.ts --grep '2D logo updates specifications|saved mockup keeps its size' --workers=1`，退出0，2项10.7秒。隔离fixture只用于UI，无生产Auth修改、付费请求或业务写入。
- 浏览器验证三份尺寸的DXF真实FRONT实体横边端点差（12、7.44、8.2667英寸），五视口截图、零溢出、键盘、刷新与删除；没有用文件名或按钮可点击冒充导出成功。

产物：`/private/tmp/signflow-latency.C9oYhp/task306-child-green2.log` 与 `task306-browser13/`、`task306-final-unit13.log`。真实部署后仍须和301/302/305集成验证，不能把fixture测试称为付费主链路通过。
