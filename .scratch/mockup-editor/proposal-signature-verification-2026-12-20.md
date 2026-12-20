# Proposal 卖方提交签名

2026-12-20 · Proposal / Codex · IN_REVIEW

## 范围与证据

- OBSERVED · [Vuely 视频基线第 18 组](../../docs/ui-evidence/vuely-video-frame-baseline.md) 与[功能差距核对](../../docs/research/2026-09-19-vuely-functional-flow-gap-audit.md)覆盖 Proposal 内容选择、预览与 PDF，未展示内部双签实现。
- OUR DESIGN · 按[已保存预算合同](proposal-price-size-310-verification-2026-12-15.md)、[临时读取失败处理](proposal-transient-310-verification-2026-12-19.md)、[报价和双签](../../docs/templates/quote-and-proposal-spec.md)及 [PDF 页面](../../docs/templates/proposal-pdf-page-spec.md)验收。含价提案只用当前已保存金额，卖方签名进入冻结原件，客户签名栏保持空白。预览价才提示回 Mockup 点 Calculate。不增加按钮，不自动重提，不修改已发版本。
- OBSERVED · 在核对生产 ref、组织和有效成员后，`node scope.mjs` 和 `node price.mjs` 只读查询退出 0。项目 19 当前一组可用图片与已保存范围一致，按应用逻辑重算，价表版本、输入摘要、各项金额匹配且总额为正。检查时近 24 小时无新签署记录。未读取签名内容，未代签，未写生产数据。
- OBSERVED · `7361397` 加入加载和预算校验，弹窗把英文句子当错误码查表。服务端打印失败码同样未映射。普通导出用浏览器打印，签署还需服务器生成原件。修复前的生产构建跟踪到 Playwright 代码，未带浏览器，清空浏览器搜索路径后无法启动。
- INFERRED · 线上响应用到 Vercel。运行时若没有另装浏览器，原实现会在创建签署记录前打印失败。未取得当时的请求状态或函数日志，无法断定这笔请求的失败阶段。测试注入的 503 仅用于复现旧提示。
- OUR DESIGN · [ADR-0017](../../docs/adr/0017-proposal-print-chromium.md) 记录浏览器依赖、成本和边界。打印副本移除弹窗和遮罩，限制脚本、导航和资源，样式或页面图片缺失时停止。提交前检查 PDF 文件头。区分加载、报价、登录、打印、上传大小与提交失败。签署成功后本地缓存写入失败不再报签署失败。

## 实测

下列本机产物相对于 `/private/tmp/signflow-seller.Ysr5kO/`。在隔离副本上构建，测试输入为合成数据。先以 `6e57045` 加本次文件验证，未混入工作区其他编辑。

| 核对 | 命令与退出状态 | 证据 |
| --- | --- | --- |
| 原始失败 | `python3 run.py build-baseline` 退出 0，`python3 trace.py` 退出 1。定向 Vitest 和 `python3 run.py red3 'saves a budget from\|seller signature'` 均退出 1 | `build-baseline.log`、`vitest-red.log`、`red3.log`。已存价模拟打印 503、规格加载中、仅预览价均显示相同兜底错误 |
| 构建 | `python3 run.py build-final` 及 `python3 trace.py` 退出 0 | `build-final.log`、`deps/apps/web/.next/server/app/api/proposal-pdf/print/route.js.nft.json`。仅该接口追踪到 Chromium、字体、SwiftShader、AL2023 四个压缩包，额外 glob 会重复纳入，已移除 |
| 规则 | `pnpm --dir apps/web exec vitest run src/lib/proposal-pdf src/lib/signatures proposal-budget-persistence proposal-editor-model proposal-map` 和 `node --test scripts/db/signature-ceremonies-contract.test.mjs` 退出 0 | `vitest-final.log` 79 项，`contract-final.log` 13 项。后者为静态数据库合同检查 |
| 页面 | `python3 run.py green-final 'seller signature\|saves a budget from\|Proposal preview \|saved review images retain\|keeps all 40 archived'` 退出 0 | `green-final.log` 12 项，`green-final/*/signature-*.png`、`print-error.png`。1440、1280、768、390、360 宽，加载与预览价校验无写入、无横向溢出、无控制台错误，验证键盘、焦点和减少动画。另测打印失败零提交，手动重试一次提交，缓存拒写后弹窗正常关闭 |
| 原件与表单 | `python3 proof.py proof4 'saves a budget from'` 退出 0 | `proof4.log`、`proof4/*/signed.pdf`。从浏览器捕获的模拟提案替换三张等字节大小的合成图片，本机真实打印引擎生成 9 页 PDF。卖方表单由真实创建处理函数解析，验证签名墨迹后返回 201，身份、数据库和存储使用测试替身，各调用创建和原件归档一次。首次检查发现灰色遮罩，修复后逐页复核 |
| Linux | `python3 prepare-full.py`、`node transpile.cjs`、只读禁网 `docker run --platform linux/amd64 --user node` 运行 `node:22-bookworm-slim` 内的 `full.cjs`，均退出 0 | `linux3.log`、`linux3.pdf`。按构建跟踪清单提取依赖，用编译后的打印函数、静态样式和同一份合成 HTML，首次和再次打印均 1,972,379 字节。初次容器以无特权 root 解压字体遇到 chown 失败，改用普通 node 用户验证。未对外请求地图 |
| 版面和静态检查 | `pdfinfo`、`pdftotext -layout`、页码和金额断言、`pdftoppm`、`pnpm --dir apps/web exec tsc --noEmit --incremental false`、改动文件 `pnpm exec eslint --max-warnings=0`、限定路径 `git diff --check` 均退出 0 | `linux-page-1.png` 至 `linux-page-9.png`。9 页 Letter，报价、卖方笔迹、空白客户栏正确，无弹窗遮罩。`typecheck-final.log`、`eslint-final.log`。隔离安装补链了已安装的 ESLint 插件，根目录 ESLint 仍提示未找到 Pages 目录 |

