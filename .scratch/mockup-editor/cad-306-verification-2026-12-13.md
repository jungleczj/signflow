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

## 2026-12-14 逐卡组合裁切与实际轮廓尺寸补查

- OBSERVED：多文字卡共享组合Artwork URL时，DXF原实现未传各自artworkCrop，两个卡都重复描整幅组合；真实Chromium红测期望20/60条ARTWORK而实际均80，日志 /private/tmp/signflow-cad-crop-red.log。
- 最小实现：每卡下载时传入其冻结crop，以原图像素边界裁切后提取alpha；无效crop返回空轮廓，不退回整图泄露相邻文字。去掉图表94%内边距，按两个已确认参考轴的真实宽高映射CAD轮廓，单像素高度仍覆盖完整高度。FRONT和ARTWORK使用同一物理尺寸，不通过改虚框掩盖实体缩小。
- OBSERVED：3条真实PNG/Canvas及DXF下载Playwright通过，2.4秒；覆盖两卡不同crop、独立轴80×12尺寸、真实DXF每卡20/60条轮廓、上下边界、1px高度与无效crop。日志 /private/tmp/signflow-cad-crop-final43.log 与输出目录同名前缀；原26项CAD/规格组件测试通过，236项集成规则/组件测试（含上述文件）通过，integration43.log；类型与定向lint退出0。
- 这些是本地浏览器和代码验证，没有生产付费出图、真实云端规格归档或上线证据。
