# 26、属性变化后重新生成 3D 招牌

- **状态：** `IN_PROGRESS`
- **优先级：** P0
- **负责人：** Mockup / `vertical-signage` 工程；真实图片验收由 Product Owner 完成
- **用户报告（OBSERVED，2026-10-31）：** 修改属性后再次生成失败，界面显示 `Mockup could not be generated. Your saved image is unchanged.`

## 范围

确认用户当前选择的招牌属性是否从 Composition 一路传到 Gemini 输入，并确认失败发生在哪个边界。只修复有任务记录或分阶段日志支持的根因；不为定位问题重复发起付费生成，也不放宽 QA。

## 验收标准

1. 修改有效属性后，浏览器请求中的结构化 `spec`、提示词 hash 和幂等键都对应新属性。
2. 持久化 job 的 `manifest.spec` 与提交时的有效 `spec` 一致。
3. 失败时保存明确的安全 `error_code` 与 `trace_id`，前一张已保存图片仍为当前结果。
4. 成功时当前结果指向新 job，结果图能看出用户选择的招牌类型、材料、颜色和灯光属性。
5. 本地验证不重复调用付费模型；真实效果仅在负责人授权的一次真实生成或已有结果上验收。

## 当前实现链路（INFERRED：依据仓库代码）

1. 浏览器冻结当前 Composition 的 `spec`、招牌位置和夜间开关，向 `/api/projects/{projectId}/mockup/generation` 提交命令与幂等键。
2. HTTP 层验证登录和请求，按 `spec` 生成 DAY/NIGHT 提示词并计算命令 hash，调用 `start_mockup_generation` 后调度后台 job。
3. 数据库保存 job、属性快照、提示词、hash 和 `trace_id`。
4. worker 领取 job，读取原图/擦除底图与 artwork，规范化图片，调用 Gemini；随后检查图片比例、场景结构和夜景灯光，通过后存储结果并完成 job。
5. 只有 job 成功完成后才更新当前生成结果指针；失败会保留之前的当前图片。
6. 前端收到 `FAILED` 或 `MANUAL_REVIEW` 后统一显示通用失败文案，因此文案本身不包含实际根因。

## 已有诊断证据

- **本地代码观察：** HTTP 与 worker 已按 `traceId`、job ID 记录分阶段日志，含阶段名、安全错误码和耗时。阶段包括请求校验/登录/start RPC、claim、blob 读取、图片规范化、provider、QA、storage、complete、readback/sign。
- **实现推断：** 错误码可把失败范围缩小到输入/资源、模型请求或模型输出、系统 QA、对象存储、完成写回等环节；只有对应 job 的 `error_code` 和相同 `trace_id` 的运行日志才能确定本次失败点。
- **尚缺证据：** 当前没有负责人提供的失败 job 行或部署日志，因而不能判定本次是 provider、QA、storage、数据库写回还是模型属性执行偏差。不能把任一代码路径列为已确认根因。
- **已有本地证据（2026-11-01 任务记录）：** 针对 generation 输入、HTTP、worker 的定向测试通过；这些测试证明本地接口传递链，不代表真实失败 job 的根因或真实图片质量已通过。
- **本轮本地验证（2026-11-02）：** `pnpm --filter @signflow/web exec vitest run src/lib/projects/mockup-generation-http.test.ts`，退出码 0，12 项通过。日志用例确认失败记录带安全错误码和 traceId，且不记录 actor、提示词、artwork 或原始异常内容；该测试不连接云端，也不调用 Gemini。

## 负责人只读诊断

运行 [`owner-task26-failure-diagnostic.sql`](./owner-task26-failure-diagnostic.sql)，回传最近相关 job 的 `id、sign_id、photo_version_id、status、error_code、trace_id、spec 字段、run_seconds、day_result_saved、night_result_saved、current_saved_job_id`。然后按 `trace_id` 在部署日志中查第一条 failed stage，并回传该 stage、耗时和安全错误码。不要回传提示词、图片、资产路径、身份或密钥。

若 SQL 没有对应失败 job，则回传浏览器请求状态码与响应中的 `traceId`；这表示失败发生在 job 持久化之前，应按 HTTP 阶段日志定位。

## 下一步

拿到现存失败任务的 SQL 行和对应 stage 日志后，对比失败 job 与上一条成功 job 的属性快照/hash，定位确切边界；再做最小修复和无付费回归验证。完成前保持 `IN_PROGRESS`，不提交新的 Gemini 请求。

## 本轮补充诊断（2026-11-03）

