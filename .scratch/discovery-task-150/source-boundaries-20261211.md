# 2026-12-11 来源读取边界证据

本文件仅为任务150的证据，任务状态仍由唯一台账管理。

| 来源                           | OBSERVED                                                                                                                                         | 未证明的能力                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Little Rock 已公布许可 CSV     | robots200；CSV200；达到16MB上限后停止，保留16000001字节前缀；表头含 Application Date、用途、工程描述和 Contractor                                | 文件不完整，不能报告总行数、最大申请日或近期候选数；文件名和 Last-Modified 均不充当申请日                                                     |
| Little Rock 已公布营业执照 CSV | 200完整3551452字节、14751行；14750行 CONTACT NAME 非空；无电话/邮箱列；ACCOUNT START DATE 最大2026-04-29；14617个不同许可号，其中120个许可号重复 | 历史主体补充研究候选，尚未登记/激活为数据库渠道；未匹配本次新租户、采购权限或外部联系人多源门；不把CONTACT NAME提升为老板，不以许可号唯一去重 |
| Portland 来源84/v1             | 正常robots读取无HTTP响应，0字节；reports网页能由web工具读取不代表采集器已读到robots/申请行                                                       | 原件、申请、联系人和附件均未读；未使用代理/其它主机绕过，未激活                                                                               |
| Des Moines 来源36/v1           | robots404、门户200；同源公开脚本明确搜索接口；criteria200且含ApplyDateFrom/To；SecondaryData为服务器NullReference；先后两次只读搜索均500         | 第二次仅补已公布公共辖区路由头，无Auth/Cookie/凭证；仍失败后停止，不把失败计为零申请，也没有商机或联系人入库                                  |
| Charleston 来源288/v2          | 正常robots读取无HTTP响应，0字节                                                                                                                  | 数据请求未执行；旧失败类型未保留，不追写为DNS/TLS故障                                                                                         |
| Wilmington 来源19/v1           | robots真实302、204字节；按照既有禁止自动跳转规则停止，未请求许可页                                                                               | 不是HTTP200、DNS失败或零许可；没有证据可确认重定向去向，未跟随或改源                                                                          |

OUR DESIGN：所有异常继续失败即停，不开启自动重试、代理或关闭证书验证。原采集器将OSError/URLError的失败原因全部丢成UNAVAILABLE；本轮最小修复仅保存异常类型、底层异常类型和ROBOTS/ORIGINAL边界，异常文本不进入私有文件或CLI。旧记录缺失的原因保持未知。HTTP403/429等现有规则和捕获内容不变。

验证：定向13项通过，当前工作区联系人489项通过，隔离HEAD加本轮两文件459项通过，workspace静态门通过。RED四类失败均为缺少transportFailures；GREEN验证DNS、证书、TLS EOF、超时无重试、无归档命令、合成敏感异常字符串不落盘。独立子代理因已知usage limit未恢复，没有独立审查完成的主张。上述测试不证明全国城市接通或联系人数增加。

证据文件：同目录 `little-rock-license-csv-20261211.json`、`little-rock-license-csv-20261211.replay.json`、`little-rock-partial-header-20261211.json`、`portland-normal-20261211.json`、`des-moines-routed-search-20261211.json`、`charleston-normal-20261211.json`、`wilmington-normal-20261211.json`、`transport-failure-20261211.isolated.json`，以及对应 `.red.txt`、`.green.txt`、`.contacts-suite.txt`、`.isolated.txt`、`.workspace.txt`。

后续门由Root处理：Little Rock新联系人来源须进入数据库候选目录并完成权限、获取配方及当前租户多源验证后才能启用；其它失败城市须有真实访问恢复或独立允许的官方申请源，再完成申请日、门店用途、同店招牌和原件联系信息的固定程序。不能用本轮研究文件代替这些能力。
