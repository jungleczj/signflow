# #150 Anchorage 原件查询、Las Vegas 时效与NOLA增量，2026-12-13

OBSERVED：本轮没有新增商机或联系人，任务仍IN_PROGRESS。已在当前真实输入上完成Anchorage一条原件查询链和NOLA增量持久化，不将传输可用当商机确认。

Anchorage登记source4的匿名入口、申请号/地址表单已正常读取。地址表单明确要求Street Name，不用通配符或空地址伪造全城日期扫描。另读官方报告目录，沿真实HTML `base=https://www.muni.org/` 解析11月明细链接；最初摘要忽略base导致URL不正确，原摘要保留私有，实际PDF读取使用更正后的原链接，没有猜文件。原PDF第一次406明确是Accept MIME不匹配，随后仅按正常application/pdf读取200，原失败保留；UA/域名/认证和robots不变。

按PDF技能对原字节运行pdftotext，原报告是Issued 11/01–11/30，不能当装修申请日期。按其中一条Commercial改造许可号，普通匿名只读POST到实际表单，先取唯一ApplicationNumberLink再按原事件展开详情：完整链4HTTP成功，无登录、凭据或JS执行。匿名Cookie仅在内存，请求state不单独记录或输出，初始form脱敏快照不冒充原字节；原结果可能携带页面state，连同详情原字节仅在私有捕获。无随机ID、无猜测详情URL，唯一样本原许可号和表格按hash重放。

新dynamicportal_lookup纯函数限制精确官方地址、实际form/action/event、许可号格式、原结果唯一anchor，拒绝通配、个人/地址搜索、跨域、错编号及写事件。详情固定原字段解析器保留project/type/address/issued/description/status，不伪造applicationDate或联系人。真实详情签发11/12、状态Complete，缺提交日期，映射区无专用phone/email，Contacts/附件仍NOT_RUN；不形成近期销售机会。原报告Issued To没有被提升为老板或采购人。

Las Vegas登记source64旧入口301，按原跳转页面唯一公开新址读取遇403即停。独立官方自托管GIS虽可读，但实际ENTERED_YR值为BUILDING，签发年份完整聚合最新2022，按进入日期文本后缀26计数0；不是城市零商机，也未证明完整申请历史。仅字段/日期/类型统计，没有读取APPLICANT或联系值，不激活为当前申请源。

NOLA复用生产已提交source335/region37/revision3检查点，只读12/07–12/14七日重叠窗口，2HTTP完整16申请，门店规则候选0。实际归档1原数据页id307及1回执，CAS前移revision4到真实观察时刻2026-12-13T08:18:34.012752Z，不把未来窗口上界当已完成时刻；lastFullScan仍12/10不变。原SQL重复rawDelta/checkpointDelta均0，独立hash回读正确，商机总48和联系人不变。源码、原日期/源版本、范围和真实空候选原件均保留，未修改source或启用定时器。

验证：当前675联系人程序测试、6项新PDF/门户合同、workspace与diff检查通过。相邻verify.py从实际PDF原件重新提取、核唯一查询/详情、日期质量聚合及DB增量回执，输出actual.json。无可见UI改动、生产发布、邮件或AI调用。其它城市和申请原件三面仍未全部完成；OKC并行包门户在robots阶段URLError，官方指南已读但不作记录接通，代理额度中止后未继续相同失败路径。
