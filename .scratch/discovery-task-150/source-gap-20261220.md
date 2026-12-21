# #150 Huntington / Missoula 固定入口复核

OBSERVED / 2026-12-20 UTC。本包只读公开来源，不修改共享连接器、UI、来源注册表或数据库，不登录、POST、外联。原入口来自12月14日已读DB注册表，registry原文件hash `sha256:c220aab11776eccb3bb06891c4955822c2bc2d2fc113e83a7cc61fdd11e2a128`；它不代表本包重新读取了12月20日数据库状态。

## 路径选择与历史拒绝

- Raleigh：登记74/v1仅官网查询指南，已有直接403及数据origin `services.arcgis.com` robots403。没有重新请求、换工具或换路径访问被拒绝数据。
- Huntington：登记109/v1，历史入口200、robots404，没有本origin拒绝记录，因此选择[固定公开入口](https://cityofhuntingtonwv.nwerp.tylerapp.com/nwprod/eSuite.Permits/)做本轮真实检查。
- Missoula：登记60/v1，历史NETWORK失败，没有已知HTTP/robots拒绝。Huntington未见商业申请扫描条件后，独立补查其[登记指南](https://www.missoula.gov/2942/Permit-Processes-and-Policies)。Root确认未争用该origin。

## 实际结果

Huntington真实2GET：robots404（并非正文为有效robots策略），公开入口200。入口中Contractor Access与Public Information Search分别存在。公开Permit Type下拉只有14个非空选项：13个住宅种类、1个Certificate of Occupancy；无已观察商业装修类型或申请日期范围。可见公共文本输入只有Permit Number，另一文本框属于承包商用户名。没有提交公共搜索，因此不声称商业许可绝对不可查，也不能把CO/住宅当成近期商业装修申请；原件/联系人/附件仍NOT_RUN。

Missoula在robots传输阶段发生URLError，1次请求尝试、HTTP响应0、原快照0；指南没有读取。没有第二次重试、改TLS、改DNS或从别的工具取同资源。此结果是UNAVAILABLE，不是0条商机。错误记录没有准确的请求起止时间，不能补造；本轮实际响应时间只在Huntington manifest中可验证。

本包预算最多16GET，实际总计Huntington2个HTTP＋Missoula1次失败尝试。没有读取申请记录或个人联系人，政府页脚支持电话/邮箱不提取为商家联系人。新增商机/联系人/来源/云写均0，记录与联系人数量均保持null，不声称新城市完成。

## 可重复程序与证据

原HTTP字节保存在私有目录：`private/discovery-contact-review-20261205/source-gap-20261220-huntington/`（0700、原件0600），不可变hash与UTC已离线重放。页面原hash `sha256:ab583fb7e941cb9924ee1b983bc3aa1c658791d94561d160e759a62ab17855b8`。Missoula无响应原件，只有脱敏失败JSON。

`source-gap-20261220.read.py`和`.missoula.py`现在接收 `--registry <DB快照> --directory <新私有目录> --review`，从对应source key选最新版本再核精确已审URL/状态；输入来源版本、控制或路径变化会停下待复核。最初真实读取在参数化前进行，后续参数入口只运行`--help`/编译；没有为重测参数而再次请求网络。它们是显式研究入口，不是ACTIVE申请或联系人采集器，不修改来源权限。

OBSERVED：以下命令在当前文件上运行，均退出0：

```sh
python3 -B .scratch/discovery-task-150/source-gap-20261220.verify.py
python3 -B .scratch/discovery-task-150/source-gap-20261220.read.py --help
python3 -B .scratch/discovery-task-150/source-gap-20261220.missoula.py --help
python3 -m py_compile .scratch/discovery-task-150/source-gap-20261220.read.py .scratch/discovery-task-150/source-gap-20261220.missoula.py .scratch/discovery-task-150/source-gap-20261220.verify.py
git diff --check -- .scratch/discovery-task-150/source-gap-20261220.read.py .scratch/discovery-task-150/source-gap-20261220.missoula.py .scratch/discovery-task-150/source-gap-20261220.verify.py .scratch/discovery-task-150/source-gap-20261220.md
```

[actual JSON](source-gap-20261220.actual.json)来自实际2响应/1失败的重放。verifier验证私有权限、每份原bytes/hash/UTC、准确来源URL、公共类型/文本控件、错误摘要，以及两种类型/selector漂移拒绝。此验证不扩大为真实记录查询、采购角色判断或全国目标验收。

OUR DESIGN / 下一动作：Huntington需另有可读、经审核的商业申请来源或实际商业记录原号入口，才能核申请日、门店范围、同店招牌、原联系人及附件；Missoula需网络/官方入口状态改变后再做健康检查。本包不改变任务150整体IN_PROGRESS或既有档案；汇合/台账/提交由Root负责。
