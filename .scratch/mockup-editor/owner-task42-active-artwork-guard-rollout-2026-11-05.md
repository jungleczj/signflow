# 第 42 项：阻止已失效 Artwork 进入 3D 生成

## 本次前滚范围

本地 schema 100 与 migration 20261105110000 只增加服务端保护：start 阶段拒绝已不再分配给当前照片的 Artwork；claim 阶段先取得照片级 advisory lock，再读取并锁定 job 行、复核 assignment，只有仍有效时才标记 `RUNNING` 并返回 Gemini 输入。错误码为 `MOCKUP_ARTWORK_ASSIGNMENT_STALE`。不更改提示词、图片或模型路由。

事实源：[schema 100](../../supabase/schemas/100_mockup_generation_active_artwork_guard.sql)。迁移由现有 schema 工具机械生成：[migration 20261105110000](../../supabase/migrations/20261105110000_mockup_generation_active_artwork_guard.sql)。不要编辑迁移；后续修正从 schema 新增前滚迁移。

## 执行步骤

1. 在仓库根目录先运行 `supabase db push --linked --dry-run`，审阅**完整**待推送清单与 linked project ref。
2. 只有所有待推送项都已审阅、包含 `20261105110000_mockup_generation_active_artwork_guard.sql`、没有历史漂移且 project ref 正确时，负责人再运行 `supabase db push --linked`。
3. 推送后运行 [只读后检 SQL](./owner-task42-active-artwork-guard-postcheck-2026-11-05.sql)，回传结果行。

若 dry-run 包含其它未审查迁移、项目 ref 不符或命令失败，停在 dry-run 并回传完整去敏迁移清单/错误。当前仓库 `AGENTS.md` 要求云端 migration 由负责人执行；代理只准备本地 migration 和只读后检，不连接生产库、不运行云端写入。

## 后检预期

- `private.start_mockup_generation` 与 `private.claim_mockup_generation` 均存在、`SECURITY DEFINER`、空 `search_path`。
- 两函数仅 `service_role` 可执行，`anon` 和 `authenticated` 不可执行。
- start 先检查照片级 active Artwork，再插入 job。
- claim 先获取照片锁，再锁 job 行；active Artwork 检查和 stale 错误处理早于 `RUNNING`。

## 本地验证（2026-11-05）

- RED：旧 schema 89 的新合同用例 2 项失败，复现 start 与 claim 缺少 photo assignment 防护。
- GREEN：Task 42 新合同与 schema 89/90 既有合同共 14/14 通过；`pnpm db:validate` 通过；`git diff --check` 通过。
- 未运行云端 SQL、migration push、Gemini 或付费生成；并发数据库事务和云端 ACL 仍需负责人部署后后检。
