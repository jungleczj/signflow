# NYC lead40 官方原件详情路径核验 — 2026-12-12

本文件是任务150的证据包，不建立第二任务台账。只写指定scratch及私有目录；无共享程序、数据库、台账、Git、分支或UI修改，无外联消息。

## OBSERVED：既有原件归档没有重做

lead40绑定source345/v4、parent141。原23字段补读已经真实归档为raw157，原字节hash为`sha256:04a85cc6e8cac6536fb112a3dbc04b6c8c5e802993277e6784df680d4eed0c14`，3个原角色subject、该固定字段捕获中电话邮箱0。此次离线再核原字节hash及私有manifest的同一job绑定；没有把这项已完成工作写成未归档。

归档事实以[既有真实证据](nyc-live-primary-20261211.actual.json)为准。本次没有重新请求23字段API，也没有把原角色升成采购人或计算联系人confidence。

## OBSERVED：官方公布的路径与实际访问

复用2026-12-06已捕获的[NYC DOB官方数据目录](https://www.nyc.gov/site/buildings/dob/building-applications-permits.page)，hash`sha256:cf99ef73866ff9b5aa7b88ebb0b3c18902bc1034af0aa8fce8179950d9f67714`。该原件明确公布`http://www.nyc.gov/dobnow`，本次仅使用HTTPS升级请求，没有猜测BIS job链接。

| UTC观察时间 | 正常公开GET | 状态 | 原字节SHA256 |
|---|---|---:|---|
| 2026-12-12 00:26:58 | `https://www.nyc.gov/robots.txt` | 200 | `2bc363ecd41731d45a1e4fbdf6f7cfc7a6a88b746ab35bb36c4e80d36d23995a` |
| 2026-12-12 00:27:14 | `https://www.nyc.gov/dobnow` | 301 | `9e17cb15dd75bbbd5dbb984eda674863c3b10ab72613cf8a39a00c3e11a8492a` |
| 2026-12-12 00:27:24 | `https://www.nyc.gov/assets/buildings/redirects/dobnow.html` | 200 | `8f01db1902266c0fdd7efae530f312a2246e0587ff8f7f3506818992d002d261` |
| 2026-12-12 00:27:41 | `https://a810-dobnow.nyc.gov/robots.txt` | 403 | `b7dd59d5364c68f9497a5cbb9cd229a139bf07c2a56a2099a41aa3959e7d3280` |

301的Location逐字指向第三行；第三行HTML明确meta-refresh到[官方DOB NOW公共入口](https://a810-dobnow.nyc.gov/publish)。访问其robots返回403后立即停止，**没有请求该publish页面，没有提交lead40 job搜索，也没有换BIS或其他入口绕过403**。

共5次请求尝试，4份实际HTTP响应，未超过8次预算。另1次为沙箱在HTTP响应前的URLError；经正常网络权限通道才获得第一行robots200。它不作为网站拒绝证据，不计为原件页面读取。四份实际响应的raw/stored hash相同，未发生隐含状态脱敏，原字节存于0700私有目录内0600文件；未保存cookie或响应头凭证。

## 结果及未闭合门

官方路由状态为`NOT_ALLOWED / OFFICIAL_PUBLIC_PORTAL_ROBOTS_HTTP403`。lead40的DETAIL、CONTACTS、ATTACHMENTS全部保持`NOT_RUN`，阻断发生在portal robots预检，不能把这三个未请求表面记作403页面，更不能记为原件无联系人。

新增电话/邮箱提取0，仅表示此次没有读到目标原件表面；没有全局“无电话/邮箱”的结论。采购权限、可达性、供应商选择保持UNKNOWN。没有读取外部补充渠道、AI或付费服务，没有联系人发布、数据库写入或外联。

Owner root。解除条件为该正常官方公共入口robots允许访问，并提供能核对同一job/地址/单元的明确公开详情、联系人栏或附件路径；解除前保留已归档的3个原角色和此次真实阻断，不重复抓取或通过其它入口绕过403。

## 验证与产物

- `python3 .scratch/discovery-task-150/nyc-original-detail-20261212.verify.py` exit0，校验既有原件hash/绑定、完整官方跳转链、四份响应原hash、403后无publish请求、私有权限及三surface NOT_RUN。
- [安全结构化结果](nyc-original-detail-20261212.json)只含ID、计数、字段状态、URL、UTC、hash及真实阻断。
- `private/discovery-contact-review-20261205/nyc-original-detail-20261212/`保存原响应、私有请求清单及绑定hash；不将原姓名/地址/个人渠道值复制到本报告。
- `nyc-original-detail-20261212.fetch.py`仅为本轮有限人工审查的证据捕获脚本，未接入共享运行时，不称正式连接器完成。
