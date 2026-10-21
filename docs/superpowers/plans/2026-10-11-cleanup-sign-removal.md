# Cleanup 自动招牌擦除、背景补全与还原

最新执行状态（2026-10-18，后续授权）：Product Owner 已手动执行 Interactions 检测迁移，并将同一评测总上限提高至 US$7。新的前滚迁移 `20261018113000_cleanup_seven_dollar_budget.sql` 已本地生成、**尚待负责人手动执行**；它只提升原 scope 的共享上限，保留历史任务和单次费用。Web 预算门已同步。完整 Web 771 tests 通过，DB 静态套件有一项既有 Project composition 失败。没有付费调用或云端写；待迁移结果和只读资格核验后，最多按预算门发起一次真实 DETECT，再验证补全、对比、Apply/Original。状态 `IN_REVIEW`；详见 [验证记录](../../../.scratch/cleanup-sign-removal/verification.md)。

预算安全补充：并行审查发现原 claim 只锁当前 route，不能保证三路共享预算在跨 route 并发下串行。74 前滚现同时让 claim 按固定顺序锁三条 Registry row、锁后复核，再发放付费 lease；静态合同已先红后绿，云端并发行为仍待负责人执行后实测。真实评测仅单 worker、单次提交，不以静态测试替代生产预算门。

最新执行状态（2026-10-18）：本轮依已批准计划把 DETECT 适配器改为 Gemini Interactions 结构化图像分割；只改检测，不重做补全/UI。新前滚迁移 `20261018101829_cleanup_interactions_detection.sql` 已生成，须 Product Owner 手工执行；本地 Web 771 tests、类型、定向 lint 与新 SQL 合同通过，完整 DB 静态门有一项既有 Project composition 失败。未运行付费请求、云端写或 Playwright；现有 US$6 预算保守预留约 US$5.40，下一次 DETECT 需 US$0.90，真实前后效果仍未验证。状态 `IN_REVIEW`；Owner：Product Owner 执行迁移，Tech Lead 核账并在预算资格恢复后执行一次真实验收。详见 [验证记录](../../../.scratch/cleanup-sign-removal/verification.md)。

最新执行状态（2026-10-17）：Product Owner 后续批准真实评测，总硬上限 US$6，覆盖下文较早的“不发起付费调用”文字。真实 DETECT 至 job19 仍未产出候选图；60 秒供应商调用超时的本地修正及仅改 DETECT Registry 到 180 秒的前滚迁移已备，等待负责人手动执行。现有预算资格拒绝下一次 DETECT，未取得真实前后图片、Apply/Original 验收；不标记完成。详见 [付费 E2E 台账](../../../.scratch/cleanup-sign-removal/paid-e2e-2026-10-13.md)。

状态：IN_PROGRESS；开始：2026-10-11（Asia/Shanghai）。用户已批准执行，随后撤回付费评测授权：本轮不发起付费调用，费用 US$0；效果由用户自行测试。禁止云端写、禁止代理运行迁移，暂不运行 Playwright。

最新启动合同（2026-10-11，替代“用户自行测试也遵守同一生产模型审批门”）：PO 明确批准 pending 模型仅用于本人主动效果评测，随后要求接通、启动 worker。主线新增 scoped Registry 配置和独立 queue/claim；账号/组织/最长 24h、授权后新任务双重校验，模型状态及 evaluated_at 不改变。代理不调用付费模型、不处理历史任务、不执行云端 SQL。等待当前登录身份及负责人手动执行 64/65 新前滚迁移/配置；此时尚未启动。独立审查由已有 cleanup_schema agent 只读检查，主线负责实现与本地验证，不共享数据库写面。全量 Web 当前实测 682 tests 通过；DB 权限/并发、供应商效果、视觉与 PO 验收未闭合，不标 DONE。

## 已批准任务合同

仅移除当前 Sign 的文字、Logo、背板/箱体、专属支架及直接相关投影。其它 Sign、建筑、门窗、海报与反射保持不变；背景只能作合理视觉补全，不声称恢复被遮挡事实。

整页 Mockup 保持现有布局、真实照片与紧凑 Cleanup 对话框。主 Cleanup 自动检测；歧义候选人工确认；可以调整 remove/keep 选区和进一步修正。真实候选图用同尺寸叠层和竖线比较，支持左右拖动、触控、键盘；Apply 才启用。Original 恢复首次 Cleanup 前版本，保留此前 Survey 处理与测量，以及不可变 Cleanup 历史。

2026-10-11 用户最新补充确认（替代上文人工调整选区方案）：**首次擦除与进一步修正全部由图像大模型自动识别，不保留任何用户框选入口**。唯一非歧义候选自动载入；多个/不确定候选只确认目标，不画选区。修正检测同时输入当前结果与冻结基线，按指定残留/纹理/接缝目标定位。GENERATE/REFINE 仅引用已持久化的 detectionJobId/candidateId，服务端取回选区，拒绝客户端自行提交 remove/keep 区域。不在页面 mount 时自动调用付费模型；不能在真实评测前承诺任意照片 100% 定位成功。

业务写携带组织、actor、幂等键及 expected revision；长任务独立执行，取消/还原/源版本变化后迟到结果不能自动成为活动底图。结果必须验证授权区外像素零差；所有模型仍须通过固定评测后才可启用生产。无凭据/未批准时明确禁用，不假成功。生成结果不覆盖 Survey 照片，不提升校准等级，不改变活动照片数；更新 Mockup/Project 摘要与草稿可用性，已发布 Proposal/Handoff 不追改。

