# 州级来源边界复核

OBSERVED。2026-12-22 UTC，绑定保存于 12 月 21 日的生产注册表快照，SHA-256 为 `f392103bfb9f5752dc39a1617477687b6ccac7710115b7a146868d845456dca2`。本包没有重新读取云端当前目录，没有修改共享脚本、来源版本、路由、租户或台账。

| 登记来源          | 实际读取                                                     | 当期申请／联系人结论                                                                                |
| ----------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Delaware `18/v1`  | robots 404、字段元数据 200、年度聚合 200，3 GET              | 2,750 条批准开发记录，年度 `2008–2024`。14 字段内无申请日期字段或联系人字段，近期装修数量保持未知。 |
| Maryland `366/v1` | 独立规划厅方法说明站 robots 406、零字节，1 GET               | 该 origin 停止，方法正文及记录未通过受控读取。既有签发汇总合同保留，不能从签发日推断装修申请日。    |
| Oregon `83/v1`    | 登记域名在正常 DNS 阶段发生 `gaierror`，1 次健康尝试、0 HTTP | robots、页面、申请、联系人及附件均未读取。未替换 DNS、TLS、主机或工具重取。                         |

OBSERVED。Delaware API 将统计别名返回为大写，首次真实运行保存全部 3 个响应后在本机字段校验停止。修正为大小写归一且拒绝冲突别名，再以相同原字节离线重放，确认 `P_YEAR` 最大为 2024。没有因本机解析问题重复请求网络，初始停止与修正后的派生结果分别保存。[初始结果](state-source-20261222.de.json) [字节重放结果](state-source-20261222.de-replay.json)

OBSERVED。Delaware 当前官方说明明确州政府每年收集三个县及 57 个市镇的批准开发项目和建筑许可。建筑许可部分只含新住宅或商业结构，开发申请部分只含获地方批准的项目。该源可辅助地块与开发背景，缺少近期门店装修申请、待审及原联系人字段。[州政府数据范围](https://stateplanning.delaware.gov/development-trends/index.shtml)

OBSERVED／WEB_SOURCE。本轮在 Maryland 方法站受控 robots 请求之前取得的官方搜索结果，说明统一数据字典将 `permit_issue_date` 定义为当地首次签发日期，地方以月度或季度文件提交，汇总处理会丢弃字典以外的原始字段。`permit_status` 是可选字段，可能记载 pending，因此不能把它描述为所有记录都绝无待审状态。该字典仍没有首次申请日期与申请人联系方式，须到上游辖区原件补齐。此项是网页说明证据，没有当作 HTTP 原快照或来源激活依据。[州规划厅方法说明](https://planning.maryland.gov/Pages/OurWork/Building-Permit-Reporting-Dashboard-Data-Documentation-Methodology.aspx)

OBSERVED／WEB_SOURCE。Oregon 官方说明 ePermitting 服务覆盖参与的城市／县，部分辖区仅提供基本工种许可。无账号可查信息的说明只能证明公开功能存在，本轮 DNS 失败后未取得实际记录，尚未建立统一州级扫描或联系人路径。[参与辖区](https://www.oregon.gov/bcd/epermitting/howto/pages/participating-jurisdictions.aspx) [账号与公开搜索说明](https://www.oregon.gov/bcd/epermitting/howto/pages/creating-account.aspx)

本包执行预算为最多 12 次普通请求，实际 5 次尝试，取得 4 个 HTTP 响应。Delaware 查询只有字段和年级聚合，未取得商家、人员或联系方式记录。原件与日志保存在本机 `private/discovery-contact-review-20261205/state-source-20261222/`，目录 0700、文件 0600。无新增商机、联系人、来源激活或云端写入。

OUR DESIGN。Root／Discovery 后续可将 Delaware 此次字段与年度聚合作为既有来源的新观察归档，保持配置不可变，不能为它创建早期门店扫描配方。Maryland 应固定到各报告辖区上游申请详情，汇总表仅用于已签发事实补充。Oregon 需要登记域名正常解析后再核官方公共查询流程和各参与辖区的商业许可范围。101 个地区目标仍未完成。

在当前文件执行的离线验收如下，均退出 0。

```sh
python3 -B .scratch/discovery-task-150/state-source-20261222.test.py
python3 -B .scratch/discovery-task-150/state-source-20261222.verify.py
python3 -B .scratch/discovery-task-150/state-source-20261222.read.py --help
```

4 个定向测试覆盖大写统计别名、大小写冲突、空计数与错误来源阶段。验证器核对 4 份实际原回应、SHA-256、UTC、来源身份、robots 后停止、原始与派生结果及未知计数。[验证结果](state-source-20261222.verified.json)
