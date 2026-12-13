# #150 原件增量与盐湖城来源复核，2026-12-13

OBSERVED：本包没有发现新商机或新联系电话；任务150继续为 IN_PROGRESS。

奥斯汀 `austin_original_contacts.py` 从数据库导出的地区、最新来源版本、路由、已归档申请和本次原件凭证选择增量；原件输入改变、来源版本变化、缺少成功凭证或7天缓存到期才再次读取。选择不采用30天联系人截断。实际8条已归档申请均命中缓存，两次运行都跳过8、HTTP0、云写0。新读取分支已用合成原件验证同地址/日期/坐标、申请人/物业角色和电话、不评分；本次没有为了测试重复抓取真实原件。详情、联系人页、附件仍分别为 NOT_RUN。程序及4项单测被同工作区的 dade115 提交纳入，本包不改写该提交。

盐湖城登记来源321/v2先前传输失败，本次普通HTTPS恢复。5组私有捕获共15响应，经URL与内容hash去重11份。真实元数据34字段包含 `Applicant/Owner/ApplicantPhone/ApplicantEmail`，但本次仅读取字段定义和非个人聚合，未读取任何姓名、号码或邮箱值。4243条来源记录的最大 `AppliedDate` 是2025-04-03，近30天所查源为空；不能由此声称城市没有商机。日期别名仍不等于已验证的提交时间。

旧v2原样保留，精确归档v3（id378）、11原始HTTP快照、33映射、1地区路由。v3仍 PAUSED/REVIEW_REQUIRED，不激活、不授权联系人发布，固化过期标记供既有 readiness 程序读取。原命令重放0新增；独立读回11/11原hash，商机总48条未变、联系人写0、租户/Auth/外联写0。新版本与原始快照不可变。组织范围是共享公开研究档案 NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE，actor和幂等键见prepare及计划。

首次政策网页406的原文明确为 MIME Accept 不匹配，保留原响应后只改为普通 `Accept: text/html`；UA、域名、认证不变。新 `read_html` 继承相同robots、origin、请求预算和403/429停止门。旧robots404按通常缺省策略允许读取，不冒充官方商业再利用授权。沿官方目录公开链接查的两个替代permit点层无申请日期、描述和联系人字段，未查询其记录，不能当成当前申请替代源。

验证：`PYTHONPATH=scripts/contacts python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py'` → exit0 / 636项；`node scripts/verify-workspace.mjs` → exit0。`python3 -B .scratch/discovery-task-150/slc-austin-20261213.verify.py` 验证原捕获、版本边界、精确写入、重复回执和实际缓存；结果为相邻 actual.json。没有可见UI变化、生产发布、付费调用或新增依赖。

剩余解除条件：Root须找到允许读取且日期和阶段已核实的盐湖城当前申请来源，或恢复原源更新，随后逐条核门店用途、同店招牌申请及详情/联系人/附件。Phoenix新门户目前只得到加载/CSS错误，浏览器工具不可用，仍 NOT_RUN。现有6条早期城市执行路径不因本包变成7条。其他地区和外部联系人仍需实际核验，元数据与原件参考电话不证明采购权限。
