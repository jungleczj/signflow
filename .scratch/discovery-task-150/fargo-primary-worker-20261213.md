# #150 Fargo 原申请联系人程序纵向核验，2026-12-13

OBSERVED：本包修复实际执行链，不增加商机或采购负责人。已核登记source338/v4；本次近30天报表实际13申请/1候选，两HTTP。来源保持VERIFIED、不自动激活；第一次ACTIVE预检0请求，随后显式REVIEW执行。

发现旧通用worker拒绝真实原件：详情页没有重复Project编号。旧单独归档脚本成功不等于worker可执行。本次用生产父记录117和归档原字节首先复现红结果 PRIMARY_RECORD_ADDRESS_UNIT_BINDING_MISMATCH。新Fargo专用适配同时校验原报表hash、精确Project唯一行及该单元格唯一anchor、固定PrmtView ref URL、详情地址/unit；网络前先查报表，runner与backfill正文两层重新核查完整证明，不接收verified布尔跳过。其他城市原编号门不变，错ref/错项目/多链接/跨域/父hash/单位冲突均拒绝。

官方terms-of-use位于www.fargond.gov，详情位于permits.fargond.gov；只允许Fargo这两个已登记精确地址通过原跨域校验，且必须先完成同一报表证明，不新增通用跨域例外。私有JSON manifest支持有界base64报表，实际原hash不变；不将隐藏WebForms字段当认证凭据或请求参数，原件只作不可变证据。

修复后现成run_primary_contacts CLI实际2GET成功，原详情提取1个GC/CONTRACTOR的电话及邮箱，业务关联按原Business Associated With字段保存；采购权限、号码可达和供应商状态仍UNKNOWN，不计算置信度。原件无可见附件链接只证明这一可见范围，隐藏/受限附件不宣称查完。此次两渠道数据库原本已存在，不算新联系人数。新归档器重提取原始字节/角色后，已知原号码复用原candidate，仅追加证据；新原始渠道分支合成验证，保留UNASSESSED、PRIMARY_APPLICATION_RECORD、UNKNOWN，不计算confidence或授权外联。

云端精确追加1不可变原件、6证据、1搜索；复用2渠道，来源/lead/既有candidate/suppression均未更改。独立读回1/1原hash，商机总48不变、候选新增0；同SQL重放changed=0。写入限定私有共享公开研究表，actor/organization/idempotency及CAS门见prepare/plan，未写租户/Auth、未发送邮件、未部署UI。

验证：61项runner/绑定定向与5项归档器测试；当前联系人全套669项exit0，workspace exit0，diff检查通过。相邻verify.py重放真实CLI结果、原字节、DB回执、重复命令与代码hash，输出actual.json。新Hub目录的8项测试计入全套，但其来源注册证据单独归档，不改变本包业务数量。真实成员浏览器、五视口和Web发布均非本包范围、未执行。

剩余：Source338这条原件链已可重复读取/提取/渲染精确追加SQL；全城市dispatch和其它地区原件、受限详情/附件、招牌时效核对及真正采购负责人仍未完成，任务150保持IN_PROGRESS。下一步在已核共同目录中注册候选来源，再分别通过真实记录阶段门；不能将元数据数量当商机。
