# Albuquerque 固定公开来源核验 — 2026-12-08

OBSERVED / 只读研究证据包；地区 `US:NM:CITY:ALBUQUERQUE`。本包未修改产品、台账、数据库、Auth、租户或 UI；未外联、付费调用、安装依赖、提交或推送。主代理负责任务150的统一台账、来源去重、审查和集成。

核心输入是既有 `us-nm-albuquerque-permit-application-search` 与官方在线服务说明；可验证输出是官方已发布的固定数据/报表/联系人来源入口、正常 HTTPS 读取结果和不可读取边界。该包独占当前同名前缀研究文件及对应私有目录，不写其他文件；许可研究与联系人来源研究按请求预算串行，避免共享请求清单竞态。这里没有 UI 改动，Vuely 对标和五视口门不适用；对照仓库 `AGENTS.md`、`CONTEXT.md`、安全规则、第一阶段合同及 `docs/technical/discovery-source-contact-archive.md` 执行。

## 结论

- 12/12 次直接请求（保守包含 robots、元数据和目录入口），7 次 HTTP 200，5 次网络/TLS 失败；另有4次仅用于导航的网络搜索。没有向失败 robots 所属主机发送许可/商家记录请求。
- **近期真实装修申请数量、合格门店数量、联系人查找结果均为未读取/未知，不是零。** 无记录可筛，30天申请日期、用途、同址同单元招牌申请、主体和联系人交叉验证均未执行。
- 官网目录确实发布了 Building Permits 与 Business Registration 固定文件入口；当前数据主机 robots TLS 失败。商业申请与商业签发是官网分别链接的报表，不能混用。
- Hispano Chamber 官方网站公开目录页可读；其链接的实际会员地图目录尚未检查 robots/条款或读取会员记录。页眉/页脚中的电话和邮箱没有当成商家联系人。

## 实际读取

| seq | 入口 | 结果 | 可证明的范围 |
| --- | --- | --- | --- |
| 1–2 | [CABQ robots](https://www.cabq.gov/robots.txt)、[ABQ Data目录](https://www.cabq.gov/abq-data/abq-data) | 200 / 200 | 官网发布 Building Permits 和 Business Registration 文件入口；目录描述后者包含商名、地址、登记类别、当前状态 |
| 3–4 | [data.cabq.gov robots](https://data.cabq.gov/robots.txt) | 两次网络失败；第二次 TLS unexpected EOF | 两次后停止；没有降级 HTTP、关闭 TLS 校验或读文件 |
| 5 | [市府 GIS robots](https://abqgis01.cabq.gov/robots.txt) | TLS unexpected EOF | 没有继续读 GIS layer/query |
| 6–7 | [官方 Forms/Reports 页面](https://www.cabq.gov/planning/building-safety-division/building-safety-forms-reports-permit-searches)、[报告主机 robots](https://publicreports.cabq.gov/robots.txt) | 200 / TLS unexpected EOF | 官网页面确实分开链接 `new_Commercial_applications`、`new_Commercial_permits`、`AddAlt_Commercial_permits`，另有 All Permit Data 与 sign_permits；未读任何报表记录 |
| 8 | 搜索索引中的旧商会目录主机 robots | TLS 证书 hostname mismatch | 不绕过证书；该旧索引主机不能成为已验证来源 |
| 9–11 | [Hispano Chamber robots](https://www.ahcnm.org/robots.txt)、[官网](https://www.ahcnm.org/)、[公开目录页](https://www.ahcnm.org/directory) | 均200 | 官网链接 `/directory`，目录页链接 Chamber Organizer 会员地图目录；没有登录成员区 |
| 12 | [CABQ 数据使用条款](https://www.cabq.gov/abq-data/abq-data-disclaimer-1) | 200 | 数据按现状提供，完整性/时效无保证，衍生应用有指定声明要求，市府保留终止使用等权利；许可仍需对应来源核验 |

OBSERVED（仅搜索索引摘录，非当前接口实读）：市府 GIS 的 Building Permits layer 展示 `DateIssued`，标题覆盖2009–2025。该线索没有本轮端点原始响应，不能标为当前申请数据接入，不作为申请日期字段映射。

## 可交回主代理的固定来源候选

机器可读候选在同名 JSON 的 `source_candidates`，保留地区、渠道、来源URL、官方发现页、独立发布者归属、读法、权限、robots序号、可读性、缺口。全部不建议 ACTIVE；不是数据库已登记事实。

1. 市府 `new_Commercial_applications` Cognos 官方公开报表：**官方链接已观察，记录不可用**。精确公开URL从seq6原始HTML提取，JSON中完整保留，没有猜CSS内部API。表名说明它是商业申请报表，但字段、时效和刷新频率未知。
2. [Building Permits](https://data.cabq.gov/business/buildingpermits/)：**官方链接已观察，记录不可用**。没有把目录说明或网页爬取时间当成申请日期。
3. [Business Registration](https://data.cabq.gov/business/busregistration/)：**本地官方身份来源已识别，记录不可用**。历史登记或同址均不能单独证明本次租户；尚无联系人或采购角色证据。
4. [Hispano Chamber公开目录](https://www.ahcnm.org/directory)：**DISCOVERED，目录入口可读，会员记录未读**。确切下游URL为官网所链接的 `https://www.chamberorganizer.com/members/googlemaps/google_maps.php?mode=wide&orgcode=AHCC`。下一次须先核该主机robots/条款，按公开目录读取；无需进入成员登录区。WhatsApp、LinkedIn、电话归属、采购权限、可达性与外联同意均未验证。

## 私有证据与验证

原始目录：`private/discovery-contact-review-20261205/task150-albuquerque-fixed-20261208/`（0700）。`requests.json` 及12个原始响应体均0600，逐条保存原URL、UTC观察时间、状态、字节数、SHA256、错误类型；失败空响应的SHA256只证明空字节，并非来源内容hash。公开研究JSON无姓名、号码、邮箱、租户信息或token。原始HTML可能含来源页脚等公开联系信息，留在私有目录。

实际命令：运行同名前缀 `.py` 的12次预算化GET；网络命令均获正常工具审批、使用已知正常HTTPS代理。每次失败按原状态保留，未绕过robots、登录、验证码、403/429、TLS或其他访问控制。来源字段未核验不映射。

离线定向验证命令为本轮Python摘要生成/检查：校验请求计数≤12、12个响应字节数及SHA256、目录0700、响应/manifest0600、执行脚本AST解析；exit 0，所有检查true。最终JSON解析、未知数量保持null、公开产物邮箱/secret模式检查，以及限定路径 `git diff --check` 均exit 0；响应manifest无Set-Cookie头。没有以普通业务测试替代原始证据核验。

缺口 owner 为 Discovery data owner / contact source owner。解除条件：通过正常TLS和robots门读取真实申请记录，核准申请日期、类别、scope、地址/unit、分页与条款，再按近30天实际申请筛门店；读取商会真实会员资料并与该次入驻主体交叉验证。下一动作可从官网明确发布的申请报表恢复；原数据主机恢复之前不重试、不降级、不把未知显示为零。该研究包不构成任务150或阶段完成。
