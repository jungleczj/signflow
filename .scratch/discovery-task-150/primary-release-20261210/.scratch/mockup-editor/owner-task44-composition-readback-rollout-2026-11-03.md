# Task 44 云端前滚步骤

迁移：`20261103100000_mockup_generation_composition_readback.sql`

该迁移只扩展已有的授权 Mockup 任务读取 RPC 响应，回传生成时冻结的 Composition 参数、昼夜版本选项和当前照片使用的 Artwork ID。不会发起 Generate、上传图片或改变既有任务、图片及指针。

1. 确认 Supabase CLI 当前链接到唯一生产项目 `cqgahycxekkmjgowwldo`：`node scripts/db/assert-project-ref.mjs`。
2. 运行 `supabase db push --linked --dry-run`。检查待推送清单只包含已审查的 `20261103100000_mockup_generation_composition_readback.sql`，且无历史漂移或其它未审查迁移。
3. 若 dry-run 清单不符合第 2 步，停止并回报完整迁移文件名；不要推送。
4. 清单符合后运行 `supabase db push --linked`，确认命令成功。
5. 在 Supabase SQL Editor 执行同目录 `owner-task44-composition-readback-postcheck-2026-11-03.sql`，确认所有结果字段为 `true`。

任何失败都保留云端原状并回报命令、迁移清单或去敏错误信息；不要手工改生产函数。
