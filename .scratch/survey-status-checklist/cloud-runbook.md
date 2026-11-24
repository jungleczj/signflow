# Survey checklist：负责人手工前滚与验收

状态：`USER REPORTED / UNVERIFIED`。负责人于 2026-10-04 报告迁移执行无报错；代理尚未收到目标 ref、目录布尔核验或真实保存/刷新证据，因此不声明云端对象与行为已验证。唯一云项目是 `cqgahycxekkmjgowwldo`；该项目同时持有真实数据。研发代理不得执行远端 dry-run、push、DDL/DML、Auth 写入或真实保存测试。

## 范围与前置门

- `OBSERVED`：用户点击 `Open` 后先看到 `SURVEY_CHECKLIST_FAILED`，正式路由接线后看到 `SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE`。后者表示 API 未在 schema cache 找到所需 RPC；迁移未部署或缓存滞后均需由只读目录核验区分，不能仅凭错误文案确认。
- `OUR DESIGN`：目标是让既有授权 Project 的三项 `Check facade type`、`Power Source`、`Width` 可保存并在刷新、重新登录后恢复。GET 不写数据库，首次保存创建模板/实例/答案；3/3 不自动完成 Survey 或放宽测量、报价门。
- Task 6 正式路由已接线，本地定向集成门通过；用户已要求生成迁移供负责人手工执行。UI 书面验收及云端行为门仍单独保留为 `IN_REVIEW`；负责人在真实生产项目执行前须审查以下 dry-run、范围和风险，不把本次迁移请求视作全阶段验收。
- 负责人确认当前项目 ref、已有生产授权账号和已有可写 Project。无需创建组织、用户、项目、测试租户或迁移历史条目。

## 交付包与本地审查

事实源依次为 `supabase/schemas/53_survey_checklist_domain.sql`、`54_survey_checklist_commands.sql`、`55_signage_pm_template.sql`。机械生成的前滚文件为 `supabase/migrations/20261003123743_survey_checklist.sql`。本次审查时 SHA-256：

| 文件 | SHA-256 |
| --- | --- |
| `53_survey_checklist_domain.sql` | `b8b4aeff5b6d4874ba2e48a6f6b4390dc23ec2f10b623863f60b63450b81be17` |
| `54_survey_checklist_commands.sql` | `27152ea586ff0f712dceb907a51ec71fdde17f7096d289da7f8c7b045c2f9d90` |
| `55_signage_pm_template.sql` | `cc5aef3ccbf08dc6c619869cb79d0696e3944a8302241070b3b135d59cc4e097` |
| `20261003123743_survey_checklist.sql` | `4eda93a3ff093d95dc97da1fb135fd9e6a3b6036037ef4e67a6282897e6f3b6a` |

负责人执行前重新计算哈希，逐条审查文件、生成来源、`node --test scripts/db/survey-checklist-schema-contract.test.mjs` 与 `node scripts/db/validate-migrations.mjs` 的本轮退出码；任何文件变化都重新审查。确认无 `DROP`、reset、回填、全表改写或未知数据操作。本迁移会增加 `app.projects.vertical_key` 默认值、五张租户表、private registry 和 RPC；registry 的三项插入是部署期产品配置，不是客户数据。`supabase/tests/survey_checklist_manual.contract.sql` 是带真实写入的独立行为合同，不能当作只读目录检查。

## 负责人远端预检与 dry-run

当前本机 `supabase --version` 为 `2.98.2`；其 `supabase db push --help` 确认 `--dry-run`、`--linked`，`supabase link --help` 确认 `--project-ref`。`db push` 与 `migration list` **没有** `--project-ref` 参数。负责人在自己的已认证终端、审查过的仓库副本内运行：

```sh
supabase --version
supabase link --help
supabase db push --help
supabase migration list --help
supabase link --project-ref cqgahycxekkmjgowwldo
supabase migration list --linked
supabase db push --linked --dry-run
```

`link` 可交互索取密码，不把密码、token 或数据库 URL 写入命令、日志或回传。先核对已连接的 ref 确为上述唯一 ref，再核对远端 migration history 与对象现状。dry-run 必须**只列** `20261003123743_survey_checklist.sql`，并且 SQL 与哈希匹配。`db push` 会处理所有待执行的本地迁移；如果列表含其他脏工作区迁移、早期已存在对象的迁移、history 不一致或未知 SQL，立即停止，不执行 push，也不靠复制单个文件、`--include-all`、`migration repair` 或手工写 history 绕过。由 Tech Lead 先制定可审查的 forward-only 对齐方案，再重新 dry-run。根目录旧 `db:plan:remote` 不是本任务的已验证命令。