在并行的 Mockup 修改合入 `6af36c2` 后，更新隔离副本再次执行 `python3 run.py build-integrated`、`python3 trace.py` 和 `python3 run.py integrated 'saves a budget from|seller signature'`，均退出 0。`build-integrated.log` 与 `integrated.log` 记录构建通过、两项签名回归通过。只有打印路由跟踪到四个浏览器资源包。

## 待核对

负责人已要求将本次修复提交到远程。以远程默认分支的 `6e57045` 为基础，仅包含本次签名修改，保留并行的本地 Mockup 变更。Proposal / Codex 核对远程提交及 Vercel 构建状态。Product Owner 负责授权签署并验收客户预览。线上解除条件为实际登录会话打印返回 200、授权提交返回 201 且链接只对应一份新原件。保留现有双签、租户、幂等及版本约束。

## 2026-12-20 线上打印 503 复核

- OBSERVED · 生产健康检查和 Proposal 静态脚本确认首轮提交 `d7e6eb7` 已生效。负责人回报 11:18:11 的 `POST /api/proposal-pdf/print` 返回 503。打印发生在提交卖方签名前。无凭据空请求返回 401，三份公开样式可读。首轮把服务器异常合并为同一个 503，无法还原本次具体原因。安装依赖和发布成功不足以证明线上能打印。
- OBSERVED · 在前述隔离目录，`node check-style.cjs` 以不可用的静态资源服务运行已编译的原打印代码，进程退出 0，但 `pdfinfo missing.pdf` 显示九页内容被错误拆成十九页。之前依赖二次访问外部样式的方案存在排版风险。它是否引发此次 503 仍属 INFERRED。
- OUR DESIGN · 保留原签名与报价流程。序列化时按顺序嵌入当前编辑器已应用的 Next 样式，打印端优先用随函数打包的 Inter 字体，避免服务器再经公网取版面资源。同规模合成输入约增加 339 KB。旧页面若样式为空则停止打印。没有新增 UI。现有打印路由仅在已登录且有组织管理权限时接受固定样张检查，其他访问返回 404。自检不读取提案、不接受自定义内容、不归档、不签名。普通提交不返回内部错误详情。失败日志只含固定事件、阶段、跟踪编号和自检标识。
- OBSERVED · `pnpm --dir apps/web exec vitest run app/api/proposal-pdf/print/route.test.ts` 首次退出 1，4 项失败。加上 `src/lib/proposal-pdf src/lib/signatures proposal-budget-persistence proposal-editor-model proposal-map` 后退出 0，84 项通过。产物为 `red-stage.log`、`stages-vitest.log`。以 `d7e6eb7` 为基线的 `python3 run.py build-stages`、`python3 trace.py`、`pnpm --dir apps/web exec tsc --noEmit --incremental false`、定向 ESLint 与 diff 检查退出 0。见 `build-stages.log`、`stages-tsc.log`、`stages-eslint.log`。ESLint 保留根目录 Pages 提示。
- OBSERVED · `python3 run.py stages-proof 'saves a budget from'` 与 `python3 proof.py proof5 'saves a budget from'` 均退出 0。浏览器断言样式已内嵌，模拟打印失败零提交。真实打印引擎生成 9 页 Letter，`pdfinfo`、`pdftotext`、页码与金额断言退出 0。真实表单处理函数使用隔离的身份、存储与数据库替身，返回 201，创建及归档各一次。见 `stages-proof.log`、`proof5.log`、`proof5/*/signed.pdf`。本地 AWS Node 24 镜像验证了首版浏览器冷暖启动，`aws-baseline.log` 退出 0。新版本完整路由的额外容器测试因自动审批服务额度用尽未执行。
- IN_REVIEW · Proposal / Codex 负责核对新版本上线与未登录拒绝。登录态线上打印仍待验证。由已登录的负责人在同一站点检查固定样张，若失败只反馈阶段名。若样张通过而真实打印失败，按 `proposal_pdf.render_failed` 的阶段继续定位，避免重复提交真实签名。
