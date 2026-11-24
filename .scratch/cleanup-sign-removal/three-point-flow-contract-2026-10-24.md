# Cleanup 三点主流程合同（2026-10-24）

## 用户操作与结果

1. 用户点主 `Cleanup` 后，本次照片进入持久会话：自动识别唯一招牌、把 Registry 固定提示词、照片和授权掩码交给 Gemini 擦除，生成结果自动保存为 Cleanup 版本并设为当前图。比较前图始终是会话冻结原图，后图始终是当前最新版本。
2. 用户从 Cleanup 下拉框输入修正要求并继续处理。修正要求随不可变命令记录保存，worker 按当前有效租约读取，再与固定提示词一起提交给 Gemini；运行日志不得记录原始提示词或用户输入。
3. 每次迭代把当前活动擦除图作为模型输入；成功结果追加成不可变版本并自动取代活动版本。旧版本可追溯；比较条仍比较最初原图与最新版本。

## 结果接受规则

Gemini 图片不按接缝、色调或纹理等本地审美分数拒绝保存。只有结果无法作为有效、同尺寸 PNG，内容 hash/存储对象不匹配，或修改了授权擦除区域以外的像素时，任务才失败。后几项是文件、租户和保护区域完整性检查，不是画面质量验收；用户可以通过下一轮对话继续修正视觉效果。

## 当前实现证据与未闭合项

- `OBSERVED`：主按钮已经走持久 DETECT → 唯一候选 GENERATE/REFINE → 保存版本 → 自动 APPLY；不是临时预览保存流程。
- `OBSERVED`：修正文字原先只在不可变命令回执中，worker 没有读取它。原 worker 还使用 seam/tone/texture 分数拒绝结果。
- `OUR DESIGN`：新增仅 service_role 可调用、绑定运行租约和同租户/同 session/同 actor/同幂等键的窄查询 RPC；修正文字随受限提示词发送，不进入日志。保留文件、尺寸/hash、存储和授权区域检查。
- `OBSERVED`：本地测试覆盖修正文字抵达 Gemini、低审美分但有效图片仍被存储、租约约束 SQL、migration 机械生成。
- `IN_REVIEW`：数据库 migration 由负责人手动 dry-run/forward push；本轮未执行 Gemini 付费调用、云端迁移或登录态浏览器端到端验收。

## 验收命令

```sh
pnpm --dir apps/web exec vitest run src/lib/projects/cleanup-session-worker.test.ts src/lib/projects/cleanup-session-provider.test.ts src/lib/projects/cleanup-session-runtime.test.ts
node --test scripts/db/cleanup-conversation-schema-contract.test.mjs
pnpm db:validate
```

## 2026-10-25：移除点击链路上的内部评测门

- `OBSERVED`：Provider 与 Worker 现在接受配置完整的 `PENDING_EVALUATION` 路由；正常 HTTP 执行使用普通 `claim_cleanup_job`，不读用户/组织评测范围、不调用预算评测 claim，也不因缺少费用上限元数据拒绝 Gemini 请求。
- `OUR DESIGN`：页面能力与数据库 claim 由新 migration `20261025014829_cleanup_normal_model_execution.sql` 同步：只把 `PENDING_EVALUATION + evaluated_at IS NULL` 暴露为可用；`DISABLED` 仍不可用。身份、成员、当前照片、revision、有效租约、资产 hash 与授权擦除区域检查不变。
- `INFERRED`：负责人手动执行该 migration 后，配置好的 Gemini 路由应可直接从 Cleanup 使用；本代理未执行云端迁移，也无法通过当前禁用的本机浏览器做登录态 UI 验收。迁移前生产 workspace 仍可能返回模型未获准。
- `OBSERVED`：Web 120 个测试文件通过，849 passed / 2 skipped；Provider/Worker/Runtime/HTTP 定向 158 项通过；两份 Cleanup migration 合同 4/4、`pnpm db:validate`、typecheck、lint、build、Prettier 和 `git diff --check` 均通过。未调用 Gemini 或执行云端迁移。
