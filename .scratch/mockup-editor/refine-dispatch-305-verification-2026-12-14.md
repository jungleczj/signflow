# 实际 Refine 输入丢失与三次自动优化收尾

2026-12-14，证据说明；编号状态只维护既有唯一任务台账。

OBSERVED：Google Chrome 的既有登录会话在项目19/Sign50发起一次真实生成，任务113后由应用自动运行114/115/116；首轮65.36秒保存日夜图，后三轮分别65.70/71.34/69.60秒。首轮DAY程序QA通过，NIGHT未通过；全旅程没有达到全部七项加程序QA通过，不能称为稳定产图或整体1–2分钟验收通过。真实操作使用原生Google Chrome，不冒充Playwright；Playwright的Google Chrome仅用于隔离fixture。

OBSERVED：每轮数据库manifest保存了required={day:false,night:true}、旧日夜图和审核意见，但193重写claim_mockup_generation时覆盖掉184补充的refinement返回字段。四轮同模式出站文本hash完全相同，三个Refine都没有CURRENT_RENDER，实际重复走普通生成。完整8次最终请求和中文对照见[evaluation/actual-request-113-2026-12-14/README.md](evaluation/actual-request-113-2026-12-14/README.md)，内容来自真实调用点，不是事后按模板推算。

修复：202恢复完整冻结Refine数据和active membership检查，领取/过期统一五分钟；worker将真实程序QA失败码随保存结果归档，即使独立审核PASS，也能传给下一次修正。203复用取消命令，在父日夜全部实际加载后可停止自动链，保留同轮父图和意见；不撤回已发送的供应商调用。200服务端父链最多3次自动优化，false标志完整穿透客户端；相同保留图重新解码也可继续下一轮，旧图load不能授权新job。

按用户最新规则，204在第三次自动Refine仍未通过时，从初轮和三次优化的同scope完整配对中选择最优版本，保持MANUAL_REVIEW。先比较是否七项与程序QA全通过，再比较程序QA通过数、七项PASS数、明确FAIL数、置信度；同分保留较旧版本。冻结原始输入不改；另存automaticSelection的来源任务、图片与审核事实，后续手动Refine继承所选意见，已合格且原样复用的DAY不会重送。自动优化得到七项全过、置信度至少0.95且程序QA通过的图即可结束；手动优化继续保留严格的更高置信度替换规则。没有审核通过就不能伪装成审核成功；用户后续明确允许最优候选进入Proposal和新PDF，无需人工确认，不因此改变MANUAL_REVIEW事实或现场校准等级。

验证（均当前源码，退出0）：

- 8个app测试文件363项：worker155、client/server、七项review、workspace解析、项目概览与Proposal模型；日志`/private/tmp/signflow-latency.C9oYhp/integrated66.log`。包含程序QA失败但独立PASS时仍保存失败原因的行为测试。
- Google Chrome真实可执行文件的隔离fixture：三次auto/停止提醒/刷新不再调用，以及运行中取消保留父日夜，2/2通过，`chrome-refine66.log`。旧图绑定、五视口root取消在`chrome-flow55/56`验证。
- 201/202/203已获本次限定回滚预演批准，真实service_role调用claim/cancel、匿名/错误actor/错误pair拒绝、幂等取消与保图均通过，`refinement-preflight68.json`。首次新取消缺attemptNo违反旧约束，已补兼容字段，保留失败证据，未放宽约束。
- 用户新增204规则及限定回滚批准后，`best-selection-preflight70.json`验证第三次择优、无提前释放、不选缺失配对、保持MANUAL、原冻结输入不改、所选意见保留、合格DAY不重送、无第四次auto。首次模拟记录不符合REVIEWED/QA_FAILED旧约束，修正模拟构造后通过，未改变业务约束。
- 两次回滚后，151条历史、所有相关函数权限、项目19任务/attempt/正式指针/审计摘要与之前完全一致；0新增任务、0模型调用、0费用。
- web tsc、定向eslint退出0；`types67.log`、`lint69.log`。SQL机械生成及权限合同命令见`contracts70.log`。

发布边界：198/199/200此前已授权正式部署，生产历史151；201–204当前只做回滚测试，尚未正式迁移。工作区app改动尚待本地提交及隔离构建/成组发布。当前Chrome原窗口已不可定位（cgWindowNotFound），不会把数据库终态冒充浏览器最后一帧。后续每次实际请求的完整提示词需按最新用户要求持久保存在数据库后台；此前临时8请求捕获不能冒称已有持久记录功能。
