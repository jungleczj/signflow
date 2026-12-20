# ADR-0017 签署用 Proposal 的服务端打印

2026-12-20 · IN_REVIEW · Proposal / Codex

卖方提交前需要把当前排版、报价和卖方签名冻结成 Letter PDF，客户签名依赖末页的固定位置。开发机的 Playwright 浏览器缓存不会进入线上函数。普通导出和浏览器测试的 `page.pdf()` 无法验证线上打印入口。

仅在 Vercel Linux x64 的打印函数内加载 `@sparticuz/chromium@140.0.0`，匹配既有 Playwright 1.55 的 Chromium 140。参照 [Playwright 的浏览器版本说明](https://playwright.dev/docs/browsers) 和 [Vercel 的 Chromium 部署示例](https://vercel.com/templates/next.js/puppeteer-on-vercel)。包采用 MIT，Chromium 及其组件保留各自许可。锁定版本和完整性，构建带入压缩文件，运行时从包内解压。约增加 66 MiB，冷启动有解压及内存成本，无新服务商和按页费用。其他环境保留原 Playwright 启动方式。

只允许已认证的打印请求。使用独立浏览器上下文，限制文档脚本和外部资源，禁止把 HTML、原图、签名和访问凭据写入日志。后续 Playwright 和浏览器版本需联合更新。外部打印服务需发送私有内容，截图方案会丢失文本和打印布局，均不采用。

验收要求为构建产物含可执行程序、字体和运行库，真实浏览器可打印完整提案，失败时不创建签署记录，含价格时只用已核实的保存金额。保持原有 Mockup Calculate 流程。发布后仍需在真实 Linux 函数核对打印和授权签署。