- **已观察：** 本地 3000 服务收到一次 generation POST，启动 RPC 阶段以 `MOCKUP_COMMAND_INVALID` 返回 409，耗时 1483ms，`jobId` 为空；任务未写入 job，也未进入 worker/Gemini。
- **代码观察：** 表约束、`private.start_mockup_generation` 和 `generateMockupImage` provider adapter 都拒绝超过 12,000 字符的 DAY/NIGHT prompt。一个本地属性组合的原样模板生成 NIGHT prompt 为 13,200 字符；这是可能触发上述校验的输入，但该长度尚未从失败请求本身读回，因此保留为 `INFERRED`。
- **另一种可触发同一错误的情况：** schema 82 的旧 start RPC 会把 `p_cleanup_version_id is null` 判为 `MOCKUP_COMMAND_INVALID`；Task 40 的 schema 89 才允许不经 Cleanup 直接生成。云端 schema 89 是否已部署仍未核实，所以还不能把这次 Sign 1 失败单独归因于 12,000 上限。若 Sign 1 的云端任务确实带 `cleanupVersionId: null` 且 schema 89 未应用，缺少 Cleanup 就会是直接原因。
- **修复范围：** 保持提示词模板不变；移除 provider adapter 的长度拒绝；新增 `supabase/schemas/91_mockup_prompt_limit_removal.sql` 与前滚迁移 `20261103090001_mockup_prompt_limit_removal.sql`，移除数据库最大长度、保留非空检查。云端执行状态尚未确认。
- **下一动作：** 运行本地合同测试；负责人按 [`mockup prompt 长度限制移除 rollout`](./owner-mockup-prompt-limit-removal-rollout-2026-11-03.md) 手动 dry-run/push 并运行后检。后检同时确认 schema 89 的 no-Cleanup prerequisite 已部署。仍不重复提交付费生成；只有在获准的真实验收后才更新为 `DONE`。

## 本轮补充诊断（2026-11-04）

- **OBSERVED（本地代码）：** 当前照片的 Composition 草稿被读取后构成 `spec`；`generationIdempotencyKey` 将 `spec` 和生成提示词一并纳入 SHA-256 输入。HTTP 层按提交的 `spec` 构造 DAY/NIGHT 提示词及命令 hash，start RPC 接收完整 command，worker 从已冻结的 job 输入读取提示词。成功新 job 才推进当前生成指针。
- **LOCALLY VERIFIED：** 增加了“只改 face color 会改变幂等键”的输入测试，以及“改变颜色会改变送入 start job 的 spec、提示词和 command hash”的 HTTP 测试；相关生成输入与 HTTP 测试共 24 项通过。Provider 的超长提示词原样提交测试 9/9 通过。修正 provider 测试 mock 的请求参数类型后，Web typecheck、定向 ESLint 和相关文件 Prettier 均通过。测试使用 fake `startJob`/scheduler，不调用 Gemini。
- **INFERRED（尚非本次真实图片根因）：** 本地链路未发现属性值必然被旧快照覆盖。质量检查不比较生成图中的招牌材质/颜色/几何与所选属性，因此 Gemini 即使返回近似旧样式的图片，也可能被接受。这是已知 QA 覆盖缺口，不能仅凭它断言用户那次失败或“外观不变”的原因。
- **仍需证据：** 真实失败 job 的安全 `error_code/trace_id` 和首个失败阶段仍缺失；若任务成功但效果未变，还需对比前后 `manifest.spec`、command hash、DAY/NIGHT 结果 hash 及 current pointer。只有这些现存记录能分辨输入未变、模型返回近似/相同图像、QA/保存失败。不得为了诊断重新触发付费生成。
- **下一步：** 负责人提供既有失败 job 的去敏只读字段及 trace 首失败阶段；若是成功但视觉不服从，由现有图片和输入快照做人工核对。当前仍为 `IN_PROGRESS`。

## 决策记录

- 2026-10-31：先追踪输入 → 提示词/hash → start RPC → worker → provider/QA/storage → 完成与当前指针；不基于通用 UI 文案猜测根因。
- 2026-11-01：代码链路检查未证明具体 defect；等待现存失败 job 的安全错误码和 trace 日志，不重复付费生成。
- 2026-11-02：核实前端将所有终态失败折叠为通用文案；worker 与 HTTP 已有分阶段安全日志。扩充只读 SQL 输出运行耗时、日/夜结果是否已保存和当前成功 job 指针，便于区分 provider、QA、存储/回写阶段及旧图是否保持当前。
- 2026-11-02：重新运行 HTTP 诊断日志测试 12/12 通过；没有对应生产 job 的 `error_code + trace_id`，不据此猜测或修改生成逻辑。
- 2026-11-03：观察到 start RPC 409 `MOCKUP_COMMAND_INVALID` 且无 job；按产品要求不缩短 prompt，准备移除数据库 12,000 字符上限的前滚迁移。
