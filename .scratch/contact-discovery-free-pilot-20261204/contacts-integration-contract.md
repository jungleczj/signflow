# Contacts 多源接入合同

2026-12-04用户明确要求接入Contacts并继续扩展免费联系人来源。沿用已设计和既有Contacts表格，不重新设计页面；同一当前Discovery阶段继续，Follow-ups不启动。最短真实切片：当前商机原始事实→多源门店匹配→电话/邮箱/社媒渠道→Contacts可见并导出；采购权始终UNCONFIRMED。

## 并行预检与所有权

- 主智能体：`merchant-contact-types.ts`、现有service/runtime及新directory runtime/HTTP/API、源接入ADR与整体验证。复用原始事实回查和匹配逻辑；新增目录不能依赖OSM先命中。公共源与租户字段仅内存，禁止外联/持久联系人写入。
- 来源智能体：独占新 `scripts/contacts/directory_worker.py`、`requirements.txt`、`test_directory_worker.py`。持久stdin/stdout私有管道worker：公共区域身份索引仅内存一次加载，支持warm/status/lookup，查询有硬截止。输出只被父服务内存消费，不写stdout日志；stderr无PII。来源Overture+AllThePlaces，首次慢加载不阻塞旧OSM渠道。
- 联系人UI智能体：独占contact-read-model及测试、Contacts表格及测试/CSS、机会CSV导出及测试、merchant-contact-request及测试、merchant-contacts-lookup.tsx和新directory-contacts-lookup.tsx。只在Contacts原表格和原匹配区内新增社会渠道与额外来源进度，不改应用壳层/其它页面。需要挂载的父工作区位置交给主代理。
- 来源研究智能体：仅新 `.scratch/contact-discovery-free-pilot-20261204/additional-sources.md`，核验十余候选来源的实际免费读取/字段/许可和前置权限，不改产品、不开账户、不付费、不联系他人。
- 共享边界：OpportunityContactCandidate新增可选 `socialLinks: readonly {platform: 'FACEBOOK'|'INSTAGRAM'|'LINKEDIN'|'WHATSAPP'|'YOUTUBE'|'TIKTOK'|'X'; url:string}[]`。原phone/email兼容；仅社媒的BUSINESS_CHANNEL也可显示/选中/导出，仍UNVERIFIED、PUBLIC_SOURCE、UNCONFIRMED。目录渠道与官网渠道分别保留原provider provenance，不伪装成直接查社媒API。
- 新读端点 `/api/merchant-directory-contacts`：与旧端点同源限制/输入/预算/租户缓存隔离；准备中返回 `{pending:true,retryAfterMs:5000,results:[]}`，就绪返回 `{pending:false,results:MerchantContactResult[]}`。前端自动有限等待/重试、离开取消；保留已有结果，不让未就绪冒充无联系人。
- 新sourceKeys `merchant.overture`、`merchant.alltheplaces`，第一方仍 `merchant.official_website`；只认明确允许的源URL/许可/原始hash。联系人禁止联系仍硬拦截、跨来源同号码/邮箱不得解除。

## UI合同与验收

既有Vuely-first壳层、Contacts列表、选择/详情/导出保留。社媒标签是可查看的渠道入口，不自动发消息。先用虚构数据自动验证表格/键盘/五视口，再接真实公开只读结果；真实页面验证只输出计数，不保存PII截图/CSV/日志。

RED→最小实现→定向测试→应用lint/typecheck/build与必要现有套件→真实接口/Contacts可见/所选CSV验证。新来源按可读、仅链接、需授权、故障、无匹配分别报告；一个官网的多个页面或同一上游转载不能凑成独立来源数量。新增源生产依赖/许可/成本在ADR记录。用户本条无编号，不新建编号台账或混入本地提交。
