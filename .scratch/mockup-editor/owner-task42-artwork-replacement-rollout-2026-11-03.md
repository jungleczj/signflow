# 第 42 项：照片 Artwork 替换与已生成 Mockup 解耦

状态：`IN_PROGRESS`（本地 schema/合同完成；云端后检与真实事务验收未完成）。Owner：Product Owner 执行云端步骤，Engineering 汇合客户端与页面验收。

## 范围与事实

- `OBSERVED/已观察`：schema 89 已支持按照片 `REPLACE` / `APPEND`，生成完成写入 `mockup_generation_current`；旧上传不会失活当前 3D 指针，Crop 还缺少只替换一个 Artwork 的模式。
- `OUR DESIGN/我们的设计`：保留不可变的作业和图片文件，事务内只修改当前照片 Artwork assignment 与 current pointer；不把扁平渲染图片伪装成独立 3D 图层。
- 新事实源：[schema 90](../../supabase/schemas/90_mockup_artwork_replacement.sql)。机械生成物：[forward migration](../../supabase/migrations/20261103090000_mockup_artwork_replacement.sql)。不得修改既有已部署迁移。

## 请求合同

仍调用 `api.upload_artwork_to_photo`，函数签名不变，`p_payload` 增加：

- `uploadMode`：`REPLACE` 覆盖当前照片的 active Artwork；`APPEND` 保留其它 Artwork 并新增；`REPLACE_ASSIGNMENT` 只替换指定 active Artwork（Crop 使用）。
- `expectedCurrentGenerationId`：必须明确传当前可见有效生成作业 ID 字符串，或 JSON `null`。不是缺省值；当前生成发生变化时返回 `MOCKUP_GENERATION_CURRENT_CONFLICT`，要求重读后重新确认。
- `replaceArtworkVersionId`：只允许 `REPLACE_ASSIGNMENT` 提供，且必须是当前照片 active assignment ID 对应的 artwork version 字符串；其它模式不要发送此字段。

返回仍是 `artifact_id / replayed`。控制字段在底层资产写命令前剥离。Photo scope、actor、organization 和幂等键沿用现有授权及命令服务。

照片 advisory lock 协调 start、upload、complete 与 archive/restore。事务先处理相同请求的 receipt replay，然后检查可见 current generation 和同照片 `QUEUED/RUNNING` 作业；完成上传后将目标 assignment 失活并删除同照片 current pointer，旧图片和历史作业不删除。`APPEND` 同样需要确认已有 3D，并使该照片旧 3D 失活，以便新 2D 可见。

如果实际 pointer 的 Cleanup 来源已经失效，读取接口不会把它当成当前可见 3D；上传核验相同的有效来源条件，并在成功时清除此旧 pointer，避免 Cleanup 回退后旧 3D 意外出现。

Complete 先锁照片再重新锁作业，检查 active Artwork；重复的已成功 completion 只返回，不重新建立 current pointer。另加 current-pointer trigger，防止其它公开 lifecycle 写命令恢复已经 superseded 的 Artwork。上游摘要依据 current pointer 计算，因此同一事务后的读取随之失活；不改已发布 Proposal/Handoff。

## 迁移部署状态与流程

负责人于 2026-11-03 表示相关 SQL 已全部部署，但未指定迁移文件清单。代理没有独立云端后检证据，因此不能据此确认 schema 90 或其前置迁移已生效。按当前根目录 `AGENTS.md` 和 `docs/SECURITY.md`，云端 Supabase SQL / migration 由负责人手动执行，代理仅提供可审查步骤及只读 SQL。

如本功能后续确有新迁移，先审查所有前置迁移和目标 migration，核对唯一项目 ref `cqgahycxekkmjgowwldo`。在根目录先运行 remote dry-run：

```sh
supabase db push --linked --dry-run
```

只有完整清单均已审查、无历史漂移时，由负责人执行：

```sh
supabase db push --linked
```

随后运行 [只读后检](./owner-task42-artwork-replacement-postcheck-2026-11-03.sql)。应有四条函数结果及一条 trigger 结果；`empty_search_path` 与 `task42_guard_present` 都为 true，anon 全部 false；仅上传 RPC 允许 authenticated，complete 仅允许 service_role，两个私有 helper 不向两者授权。任何待推送清单异常或项目 ref 不符均停止，不推送。

## 真实行为验收（不调用 Gemini）

客户端和 schema 必须一起发布；旧客户端缺少明确 expected generation 会被拒绝。

1. 当前照片 A 已有已保存生成 G；取消替换确认不上传、不改 G。确认后上传一次，G 失活、新 2D 出现。照片 B 内容不变；A→B→A 与刷新仍是新 2D。
2. A 上两个 Artwork 时，Crop 第一张用 `REPLACE_ASSIGNMENT`，只该 assignment 被替换，第二张保留。
3. 保留 stale expected G，在另一请求更换 current 后提交，得到 conflict，所有 assignment/current 状态无变化。
4. 当现有同照片生成处于 `QUEUED/RUNNING` 时，上传拒绝且没有新 assignment。不要为这个检查新触发付费生成。
5. 负责人使用受控两事务检查 complete 与 upload 的同照片锁序列：upload 先取锁时发现 active 作业并拒绝；complete 先完成时，上传的旧 expected 为 null 则 conflict，重读确认 G 后才能归档。已归档成功作业的相同 complete 重放不得重建 pointer。
6. 通过其它照片/租户 ID 组合提交，授权或 scope 拒绝；不修改未知数据，不新增测试租户。

以上真实事务/权限检查尚未运行，不用静态合同结果代替。

## 本地验证

- `node --test scripts/db/mockup-artwork-replacement-contract.test.mjs`：6/6 通过，exit 0。
- `node --test scripts/db/mockup-artwork-replacement-contract.test.mjs scripts/db/mockup-generation-without-cleanup-contract.test.mjs scripts/db/mockup-generation-lifecycle-contract.test.mjs`：15/15 通过，exit 0。
- `pnpm db:validate`：通过，exit 0。
- 合同验证覆盖显式 expected、stale pointer、运行作业拒绝、只影响目标照片/assignment、锁与 completion 防复活、生成物逐字一致及 API grant。
- 环境没有 `psql` / 本地 PostgreSQL；本次未执行任何云端 SQL、push、Storage 写或付费 AI。真实 DB race 与跨租户拒绝仍由负责人执行后核验。
