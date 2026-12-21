# #150 原件地址绑定、批量读取及归档

OUR DESIGN / 2026-12-20。全任务仍要求51州级辖区＋50登记城市/县的实际申请、门店、招牌范围、原件联系人及外部补充闭环固化；本轮仅推进其中真实可执行缺口，不将本轮通过视为全国完成。没有可见UI变动、租户/Auth操作、迁移、外联或发布。

OBSERVED：当前唯一生产库只读快照仍为48条线索、222来源版本、102地区节点（含全国根节点）。原件批次之前6条父地址列为空，因此无法执行；本轮按不可变原bytes/hash、注册旧版本、唯一原申请号和字段派生精确地址。NYC两条另核borough，Chicago保留direction，Seattle保留原地址；缺unit字段明确NOT_PUBLISHED，不表示确认无单元。父记录address仍为空，不回填/改写原件。

OUR DESIGN：新 `primary_parent_site.py` 在离线重算proof；规划器及实际网络入口均核完整父上下文、目标地址/unit、当前来源和精确地区路由。完整父元数据缺address/unit键或移除proof均在创建transport前拒绝；旧minimal id/recordId读取接口保留兼容，不能视作DB原件证明接口。独立审查发现并复现缺key退回旧合同边界后，本轮增加明确拒绝门。[模块合同](parent-site-20261220.md)与[集成审查](parent-site-integration-review-20261220.md)保存实际正反例。

OBSERVED：[当前48条规划](parent-site-batch-20261220.final-plan.json)由4条可执行增加为10条；其余35缺配方、3来源权限/状态待核。6条新增路径全部实际读取成功，分origin顺序、最多2origin并行，共12HTTP含robots；NYC两条5原角色、Chicago一条7原角色、Seattle三条映射字段原角色为空，0电话邮箱。详情、Contacts、附件继续NOT_RUN；未读不解释为无联系方式。[真实结果](parent-site-batch-20261220.actual.json)、[可重复准备](parent-site-batch-20261220.prepare.py)、[执行](parent-site-batch-20261220.execute.py)。这些是原记载角色，不能认定老板、买方或可达电话。

OBSERVED：精确source/record/hash碰撞预检确认Chicago/Seattle四份原件已归档。NYC新两响应内容hash不同，受限归档仅新增原件＋各robots共4快照、2查询回执，保存5个原角色、不算联系人分。source345/v4复用，无新来源/线索/渠道；旧parent48/49及原快照不改。来源/父hash/site/当前配方/actor/幂等/回执漂移门均由既有renderer核验，私有SQL经独立审查后执行。[写前审查](parent-site-archive-20261220.plan.json)及[真实前后与重放](parent-site-cloud-20261220.actual.json)证明raw218→222、search138→140；lead48、candidate19、source222不变。原命令重复执行零追加，父/旧原件/候选/商机hash不变。

OUR DESIGN / OBSERVED：`primary_existing_receipt.py` 扩至既有三种固定原件契约，空父地址须完整原件证明；每次从当前真实响应、DB原件与查询回执重算fingerprint。Chicago旧请求的单值IN和当前等号只在同数字ID、同endpoint、其余全部参数相等时视作同范围；多值、OR、额外参数及跨域均拒绝。但该旧档案内部capturedSource为312/v2，不能抹成当前346/v3。两次实际回放暴露请求拼写及历史版本边界后，停止为它继续放宽复用：保留EXISTING_ARCHIVE_PENDING/HISTORICAL_CAPTURE_VERSION_REPLAY_REQUIRED，无成功fingerprint，等待独立版本桥接。旧原件不重复插入或改写。

OBSERVED：[最终真实回放](parent-site-existing-20261220.actual.json)中5条返回UNCHANGED_ARCHIVED、0归档命令；Chicago上述1条明确待核。两个早期失败回放的私有部分文件保留，最终v3重新从实际DB回执验证，无新网络或云写。不以“当前6条已读”称“6条全部可幂等复用”。

并行来源包：[Huntington/Missoula核验](source-gap-20261220.md)。Huntington公共入口可读，但所见14许可类型为13住宅＋1CO，没有证实商业装修申请路径；未提交搜索或登录承包商入口。Missoula在robots传输失败后停止；Raleigh既有403未重试。可重复reader与原hash/控件反例已保存，均不计零商机或新接通城市。

验证命令与产物：`python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py'` → 同前缀contacts-final-v3.txt；`pnpm verify:workspace` → workspace.txt；两次实际DB归档和重放exit0、上述cloud verifier，以及同manifest全bytes/唯一ID/site/provenance反例。新Chicago单值IN测试保留多值/OR拒绝。Vuely三方核对：本轮无可见UI，仓库既有原件优先/缺失真实呈现/不可变规则与当前diff的真实读取、DB回读、反例一致；局部测试不能替代全国真实验收。

剩余Owner均为Discovery：Chicago历史capture版本桥接、35条缺原件配方、受限地区允许的替代源、全城市申请日期/用途/同店招牌/许可适用性、原件详情/Contacts/附件及外部多渠道验证。下一步按这些未闭合项继续固定来源程序，遇权限/缺日期/冲突不制造成功；新电话邮箱、有效决策人、全国闭环本轮均未达成，任务150维持IN_PROGRESS。
