# 原件联系人缺字段补全证据（2026-12-10）

OUR DESIGN / task 150 的局部实现合同与证据，不是第二份任务台账。Root 负责唯一台账、云端、最终集成与提交。本包仅修改 `scripts/contacts/primary_backfill.py` 及对应测试；不改 UI、TS、schema、来源目录，不执行网络、云端、Git 或付费调用。

已观察：现有 `needsExternalLookup=complete and not contacts` 在原件已有电话、缺邮箱时返回 false；已有 `missingFields` 却仍列出邮箱。已有 exact committed receipt 的提前返回也固定为 false。未完成 Contacts 或附件检查时，原实现仍列出缺失字段，有被解释为来源无此字段的风险。

最小验收：完整检查的原件电话直接保留且仅列 email 待外部补全；邮箱单独存在时仅列 phone；双字段齐备时不补查。原件不计算 confidence、不要求第二来源、不改变角色或 UNKNOWN 采购/可达状态、不覆盖已提取值。附件待读或任一 surface 未检查/受限时不声明字段缺失、不允许外部补查。真实已归档回执只跳过重复归档，仍保留缺字段待办；它不证明外部来源已查完，也不授权 AI 兜底。

本包处理已保存的精确官方响应字节，仍不包含实时抓取、附件读取、数据库执行、全城市 live worker 或 AI 调用；通过单元/CLI 不代表任务150或全国联系人流程完成。Owner Root / Discovery contact owner；未闭合项为全城市按已登记来源的在线调度、真实附件/Contacts 阅读及既有城市增量回补。解除条件是在现有安全与归档合同下逐地区产出真实读取、命令执行和读回证据；下一验证由 Root 持续推进。

## 当前 diff 验证（OBSERVED）

| 检查 | 命令 | 退出状态与产物 |
| --- | --- | --- |
| 回归先红 | `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_primary_backfill -v` | 1；`.red-assertions.txt`：9 tests，14 个预期 assertion/subtest failure，无 error。较早 `.red.txt` 保留了测试初稿因新返回字段缺失造成的 KeyError；改成 assertion 后再跑红，期间尚未修改实现。 |
| 定向后绿 | 同上 | 0；`.green.txt`：9/9 通过。 |
| 联系人脚本整套 | `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest discover -s scripts/contacts -p 'test_*.py' -v` | 0；`.contacts-suite.txt`：229/229 通过。未执行无关 Web/UI 套件；由 Root 统一集成验收。 |
| 无网络 CLI | `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/primary-missing-fields-20261210.cli.py` | 0；`.cli.json`：6 个控制样本、6 条 direct command、3 个缺字段 lookup 待办、1 个 synthetic committed receipt skip、0 云写，文件权限 0600。均为控制 fixture，不是实际入库或全城市运行。 |
| diff/兼容审查 | Python importlib 加载本包留存 baseline，逐个对比 phone-only / email-only / both / pending-attachment 四个控制输入 | 0；`.review.json`：subjects、contacts 与 fingerprint 全部与本包开工 baseline 相同；`.diff.patch` 为两个源码文件的精确本包差异。 |

OUR DESIGN：完成 primary review 后 `missingFields` 只作为固定外部来源的缺字段工作范围，`needsExternalLookup=bool(missingFields)`；原件有 phone 不再掩盖缺 email。未完成 primary review 时 `missingFields=[]` 必须结合 `surfaceStatus=INCOMPLETE` 读取，含义是尚未判定缺失，而不是字段齐备。exact committed receipt 返回 primary review 状态与缺字段待办，但不再发重复联系人 commands。该回执只证明原件已归档，不证明外部渠道穷尽或允许 AI 搜索。

风险门：原件提取值/原角色/UNKNOWN/field selector/hash/URL/UTC 与原归档命令未改；不增加评分或第二外部来源门、不进行实际联系人覆盖/重复写入。linked attachment 仍待真实读取，本包没有通过 surface 标记把它伪作已读。未改其它源码、TS、schema、唯一台账；未执行网络/云/Git。Root 接收文件所有权后继续集成、台账与任务150验收；本证据不改变150 IN_PROGRESS或阶段 IN_REVIEW 状态。
