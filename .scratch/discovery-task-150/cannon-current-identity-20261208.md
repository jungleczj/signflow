# Cannon 当前经营主体只读核查（2026-12-08）

OBSERVED / IN_REVIEW。证据材料，不另建任务台账。目标为 `2026-156125 PR / folder13812621` 的本次 office→restaurant 入驻主体；不把旧同址商家、物业或设计人员绑定为当前经营者。新HTTP请求12/12（含robots/元数据），已封顶停止；无DB、台账、产品代码、外联或付费操作。

## 真正改变下一动作的结果

当前主体及有效联系人仍未找到，但新增了一条可复用的官方早期主体查询路径：TABC公开数据同时提供现有地址、拟议地址及申请提交日。以后查餐厅时应同时覆盖拟议地址，而非只查已发证商家。本轮该商业地址查询为0，只是此源/时点/地址表达的未匹配；不证明没有餐厅或没有酒类计划。

同时纠正旧TDLR覆盖标签：旧请求只填门牌号和城市，不是完整街道。新完整街道查询为0；门牌号/城市控制查询只返回一条2010历史候选，仍不能证明本次入驻。县DBA入口已真实返回403，停止该来源；不继续改路径或经镜像尝试。

## 固定来源与实测

| 路径 | 观察结果 | 结论边界 |
| --- | --- | --- |
| [Austin PR](https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13812621) | 1条，In Review，申请日2026-12-02；状态日2026-12-07；scope含office和restaurant；无tenant列 | owner/other角色不是当前租户证明；更新时间不刷新装修信号时效。 |
| [Austin施工](https://data.austintexas.gov/resource/3syk-w9eu.json) | 同址8条，2026申请0条，原始响应hash与旧证据一致 | 仅所查精确地址表达与公开feed，不是全系统或变体地址零施工。 |
| [Texas销售税](https://data.texas.gov/resource/3kx8-uryv.json) | 仍为旧4组登记ID，2026新申请/首销0；本轮16次本地PR角色与税务名称比较均未匹配 | 旧汽车、foodtruck或其他同址经营不能证明当前餐厅；未发布或误绑其联系渠道。 |
| [Travis县DBA索引](https://www.tccsearch.org/) | robots200允许，入口403 | 访问UNAVAILABLE；商家查询NOT_RUN；零后续请求。 |
| [TABC官方公开源](https://data.texas.gov/dataset/TABC-License-Information/7hf9-qc9f/data) | 元数据更新时间2026-12-07T13:39:07Z；既有/拟议地址OR查询0条，limit101未截断 | 新增的固定查询路径可用；尚无阳性商家与联系人交叉验证，不激活来源或发布联系人。 |
| [TDLR公开搜索](https://www.tdlr.texas.gov/TABS/Search/SearchProjects) | 完整街道0；门牌号/城市控制1条历史候选，预计开工年2010 | 不把旧房号搜索称为同街道精确核查；历史候选未绑定当前入驻。 |

逐请求完整URL、UTC、状态、SHA256与私有原件路径见本包JSON。每origin累计：data.texas.gov 4、data.austintexas.gov 3、www.tccsearch.org 2、www.tdlr.texas.gov 3。禁自动重定向，故没有未计数的跟随请求。403后没有继续该origin。

## 复用与权限边界

既有Cannon原件、县DBA/TABC指导页和本地比较均复用，不重新抓历史广搜、旧商家、water名单或历史zoning。ABC详情已有PAUSED/NOT_ALLOWED记录，本轮不请求；LoopNet既有robots禁止，本轮不请求；此前TexasAPI个人名查询被auto-review拒绝，本轮仍NOT_RUN，不发送个人名。仅把公开商业地址/既定城市过滤条件发给官方源。请求预算与原始文件均保留，未覆盖旧响应。

本包提供TABC与县DBA两个固定来源候选给主代理审查；没有实际动态登记到DB，不能称渠道已ACTIVE。TABC的字段与合法读取仅证明路径，不代表联系发现成功；县DBA建议PAUSED。

## 未闭合项与下一验证

法律主体、当前店名、采购权限、可达性、供应商选择均UNKNOWN；新联系人候选0、达到发布门0。当前主体未确立，官网/社媒后续为NOT_RUN，不猜域名、邮箱或WhatsApp。

Owner：任务150主代理。影响：不能发布本次餐厅的买方或启动外联。解除条件：出现绑定本次2026转换的原始租户/DBA/经营地点证据，再核官网、社媒与独立联系方式。下一动作：复用本包明确的PR、税务、TABC拟议地址、TDLR完整街道/控制查询条件，等新原始观察版本；不再追旧同址商家或重复受限入口。需要新一轮观察时另记预算和immutable版本，本包不建立自动监控。

## 验证与产物

采集脚本为本包同名 `.py`，固定12次硬上限并保存逐次请求；`phase1`、`tabc-query`、`tdlr-query`、`tdlr-house-query` 为实际网络命令。私有目录 `private/discovery-contact-review-20261205/task150-cannon-current-identity-20261208/` 保存12份原始响应、请求清单、TDLR公开地址表单、既有输入hash及本地交叉比较。`verify.py` 核对hash、预算、robots、403后零请求、PII不进入公开产物与原件未变。精确验证命令/退出状态见 `validation.json`。主代理汇合后负责唯一台账与任务提交。
