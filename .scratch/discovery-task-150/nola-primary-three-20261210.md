# New Orleans 三条许可原件链路实测

OBSERVED / 2026-12-11。本包范围仅为新 `nola_public_search.py`、合成测试、本证据族和独占私有捕获目录；未改共享调度、schema、台账、Git、DB、来源状态或 UI。Root 负责后续集成、唯一台账及本地版本。实际请求和原文值只在 `private/discovery-contact-review-20261205/task150-nola-primary-three-20261210/`；[安全摘要](./nola-primary-three-20261210.json)及[验证证据](./nola-primary-three-20261210.verification.json)不含实际姓名、电话或邮箱。

## 实际输入与读取终态

OBSERVED：从既有私有 packet 读取 source335/v1 的三个原始 `recordId`（1125714 / 1125686 / 1127554）、精确 permit number、地址与 unit，不重新抓取申请源。恢复前本包没有私有 requests 或待完成工具 session；首次沙箱 DNS 失败发生于 HTTP 之前，0 次请求的失败终态已保留，随后获得所需网络权限执行同一公开流程。

实际使用24次请求：正常匿名首页表单与原始隐藏字段 → 已发布的只读 `__doPostBack` Search POST → 正常 Search.aspx → 结果内实际 Redirect.aspx anchor → 正常 PrmtView.aspx。只使用默认代理和同一公开域名，不登录、不打开 AdvancedSearch、不执行业务写操作。3条详情均 HTTP200；搜索的原始 ItemID、地址与详情实际 ref 标题全部匹配。所有24次的终态均已落盘，没有待执行请求。

| 原始 recordId | 详情 | 原始角色/主体 | 原件显式电话/邮箱 | 公开附件 |
|---|---|---|---|---|
| 1125714 | READ，实际 ref/site 匹配 | Contractors 表中的1个 CONTRACTOR | 0 / 0 | 当前返回页面 NO_VISIBLE_LINKS |
| 1125686 | READ，实际 ref/site 匹配 | 当前映射字段无主体 | 0 / 0 | 可见 DocRedirect 控制；PDF不完整，NOT_RUN_INCOMPLETE_DOCUMENT |
| 1127554 | READ，实际 ref/site 匹配 | Contractors 表中的1个 CONTRACTOR | 0 / 0 | 当前返回页面 NO_VISIBLE_LINKS |

“0电话/邮箱”仅对应本次实际读取并映射的详情字段，不是外部来源或未读附件已查完。两个主体保留 CONTRACTOR 和原始 `Contractors` 标签，采购权限、可达性、供应商状态未知；不评分、不推老板/采购人。政府页脚帮助邮箱及电话没有提取为目标联系人。

## 真实附件、失败与预算边界

OBSERVED：1125686 原件实际 `Existing Documents:` 区块中有 `DocRedirect` 控制。当前原件页面发布的 `/bundles/onestop` 已正常读取，确认该函数在当前 `vDir=/` 配置下打开公开 `/GetDocument.aspx?DocID=…`；DocID只从实际控件读取，不猜文档 ID 或私有 API。

- 第16次为一次普通网络 `URLError`，尚无401/403/429；已结束该进程并保留失败，前两条成功详情从已保存的脱敏捕获离线恢复，没有重复搜索。第三条随后正常读取成功。
- 第23次公开文档 HTTP200，但读取达到4,000,001字节哨兵。该PDF片段不完整，不能称完整原始响应；最初手工附件分支漏检查客户端上限，随后已修正程序并追加 `capture-corrections.private.json`，明确撤销该捕获的完整原件 hash/proof 标记，改为 captured prefix hash。片段字节保持不变，不送 PRIMARY_ARCHIVE。
- 第24次只对同一已发布公开文件做一次客户端上限调整（4MB→32MB），下载在读取阶段 `IncompleteRead` 失败。没有再尝试；24次总预算用尽。该失败未留存完整HTTP响应状态，不将其臆填为200或403。
- 已阅读当前 [PDF 技能](</Users/chenzhijiang/.codex/plugins/cache/openai-primary-runtime/pdf/26.1209.12334/skills/pdf/SKILL.md>)。旧技能路径失效后找到当前版本。仅对已保存片段本地运行 `pdfinfo` 和 `pdftotext -f 1 -l 3 -layout`：均 exit1；片段缺 `%%EOF`，文本文件未生成。因此没有附件联系人/页码可验证，不冒充 NOT_FOUND、附件已查完或密码/权限已确认。

