# 洛杉矶 332 申请原件和 328 营业地点复核

**OBSERVED / 已观察**　2026-12-12，复核公开研究档案，不连接租户或云端。程序先以固定 SHA-256 从原 332 许可 HTTP 响应重建完整申请包，核对 281 条商业记录中的 17 条候选。许可申请日在 2026-11-13 至 2026-12-13 左闭右开区间。相较 12 月 9 日的研究目标，重合 10 条，新增 7 条。7 条地址带可识别的末尾单元。

[洛杉矶建筑许可](https://data.lacity.org/d/gwh9-jnip) 的 37 列元数据没有申请人、业主、联系人、电话、邮箱、附件或链接字段。17 份申请的 work_desc 内未匹配明确电话或邮箱模式。DETAIL / CONTACTS / ATTACHMENTS 保持 NOT_RUN，既有受限门户未访问，不能据此认定原件无联系信息。仅对营业地点开展确定性对照，未授权外部联系人补全、AI 或外联。

[洛杉矶营业地点登记](https://data.lacity.org/d/6rrh-rzua) 经 IDENTITY 路由 328 v1 PUBLIC_READ、robots 和 CC0_10 核对。4 个请求均为 HTTP 200，包括 robots、元数据及 1000 + 187 行的两页定向检索。源 rowsUpdatedAt 是 2026-11-16 22:11:04 UTC，16 条许可申请晚于该日期。该表未提供电话和邮箱列。1187 个唯一登记账户来自门牌数字与 ZIP 的宽检索，非 1187 个主体候选。再核街道、城市、单元、行业和营业期，1143 行街道不同，24 行城市标签不同，13 行行业冲突，6 行单元不符。唯一剩余的同址账户早于装修申请，无 DBA，行业未知。

**INFERRED / 实现推断**　17 条中 1 条同址历史候选，4 条待核，12 条在本次有限范围未匹配。城市标签不同的记录可能包括其他邮政地名，未经单独验证不上调匹配。营业登记更新滞后可能降低召回率。未确认本次租户、联系人、采购权限或供应商状态，未写库。

**OUR DESIGN / 我们的设计**　仅复用经固定摘要核对的私有结果，登记版本和元数据更新时间未变时，按门牌数字和 ZIP 复用命中范围。每次用本次许可的完整街道、单元、行业、申请日复核。元数据变更时重查当前范围。实时公开读取要求本次路由快照不超过 24 小时。旧版本中止、许可变化、robots、状态异常、翻页超限或游标异常均停止，不写成未找到。实测结果和匹配器逐项离线一致。离线验证同一批重跑无需重新读取登记行，部分缓存仅需查询 7 个遗漏范围。实际本次首次读取 17 个范围，未将旧版离线文件当作新格式缓存。

## 验证

以下命令均在仓库根目录执行。原件和含主体的结果仅留在 private/discovery-contact-review-20261205/la-location-20261212/，目录 0700，文件 0600。未变更数据库、发布或游标。

```sh
python3 -B -m unittest discover -s scripts/contacts -p test_la_location_lookup.py
python3 -B -m unittest discover -s scripts/contacts -p 'test_los_angeles*.py'
python3 -B scripts/contacts/la_location_lookup.py \
  --root private/discovery-contact-review-20261205/incremental-refresh-20261212 \
  --packet-hash sha256:3b84a0601d28bf09b2a5b2b7fd6b1d9e2bb3eebc30021268aa6a0aab725ff216 \
  --registry-hash sha256:2d79a333fd3311a4833bafba8184e788507bcd3bb1f061c2469c4bc322de76a0 \
  --directory private/discovery-contact-review-20261205/la-location-20261212 \
  --replay-hash sha256:f03eaab9e09969ee4a74b253704bb3c2db62eab001b58699aeb9f49ad568056a
python3 -B .scratch/discovery-task-150/la-location-20261212.verify.py
```

以上四条命令退出码均为 0。定向测试 8 项，洛杉矶回归 20 项。首次实读使用相同参数，以 `--read-public` 替换 `--replay-hash` 及摘要，退出码 0。下一轮使用新快照、新空目录和已复核摘要，传入 `--prior 上次私有结果路径 --prior-hash 上次resultHash` 复用。实测证据见同前缀 .read.json、.replay.json、.verified.json、.green.txt。原始失败检查见 .red.txt。

后续由任务 150 来源接入负责人核实官方允许读取的本次许可详情、联系人栏及公开附件入口，并于 328 下次刷新后复跑。所有运营主体和联系方式仍须独立核实，未放宽发布门。
