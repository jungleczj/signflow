# Boise source29 — 2026-12-12

OBSERVED: **正常公开导航已到达官方规范入口HTTP200；近期申请、门店装修及原件联系面仍未读取。** robots302不是403，首页的可选登录区也不是所有公开信息必须登录的证明。本包没有放行自动采集、改来源权限、猜API或生成虚构结果。

## 当前合同与旧结论复核

所给DB元数据快照的Boise地区25、source29/v1 `us-id-boise-building-search`，kind APPLICATION，DISCOVER路由，status VERIFIED、permission REVIEW_REQUIRED，endpoint为空。只读任务独占本名前缀与私有目录；没有共享代码、台账、数据库、Git、账户、付费、提交申请或外联动作。

旧matrix把239,124字节、HTTP200的Building入口标为TECHNICAL_CONTROL；本次未找到该精确原文，不能重新确认该标签。已有旧robots缓存是79,718字节的**门户HTML**，并非有效robots策略。其可见文本有无账号可看有限信息说明，没有观察到access-denied/captcha；这些事实不证明Building表单可执行，也不证明所有联系人/附件匿名可看。Accela通用“An error has occurred”图片alt不能单独当故障或权限拦截。

## 本轮真实导航

| 序号 | 实际正常GET                                                  | 响应                | 证据与边界                                                                                       |
| ---- | ------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------ |
| 1    | `https://permits.cityofboise.org/robots.txt`                 | 302，168字节        | 原响应体实际公开href为同源 `/CitizenAccess`。没有自动跟随；不是403，也没有解析成Disallow/Allow。 |
| 2    | `https://permits.cityofboise.org/CitizenAccess`              | 301，181字节        | Root明确允许两次公开导航GET后读取；真实Location为 `/citizenaccess/Default.aspx`，不是推测路径。  |
| 3    | `https://permits.cityofboise.org/citizenaccess/Default.aspx` | 200，81,011原始字节 | 按确切Location正常GET，实际可见未登录可看有限信息的说明；不包含申请搜索或记录读取。              |

在第2与第3步之间，我误写过一个尾斜杠路径。本包的observed-location guard在HTTP前拒绝该命令，exit1；没有请求发出。随后使用记录中的确切Location完成剩余获准GET，未改弱守卫。Root授权仅用于入口/公开Terms/匿名说明，**不授权记录、POST或把HTML当robots**；两次导航额度已用完，本包不再请求。

所有实际GET使用现有本地7897代理、固定 `SignFlow-public-source-review/1.0` User-Agent、严格TLS和无自动redirect；无其他ACA租户、镜像、凭证或节点替换。原始UTC、状态、byte count和hash保存在[同名JSON](./boise-fixed-source-20261212.json)。三次响应是302/301/200；不能把任何一次叫403、硬拒绝或网络失败。

## 公开范围：已经观察到与仍未知

实际200首页明确允许无账号查看有限信息。没有观察到所有读取都需登录、access-denied或验证码挑战。首页公开的同源iframe是可选login-panel，本包未请求它。登录入口的存在不提升为强制登录；反过来，“有限信息”也不等于完整公开数据授权。

匿名基本summary、具名Contacts、电话邮箱、公开附件分别仍 **NOT_VERIFIED**。公开Terms内容没有取得；robots仍是跳到应用的未解决策略，不能伪造无robots文件404或允许规则。source29/v1的REVIEW_REQUIRED保持。

官方搜索索引还展示原Building搜索页面的Received、In Review、Issued等状态，以及Start Date/End Date和姓名/企业搜索控件；这些是 **WEB_SEARCH_INDEX_ONLY**，不是真实记录状态或申请日期语义。Start Date尚未证明为Received/Applied，不能用它或签发日制造近30天申请。索引中的“BLD Building Permits Received”“Commercial Permits Under Review”只是公开报表名称线索，本包没有读取参数/字段/报表行，不猜内部接口。

## 原字节与隐藏状态

302/301响应体完整保留，hash可核。200入口含隐藏表单状态，已在持久化前清空；原响应hash与存储副本hash分列，**入口rawProofReady=false**。这份副本可以复核公开文字/结构，不能冒充字节完整的原件或联系人归档证明。保存副本的非空hidden值为0，没有cookie头、opaque token或联系人值进入日志/报告。

私有目录 `private/discovery-contact-review-20261205/boise-fixed-source-20261212/` 为0700，所有文件0600。未知申请/店铺/角色/电话邮箱/附件计数均为null，不是0；相同店铺Sign核查NOT_CHECKED，招牌需求、采购权限、可达性及供应商状态UNKNOWN。

## 下一门与提案

[提案](./boise-fixed-source-20261212.source-proposal.json) 仅保留已观察canonical导航，没有新版本、scan/Accela/primary配方、字段映射或激活建议。既有Building URL和APPLICATION类型不变。公开页面可达不是来源已经接通，更不是全国任务150完成。

Owner Root / 来源访问与Discovery数据负责人。影响：已纠正把302/可选登录/通用错误图误作硬拒绝的风险，但尚无近期门店申请及原件联系路径。解除条件是Root审阅实际公开Terms与robots重定向边界，再核正常Building表单公开只读动作、真正申请日期、待审覆盖/分页，最后逐条绑定记录/地址/单元、角色/电话邮箱和Details/Contacts/附件。不能用其他租户、API猜测或共享门变更替代。

本轮共 **3/8次正常GET**，另1次本地守卫拒绝、0HTTP；搜索POST/记录请求/激活均0。官方web搜索一次、两个query仅用于导航，未用索引记录冒充实际行。Vuely/五视口门不适用，因为没有UI变更。[捕获helper](./boise-fixed-source-20261212.read.py)、[离线verifier](./boise-fixed-source-20261212.verify.py)；当前验证命令与退出状态记录于JSON。

OBSERVED verification: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/boise-fixed-source-20261212.verify.py` → **exit0/PASS**。核验确切来源/路由、302/301/200链、保存hash、0700/0600、隐藏状态清空、未知计数和零副作用。最终Prettier与范围内whitespace检查exit0。错误尾斜杠命令exit1仅为本地守卫拒绝，0HTTP；三个实际capture命令exit0不等于申请/联系人接入成功。
