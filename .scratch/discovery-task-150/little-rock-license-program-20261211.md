# Little Rock 历史执照身份补充：程序与真实归档证据

本文件为任务150局部证据，不是第二份任务台账。无UI改动；Vuely可见验收不适用，属于 OUR DESIGN 的来源/身份程序。全国申请发现和有效联系人目标仍未完成。

## OBSERVED：真实输入、程序与输出

官方公开文件完整3551452字节、14751行。生产解析器 `scripts/contacts/little_rock_license_fields.py` 重放得到14617个不同许可号，120个许可号出现重复；没有丢弃重复号或相同行，使用原始hash与行号生成捕获定位。14751个账户开立日均可解析，范围1987-01-01至2026-04-29。它不是当前装修申请日期。

`lookup_license_csv` 按 Little Rock/AR、街道/门牌和明确单元查找；单元冲突排除，单元缺失保持未证明。已在真实完整文件上核验一个原始地址查找；仅证明该历史执照行可定位，不证明本次新租户或商机。GENDER、ETHNICITY和位置字段不进入身份投影；原始字节仅在private保存。CONTACT NAME只保留为 `SOURCE_LICENSE_CONTACT_NAME_ONLY`，不提升为老板、申请人或采购人。

独立命令 `scripts/contacts/run_little_rock_license_review.py` 从真实捕获清单和私有目标JSON读取，实际运行两次，匹配各1行且私有结果字节相同。输入目标不出现在命令行或stdout，输出文件0600、要求父目录0700且禁止覆盖。命令没有网络、SQL、发布或外联；其结果继续为 `CANDIDATE_NOT_VERIFIED / EXTERNAL_MULTISOURCE`，采购、可达、供应商和当前租户都UNKNOWN。CSV没有电话/邮箱列，不制造联系方式；也没有把外部执照当作本次装修许可的原件豁免。

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -S scripts/contacts/run_little_rock_license_review.py \
  --capture-manifest private/discovery-contact-review-20261205/little-rock-license-csv-20261211/requests.private.json \
  --raw-directory private/discovery-contact-review-20261205/little-rock-license-csv-20261211 \
  --target private/discovery-contact-review-20261205/little-rock-license-catalog-20261211/target.private.json \
  --private-output private/discovery-contact-review-20261205/little-rock-license-catalog-20261211/review-new.private.json
```

输出文件须使用新的文件名。该命令只重放已获得的完整快照，不代表线上刷新、原件审查、联系人交叉验证或客户门店绑定已完成。

## OBSERVED：数据库候选目录

唯一项目 `cqgahycxekkmjgowwldo`，新来源 `private.discovery_source_catalog` 的 **347/v1**，key `us-ar-little-rock-business-licenses-csv`。绑定Little Rock地区9的一条CONTACT路由、11条非敏感字段映射、一份328字节robots原始快照。完整CSV的hash/UTC/字段投影与固定解析器hash进入配置；没有把任何执照个人行写入数据库。

来源保持 `IDENTITY / DISCOVERED / REVIEW_REQUIRED`、自动执行和自动刷新关闭，不计入已接通的申请来源。受审SQL的固定actor为 `system:task150:little-rock-license-catalog:20261211`，幂等键为 `task150:little-rock-license-catalog:20261211:v1`。首次真实service_role写入后回读成功；原样重放同SQL/actor/键后回读完全相同，来源/路线/映射/快照均无重复。原始CSV与敏感人口属性不入库，既有34条lead和12条contact candidate数量未变。

SQL hash为 `3079bd8058715cc3159a5b45ff60fcb72c04a5195f67b5e02a198aafabc351eb`。本轮无schema、权限、Auth、租户或外联写入。公开研究目录不是租户数据，也没有被冒充为已验证联系人。

## OBSERVED：剩余访问边界

- [Indiana官方Project Activity](https://www.in.gov/dhs/building-plan-review/project-activity-includes-real-time-plan-submissions-and-releases/) 当前明确告知日期范围查询暂不可用，仅可用已知项目号查项目。不能枚举猜测项目号，也不能把Design Release当市级招牌申请；需城市来源补缺。
- 已登记Indiana州Data Hub来源33与Burlington来源290正常robots请求均403，在数据请求之前停止。没有改主机、工具或代理取同一被拒内容，未计零商机。
- Des Moines此前两次真实搜索500。浏览器控制工具本轮两次初始化超时且未返回可用tab句柄，getState也未成功；没有完成界面对照，没有以此证明网站故障或请求机制已修复，也没有无证据加入cookie或其它协议修改。
- 按实际robots403发现的合同差异，transport现将robots401/403/429与正文拒绝同样标为NOT_ALLOWED，并给出仅stage/httpStatus/序号的安全stop摘要。302保持待审且不跟随。旧证据不追改，源拒绝不等于无联系人；此修改不解锁任何来源或削弱TLS/访问门。

## 证据与未闭合门

本目录 `little-rock-license-program-20261211.actual.json`、`little-rock-license-cli-20261211.actual.json`、`little-rock-license-catalog-20261211.applied.json` 及其前检/首轮/复跑回读；对应RED/GREEN日志、当前联系人全套、隔离导出和workspace日志。真实CSV/目标/结果/DML执行日志留在private，不放进交付。

Root未闭合项：来源许可与复用权、未来快照更新方式、当前装修租户绑定、外部多源与最高合格候选门、按权限启用线上执行；其余登记城市的实际申请、门店/招牌需求和原件联系信息路径。单个离线命令和目录入库不代表这些门已通过。独立代理仍受usage limit影响，没有独立审查完成的主张；当前由Root集成审查。

## 2026-12-12 独立复核补充

[独立审查](./little-rock-independent-review-20261212.md)确认六文件hash与冻结交付一致，499项测试及workspace通过，无P0/P1。存在P2：独立unit参数包含`Unit`/`Suite`标签时与裸单元值归一不一致，会漏查或报目标冲突；不会误发布。当前命令调用使用已规范化的裸单元值。Owner为Root，必须在该候选来源上线执行前用最小归一与回归测试修复，并为已冻结源配置追加新版本；不静默改347/v1。当前候选未启用，不据此宣称完整任务通过。
