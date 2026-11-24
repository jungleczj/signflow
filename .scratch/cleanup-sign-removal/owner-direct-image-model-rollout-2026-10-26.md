# Direct Cleanup rollout — 2026-10-26

## Deployment status

- **OBSERVED（Product Owner 回传，2026-10-26）**：migration 75–79 已按本文件顺序一次性 forward push，随后已运行 `owner-direct-image-model-postcheck-2026-10-26.sql`。
- **OBSERVED（代理本地）**：当前 checkout 没有 Supabase link；只读 `npx supabase migration list --linked` 返回 `LegacyProjectNotLinkedError`，因此代理未重复推送，也无法从该 checkout 独立读取远端 migration history。
- **NEXT**：直接进入已登录页面的真实 Cleanup、照片切换/reload 和下拉修正验收；不要再次执行本页部署步骤。

## Task contract

- **Core action**: click `Cleanup` once; send the current full image and the fixed scene-neutral prompt to the Gemini image model. The model identifies and removes the sign itself. No detection job, candidate choice, red/blue polygon, mask, or separate Apply step is part of the primary flow.
- **Saved output**: a structurally valid full-frame model result is saved and made the active Cleanup version in one database transaction.
- **Iteration**: the arrow dialog sends the latest saved Cleanup image, the fixed refinement prompt, the selected correction goal, and the user's note. Its saved output replaces the active pointer while retaining immutable history.
- **Comparison**: before is always the original Survey photo; after is always the latest active Cleanup version.

## Local evidence

- **OBSERVED**: direct contract/provider/worker/runtime/UI focused tests pass.
- **OBSERVED**: mock Playwright covers direct `GENERATE`, automatic save, photo A → B → A, reload, and direct `REFINE` using the latest saved version.
- **OBSERVED**: TypeScript, focused ESLint, migration validation, schema contract, and diff checks pass.
- **NOT YET OBSERVED**: the real cloud RPCs and real paid Gemini call. Repository policy requires the Product Owner to apply the forward migrations manually.

## One forward deployment

From the repository root, the Product Owner reviews one complete forward stack. Migrations `75` through `79` are a dependency chain; applying only `79` is invalid.

```bash
npx supabase db push --linked --dry-run
```

Continue only when the reviewed list contains these files in order and contains no unexpected historical drift:

1. `20261024120000_cleanup_conversation_instruction.sql`
2. `20261025014829_cleanup_normal_model_execution.sql`
3. `20261025073200_cleanup_auto_apply.sql`
4. `20261026094500_cleanup_texture_continuity_prompt.sql`
5. `20261026121500_cleanup_direct_image_model.sql`

Then the Product Owner runs the single forward push:

```bash
npx supabase db push --linked
```

Run `.scratch/cleanup-sign-removal/owner-direct-image-model-postcheck-2026-10-26.sql` in Supabase SQL Editor. The four function flags and all prompt-contract flags must be `true`. A `DISABLED` route remains a real execution error; `PENDING_EVALUATION` is not surfaced in the Cleanup UI and does not disable the explicit user action.

## Real acceptance after deployment

Run one authenticated Cleanup on photo A, wait for the saved result, switch to photo B and back to A, reload, then use one dropdown correction. Confirm:

1. no target choice or colored boxes appear;
2. the full-image English overlay remains while the job is pending;
3. success shows the result with no success banner;
4. A returns with the saved result fully visible and the slider still compares original versus latest;
5. correction creates a newer active version and uses the previous saved result as its model input;
6. failures leave the current active result unchanged and show only a short user-facing error below the image.
