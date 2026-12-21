# Task 43 真实裁切保存与照片切换复核

日期：2026-11-11。Owner：Codex / Mockup frontend。任务状态仅维护在唯一台账；本文件为当前diff验收证据。

## 本轮授权与实际结果

`OBSERVED`：Product Owner明确接受已展示的裁切弹窗，并要求继续真实保存验证。job42 NIGHT仍被拒绝，不保存。正常授权workspace确认Sign3/photo17无当前3D，避免覆盖已有Sign5成果。photo17原先没有显式photo Artwork assignment，但有旧版Sign级Artwork1；“无Artwork”仅对显式照片绑定成立，不等于不存在legacy素材。

通过正常应用API上传负责人提供的DeepSeek SVG，活动照片绑定为Artwork9，hash `005a19bd55c146310fee25c76730798df0e6062ea75330af60f1e6bc92f95980`。未直接执行SQL/DML、Auth写入或付费生成。首次浏览器响应观察超时、后续脚本transport收到400均未作为产品缺陷或成功结论；结构化请求200后只读明确查到已保存Artwork9。没有重复生成。

`OBSERVED`：实际Crop按钮执行`replace-assignment`，返回201；随后workspace200读到Artwork11、PNG184×41、hash `0951bf50ce470d1315df81c3505868cbae52a8fe7033e9da91dbda05c2e4840f`；再次打开Crop匹配此已保存hash。照片原图、其他照片显式绑定和current job摘要与本次保存前一致。证据：[真实保存JSON](./task43-live-persistence-2026-11-11-final.json)。全程API额外写拦截0、pageErrors0、临时登录副本deleted=true；没有记录Cookie/签名URL。

`OBSERVED`：同一SVG通过授权`?download=1`返回200、image/svg+xml、10,678 bytes、hash完全一致，浏览器原始字节可解码为195×41。[资产核对](./task43-asset9-download-2026-11-11.json)。先前脚本在加载完成前调用decode的EncodingError是假阴性；改为等待真实complete/naturalWidth后成功，不据此改产品图片代码。

## 实际切图缺陷与最小修复

`OBSERVED`：A→B→A过程中Composition从1个累积到3个，旧Artwork卡片残留。源代码的Composition和Night View相邻组件共用相同photo key。新增夹具断言先失败，photo2下Composition实际2个、期望1个（退出1）；[失败记录](./task43-photo-switch-red-2026-11-11.txt)。

`OUR DESIGN`：仅为两个不同组件类型添加`composition:`和`night-view:`key前缀，保持photo切换卸载语义。没有新布局、样式、文案或额外操作。新增每次切图后Composition只有1个的断言。

`OBSERVED`：修复后`PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/task42-artwork-restore-reference.spec.ts --workers=1 --reporter=line`退出0，2/2、5.3s，普通上传与Crop替换→切图→刷新→配对恢复均通过，所有业务API为夹具拦截。[通过记录](./task43-photo-switch-green-2026-11-11.txt)、[可逆最小补丁](./task43-photo-switch-unique-keys-2026-11-11.patch)。补丁依赖本轮前已有未提交编辑器实现，不是HEAD上的独立完整功能。

`OBSERVED`：2026-11-11 20:27本轮继续后执行`pnpm --dir apps/web typecheck`退出0；`pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/mockup-artwork-restore.test.ts' 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' 'app/projects/[projectId]/mockups/new/artwork-save.test.ts' 'app/projects/[projectId]/mockups/new/artwork-crop-dialog.test.tsx' --reporter=dot --silent`退出0、4文件50/50。限定editor/E2E的Prettier、ESLint与目标diff检查另行记录于台账。

## 三方核对与尚未闭环项

- `OBSERVED` Vuely视频基线第05/08/16项支持Artwork编辑、同Project上下文和编辑回返；未观察到Vuely内部key或持久化算法。
- `OUR DESIGN` 仓库任务43要求当前照片裁切保存、刷新/A→B→A及不改其他照片，任务42要求旧3D替换确认与配对恢复；本轮沿既有应用写合同，未放宽授权/幂等。
- `OBSERVED` 当前diff已证明真实裁切存储和即时读回、单组件key红绿；修正后的真实A→B→A/刷新尚未运行，不能用fixture替代。

自动审批在启动独立浏览器真实后检时因额度用尽而拒绝执行；错误明确是review failure、不是不安全判定。没有绕过审批。此后无真实读写。最近已观察状态仍为photo17 Artwork11裁切PNG；原SVG9及历史裁切资产保留，其他四张照片current job为22/12/14/5。更早的“originalRestored=true”文件只证明第一次裁切后曾恢复，不能代表之后再次裁切后的当前状态。

必须续办：审批恢复后只读执行修正后的A→B→A/刷新/原图hash验证，再通过正常应用上传恢复同一原SVG，使用与裁切hash绑定的新幂等键；恢复后重新读取全部照片摘要，确认其他照片不变。若恢复未完成必须保留当前状态说明，不删除云端资产或伪造成功。Remove Background真实保存、已有3D真实配对恢复仍未验收。#43保持IN_PROGRESS。
