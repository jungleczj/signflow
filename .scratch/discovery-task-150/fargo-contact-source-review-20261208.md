# Fargo 联系人来源只读审查（2026-12-08）

OBSERVED / IN_REVIEW。此文是任务150的证据材料，不是平行台账；主代理负责云端、许可、唯一任务台账和最终提交。本包仅核查 PickUp USA Fitness 的 Fargo 主体与公开商务联系来源，不代表全国完成。无数据库、租户、Auth、外联、付费调用或产品/UI变更。

## 合同与预检

输入为主代理已核验的 Fargo 计划门店及既存品牌原始响应。输出为两个适用固定渠道的真实访问结果、可供主代理审查登记的地域化来源候选，以及不含人物或联系方式的结论。两个渠道独立并发，文件只写本报告同名 JSON 和指定私有目录；主代理独占共享台账与云写。品牌原有请求预算不再消耗。

初始缺口：Fargo 法律经营主体、具名当地经营者和可交叉核验联系方式均未证明。验收要求真实请求、原始字节/hash/UTC、403立即停止、查询未执行显式保留，以及品牌跨地点链接拒配。

## 实际证据

| 固定渠道                                                                      | 原始访问                                                                                                                 | 查询状态 | 结论与边界                                                                                  |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------- |
| [ND FirstStop 企业搜索入口候选](https://firststop.sos.nd.gov/search/business) | [robots](https://firststop.sos.nd.gov/robots.txt) 于 12:50:36Z 返回 HTTP403                                              | NOT_RUN  | 立即停止，未请求商家搜索；访问尝试 UNAVAILABLE，结果数 null。入口路径的业务查询行为未验证。 |
| [FMWF Chamber 公开目录入口](https://business.fmwfchamber.com/list)            | [robots](https://business.fmwfchamber.com/robots.txt) 于 12:50:36Z 返回 HTTP200、允许目标；目录于 12:50:37Z 返回 HTTP403 | NOT_RUN  | 立即停止，未提交商家查询；访问尝试 UNAVAILABLE，结果数 null。                               |

两次初始沙箱 robots 请求在传输层失败、未收到HTTP；受控网络重试后取得上述原始响应。没有换UA、登录、验证码、搜索索引或镜像绕过限制。403不证明无企业登记或无会员。

原始响应 SHA256（完整UTC在JSON）：

- FirstStop robots：`a124eaa2dae63bd641b10d0791660f76000603b364edbb1587bf0f27ddf539e6`。
- Chamber robots：`a03de5335e1d92a508fde2a114f4e26f84c65482e3bc9ca2d82d39c7b1fb3bad`。
- Chamber目录：`ede9389138981f6f0dd79900645900208e1210de74c72dcc696017021726d2d3`。

## 既存品牌证据复核

未新增品牌网络请求。逐字节SHA256复核 [Fargo页](https://www.pickupusafitness.com/locations/fargo-nd) 与 [locations页](https://www.pickupusafitness.com/locations) 的既存原件均匹配。Fargo页标 Coming soon，locator支持目标门店；两个页面只能计同一品牌发布者一组身份证据。Fargo LocalBusiness 的 telephone 字段为空；两页无tel/mailto链接，未取得可归属Fargo门店的公开联系方式。

已保存链接中的 Facebook 指向其他城市，拒绝与Fargo混配；Instagram仅为全品牌渠道，不能认定当地经营者或采购人。两页未见WhatsApp或LinkedIn公示链接；社媒主页没有执行读取，账号存在与否仍UNKNOWN，未从电话号码构造链接。

## 来源候选与未闭合项

OUR DESIGN / 审查建议：本包JSON给出 `contact:nd-firststop-business-search` 与 `contact:fmwf-chamber-public-directory` 两个地域化来源候选，分别复用现有 state-business-registry/chamber-directory 渠道；按URL与原发布者去重。两者建议PAUSED、REVIEW_REQUIRED、sampleReadable=false，不提升VERIFIED/ACTIVE。未由本包写入数据库；不能把JSON当作已动态登记。

新联系人候选0、达到发布门0。法律经营主体、当地经营者、采购权限、号码可达性、供应商选择保持UNKNOWN；组织suppression须在真实租户采用时另核。原许可和品牌门店匹配不替代联系人发布门。

Owner：任务150主代理。影响：不能宣称已找到当地买方，不能以本包启动真实外联。解除条件：获准的原始登记/名录可读，或其他独立且获准的本次经营主体/联系方式证据通过既有交叉核验门。下一动作：主代理审查后将两条受限地域来源及真实访问结果通过现有动态目录归档；独立可访问的加盟/本地开店渠道须另记预算与权限，不能用于绕过上述403。

## 验证与产物

私有证据：`private/discovery-contact-review-20261205/task150-fargo-contact-source-review-20261208/`；既存品牌原件仍在原目录。`review.py`记录实际只读抓取，`inspect_saved.py`仅作本地解析，`assemble.py`生成安全JSON，`verify.py`核对全部hash/访问停止/元数据和输出约束。精确命令、退出状态和产物hash见本包JSON及 `validation.json`。本包不自行改台账或提交共享任务；由主代理汇合后完成。
