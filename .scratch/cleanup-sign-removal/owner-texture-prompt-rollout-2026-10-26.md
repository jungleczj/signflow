# Cleanup texture prompt：人工发布清单（2026-10-26）

状态：`IN_REVIEW`。Owner：Product Owner / Tech Lead。代理未执行任何云端 SQL、migration 或付费模型请求。

## 审查结论

- `OBSERVED`：schema 78 只更新私有 Model Registry 的 `image.cleanup.generate` 与 `image.cleanup.refine` 两条 prompt；不改模型状态、评测状态、费用、权限、表结构或业务数据。
- `OBSERVED`：初次 Cleanup prompt 在单次生成中同时要求完成三个目标：清除残余招牌及阴影、修复实际承载表面或背景、修复边缘接缝至边界不可见。
- `OBSERVED`：generate 与 refine prompt 都按实际场景重建，覆盖砖石、灰泥、混凝土、漆面、木材、金属或饰面、玻璃和反射、车身、立柱、围栏、地面、室内、天空、植被及其他摄影场景；同时匹配几何、透视、接缝、纹理、透明度、光照、阴影、噪声、清晰度和景深，并禁止平滑矩形、模糊补丁、重复克隆、断线、扭曲反射、光晕、色阶和残影。
- `OBSERVED`：对话修正 prompt 使用最新已保存的 Cleanup 图作为输入，保留 mask 外像素，并分别约束残留、纹理和接缝修复。
- `OBSERVED`：迁移先锁定两条 Registry 行；缺行、provider/model 漂移或 prompt 不是已知旧值/新值时抛出 `CLEANUP_TEXTURE_PROMPT_REVIEW_REQUIRED`。更新后再核对两条新 prompt；任一未命中时整个 `DO` 语句回滚。迁移可在已更新状态下安全重放。
- `OBSERVED`：migration 除首行 source 注释外与 schema 78 字节一致。合同测试 2/2、migration validator 和限定 `git diff --check` 均退出 0。
- `INFERRED`：更具体且场景无关的 prompt 会提高背景连续性，但文字约束不能保证每张图片都无缝；最终质量仍需在覆盖不同材质和环境的固定原图上用真实 Gemini 输出核验。静态合同只证明 prompt 内容和迁移组成，不证明模型视觉质量。

本地材料：

- schema SHA-256：`ff54fc9854e06de09ed1ab51f36ea633c6992651aa69725c60ac69560c9e955a`
- migration SHA-256：`8e17bc90f7a63807b5aeb7e78c76f69f6ed39050cc9043e288cbdb9bdd36079f`
- migration：`supabase/migrations/20261026094500_cleanup_texture_continuity_prompt.sql`

## 负责人手动发布

1. 在仓库根目录确认当前连接只指向固定项目 `cqgahycxekkmjgowwldo`；不要把数据库密码、token、会话或客户数据写入终端日志或聊天。
2. 先运行本地静态检查：

   ```bash
   SUPABASE_PROJECT_REF=cqgahycxekkmjgowwldo node scripts/db/assert-project-ref.mjs
   node --test scripts/db/cleanup-texture-prompt-schema-contract.test.mjs
   node scripts/db/validate-migrations.mjs
   shasum -a 256 supabase/migrations/20261026094500_cleanup_texture_continuity_prompt.sql
   ```

3. 用当前 Supabase CLI 先读帮助和远端迁移清单，再 dry-run：

   ```bash
   supabase --version
   supabase db push --help
   supabase migration list --linked
   supabase db push --linked --dry-run
   ```

4. 核对 linked project 为 `cqgahycxekkmjgowwldo`，且 dry-run 包含目标迁移 `20261026094500_cleanup_texture_continuity_prompt.sql`。`db push` 会推送全部待部署 migration；若清单还包含任何未单独审查和批准的 migration、远端历史漂移、目标 hash 不一致或 SQL 报保护错误，立即停止，不运行真实 push，也不使用 `--include-all`、`migration repair`、reset、rollback 或 SQL Editor 手工改 history。
5. 只有完整待推送清单全部已审查时，由负责人手动执行：

   ```bash
   supabase db push --linked
   ```

6. push 成功后，在 Supabase SQL Editor 手动运行只读文件 `.scratch/cleanup-sign-removal/owner-texture-prompt-postcheck-2026-10-26.sql`。期望正好两行；两行的 `provider_matches`、`model_matches`、`scene_reconstruction_prompt_present` 和 `protected_region_clause_present` 全为 `true`。其中 generate 行的 `initial_remove_residual_goal_present`、`initial_repair_surface_or_background_goal_present`、`initial_repair_seam_goal_present` 必须全为 `true`；refine 行这三列应为 `null`。`status` 与 `evaluated` 应保持发布前原值。
7. 后检通过后才发起用户可见 Cleanup：确认初次擦除直接保存；再用下拉对话框做一次 `REPAIR_TEXTURE` 或 `REPAIR_SEAM` 修正，确认新版覆盖活动版本。真实视觉验收至少取建筑实体表面、玻璃/反射或车辆、独立立柱/围栏、地面或自然背景等不同场景样本，检查原有几何和反射连续、局部尺度与光照一致、无平滑矩形、无断线/扭曲、无接缝色阶、无招牌阴影残留。不要把单一场景或一次成功外推为“所有图片始终无缝”。

失败只允许新增前滚 migration 修复。保留去敏的 dry-run 清单、push 成功/失败状态、两行只读后检和真实前后图证据；未取得这些证据前保持 `IN_REVIEW`。
