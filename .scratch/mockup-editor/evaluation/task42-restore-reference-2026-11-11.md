# Task 42 替换后恢复入口：本轮验证证据

日期：2026-11-11。范围：普通 Upload、Crop 保存成功后保留照片级旧 job 的恢复引用；取消/失败不登记，其他照片不受影响。此文件是证据材料；任务状态只写入唯一台账。

## 基线与变更

`OBSERVED`：原恢复夹具提前写入 localStorage，未覆盖真实替换产生恢复入口。普通上传及 Crop POST 成功后未写该引用；乐观 workspace 保留旧 currentJobId，晚到读取又可能清除刚登记的归档。

`OUR DESIGN`：确认上传成功后立即登记原 job，失效当前照片缓存，仅清除该照片与 expected job 匹配的 current 摘要。原 Artwork/job/Storage 不删除；通过既有配对 restore 契约恢复。GET 读回失败不会抹去已经提交的恢复引用。

本轮最小可逆增量：[patch](./task42-restore-reference-2026-11-11.patch)。`git apply --check --reverse` 退出0，证明可在本轮当前工作树反向校验。补丁依赖进入本轮前已有的未提交照片上传/恢复实现，不能直接当作 HEAD 上可独立运行的完整实现。

## 当前工作树验证

- 红：上传成功未保留恢复引用的新增回归4项失败；浏览器进一步复现切图后恢复入口消失。
- 绿：`pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/mockup-artwork-restore.test.ts' 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-save.test.ts' src/lib/projects/mockup-generation-lifecycle-client.test.ts src/lib/projects/mockup-generation-lifecycle-http.test.ts --reporter=dot --silent`：退出0，5文件52项，17:05，3.11s。
- `PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/task42-artwork-restore-reference.spec.ts --workers=1 --reporter=line`：代理在当前源文件运行退出0，2/2，14.7s。普通上传与裁切均从无归档引用开始，验证取消、替换、A→B→A、刷新及原Artwork+3D配对恢复；全部业务API为夹具拦截，无云端写。
- `node --test scripts/db/mockup-artwork-replacement-contract.test.mjs scripts/db/mockup-generation-active-artwork-guard-contract.test.mjs scripts/db/mockup-generation-lifecycle-contract.test.mjs scripts/db/mockup-generation-without-cleanup-contract.test.mjs`：主代理复跑退出0，20/20；静态合同不能替代云端事务测试。
- `pnpm --dir apps/web typecheck`：主代理退出0。限定本轮9个代码/测试文件的 ESLint、Prettier：退出0；保留既有 Next pages 配置提示。目标 `git diff --check` 退出0。

## 完成边界与审查

`OBSERVED`：原资产、job与照片绑定的公共契约仍保留；只有正常应用上传后的当前照片预览状态改变。主代理核对了成功/失败边界、照片切换时捕获的ID与缓存失效、server restore 的 expected current/Artwork 与权限保护。独立复核代理因额度限制中止，未把派发当作审查完成。

未证明：真实云端已有3D替换和配对恢复。恢复入口发现仍依赖浏览器本地存储；清理存储或换浏览器不能保证出现按钮，未新增服务器历史入口。Owner：Codex/Tech Lead；下一验证：指定可恢复的真实照片通过普通上传/裁切替换后，验证配对恢复和其他照片不变。禁止用已有Sign5结果作测试。

源文件与已有未提交内容交织，未混合暂存。归档最小补丁与本轮证据，不把证据提交表述为生产源码已完整提交。
