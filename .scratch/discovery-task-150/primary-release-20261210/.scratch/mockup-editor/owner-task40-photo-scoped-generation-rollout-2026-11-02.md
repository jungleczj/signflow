# 第 40 项云端执行步骤：当前照片上传与无擦除生成

仓库规则要求云端 Supabase 迁移和 SQL 由 Product Owner 手动执行。研发代理只提供本地 schema、迁移和只读后检，不执行云端写入。以下步骤不会调用 Gemini；真实生成验收另行进行一次。

## 待审查文件

1. 如尚未执行，先审查第 28 项生命周期迁移：`supabase/migrations/20261101130000_mockup_generation_lifecycle.sql`，见 `owner-mockup-generation-lifecycle-rollout-2026-11-01.md`。
2. 照片投影修复：`supabase/schemas/88_mockup_photo_scoped_workspace_projection.sql` 与机械生成的 `supabase/migrations/20261102100000_mockup_photo_scoped_workspace_projection.sql`。它依赖已执行的 `20261031150000_mockup_photo_scoped_artwork.sql`，用于避免旧照片版本重复出现在缩略图。
3. 第 40 项：`supabase/schemas/89_mockup_generation_without_cleanup.sql` 与机械生成的 `supabase/migrations/20261102110000_mockup_generation_without_cleanup.sql`。它允许无 Cleanup 版本时以当前照片生成，并将同一照片的 Artwork 上传持久化为覆盖或追加。

## 手动执行

在仓库根目录先运行：

```sh
supabase db push --linked --dry-run
```

完整检查待推送清单与迁移历史。`20261031150000` 必须已记录；如果 `20261101130000` 尚待执行，先按其独立 runbook 审查并纳入顺序。目标 `20261102100000`、`20261102110000` 必须按此顺序出现。若有未审查迁移、历史漂移或清单与实际不符，停在 dry-run 并回传清单；不得修补迁移历史或跳过前置版本。

仅当完整清单均已审查且无漂移时，由负责人运行：

```sh
supabase db push --linked
```

推送成功后，在 Supabase SQL Editor 运行只读文件 `owner-task40-photo-scoped-generation-postcheck-2026-11-02.sql`。所有布尔字段应为 `true`。若第 28 项迁移也是本次推送，还须运行其独立只读后检；若任一后检失败，停止真实上传与付费生成并回传去敏结果。

## 页面验收

1. 在一个未做 Cleanup 的照片 A 上传一次 2D Artwork，切到照片 B 再切回 A、刷新，A 的素材仍在且 B 未被覆盖。
2. 在 A 点击 Generate 一次，确认请求只带 A 的 `photoVersionId`、当前选中的 `artworkVersionId` 和 `cleanupVersionId: null`；后台完成后只在 A 展示 DAY/NIGHT，切到 B 再切回 A、刷新仍可读。
3. 如果 A 已有 Cleanup 结果，则生成继续使用保存的 After 图。对真实照片只做一次有意生成，不为诊断反复点击付费按钮。

本地检查已通过；云端后检和真实页面验收完成之前，第 40 项保持 `IN_PROGRESS`。
