# G1 Migration History 手动对齐清单

> 固定项目：`cqgahycxekkmjgowwldo`  
> 执行人：Product Owner / Tech Lead  
> 原则：只前滚、禁止 reset、禁止重放已存在的建表 SQL、不得直接编辑 `supabase_migrations` 表。

当前云端业务结构是通过 SQL Editor 按仓库 migration 内容部署的，因此表和函数存在，但 `supabase_migrations.schema_migrations` 缺失。Supabase 官方说明：只有在确认 schema 变更已经真实存在时，才可用 `migration repair --status applied` 补齐 history；该命令只修 tracking，不重新执行 migration SQL。

官方参考：[Database migrations — Diagnosing and fixing sync errors](https://supabase.com/docs/guides/deployment/database-migrations#diagnosing-and-fixing-sync-errors)

## 1. 先确认云端结构门

在 Supabase SQL Editor 完整运行：

`/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/phase-1-opportunity-discovery/2026-09-07-phase1-post-migration-verification.sql`

只有结果同时满足以下条件才可继续：

- `missing_extensions=[]`
- `missing_tables=[]`
- `bad_rls_tables=[]`
- `missing_api_functions=[]`
- `migration_history_table=MISSING`

任一项不满足时停止，不运行 repair，并把结果回传研发代理。

## 2. 标记已确认存在的 10 个 migration 为 applied

在本机终端运行；CLI 会按账号/数据库配置请求认证，不要把密码或 token 发到聊天或写入文件：

```zsh
cd /Users/chenzhijiang/Documents/ChatGPT/totti
pnpm exec supabase migration repair \
  20260901082446 \
  20260902093000 \
  20260902110000 \
  20260903090000 \
  20260904090000 \
  20260904162000 \
  20260904174500 \
  20260904193000 \
  20260907074847 \
  20260908005000 \
  --status applied \
  --project-ref cqgahycxekkmjgowwldo
```

该命令不得替换为 `db push`：在 history 缺失时，`db push` 会把已存在的 migration 当成未执行并可能触发 relation already exists。

## 3. 验证本地/远端 history 完全一致

```zsh
cd /Users/chenzhijiang/Documents/ChatGPT/totti
pnpm exec supabase migration list --project-ref cqgahycxekkmjgowwldo
```

通过标准：

- 上述 10 个时间戳在 `LOCAL` 与 `REMOTE` 两列逐行相同；
- 仅本地或仅远端的 migration 数量均为 `0`；
- 不存在 `reverted`、reset、drop、truncate 或 migration SQL 重放；
- 再次运行第 1 步时 `migration_history_table=AVAILABLE`。

只需回传 `migration list` 表格和第 1 步最终汇总；不得回传数据库密码、access token、refresh token 或任何 secret key。