只有精确计划经负责人审查后，才由负责人手工运行 `supabase db push --linked`。记录本地时间、CLI 版本、退出码、去敏后的 dry-run 与 push 输出及迁移 SHA；不要回传密码、连接串、JWT、用户标识或业务行。失败时停止真实 UI 写入验收，不 rollback，不修改已经部署的 migration，不手改生产 schema；先只读定位，再在 `supabase/schemas/` 修正目标状态、机械生成一个**更晚的新** forward migration，审查、dry-run 后由负责人再次执行。

## 只读目录核验

负责人打开该 ref 的 SQL Editor，先运行 `catalog-readonly.sql` 的第一段 SELECT；它只返回布尔结果。预期所有字段为 `true`：五张表、forced RLS、只读表授权、五条读策略、四个 RPC 精确授权、private runtime 固定空 search_path、invoker wrapper、11 个唯一约束、12 个复合/组织 FK、四个不可变触发器、registry 和 migration history。只有 registry/history 存在时再分别运行文件中的第二、第三段 SELECT；预期 `signage_default_exact=true`、`survey_migration_history_present=true`。未部署前第一段中的部分 `false` 是预期结果；不得以此触发生产热修。

目录检查只是结构证据，不证明当前账号可读、可写、跨租户拒绝、事务幂等或刷新持久化。仅回传布尔值及运行时间，不截取对象内容、租户行、用户或会话资料。任何 `false` 记录字段名、影响和下一核查；按前滚流程修复。

## 负责人真实行为验收

使用**已有**授权 Project 和账号，记录本地私有项目定位但回传仅用不含 ID 的场景标签。先确认项目中已有 Survey 状态与 Sign/照片状态；以下操作不得改变原有 Survey completion、measurement、firm quote 或 Project version。

1. 以允许写入的 active member 打开 Project → Edit Survey → `Open`。首次应显示三项 `0/3`，无配置失败；关闭再打开，GET 不应创建 Survey/response。已有清单的项目则显示真实当前值，不强求 `0/3`。
2. 勾选 `Check facade type`，等待服务端确认，再刷新页面并重开；应仍勾选且计数、下一项同步。取消勾选，刷新并重新登录后应仍未勾选。核对同一 response 的 `id` 不变、`response_version` 逐次加一；其他项目状态不变。此 ID/版本核对由负责人在私有安全环境做，不向聊天或日志输出值。
3. 用两个浏览器窗口同开一项，在 A 保存后让 B 基于旧版本保存；B 应收到冲突提示并重新读取权威状态，不能覆盖 A。模拟响应丢失时，以同一幂等键和同一 payload 重放，只返回原结果；同键不同 payload 应冲突。
4. 在已有同组织、尚未初始化的两个项目上，由负责人控制并发首次保存；每个项目只产生一个 instance，组织模板版本及三项定义不重复，答案不串项目。仅当这些现有项目可安全使用时执行；否则标记 `UNVERIFIED`。
5. 使用已有 viewer 验证可读不可写、已有非成员/撤销成员验证读写拒绝。无法安全获得第二身份或变更 membership 时标记相应门 `UNVERIFIED`，不得创建用户、租户或伪造 membership。确认 anon 无 RPC 执行权、跨租户读写被拒。
6. 核对 Review 定位 Project signs，3/3 不自动提交 Survey；照片上传和地图 placement 原有路径仍正常。保存失败时不显示假成功，错误及 trace 可见但回传时去敏。

可选的 `supabase/tests/survey_checklist_manual.contract.sql` 包含 `SET ROLE`、RPC 写入、审计/幂等写入；虽然末尾 `ROLLBACK`，仍触及真实数据库并消耗 identity sequence。仅负责人针对明确批准的现有 Project/身份及新 opaque key 运行，不由代理运行；不具备安全条件时保留未验证。并发协议中的 `COMMIT` 会永久写入，只能由负责人逐项审查后执行。

## 证据返回与风险门

分别登记：(a) 迁移/目录布尔结果；(b) 浏览器真实行为结果；(c) 仍未验证的身份、并发、跨租户场景。每项记录 owner、影响、解除条件与下一验证动作。只有负责人回传成功的云端执行及行为证据，加上既有 UI 验收与本地测试，才能评价本阶段完成；当前错误在此之前保持 `UNVERIFIED / IN_REVIEW`。

对标来源：`docs/ui-evidence/phase-2-project-dual-entry-workspace.md` 的 Vuely 观察；清单三项、持久化、权限和进度语义属于 `docs/superpowers/specs/2026-10-03-survey-status-checklist-design.md` 的 `OUR DESIGN`；任务门和人工行为清单来自 `docs/superpowers/plans/2026-10-03-survey-status-checklist-implementation.md`。本 runbook 不把静态检查或截图推断写成真实云端已观察事实。
