# NOLA 1125030：当前许可 → 配套营业申请真实公开链路

OBSERVED；2026-12-09；本阶段新增6/6次HTTP，前一阶段12次，累计18次。全部沿页面实际公开表单、实际记录链接和实际Location读取；没有重开高级搜索登录、猜ref/域名、访问Auth、绕过拒绝或写数据库。仅修改本包独占文件；原4候选、既有规则v1和历史报告未改。

**已将首条当前申请推进到当前经营主体与配套营业申请。当前可见页面有角色/实体名，没有商户电话或邮箱。其他3条未在本阶段核查；招牌需求、待审招牌覆盖、采购权限和供应商选择仍UNKNOWN。**

## 实际正常公开路径

1. 读取前一阶段搜索页面实际发布的 `Redirect.aspx` 记录链接，得到302。
2. 只跟其实际同源 `PrmtView.aspx` Location，得到200。描述明确标注申请人／租户，并将物业业主单独列出；本次经营实体与配套营业执照申请reference均直接出现在当前许可原文。
3. 以原文实际公示的配套reference提交首页真实匿名Search表单；只在内存保持正常匿名session cookie。302后显式读取实际同源 `Search.aspx`，200、实际结果1。
4. 从该结果页面提取真实 `Redirect.aspx` 链接，302后只跟实际同源 `LicView.aspx`，200。页面的 Business Trade Name 与 Legal Entity 字段有值；Legal Entity 与当前许可的租户实体相符，未匹配为物业业主实体。

完整URL链、source refs、UTC、请求方式、响应字节数/hash和角色原文仅私有保存于 `complete-chain.private.json`、`current-permit-role-claims.private.json` 与 `current-merchant-identity.private.json`。公开JSON固化相同工作流步骤，后续沿真实搜索结果和Location推进，不能由整数ID自行构造ref。

## 这条许可是否有联系人

| 当前返回页面 | 身份与角色 | 商户公开电话／邮箱 | 专门Contacts／Applicant栏 | 可见附件入口 |
| --- | --- | --- | --- | --- |
| 当前许可 PrmtView | 描述正文明确申请人／租户及本次实体；另列物业业主 | 未发现 | 本次HTML未见专门Contacts表或Applicant字段，角色来自描述正文 | 本次HTML未见 |
| 配套 LicView | 当前营业申请有Business Trade Name、Legal Entity等带标签字段，实体匹配当前租户 | 未发现 | 本次HTML未见专门Contacts表 | 本次HTML未见 |

两页各有政府portal支持邮箱，属于平台支持，**不是商户联系方式**。可见文本电话号码模式匹配为0，tel链接为0；无非政府邮箱。未跟随隐藏/aria-hidden/hp-link路径或触发联系人、收藏、编辑等写动作。这只描述本次实际返回的公开页面，不能推断未请求附件、登录态或其它记录是否另含联系方式。

此前历史营业登记的同址电话没有用来绑定本次租户。本阶段没有可供多源联系人门发布的商户联系值；主体更明确，不等于采购职责、可达性、外联许可或供应商未定。最终联系人发布数仍0。

## 实际scope需要主代理复审分类

OBSERVED：该条是办公室转零售用途；原文明确内部布置仅家具／陈设，未安排结构、管道、电气或外部工程。它是**明确租户／用途变化的研究候选**，不应宣传为实际施工装修，也不证明需要招牌许可或尚未选供应商。

OUR DESIGN：主代理沿当前真实新证据复审信号类别，必要时新增规则版本/前滚记录；本包不改旧v1快照、原4候选或历史报告，不自行发布新资格结论。

## 原始HTTP与验证

私有目录：`private/discovery-contact-review-20261205/task150-nola-detail-chain-20261209/`（0700）；6原始响应、真实URL链、source refs、角色/实体原文及私有提取均0600。沿用前阶段刚核验的OneStop robots404，保留原路径和hash出处，不将缓存核验伪作新增请求。

| seq | 实际公开路径 | 状态 | 响应SHA256 |
| --- | --- | --- | --- |
| 1 | 已发布Redirect链接 | 302 | `bc1a083f504448e507c104bd49f2759f206f254cee5fde430e3c6ec114cf31e9` |
| 2 | 实际PrmtView Location | 200 | `889d7f687d6b843d5ad918f5a027f2bbe5262031c4b07513352f89e57b485bf2` |
| 3 | 已公示配套reference的正常Search POST | 302 | `3633a986812bb2a5c013b6e5dbc91ee1050e1377c4f4222303317179b326635b` |
| 4 | 实际Search Location | 200 | `8854898df6e0ba0f5a6d164de2d8ead420e03787a052367b7a66f6d774cdfd6e` |
| 5 | 配套搜索结果的真实Redirect链接 | 302 | `ea2608262520176d984ae8b950631bfb4e977316eb9e99297945021d80c7d718` |
| 6 | 实际LicView Location | 200 | `ebab8608c4b03086639233bc2074a417a95753e4a1e198504ddc52f73c498424` |

已实际离线检查：6响应字节数/hash/0600、目录0700、manifest0600、同一允许origin、无登录/Advanced路径、预算6及累计18、helper AST、两页当前实体比对与公开phone/email模式扫描；exit0。公开产物邮箱/secret模式检查与限定路径diff检查在本包收尾执行，不代替未完成的商户官网、独立联系方式或其它3条验证。

Owner：Root / Discovery qualification owner复审类别；Discovery identity/contact owner继续商户官网原页面、独立联系方式、角色/地址和唯一最高发布门。当前真实trade name与legal entity在私有身份文件，后续先发现官网真实链接，不能猜域名。本包没有剩余HTTP预算，也没有宣称联系人或任务150完成。
