# NOLA 四条候选：身份与独立招牌核查

OBSERVED；2026-12-09；仅只读证据。输入为主代理已完成的 source335 与4条候选；原申请响应hash为 `d4c8ebe027a7336c243760ea93f2a98a2c5b8684a5b17ee9489de7c4586b66a2`，本包没有重新抓取申请feed。登记地区 `US:LA:CITY:NEW_ORLEANS` 已对照registry194；没有修改共享代码、数据库、Auth、台账、UI、来源激活或外联。

结果：12/12次正常公开HTTP，8次200、3次正常302、1次robots404。发现2个可交回审查的固定来源候选：官方营业执照Socrata渠道，以及OneStop正常匿名搜索链路。**4条候选本次租户仍UNKNOWN；待审招牌覆盖未闭合；没有有效联系人发布。**

## 官方主体与业务电话渠道

[Occupational Business Licenses](https://data.nola.gov/Economy-and-Workforce/Occupational-Business-Licenses/hjcd-grvu) 元数据和实际记录均200。字段包含商名、行业、营业执照号、开始日期、门店地址/unit、公开业务电话。没有读取 `ownername`，没有拿登记主体、物业业主或设计师自动充当采购人。

按4条已有装修记录的街号与街名逐项限定查询，读到4条历史登记；2个候选地址有标准化文本同址记录，3条登记带业务电话。**全部登记开始日期早于2026，不能单独证明本次入驻。** 电话值仅保存私有原始响应；可达性、采购职责、当前租户归属、独立联系方式佐证、组织suppression、WhatsApp和LinkedIn均未核验。两个查询范围无登记的地址保留“所查范围未找到”，不写成没有商家/没有联系人。

本数据集 `licenseId` 为空，不能借用旧issued feed的CC0声明。主代理既有City Policy135证据可供注册审查；本包只有公开读取证据，不自行赋予重用权、自动外联或来源激活权限。新来源建议及原始hash见同名JSON `source_candidates`。

## 独立招牌范围

向已登记的 [rcm3-fn58 issued feed](https://data.nola.gov/resource/rcm3-fn58.json) 发出一次独立查询：4个原始官方地址大小写标准化、Sign类型、全部公开日期，不套用装修30天截断。HTTP200返回空数组；只证明该**精确地址字符串与该已签发feed的所查范围未匹配**。

没有查询 `aib5-en5t` 的不承诺覆盖Sign类型来制造空结果，没有将issued查询当pending查询。当前pending为 `NOT_RUN`；地址别名、门牌范围、楼栋、suite、经营实体、源延迟和完整性仍待核。不存在“未申请招牌”或“尚未选供应商”的结论；同店招牌记录将来找到只作风险/降分核验，不自动排除装修线索。

## OneStop实际公开搜索

[OneStop](https://onestopapp.nola.gov/) robots404、首页200。首页公开按钮实际使用 `__doPostBack('ctl00$btnSearch','')`，提供名称/编号/地址搜索；[AdvancedSearch](https://onestopapp.nola.gov/AdvancedSearch.aspx) 则302指向登录，已停止该高级入口，未登录或绕过。

按真实首页表单提交一条现有许可编号，使用它提供的隐藏表单字段。首次未保留匿名session时，搜索跳转后未得到有效搜索结果，未将它记为零记录。随后只用内存保持网站正常匿名session cookie，重新执行实际首页POST → 同源 `Search.aspx` 显式GET，获得200、页面实际结果数1，并从真实页面提取1个 `/Redirect.aspx` 记录链接。其公开 `ItemID` 已与输入记录核对一致；没有猜 `PrmtView` ref、枚举编号或调用脚本里的写接口。

精确真实记录链接在私有 `published-permit-links.private.json`，原结果HTML为seq12。预算至此用完，未读取该链接指向的详情，因此仍没有本次租户或pending sign事实。cookie只在两次公开读请求之间存在于内存，没有持久化或进入manifest。

## 原始证据与验证

私有目录：`private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209/`，0700；12个原始响应、请求manifest、街道查询URL、主体候选和逐候选结果均私有0600。manifest保留真实URL、UTC、状态、响应字节数/hash；公开JSON只保留安全URL路径、查询hash、计数、状态和响应hash，不含姓名、电话、邮箱或cookie。

| seq | 内容 | 状态 | 原始响应SHA256 |
| --- | --- | --- | --- |
| 1 | data.nola.gov robots | 200 | `068c7e8be20b86ec47b432cc8ed37f94c32254f66e4f527aa5140190fb1b08c2` |
| 2 | hjcd-grvu metadata | 200 | `accdd4182d232518b62a9c9a3ccf069230a92886efb852293efdf239741422f5` |
| 3 | 独立issued-sign范围 | 200 | `37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570` |
| 4 | 官方营业登记记录 | 200 | `c15c37fb9ffe49888682a54c05f686fd8c67e9b7f4bf2fed66d8f39cc760d31c` |
| 5 | OneStop robots | 404 | `dc1d54dab6ec8c00f70137927504e4f222c8395f10760b6beecfcfa94e08249f` |
| 6 | OneStop首页 | 200 | `94c9be5097ca79fed1c2b1c5312ad204e239c4f611e108b9776df7635f92e0a4` |
| 7 | AdvancedSearch登录边界 | 302 | `fb7d4881df920a85740a2e1fff1d7c00a47f090b3bd4c5d912d48b01b429b06f` |
| 8 | 首页实际引用公开脚本 | 200 | `b6926520bce92300e1ec84426656f1dd867740d44cbb712c5f57ef6cbd06326b` |
| 9–10 | 无session的实际搜索与GET | 302 / 200 | 见JSON；不作零结果结论 |
| 11–12 | 正常匿名session公开搜索与GET | 302 / 200 | seq12 `d921c3ecf704c43f124b5a864da9ab8787c23fbf93cb1d0b90d152d6ffb1209f` |

本轮网络均通过正常工具审批；恢复尝试成功，没有新的额度失败。未访问已拒绝的services2.arcgis.com、已404的jnee-epud或已有应用feed。离线验证逐一核对12原始响应字节数/hash/0600、目录0700、manifest0600、无cookie头日志、原始公开ItemID一致性、helper AST、公开产物无邮箱/secret模式；exit0。限定路径diff检查随后回读，不以这些检查代替未执行的详情、身份、联系人或pending sign验证。

未闭合项owner：Discovery identity owner / sign coverage owner。下一动作：沿本包真实公开记录链接读取首条详情，以正常匿名搜索继续其余3条，确认本次经营者后独立核验品牌站点及商务联系方式；另取得独立待审招牌记录范围并核对unit/实体。历史同址电话不发布，未知和冲突保持明确。本包不是任务150或阶段完成结论；主代理统一归档/注册/台账。
