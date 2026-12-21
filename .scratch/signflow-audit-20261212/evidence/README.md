# 复核记录

[返回审计报告](../README.md)

2026-12-12，Asia/Shanghai。本次是未编号的审计请求，未创建研发任务或变更业务代码、数据库和发布配置。核心路径由主审统一核验。三条并行复核因资源额度中止，未将其列作独立通过。测试、构建和浏览器结果为主审运行。线上账户登录、真实跨租户拒绝、云库、支付、真实签名、付费 AI、Search Console 及真实业务 E2E 不在本次实测覆盖内。

## 运行结果

Node 25.9.0，pnpm 11.19.0，Next 15.5.29。本机 Node 与 CI 固定的 24 不同。主要本地检查在 11:37 至 11:52 之间运行。未使用生产凭据做测试。当前工作区含用户未提交的变更和未跟踪测试。运行时关闭 Turborepo 缓存复用，未开启云端或真实任务测试开关。

| 命令或验证范围                                                                                            | 退出码 | 结果                                                                                                                           |
| --------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `node scripts/verify-workspace.mjs`                                                                       | 0      | 工作区结构通过                                                                                                                 |
| `pnpm db:validate`                                                                                        | 0      | 迁移静态规则通过，不等同于云端一致性                                                                                           |
| `pnpm lint`、`pnpm typecheck`                                                                             | 0、0   | 均为 6/6，类型另以 Turbo 强制复核                                                                                              |
| `pnpm test`                                                                                               | 1      | 两次均为 378 通过、6 失败。根脚本在调用 Turbo 之前停止                                                                         |
| `node_modules/.bin/turbo run test --filter='./apps/*' --filter='./packages/*' --force --continue`         | 0      | 单独补跑，3324 通过，4 跳过，耗时约 70 秒                                                                                      |
| `python3 -B -m unittest discover -s scripts/contacts -p "test_*.py"`                                      | 0      | 538 通过，复核约 5.3 秒                                                                                                        |
| `pnpm format:check`                                                                                       | 1      | 326 个文件，直接运行相同 Prettier 范围复核计数相同                                                                             |
| `pnpm audit --prod --json --registry=https://registry.npmjs.org --fetch-retries=0`                        | 1      | 初次网络读取失败，重试返回有效的[公告摘要](dependency-summary.json)，14 条                                                     |
| `node_modules/.bin/next build`                                                                            | 0      | 临时副本，约 92 秒。只验证 Web，不等于发布通过                                                                                 |
| 匿名 HTML 与本地 Playwright                                                                               | 0、0   | [9 个响应](seo-summary.json)及[两视口](landing-browser.json)，拦截外部请求和结账，无真实订单。初次浏览器受沙箱限制，获准后重跑 |
| `../node_modules/.bin/vitest run audit-local.test.ts --reporter=verbose`                                  | 1      | 另加的 7 项隔离检查中 6 条预期安全性或完整性断言失败，1 项记录默认配额策略。这 6 条与根测试中的 6 个失败完全不同               |
| `bash -e -c 'false \| tee /dev/null'`、`bash --noprofile --norc -eo pipefail -c 'false \| tee /dev/null'` | 0、1   | 本地模拟单一流水线失败，不连接 Supabase。CLI 2.115.0 本地帮助确认 db push 有 dry-run 和 project-ref                            |
| `curl -sS --compressed --max-time 18` 只读官网、机会页、robots 与 sitemap                                 | 35     | 普通与获准重试均为连接被重置。外部页面读取工具也未取到这四页。没有对外部生产服务开展主动安全测试                               |

[去敏检查输出](results.txt)保留失败测试名称和代码位置。详细失败归属见[主报告](../README.md)，没有据此修改测试。对当前输入可在仓库根目录用 `shasum -a 256 -c .scratch/signflow-audit-20261212/evidence/inputs.sha256` 复核。清单覆盖 1076 个相关文件，包括 Web 页面、源码、公开资源、工作流创建契约、数据库声明、联系人脚本和依赖锁，未包含本地配置、业务数据或密钥。

## 隔离复现

下列命令从仓库根目录运行。使用已有依赖，临时目录仅复制 Web 源码与静态文件，不复制环境文件。合成检查用内存替身记录存储调用，不能代替真实数据库完整性和授权测试。浏览器脚本只对本机匿名页面执行，应用外部请求被拦截，结账 POST 由本机测试替身接收。

```sh
evidence="$PWD/.scratch/signflow-audit-20261212/evidence"
work=$(mktemp -d)
mkdir "$work/web"
cp -R apps/web/app apps/web/src apps/web/public apps/web/next.config.ts apps/web/middleware.ts apps/web/tsconfig.json apps/web/package.json apps/web/next-env.d.ts "$work/web/"
ln -s "$PWD/apps/web/node_modules" "$work/web/node_modules"
ln -s "$PWD/node_modules" "$work/node_modules"
cp "$evidence/anonymous-http.mjs.txt" "$work/http.mjs"
cp "$evidence/landing-browser.mjs.txt" "$work/browser.mjs"
cd "$work/web"
env -i PATH="$PATH" HOME="$HOME" NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-placeholder node_modules/.bin/next build
env -i PATH="$PATH" HOME="$HOME" NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-placeholder node_modules/.bin/next start -H 127.0.0.1 -p 43917 &
server_pid=$!
```

等本地服务就绪后在同一终端运行。只结束上面启动的进程。

```sh
(cd "$work" && node http.mjs && node browser.mjs)
kill "$server_pid"
cp "$evidence/business-checks.ts.txt" audit-local.test.ts
../node_modules/.bin/vitest run audit-local.test.ts --reporter=verbose
```

[检查源码](business-checks.ts.txt)保留反例以便修复前后对照。首次同步测试使用的空白 PDF 小于应用允许的 1000 字节，只走到输入检查，未作为结论。改用合成双页 PDF 后进入真实处理分支。其中的取消政策仅描述当前默认模式，业务决定后需另写验收断言。
