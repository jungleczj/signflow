# 42、照片级 Artwork 与已生成 Mockup 解耦审计

**范围：**只读审计当前工作树中的照片级 2D Artwork、原图/Cleanup 底图、3D 生成 job、当前版本指针与恢复路径。没有修改业务代码、schema、migration 或台账，也没有访问云端 Supabase 或调用 Gemini。

## 结论摘要

1. **判定照片已有有效 3D 的可信依据，是服务端针对当前 `projectId + signId + photoVersionId` 返回的当前成功 job。** 当前编辑器通过 `loadCurrentMockupGeneration()` 异步读取该指针，但上传按钮可以在读取完成前使用；初始 `saved: null` 不能证明照片没有 3D。
2. **当前 REPLACE 上传只替换该照片的有效 2D assignment，并没有解除该照片的 active 3D 指针。** 旧 3D 仍可能显示在新 2D Logo 上下文中。需在同一个服务端事务中校验预期的当前 job、拒绝正在运行的生成、替换 2D assignment 并只清除当前照片的 `mockup_generation_current` 指针。
3. **旧 3D 的不可变 job 与内容寻址存储可留作历史；现有归档/恢复逻辑也能按照片恢复 job 指针，但尚未和旧 2D assignment 成对恢复。** 如果只恢复旧 3D、不恢复与它关联的旧 2D Artwork，两个版本会错配；目前归档 id 还存放在浏览器 `localStorage`，换浏览器或清除存储后没有可靠的历史发现入口。
4. **当前生成结果是整张画面的栅格图，Logo、招牌、墙面与环境已经合成。** 将底图与所谓“3D 图层”独立更新，会引入版本错配、视图闪回、夜景底图不一致和失败后无法安全拼接等风险；不应把当前全画面结果当作可脱离底图的透明 3D 物件。

## 证据与判断

### 1. 上传前如何判断当前照片已经有 3D