## 依赖与并行文件所有权

| 任务                   | 所有权                                                                                 | 输入 / 输出                                                        | 汇合门                                      |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------- |
| 数据契约与 SQL         | schema agent：新增 schema、机械生成的新 migration、DB 合同测试及手动执行 runbook       | session/job/version、revision、命令和 worker RPC                   | 主线确认 API 字段；SQL 静态门；用户手动执行 |
| 原图保护与模型处理     | processing agent：新增 cleanup-processing*.ts/test、现有 protected-region-qa*.ts/test  | 规范化 remove/keep polygons；原始/候选字节 → 无损局部合成及精确 QA | 真像素测试；主线接线                        |
| 整页 UI                | UI agent：mockup editor TSX/CSS/test 与新增 cleanup UI 组件/test                       | 主线提供 session client；画布选区/对比/Original                    | 不运行浏览器；组件/纯交互测试，视觉门待用户 |
| 主线 API/worker/读模型 | root：新增 cleanup-session-contract/client/http/worker/port 等；现有依赖和必要入口接线 | SQL / processor / UI 接口                                          | 全 web 回归、类型、lint、build、独立审查    |

接口基线：新 `/api/projects/:projectId/mockup/cleanup-session` GET/POST；写操作 `DETECT | GENERATE | REFINE | APPLY | RESTORE | CANCEL`，`signId, photoVersionId, sessionId?, expectedRevision, cleanupVersionId?, jobId?, removeMask?, keepMask?, correctionGoal?`。选区为 normalized 0–1 polygon 列表；keep 优先。初次 DETECT 使用 revision=0；结果包含 `sessionId, revision, jobId, status, activeCleanupVersionId, replayed`。session/read 与 schema 字段在 root/SQL agent 汇合时冻结，不改变旧 cleanup 接口的调用合同。

## 顺序

1. 固定契约，先写 failing check；schema 从事实源机械生成前滚 SQL，不修改已部署 migration。
2. 独立实现 SQL、像素处理与 UI，主线 API/worker 同步推进。
3. 接线并验证取消/重放/冲突、保护区、还原、源版本和上下游语义。
4. SQL 人工执行；只接通功能，不运行付费评测。生产模型批准门保持不变，用户自行测试效果不代表已通过固定评测。
5. 逐条记录当前 diff 证据、未通过项、owner 和下一动作；未获得持久化、视觉、真实模型评测证据不标 DONE。

## 决策与进度

- 使用当前工作树：现有未提交实现是必要依赖，新 worktree 无这些依赖；保留所有非本轮改动，不提交/push。
- 用户已批准方案及执行；不再要求重复设计。先把聊天合同与研究记录落到仓库，UI/真实副作用阶段门不被批准执行所替代。
- 仓库要求独立写面并行，优先于技能的串行实现建议。各 agent 不再分派 agent；主线负责集成与审查。
- 评测供应商候选不代表 primary/fallback 批准。本轮不新增供应商、依赖或生产批准配置。

## 集成进度（2026-10-11）

### 文字 Cleanup 与修复箭头分离 — 当前补充任务合同

用户最新参考要求：主文字按钮明确点击后，自动 DETECT → 唯一非歧义目标 GENERATE（已有清理结果则 REFINE）；不自动打开修复对话框、不要求二次 Clean。只有箭头打开修复选项；多目标只确认候选，不允许手工选区。保留既有 Apply/Discard 的不可变活动底图合同，用画布上的紧凑操作直接决定，竖线对比与 Original 不变。自动推进 intent 只活在本次明确点击中，刷新/重新进入不能重新触发模型；任一失败、取消、版本变化或组件卸载停止。

范围：主线拥有 cleanup-controls-session、automatic-flow 与定向测试；另因检测候选不支持结构化输出，新增 schema 63 与独立前滚迁移纠正 pending Registry 候选，绝不修改已部署 62。无新供应商、生产 model 批准或云端写。安全门仍要求已批准 registry、UI 验收与真实 worker。当前已观察两把 key 存在，但 CLEANUP_WORKER_ENABLED / CLEANUP_EDITOR_ACCEPTED 均未设置；不能只解灰按钮伪造可用。先 failing 自动推进测试，再最小接线、全 Web 回归、类型/lint 与记录。禁止 Playwright 与付费评测保持不变。

当前为 IN_REVIEW，未标 DONE/GO：整页自动检测/自动修正、真实双图比较、Apply/Original、异步 worker/provider、不可变 session/job/read contract、零 RGBA 保护区 QA、活动底图与 Project 摘要失效接线已实现。最新合同不接受手工选区；SQL 从 detection 证据取区。全 Web 本地回归 668 通过，类型和定向 lint 通过；新 SQL 7 静态合同通过，完整 DB 存一项既有失败。真实 DB/图像模型/五视口与独立审查证据未闭合，费用 0。详细命令、未满足项 owner/影响/下一动作见 [.scratch 验证记录](../../../.scratch/cleanup-sign-removal/verification.md) 和 [人工迁移 runbook](../../../.scratch/cleanup-sign-removal/cloud-runbook.md)。
