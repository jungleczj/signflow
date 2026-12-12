# 3D 生成等待与首图预览 · 2026-12-12

Owner 为 Mockup / Codex。本记录仅为本轮未编号排查、设计与验证证据，不另设任务台账。

- OBSERVED 用户截图与编辑器的等待提示一致。[Vuely 逐帧记录](../../docs/ui-evidence/vuely-video-frame-baseline.md)及[视频矩阵](../../docs/research/vuely-video-evidence-matrix.md)能确认日夜与生成交互，无法推出其时延或后台算法。依据[实施计划](../../docs/superpowers/plans/2026-10-29-realistic-3d-sign-mockup.md)、原台账 2026-11-27 六项审核决定、[额度约定](../../docs/adr/0002-server-managed-ai-routing-and-credits.md)和本轮三次、首图先显示的要求做回归。
- OBSERVED 生产日志 vercel logs --environment production --query mockup.generation 与固定唯一 ref 的 psql 只读事务聚合均退出 0。北京时间 12:00:45 创建，场景 3116 ms，DAY 请求 12906 ms、QA 414 ms、存储 287 ms，NIGHT 请求 13248 ms、QA 204 ms 后报 MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT。12:01:16.616 第一轮标记 QA_FAILED，重新排队且无租约，12:12:09.917 仍无第二轮，空等 653.30 秒。首段日志窗口内 1 个 POST 202，24 个 GET 200。样本仅一笔，未读原图，错误码不能证明窗线实际变形。后台耗时不含点击到提交和浏览器解码。
- INFERRED 12 月 7 日[免费部署决定](../vercel-install-20261207/contract.md)关闭分钟调度，生产回调仅执行一轮，旧预览只接受已审核完整候选。原样重试、缩短轮询或绕过结构 QA 都无法解决无人领取。
- OUR DESIGN 对同一个已授权 job 仅在数据库明确 QUEUED 后继续，最多三轮，六项 PASS 且 ≥0.95 可提前收束，其余取三轮中合格最佳或转人工。先展示通过确定性检查、存储后可按权限读取的首个 DAY 临时预览，不影响正式结果、报价或额度。验证生产模式续跑、时间预算、过期、并发、跨组织拒绝、首图顺序、旧图失败和界面终态。仅改变本功能，原有 2D 与报价改动归其他工作。不开 Cron、不发布、不代用户重新付费。

## 生产时间线与结论

**OBSERVED** 仅统计 2026-12-12 北京时间中午这笔生成。通过 Vercel 生产日志过滤阶段名与时延，再与唯一项目只读事务的任务和尝试表对时。未下载用户原图或输出任何租户、用户或签名链接。三路并行预检在代理资源受限后由主代理接回，云端检查串行。

| 环节 | 观测 |
| --- | --- |
| 接口处理 | 认证 6 ms，校验 2 ms，创建 RPC 810 ms，领取 91 ms |
| 输入准备 | 原图场景分类 3116 ms，读取素材 283 ms，规范化 89 ms，定位参考 78 ms，尝试预留 85 ms，招牌区域准备 47 ms |
| 日景 | 12906 + 414 + 287 ms，图片已存储。按阶段累计，领取至此约 17.4 s |
| 夜景 | 13248 + 204 ms，结构检查拒绝。回调耗时 31097 ms |
| 重排与结束 | 12:01:16.616 重排后没有第二行尝试。12:31:31 回读已为 FAILED，错误 MOCKUP_QUEUE_EXPIRED。创建至结束 1833.35 s，其中 1802.14 s 等待领取，占 98.3% |

**INFERRED** 12 月 7 日的提交 `0060908` 为满足免费部署决定将两项分钟 Cron 从部署配置移除。原生产回调只跑一轮，开发环境另有延迟续跑。首轮达到终态的任务不依赖调度，未通过夜景质检的任务按 [124](../../supabase/schemas/124_mockup_reviewed_attempts.sql) 退回队列，[116](../../supabase/schemas/116_mockup_queued_recovery.sql) 在读取时使排队超过半小时的任务过期。旧 [131](../../supabase/schemas/131_mockup_temporary_candidate_preview.sql) 只投影已复核候选，夜景失败时数据库没有能给首张日景签名的指针。这解释了有时一次成功，有时一直转圈的现象。17.4 秒是旧样本中日景存储时间的近似值，不能当作新版浏览器首屏实测或 SLA。

