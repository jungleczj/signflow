# #150 不可变父原件派生地址证明

OUR DESIGN / 2026-12-20。本包只新增 `primary_parent_site.py` 与对应合成测试，由 Root 集成既有批次规划器。没有修改原件、数据库、共享 runner、UI 或台账，没有网络、云写或 Git 操作；不能单靠此模块声称城市或联系人读取完成。

## 原问题与最小合同

OBSERVED：此前真实48条批次中6条因 `parent.address=null` 待核，但其原始HTTP响应中具有明确街道字段。直接把lead的显示地址填回父原件，会丢失派生依据。本模块用独立证明表达原值到派生地址的关系，保持原父记录不变。

输入为完整私有DB registry和父记录原行。`derive_parent_site(registry,parent)` 返回私有proof；`verify_parent_site(proof,registry,parent)` 从相同原始bytes重新推导后逐字段比较，不接受成功flag。调用方仍必须独立检查当前最新来源/地区路由/权限，且读取到的新原件仍需按原号、地址、单元绑定；proof本身不授权读写。

验证步骤：唯一生产ref；父原ID与来源ID/version/key；固定已核验NYC/Chicago/Seattle endpoint与条款；历史源/父快照PUBLIC_READ或APPROVED及合法UTC；已存base64原bytes、长度和hash；JSON字段不重复；完整数组中精确同号唯一原行；若有selection则核对index、原行数和原号。selection本身不能替代原行证明。同号重复即使相同也拒绝，地址/单元字段缺失或冲突不猜测。

NYC只按原house_no、street_name拼接街道，另给原borough的精确备选格式；Chicago只按street_number、street_direction、street_name；Seattle只用originaladdress1。未地理编码、不截断suite、不以显示地址或新查询替代旧原件。unit缺字段标 `NOT_PUBLISHED`，原字段显式为空标 `PUBLISHED_EMPTY`，两者均不代表已确认门店没有单元；存在原unit但父unit为空，或父unit与原unit冲突时拒绝。

proof包括 `parentRecordId/rawHash/sourceId/sourceKey/sourceVersion/sourceRecordId/sourceUrl/observedAt/rowSelector/rowHash/fieldSelectors/address/addressVariants/unit/unitState/permissionStatus/permissionUrl`、原父地址为空标记及 `grantsReadPermission=false`。`fingerprint` 对以上完整确定性proof求hash；重算不受30天装修信号过滤影响。

## 当前diff实测

OBSERVED：先运行 `python3 -B -m unittest discover -s scripts/contacts -p test_primary_parent_site.py`，缺模块红测退出1；实现后12项退出0。覆盖三城市字段、真实形状分页selection、同号歧义、来源/条款/原hash/长度/字段类型、单元缺失/冲突、proof篡改、旧日期允许但未来/naive拒绝。日志：`parent-site-20261220.red.txt`、`parent-site-20261220.green.txt`。

OBSERVED：`python3 -B -m unittest discover -s scripts/contacts -p 'test_primary_*py'` 当前167项回归退出0，日志 `parent-site-20261220.regression.txt`。这些是本地合同，不替代实际网络、云归档或全地区验收。

OBSERVED：使用此前真实私有快照中的六份原父HTTP字节离线运行，两次派生/验证完全相等；lead8/9的父48/49分别唯一位于 `$[0]`、`$[50]`；lead11父57位于 `$[6]`；lead12/13/14父68/69/70位于 `$[0]`、`$[1]`、`$[2]`。6/6派生街道与已有lead地址规范化精确一致，unit全部原字段未发布，原父对象逐字段未变。没有输出地址、姓名或其他原值。

原输入hash：`primary-batch-scope-1214.private.json`=`sha256:8a9b891b2ac895257509703d6d60ab9aadf2c8b6142c868ae424a21a6494e85d`；`registered-current-1214-v2.private.json`=`sha256:c220aab11776eccb3bb06891c4955822c2bc2d2fc113e83a7cc61fdd11e2a128`。两文件位于 `private/discovery-contact-review-20261205/incremental-refresh-20261212/`，只作为历史不可变输入；Root需核当前DB配置再执行新读取。

未闭合由Root负责：接入planner并在执行前重验独立proof；最新DB来源/原字段/角色实读；Contacts/附件覆盖；归档及既有回执验证。输入原件地址证明不等于已找到电话、不等于采购权或供应商状态确认。
