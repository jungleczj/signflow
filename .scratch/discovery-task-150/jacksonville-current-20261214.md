# Jacksonville 当前固定来源检查，2026-12-14

OBSERVED：quota可用，本轮实际执行了当前日健康检查；来源21/v1仍未跑通。已有登记源 `us-fl-jacksonville-epics-search`（region19、DIRECTORY）及配置hash与12/13最近registry一致，距本次检查少于24小时；权限仍REVIEW_REQUIRED。昨日唯一终态是DNS错误，不是已知403或robots禁止，因此进行了当前日一次固定origin检查。

主入口01:32:53至01:33:23 UTC止于 `gaierror`，发生于robots之前公共DNS地址校验，实际HTTP请求0、响应0。另一独立官方流程说明origin也在robots前DNS失败，01:33:51 UTC结束；没有把它当查询接口恢复。这两条终态无存量进程等待、无原HTTP快照，详情/Contacts/附件、同店招牌核对全部NOT_RUN，记录与联系人计数null。

未重试同一入口、未指定IP/替换DNS/改代理、未借web等其它工具绕过采集器的DNS/robots门。未使用登录、密钥、Cookie、付费服务、云端/租户写入或外联。两个实际程序使用的HTTP预算为2+3，但均未发出HTTP。原失败报告保留未覆盖。

首版主入口输出了一个未执行的31日计划窗口（11/14至12/15 exclusive），不是实际查询证据。日期边界现已修正到严格30日11/15至12/15 exclusive，离线actual同时保留原输出和修正范围；没有为了改计划窗口重复网络检查。后续真正查询必须先验证原始提交/接受日期及当前状态，不能用Intake标签、签发日或更新时间替代。原页面、真实字段和申请记录均未读取，本包不宣称某字段已核实或零商机。

下一解除条件：当前DNS恢复并允许正常robots之后，再运行新的日期捕获目录，沿显式公开同源脚本定位申请列表与详情接口；实际近期商业装修和门店用途→同地址/suite/实体招牌申请→原件Contacts/Documents。不自动将未提交草稿或无门店用途的商业工程发布。原件姓名/角色/电话邮箱原样关联，不将代理申请人升为采购人。

验证：`python3 -B .scratch/discovery-task-150/jacksonville-current-20261214.verify.py` exit0，核对版本/hash、UTC真实终态、零HTTP/原快照、null计数和NOT_RUN边界，只证明停止行为，不证明记录级接通。文件范围仅本包，Root负责共享台账/云/Git。任务150继续IN_PROGRESS。
