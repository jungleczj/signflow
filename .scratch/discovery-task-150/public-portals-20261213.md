# #150 公开门户记录入口续查，2026-12-13

OBSERVED：本包新增商机0、联系人0，任务仍 IN_PROGRESS。Des Moines 的真实记录查询没有通过，不计作第7个城市。

独立origin并行2读取，18次实际普通HTTP捕获保存在私有0700/0600目录。Louisville官方指南返回403后停止；Wilmington robots302未通过，没有访问记录页。Huntington可读公开表单，但公开类型下拉只列住宅与Certificate of Occupancy，未提交查询，不拿住宅或CO替代目标商业装修申请。

Des Moines登记source36的公开Angular首页、3个同源公开JS包与匿名GET查询条件实际200。条件真实包含Permit/Plan的ApplyDateFrom/To，不用issue/update刷新申请日期。初版日志在首包成功后遇到本地hash摘要KeyError，原响应已保留；修正摘要后只读剩余2包，未重复首包。公开包中的用户认证、支付、申请写接口未调用，第三方CDN未访问。

最小只读POST程序仅允许 `/api/energov/search/search`、SearchModule=All且FilterModule限定Permit/Plan、有界30/31天、最多100页/每页100、无按人检索。它继承既有robots/HTTPS/DNS公共地址/origin/不跟随跳转/401-403-429停止/预算门，无凭据、Cookie或付费调用。本次实际只测Permit一页一条。

第一次记录搜索HTTP500。随后原公开JS明确表明，界面发送前把Permit模块映射为All+Permit过滤；按该真实代码校正并保留初始响应后第二次仍HTTP500，均为通用错误JSON，无记录。这两次请求体hash不同，原HTTP方法、请求体、requestHash、响应hash分别保存；不能因响应相同而把不同查询证据合并。达到两次失败后停止该接口，没有再测Plan、扩大范围、换凭据或重试参数。

OUR DESIGN：公开查询合同与安全门为后续共同平台复用的代码；实际匿名记录读取、申请日期语义、当前门店用途、同店招牌、详情/联系人/附件仍未通过。它未接入自动扫描、未激活来源、未写数据库或向前端增加虚假数据。官方data.dsm.city目录和Minneapolis CCS公开数据是后续替代方案线索，尚未请求，不能作可用数据源宣称。解除条件为找到允许且当前可读的正式报告/数据服务或原接口恢复，并完成真实记录和原始角色验证。

验证：4项初始红测1失败→5项定向及transport门合计6通过；全联系人程序641项通过，workspace通过，diff检查通过。相邻verifier重放18个原始hash、UTC、请求体和失败后停止边界，生成actual.json。没有UI变化、云写、生产发布或联系人采购权限推断。