## 本轮实现与验收范围

**OUR DESIGN** 以[既有六项评审与择优规则](current-task-status-2026-11-01.md#L2009)和本轮用户要求为准。三次按同一 job 最多三组候选计数，每组可包含日景、夜景及审核。六项全过且置信度 ≥ 0.95 可提前选定，否则在第三次后选六项全过的最高分候选，无合格结果转人工。停止原第四组 fallback 的预留与调用，保留历史记录。已确认失败才续跑，提交不明、预算不足、身份或来源失效等情况不强行重发。

- 请求结束后的回调等待每次执行完毕。只有数据库明确返回 QUEUED 才重领同一任务。生产从请求起共用 270 秒期限，剩余不足 180 秒时让出下一轮。编辑器读取到原发起人可恢复、已就绪 5 秒、无在途尝试的状态后，用带幂等键的 POST 唤醒原任务。重复唤醒仍需原子领取。同一持续空闲阶段最多发三次唤醒，观察到 RUNNING 后重置。GET 不触发生成。
- 日景通过本地确定性检查、存储后，用当前租约及组织范围登记一次临时 hash，读取时复查权限与来源。整组复核候选可用时沿用原排序。首图不移动正式指针，不触发扣费。临时登记限时 1.5 秒，明确的签名请求异常不会挡住可恢复状态。旧正式图刷新不注销新任务，单次状态读取限时 15 秒，临时链接失败可以新签名再试一次。没有改动生成文案、页面控件、审核阈值、报价、额度或其他工作中的 2D 与提案功能。
- 场景分类和原始输入下载在核对领取与路径后并行，二者结束并通过校验才调用生成。父图日夜并行读，复核复用已验 hash 的父图原始字节，新生成图片仍读回。相同输入复用裁剪，合成样本中 Sharp 输出调用由 6 降至 3，保留独立字节副本。
- 风险边界仍包括无 Cron 时的跨请求恢复。回调耗尽时间或丢失后，需要原发起人的编辑器保持打开，或在队列过期前回到保留待处理任务的同一标签页。没有无人值守运行保证。已过期任务不自动复活。

## 当前 diff 验证

**OBSERVED** 本机输出目录为 `/private/tmp/signflow-latency.C9oYhp`。本轮样本及测试均未购买生成或修改线上数据。

| 检查 | 退出状态与证据 |
| --- | --- |
| 修复前断言 | Vitest 退出 1，续跑 3 项、唤醒与轮询 8 项、签名异常与重试边界 3 项、并行读取 1 项各自复现。见 red.log、wake-red.log、last-red.log、input-red.log |
| 定向 Vitest | apps/web 下 `vitest run mockup-generation mockup-local-continuation mockup-job-notification mockup-approved-result-reuse mockup-quality-retry mockup-regeneration-budget mockup-night-sign-region mockup-sign-region mockup-pending-read mockup-editor.test.tsx --silent --maxWorkers 3` 退出 0，23 文件 449 项通过，见 tests.log。合成窗线移位通过真实图像 QA 路径触发三轮拒绝，每轮有新租约、先日景预览后夜景拒绝。模型响应、DB 与存储适配器为本地替身 |
| 静态与构建前检查 | `pnpm typecheck`、`pnpm lint` 均退出 0，各 6 个 workspace。Web `tsc --noEmit --incremental false`、定向 ESLint、相关文件 `git diff --check` 退出 0。见 root-type.log、root-lint.log、types.log、lint.log 和 verified.log |
| 数据库合同 | `pnpm db:validate` 退出 0。`node --test scripts/db/mockup-{progressive-preview.test,queued-recovery-contract.test,reviewed-attempts-contract.test,temporary-preview-contract.test}.mjs` 退出 0，16 项通过，见 contracts.log。仅为静态合同和生成一致性验证 |
| 编辑器 | 隔离本地站点、模拟 API，`playwright test tests/e2e/cleanup-image-loading.spec.ts -g 'pending mockup survives\|committing a changed 3D sign\|ordinary generation honors\|generates on the saved\|matches the Day/Night' --workers=1 --timeout=60000 --reporter=list,json` 退出 0，5 项通过，见 browser.log 和 browser-report.json。覆盖旧夜景链接失效、首个 DAY、同任务唤醒、正式日夜切换、调整再生成、DAY 偏好和切图刷新。旧用例补齐已渲染对象 ID 和现有空草稿文案断言 |
| 五视口 | 新增场景使用 Reduced Motion、键盘 Enter 与焦点断言，控制台及未配置 API 请求均为 0，预览层在视口内。截图 [1440](3d-stability-2026-12-12/first-day-1440.png)、[1280](3d-stability-2026-12-12/first-day-1280.png)、[768](3d-stability-2026-12-12/first-day-768.png)、[390](3d-stability-2026-12-12/first-day-390.png)、[360](3d-stability-2026-12-12/first-day-360.png)。[整页前后对照](3d-stability-2026-12-12/overflow.json) 的零溢出检查退出 1，见下方 |

## 未闭合项与上线顺序

- **OBSERVED · 数据库与发布，由 Mockup / 数据库负责人处理。** 受保护的生产只读检查退出 0，已有函数的 9 个修改位置各唯一匹配，远端 137 个版本，无仅远端版本。由于本机 CLI 与仓库部分配置字段不兼容，使用核对过唯一 ref 的最小 CLI 配置及完整迁移目录副本，逐文件比对相同。`supabase db push --linked --dry-run --include-all` 退出 0，列出 13 项，含本次 [20261212042146](../../supabase/migrations/20261212042146_mockup_progressive_preview.sql) 及 12 项其他历史变更。预演不符合只推本次已审查迁移的条件。未执行 DDL、未发布、未重启 Cron。本地无可运行的 PostgreSQL 服务或 Docker，本轮没有实际执行新增 SQL 或云端跨租户集成验证。下一步由对应模块先核清历史差异，重新完整预演，清单只剩本次已审查迁移且历史一致后，按前滚流程先迁移并回读租约、授权、跨组织拒绝、三次边界与幂等，再经授权发布应用。用下一次获准真实生成核对日景可见时刻、第二轮领取间隔、最终候选与扣费。应用不能先于数据库发布。
- **OBSERVED · 旧 SQL 一致性，由数据库负责人处理。** `node --test scripts/db/mockup*.test.mjs` 退出 1，98/99 通过。scripts/db/mockup-generation-without-cleanup-contract.test.mjs 第 84 行发现 schema 89 比 20261102110000 历史迁移多 7 行 faceColor 投影，两文件在本轮无 diff。需独立核对后续前滚变更与合同基线，重跑全组，不改已部署迁移。
- **OBSERVED · 页面验收，由编辑器 UI 负责人处理。** Chromium 360×800 的既有 Group 按钮右缘为 371.8125，生成前和首图显示后均横溢 12 px，其他视口均为 0。整页零溢出门未过。按明示范围未调整布局。另获布局修改授权后复验五视口。重放命令为 `node -e 'const rows = require("./.scratch/mockup-editor/3d-stability-2026-12-12/overflow.json"); process.exitCode = Number(rows.length !== 5 || rows.some(x => x.before || x.preview))'`。

## 远程代码核对

**OBSERVED** 2026-12-12 后续收到推送请求。`git ls-remote --heads` 通过仓库已有的 GitHub SSH 连接退出 0，确认分支 `codex/discovery-reviewed-20261207` 已包含 `3cce4a7dcb6130f280f77f50c082764846d5bbc7`。该提交的 15 个生成链路应用及测试文件与本轮隔离验证副本逐字节一致，新增 migration 与预演副本相同。重新运行上述 16 项合同检查及 `pnpm db:validate` 均退出 0。仅补交本记录、五张使用纯色素材的测试截图和溢出测量值。Git 记录无法证明生产数据库已迁移或首图已在真实任务中可用。
