# CR-008 — Project Workspace 采用 4+1 动态导航

- **日期：** 2026-09-17
- **状态：** ACCEPTED
- **决策人：** Product Owner
- **影响范围：** Phase 2 Project Workspace、后续 Survey/Mockup/Pricing/Proposal/Signature/Handoff UI

## 背景

原 Phase 2 计划把 `Details → Codes → Survey → Concepts → Pricing → Proposal → Bilateral Signatures → Handoff` 八个领域检查点直接映射为一级 Stepper。逐帧复核 Vuely 后，可直接观察到的顶层导航只有 `Project Details → Site Survey → Sign Mockups → Proposal`。Product Owner 判定八个同级导航会把后台状态机复杂度强加给用户，形成不可接受的认知负担。

八个领域产物仍有不同输入、权限、版本、不变量和失败边界，不能在领域模型中合并；但领域状态门不等于八个用户页面。

## 决策

Project Workspace 的用户可见导航采用 **4+1 动态阶段**：

1. `Details`：Project identity、地址/地图、Contacts、Surveyor、Signs 与 Codes。
2. `Survey`：现场证据、照片、测量、校准和 readiness。
3. `Mockups`：Concepts、版本比较、选定方案与 `VISUAL_ONLY` 状态。
4. `Proposal`：Pricing、Quote、Proposal Web/PDF、Seller + Client Signatures。
5. `Handoff`：仅在双方签署形成 `ExecutedAgreement` 后加入顶层导航并成为可用阶段。

在 `Handoff` 出现前，Proposal 阶段必须明确显示 `Next: Production handoff after execution`，避免用户不知道后续流程。未执行协议时直接访问 Handoff 深链不得返回假成功或空白页；应回到/聚焦 Proposal，并显示阻塞原因和下一动作。

## 保留的内部检查点

Workflow Core 继续保留并审计八个内部里程碑：

```text
details_complete
→ codes_ready
→ survey_complete
→ concept_selected
→ pricing_frozen
→ proposal_published
→ agreement_executed
→ handoff_released
```

内部里程碑决定 blocker、版本和事件，不直接等同于一级导航：

- `Details` 映射 `details_complete`、`codes_ready`。
- `Survey` 映射 `survey_complete`。
- `Mockups` 映射 `concept_selected`。
- `Proposal` 映射 `pricing_frozen`、`proposal_published`、`agreement_executed`。
- `Handoff` 映射 `handoff_released`。

## 不变量

- `Codes` 合并到 Details 的信息架构，不取消法规问题、来源、人工确认或审计事实。
- `Pricing` 合并到 Proposal 的用户任务面，不合并 `QuoteVersion` 与 `ProposalVersion` 的领域边界。
- `Signatures` 合并到 Proposal 的用户任务面，不放宽 Seller 先签、Client 后签、双方缺一不可和内容变化后失效重签规则。
- `Handoff` 仍是独立不可变产物；没有 `ExecutedAgreement` 不得发布。
- 无参考尺寸和参考线的 Mockup 仍为 `VISUAL_ONLY`，不得进入 firm quote。
- 4+1 导航不改变 manual、Opportunity conversion、CRM import 汇入同一 Project Workspace 的合同。
- Phase 2 页面与函数必须从已完成的 Phase 1 Opportunities 和共享应用壳层扩展并链接，禁止作为孤立 demo、独立导航或替代壳层。

## 响应式与状态

- Desktop 显示四个常驻阶段；执行后显示第五个 `Handoff`。`Handoff` 的内容页标题是 `Production handoff`；发布事件保持 `handoff_released`。
- Tablet/Mobile 显示当前阶段和可展开阶段列表，不横向压缩标签。
- 每个阶段使用 `complete/current/available/blocked` 文本、图标和 checklist，不只依赖颜色。
- 子里程碑和阻塞原因在当前阶段内容区展示，不重新生成八项顶栏。

## 验证影响

- UI contract/E2E 必须断言执行前一级导航数为 `4`、执行后为 `5`。
- 必须覆盖 Proposal 内 Pricing、发布和双方签署三个子状态，以及 Handoff 深链阻塞。
- Workflow Core contract tests 继续覆盖八个内部里程碑和原有版本/签署/Handoff 不变量。
- 2026-09-18 Product Owner 对渲染后的 Option B 的验收授权本地 Tasks 1–9 进入真实实现；可见第五项标签保持 `Handoff`，不改为 `Production`。该验收不授权任何云端 Supabase mutation；仍不得由研发代理执行云端 DDL、DML、migration、数据修正或 Auth 写入。
