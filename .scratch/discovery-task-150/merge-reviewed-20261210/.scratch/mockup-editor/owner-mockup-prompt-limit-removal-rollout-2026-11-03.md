# 移除 Mockup 提示词长度限制

## 变更内容

前滚迁移 `supabase/migrations/20261103090001_mockup_prompt_limit_removal.sql` 会移除 `signage.mockup_generation_jobs` 上的 12,000 字符限制，并改为只检查提示词非空。它会更新 `private.start_mockup_generation`：继续拒绝空提示词，同时允许更长的提示词。DAY/NIGHT 提示词模板保持不变。

## 由项目负责人执行的迁移步骤

在仓库根目录运行以下命令，先检查待推送迁移清单；此时不要写入云端：

```sh
supabase db push --linked --dry-run
```

此迁移依赖任务 40 的按照片隔离／无需先 Cleanup 的数据库结构（88/89）。如果其中任何一项仍待推送，请先按[任务 40 迁移步骤](./owner-task40-photo-scoped-generation-rollout-2026-11-02.md)执行，并运行其[只读后检](./owner-task40-photo-scoped-generation-postcheck-2026-11-02.sql)确认结果；不要在较旧的 start RPC 上单独应用本次提示词长度迁移。

只有在待推送清单包含已审查的迁移 `20261103090001_mockup_prompt_limit_removal.sql`、不包含其他未经审查的迁移，并且没有历史漂移时，才继续。如果任务 40 的前置迁移仍待推送，请将已审查的任务 40 迁移一并纳入，并先按其迁移步骤执行。确认这些条件后，由项目负责人运行：

```sh
supabase db push --linked
```

推送完成后，运行 `owner-mockup-prompt-limit-removal-postcheck.sql` 中的只读后检，并确认以下结果均为指定值：

- `prompt_constraint_exists = true`
- `prompt_constraint_is_unbounded_and_nonempty = true`
- `start_rpc_is_unbounded_and_nonempty = true`
- `old_limited_constraint_remains = false`
- `cleanup_version_nullable = true`
- `no_cleanup_source_helper_exists = true`
- `start_rpc_allows_no_cleanup = true`

研发代理不得执行云端 Supabase 迁移。
