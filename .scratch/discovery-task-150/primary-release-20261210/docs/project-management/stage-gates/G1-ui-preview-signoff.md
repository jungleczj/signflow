# G1 UI 预接入验收单：Opportunity Discovery

- 状态：`IN_REVIEW`（2026-09-07 的 A/B/C 基线决策和 2026-09-09 单按钮 UI 签核继续有效；当前只剩第二款紧凑 A-06 透明 Logo 及其整页 visual baseline 待补充签核）
- 提交日期：2026-09-07
- 审核角色：Product Owner / Tech Lead
- 预览地址：`http://127.0.0.1:3018/opportunities`
- 数据状态：免登录路径使用冻结真实公共记录预览；认证路径已具备 749 条真实 Opportunity/Evidence，真实写门仅由 Product Owner 手动执行

## 本次只审核什么

1. Vuely-first 登录态应用壳层：导航、top bar、页面标题、内容密度、卡片、按钮、圆角、阴影、移动端底栏与 100–150ms 状态反馈。
2. SignFlow 新增机会发现流程：Map/List、搜索、分数筛选、排序、机会选择、详情 inspector、简明确定性总分、来源证据和唯一 `Create project` 操作。
3. 落地页到 `/opportunities` 的衔接，以及两处 canonical SignFlow Logo 一致性。
4. Preview、空、加载、错误、权限和来源禁用状态是否仍像同一产品。

## 自动预审证据

| 检查                                                      | 结果                                                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 五视口 1440×900 / 1280×720 / 768×1024 / 390×844 / 360×800 | `5/5 PASS`；已按用户第二张参考图的紧凑 A-06 透明 Logo 重建 golden，并独立稳定复跑通过；新增 Logo 差异待书面确认 |
| 当前候选横向溢出                                          | 五视口 `0/5`                                                                                                    |
| 当前候选 console/page error                               | 五视口 `0/5`                                                                                                    |
| 键盘、焦点恢复、Escape、Reduced Motion                    | `PASS`                                                                                                          |
| 冻结预览 G1-01～11                                        | `11/11 PASS`；G1-10 新基线已在五视口复验通过                                                                    |
| 内部登录链接/表单                                         | `0`                                                                                                             |
| 落地页入口与 Logo 合同                                    | `4/4 PASS`；三份 SVG 字节一致、背景节点 0、直接图片加载且使用版本化 URL                                         |

### 2026-09-14 当前候选复验

- 当前 Opportunity、工作流与质量浏览器门（排除必须双真实租户会话的 G1-12）为 `18/18 PASS`。
- G1-10 五视口为 `5/5 PASS`，horizontal overflow=`0/5`、console/page error=`0/5`；五份 golden SHA-256 与本单既有候选完全一致。
- 全仓 test、typecheck、lint、format、production build 与 `db:validate` 均退出 `0`。
- 四源同步改为 HTTP 可续跑批次：每批每源一页，尚未穷尽返回 `202`；G1-07B 已验证 `202→200` 后才刷新 Opportunity，不再要求单个 30 秒请求完成全量 bootstrap。
- 上述仅刷新自动技术证据，不代替 Product Owner 对紧凑透明 A-06 Logo 和整页 visual baseline 的书面接受，也不代替真实登录、性能或双租户门。

证据详见 [Phase 1 UI Evidence Map](../../ui-evidence/phase-1-opportunity-discovery.md) 与 [G1 自动验收补齐报告](../../../.scratch/phase-1-opportunity-discovery/g1-verification-report.md)。

## 需要产品负责人确认

- 决策 A：接受当前 Opportunity Discovery 的 Vuely-first 视觉、密度、响应式和动效方向。
- 决策 B：接受 Map/List、评分、来源证据和人工审核作为 SignFlow 的有意差异。
- 决策 C：授权在当前已审核 UI 上接入四个真实公共数据源、真实租户读写与 G1 实测。

三项全部接受后，本单记为 `ACCEPTED`，解除 Phase 1 真实功能接入门；这不等于 G1 最终通过。真实链路、安全、幂等、性能与 12/12 E2E 全部量化通过后，仍须再次停止并提交最终 G1 验收。

## 签核记录

- 2026-09-07：Product Owner / Tech Lead 明确回复“接受决策 ABC”。
- 决策 A：`ACCEPTED`
- 决策 B：`ACCEPTED`
- 决策 C：`ACCEPTED`
- 结果：解除 Phase 1 真实功能接入门，允许固化当前候选 visual baseline，并执行四源真实同步与 G1 实测；G1 最终阶段门仍为 `NO_GO`，直至全部量化条件通过并再次获得 Product Owner 验收。
- 2026-09-08：Product Owner 明确纠正 Logo 必须采用第二张参考图中的紧凑 App Icon 轮廓，且不得有白底；代码与五视口技术基线已更新并复跑通过。该视觉差异尚待 Product Owner 回复接受，因此本单临时回到 `IN_REVIEW`，不影响已接受的 A/B/C 产品与真实功能接入授权。
- 2026-09-09：Product Owner 明确回复“单按钮 UI 验收通过”；唯一 `Create project`、创建前字段 `0`、无 modal、点击一次确认和本地 `Open project` 预览状态记为 `ACCEPTED`。此签核不自动接受尚未明确确认的 Logo/整页 visual baseline，也不代表真实 Project 已创建。