- **OBSERVED（当前工作树）：**`MockupWorkspace` 的 Sign 数据包含 `generatedMockups`，每条按照片给出 `photoVersionId`、`latestStatus`、`currentJobId`、`currentCleanupVersionId` 及 DAY/NIGHT 资产。[mockup-read-model.ts](../../apps/web/src/lib/projects/mockup-read-model.ts#L81) 解析这些字段；数据库投影在 [89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L371) 按照片构建它们。
- **OBSERVED（当前工作树）：**编辑器另调用 `loadCurrentMockupGeneration(projectId, signId, photoVersionId)` 读取当前结果；数据库读函数只有找到精确照片的当前指针、成功 job 且底图仍有效时才返回结果。[mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L1231)；[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L294)。
- **OBSERVED（当前工作树）：**该 Effect 先把 `saved` 设为 `null`，再异步读取；Artwork 上传入口没有等待读取状态或重新核验当前 job。因此用户在网络响应前点击上传，会把“尚未读取到”误当成“没有 3D”。[mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L1242)；上传入口在 [mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L1673)。
- **OUR DESIGN：**判断条件应是服务端投影中“此照片当前指针存在、指向 `SUCCEEDED` job，当前 DAY 资产存在，且该 job 的底图版本与此照片的当前 Cleanup 状态一致”。`latestStatus` 只用来判断是否存在 QUEUED/RUNNING 工作，不能代替 `currentJobId`；历史 `SUCCEEDED` job、浏览器缓存、另一张照片的 3D 都不算当前 3D。
- **OUR DESIGN：**上传前先按当前照片读取此状态，再显示确认。最终提交仍须带上确认时读取的 `expectedCurrentJobId`（没有则传 null），由服务端比较并原子提交；UI 预检只负责告知，不能作为并发安全边界。

### 2. 替换后仅停用当前照片的 3D、保留旧结果并回退

- **OBSERVED（当前工作树）：**照片级 Artwork assignment 主键包括 organization、project、sign、photo、artwork；不会因照片 A 的 REPLACE 自动改变照片 B。[39a_mockup_photo_artwork_assignments.sql](../../supabase/schemas/39a_mockup_photo_artwork_assignments.sql#L4)。
- **OBSERVED（本地 schema 89 草案，云端状态未核实）：**`REPLACE` 会将同一照片上旧的有效 assignment 标记 `superseded_at`，再写入新 assignment；workspace projection 排除 superseded 行。此过程没有修改 `mockup_generation_current`。[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L853)；[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L955)。
- **OBSERVED（当前工作树）：**Artwork 上传先写 Storage，再调用数据库登记 assignment；Storage 成功而登记失败时，路由只返回错误并记录去敏日志，不清理该 Storage 对象。[project-assets.ts](../../apps/web/src/lib/projects/project-assets.ts#L154)。所以旧状态必须在 DB 原子更新里保留；不要在确认弹窗后先由浏览器隐藏 3D 再提交上传。
- **OBSERVED（当前工作树）：**当前 3D 显示由 `savedMockupImageUrl(currentGeneration.saved, cleanPlateId, ...)` 决定，只验证 job 成功及 Cleanup 版本相符；没有比较 job 的 `artwork_version_id` 与照片当前有效 Artwork。因此新 2D 替换后，旧 3D 仍可显示。[mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L1209)；`MockupGenerationJob`/当前读模型也没有向前端暴露 Artwork 版本 ID。
- **OBSERVED（本地 schema 89 草案，云端状态未核实）：**`mockup_generation_current` 的复合主键包含照片 ID；归档函数删除精确照片的当前指针，并留存不可变 job 与 audit event；恢复函数可把同一照片的成功 job 指针插回。[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L574)；[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L713)。生成 job 的结果引用内容 hash 路径，归档没有删除 job 或 Storage 对象。[81_mockup_image_generation.sql](../../supabase/schemas/81_mockup_image_generation.sql#L22)。
- **OBSERVED（本地 schema 89 草案，云端状态未核实）：**`complete_mockup_generation` 只重验照片/Cleanup 底图是否仍是当前来源，然后 upsert 当前指针；没有重验 job 所用 Artwork assignment 是否仍有效，也没有与 upload RPC 共用照片级锁。[89_mockup_generation_without_cleanup.sql](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L240)。因此上传期间若同照片仍有 RUNNING job，清指针后旧 job 仍可能完成并重新成为 current。
- **OBSERVED（当前工作树）：**当前编辑器只 import `restoreMockupGeneration`，没有调用 `archiveMockupGeneration`；恢复候选 job ID 存在 `localStorage`，不是服务器端历史列表。[mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L39)；[mockup-editor.tsx](../../apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx#L883)。
- **INFERRED：**如果新增 REPLACE 后清除当前指针，但只保留旧 3D job，旧 3D 仍引用原 `artwork_version_id`，而原 assignment 已被 supersede。现有 restore 函数只恢复 3D 指针，没有重新激活该旧 Artwork；这样单独回滚 3D 会与当前 2D Logo 不一致。
- **OUR DESIGN：**REPLACE 确认后的原子操作应在数据库中：校验同一照片、照片当前状态、预期 current job 版本；若存在 QUEUED/RUNNING job 则拒绝等待它结束；将旧 assignment 设为 superseded、写入新 assignment、删除该照片的 current 3D pointer，并将被移除的旧 job ID 挂到服务端可发现的历史记录。任何步骤失败则整笔数据库事务回滚，原 2D 与 3D 都继续有效。文件可能已传到 Storage、但数据库注册失败时，旧状态必须保留，错误返回可重试，不能先隐藏旧 3D。
- **OUR DESIGN：**回退应作为一个带期望当前版本的照片级命令，原子恢复旧 Artwork assignment 与对应旧 3D pointer；若用户只想恢复 Artwork 或只想恢复 3D，应明确分成两个操作，避免无提示地显示错配版本。当前恢复 API 的语义不够表达这对版本。

### 3. 将底图与 3D 解耦的额外一致性与失败恢复风险

- **OBSERVED（当前工作树）：**Gemini 输入包括整张 CLEAN_PLATE、ARTWORK 与 placement reference；DAY/NIGHT 返回的图经过比例、场景、环境和灯光 QA 后整体转 PNG 并整体保存。此结果不是单独的 3D 图层。[mockup-generation-worker.ts](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L100)；[mockup-generation-worker.ts](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L164)。
- **INFERRED：**底图若被 Cleanup 更新或恢复，先前的整图 3D 版本仍包含旧底图像素。继续显示旧整图会覆盖新底图；把模型结果裁成浮层又需要可靠 alpha/遮罩、深度/透视与局部光照，仓库当前生成输出没有这些独立产物。
- **INFERRED：**DAY 与 NIGHT 两张全图由两次模型调用生成，NIGHT 还会重打光整个环境。只分别更新底图、2D Logo、3D 结果中的任一个，都会可能造成日夜不对齐、标志尺寸/位置跳动、原图对比中的环境漂移，以及一个模式成功、另一个失败时出现半更新状态。
- **OUR DESIGN：**当前最小方案保持“每张照片一份不可变完整渲染 job”，给 job 绑定 `photoVersionId + base source kind/version/hash + artworkVersionId + spec/placement hash + DAY/NIGHT asset hashes`。当前 pointer 只指向与所有当前输入版本匹配的一份成功 job；底图或 Artwork 改变时原子解除该照片 pointer，原 job 和完整输出保留为历史。仅在模型以后明确产出经验证透明 3D 图层和独立环境重光照层时，再拆层存储和组合。

## 建议的最小改动模块

1. **`mockup-editor.tsx` 与 `project-mockup-composition.tsx`：**按所选照片读取当前 `currentJobId/latestStatus`；读取未完成时避免假定无 3D。存在成功当前 3D 时，先确认替换。确认状态绑定到 photo ID 与 expected job ID，切换照片或 job 变化后失效。
2. **Artwork 上传服务：**`project-assets.ts`、`supabase-mockup-port.ts`、上传 API 与 `api.upload_artwork_to_photo` 传递 REPLACE 的 expected current job ID。数据库在一个事务中重验状态、阻止 QUEUED/RUNNING、按照片更新 assignment 并删除同照片 current pointer；Storage/DB 部分失败时保留旧状态。
3. **Mockup 读模型：**`mockup-read-model.ts` 和 workspace/read RPC 明确返回照片级 `currentJobId`、`latestStatus`、当前 Artwork ID、渲染绑定 Artwork ID/底图 hash，便于显示“这张 3D 是否仍匹配当前 2D 和底图”。
4. **历史/回退：**`mockup-generation-lifecycle-client/server` 与归档/恢复 RPC 为照片建立服务端可读历史；恢复时校验并原子激活 job 对应的 Artwork assignment 与 3D 指针。只清浏览器 `localStorage` 不应丢失回退入口。
5. **生成完成并发保护：**`complete_mockup_generation` 在当前照片锁/版本检查下确认 Artwork 与底图仍有效；若 REPLACE 正在进行或输入已过期，不得把旧 job 重新设为 current。最小并发方案是 REPLACE 事务检测同照片 QUEUED/RUNNING 并拒绝，在确认任务终态后再替换；写事务和生成启动都使用同一照片锁。

## 失败测试建议

1. **当前结果预检：**照片 A 有 `SUCCEEDED/currentJobId` 时，上传前询问替换；B 的状态不影响 A；无当前指针时不询问；历史成功 job 但 current pointer 为空时不误判成当前 3D。
2. **加载竞争：**延迟 `loadCurrentMockupGeneration` 响应，在响应前选择 Artwork；流程不得直接按 `saved === null` 跳过确认或清除 3D。
3. **照片隔离：**A 有当前 3D、B 也有当前 3D；替换 A 后只有 A 的 current pointer 删除、assignment 更新，B 的 pointer/Artwork 不变；A→B→A 与刷新后结果一致。
4. **事务失败回滚：**模拟 `REPLACE` assignment 写入或 idempotency receipt 失败；A 的旧 assignment 和 3D pointer 都仍可见，B 不变；已上传但未关联的对象不得被呈现为已替换结果。
5. **并发生成：**A 存在 QUEUED/RUNNING job 时执行替换应被拒绝且不改 2D/3D；完成后重试可替换。并发 start/replace 只能有一个先行，旧 job 完成不能在替换后复活为当前 3D。
6. **双版本回退：**替换后恢复旧版本，应恢复旧 2D Artwork 与关联 DAY/NIGHT job；失败时保持替换后的新状态；重新刷新、A→B→A 后仍可恢复。
7. **底图版本失效：**A 的 Cleanup 被新结果覆盖后，旧完整 3D 不应显示为当前结果；原 job 保留可审计，但不得把旧底图渲染冒充新底图结果。
8. **部分日夜结果：**DAY 成功而 NIGHT 失败、存储失败、complete RPC 失败时，当前 pointer 只能指向上一份完整成功版本或空；不显示混合的 DAY 新版/NIGHT 旧版，也不丢失历史 job。

## 部署与证据限制

- 本文的 schema 89 路径来自当前工作树；其云端是否已部署没有在本审计中检查。Schema 39a/81/85/87 等也只作为仓库版本化源文件观察。
- 这是一份架构审计，不是实现或生产行为验收。当前没有证明线上数据库的 assignments、current pointer 或 archived jobs 的实际行状态。