## 原始证据与隐藏状态边界

OBSERVED：3条详情均包含 ASP.NET 隐藏 state。按 Root 已确认的现有 Accela 边界，Cookie/提交表单 state 仅内存，页面保存 redacted bytes；`originalResponseHash` 与 `storedBodyHash` / `redactedHash` 分列，所有详情 `rawProofReady=false`。不把脱敏详情作为当前数据库 PRIMARY_APPLICATION_RECORD 精确原件证明，不宣称联系人已入库或发布。

两个早期主体在中断后从已保存脱敏捕获重新提取，明确标记 `RECOMPUTED_FROM_REDACTED_CAPTURE`，其字段 offsets 相对存储的脱敏字节；第三条在实际响应内存中提取，offsets 相对原响应。字段 selector、原响应hash和存储hash各自保留，不混用。实际隐藏 state 不能落在安全输出、源码或 fixture 中；验证检查所有持久捕获的隐藏字段，非空 opaque 值为0。私有文件 mode0600、目录0700。

一次诊断把 Contractors 表首列值误当表头输出了实际公司名称；已停止该诊断、不重复该值，也未写入安全报告或源码。后续诊断只输出字段结构和计数；已完成两个真实主体值对全部本包源码/安全证据的泄漏检查，匹配数0。

## 可重复程序与当前验证

OUR DESIGN：`read_nola_permits(targets, *, transport, capture, request_limit<=24, readonly_post_authorized=True, published_results=None)` 注入网络 facade 与 capture。只有实际观察的表单action、同源302和记录/地址匹配的实际anchor可继续；401/403/429、登录、验证码或越界立即终止。网络错误保留已完成目标；预算未覆盖的目标/附件保持 NOT_RUN。显式 saved search capture continuation 验证存储hash与记录后仅继续实际链接，不重复 Search POST。

`extract_nola_detail` 复用既有原始字段 extractor，并补充 Contacts 表与实际 Contractors 的 Name/License 表。`document_script_url` / `published_document_urls` 只在当前实际发布脚本及 `vDir=/` 可验证时解析真实可见控件；未知/脱敏配置不猜下载路径。普通市府footer不解析为主体，缺字段不启用外部搜索。

OBSERVED：实现前9项合成测试因缺能力失败，随后实际参数修正、partial保留、Contractors表和实际文档控件均增加失败检查后实现；当前15项定向测试通过。当前完整 contacts suite 通过，精确数量及退出状态以[日志](./nola-primary-three-20261210.contacts.txt)和验证JSON为准；这不能代替真实原件证明、组织suppression或成员读取。语法/尾空白、存储hash、权限、24次终态、原始角色/无渠道推断检查通过。

本地重放验证：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nola-primary-three-20261210.verify.py`。在线harness默认拒绝已存在运行目录；历史显式续读旗标受精确终态与请求数保护，当前24次预算下均拒绝重开，禁止为演示重跑再次发请求。

未闭合项 owner Root / Discovery contact owner：附件不完整与脱敏页面 proof 门均保留；下一动作是按已核实原始承包商角色和本次门店范围执行固定外部渠道补缺，或另行明确新的附件读取预算/原件proof合同。不能将承包商姓名当买方，也不能把尚未执行的外部渠道记为已查完。任务150总体仍由 Root 跟踪，不以本包替代全国闭环。
