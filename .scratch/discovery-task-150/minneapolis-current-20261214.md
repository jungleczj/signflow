# Minneapolis 目录到申请配方语义核查，2026-12-14

OBSERVED：复用已入库381/v1、region47 DIRECTORY（35a7865目录包）的284条官方metadata，没有重新抓目录。当前新3GET为官方robots404、plan-review和ProjectDox说明页200，不读取受限数据origin。当前城市仍未跑通；申请/商机/联系人数量为未知，不是0。robots404错误正文达到既有transport的100001字节错误体上限，保存的hash只证明实际捕获的字节，不称完整错误原件；按缺失robots的一般策略允许正常读取，不把错误HTML当策略解析。

本次把目录中的关键误用点固化为可重复、带hash的审查程序：

- CCS_Permits发布说明明确解释IssueDate是审批与缴费完成后的签发时间，CompleteDate是完工检查时间。说明没有ApplyDate/AppliedDate/ApplicationDate/ReceivedDate；actual.json将applicationDateField保持null。这个结论仅限已发布字段说明，不声称实际物理schema绝对没有申请日。
- 字段ApplicantName在说明中混合承包商/申请人/业主含义，FullName是物业业主；只能按原角色保存，不提升为店老板或采购。说明没有专用电话/邮箱；未取实际schema、原字段值、Contacts或附件，联系方式存在性保持UNKNOWN。
- Commercial类包括公寓、学校及办公室，不能直接当店面商机；必须未来实际读取Comments并核经营用途，随后同地址/单元核招牌需求与匹配。目录modified不是装修申请日。
- 当前[官方plan-review页](https://www.minneapolismn.gov/business-services/licenses-permits-inspections/construction-permits/building-safety/plan-review/)确认计划审查先于许可签发；[ProjectDox说明](https://www.minneapolismn.gov/business-services/licenses-permits-inspections/construction-permits/projectdox/)描述邮件申请后由市方发送ProjectDox链接。没有观察到匿名ProjectDox记录搜索，不尝试绕过邀请/登录。

OUR DESIGN：此包提出确定性的配方阻断判定，状态BLOCKED_FOR_CURRENT_APPLICATION_SCANNING、recordFetchAllowed=false，不生成会错误使用IssueDate的扫描recipe，不修改source381或原始档案。服务真实origin历史robots403仍不重试，也不借Hub下载端点/索引/第三方镜像读取同份受限记录。固定来源中的联系人栏/公开附件路径尚未发现，均NOT_RUN。

验证：`python3 -B .scratch/discovery-task-150/minneapolis-current-20261214.review.py` → exit0；离线核源381身份/版本/路由、旧feed及新3响应的URL/hash/UTC/robots、三类metadata篡改拒绝、当前包AST。原件均私存0700/0600，脚本只打印脱敏聚合，没有个人值/秘密/认证/云写/共享代码/UI/Git更改。本包只证明日期/角色/可见访问边界，不能证明全国或本城市核心链路通过。

未闭合Owner Root：须在允许读取的官方独立申请来源发现实际提交时间及当前门店工程，并完成原件详情、联系人、附件和同店招牌核对。可读目录与CC0披露并不解除技术访问限制；未执行不能当原件没有联系人。若考虑替代来源，需新来源证据和版本化注册，不能替换旧证据或放宽申请时间。
