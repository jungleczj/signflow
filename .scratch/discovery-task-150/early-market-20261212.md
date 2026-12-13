# Portland, Oregon · DevHub 申请队列核验

OBSERVED · 2026-12-13 00:58:13 UTC，波特兰本地 12 月 12 日。以 post-sb-registry.private.json 为准，排除六个已有扫描城市、Raleigh 及 Chicago 后，42 个登记城市/县中，34 个没有 DISCOVER + APPLICATION 路由，7 个为 REVIEW_REQUIRED，1 个为 PAUSED。覆盖缺口与商机数量分开计算。

## 两个候选的比较

- Portland OR 地区 75 的来源 84/v1 登记了[市府查询指南](https://www.portland.gov/ppd/public-records/research-recent-permit-applications-and-land-use-intakes)。市府另有[申请状态页](https://www.portland.gov/ppd/get-permit/check-permit-status)，说明提交申请材料后先检查齐备性，直接链接[每日 DevHub 排队表](https://www.portland.gov/ppd/documents/daily-permit-request-list/download)。本次只读取这一独立公开队列，未重试 PortlandMaps，未将队列冒充其商业装修报告。数据源仍需审核，未激活。
- Kansas City 的 [Socrata 数据集](https://data.kcmo.org/d/ntw8-aacc)已有 AppliedDate、用途、地址单元与承包方字段。依据[上次实测](./next-city-fixed-20261210.md)，最新申请日仅 2025-05-09，340/v1 许可仍待审核，本轮未重试。下次需验证官方更新或更替说明，再试时效。

## 真实读取与重放

OBSERVED · 复用已抓取的 24 小时内 robots 及 3 份公开网页，校验 SHA-256、HTTP 状态、UTC、来源链接和市府规定的 2 秒抓取间隔。此次新增一次普通 GET 读取 PDF，HTTP 200。没有访问任何账户、云端数据库，也没有提交或联系任何人。使用已安装的 pdftotext -layout，不安装新依赖。两个 PDF 的响应哈希、查询窗口和脱敏计数见 [aggregate JSON](./early-market-20261212.actual.json)。

| 指标 | 结果 |
| --- | ---: |
| 12 月 11 日报表原件 | 2 页，74 个唯一申请号 |
| 按 Submittal Date 在 11 月 13 日至 12 月 12 日含首尾 | 73 个 |
| 12 月 4 日旧表原件 | 3 页，75 个唯一申请号 |
| 两份表同时出现 | 21 个 |
| 新表首次出现 / 旧表未再列出 | 53 / 54 个 |
| 交集内地址文本变化 / 提交日期变化 / Request # 变化 | 1 / 0 / 0 |

INFERRED · 首次看到不代表当天首次提交，不再列出也不能推断撤销、签发或完工。地址差异应人工复核。报表混合住宅与商业，仅提供队列编号、提交日期、Intake Number、地址和 Request #。缺少工程描述、用途、联系人栏、申请详情链接与附件链接。合格店铺数为 null，联系人与招牌搜索保持 NOT_RUN，不能当作零商机或第七个可端到端运行的早期城市。未写库、未推进水位。

OUR DESIGN · 通过编号比较相邻快照。按页面顺序检查页数、标题、表头、流水次序和申请号唯一性。提交日直接保留原始日历日期，忽略原表 24 小时与 AM/PM 混用的时刻。只存放私有原件与逐行索引，在公开证据中保留汇总。只读复查与重新采集分开。

以下命令在仓库根目录运行。首次读取使用相同命令去掉 --previous 参数并附加 --live，退出 0。旧包中断点恢复后未重读网页。最终代码的单元测试 6 项及两份 PDF 比对重放均退出 0。

```sh
root=private/discovery-contact-review-20261205
python3 -B -m unittest discover -s scripts/contacts -p test_additional_early_market.py
python3 -B scripts/contacts/additional_early_market.py \
  --registry "$root/incremental-refresh-20261212/post-sb-registry.private.json" \
  --guide "$root/early-market-20261212/guide-2" \
  --output "$root/early-market-20261212/queue-1" \
  --through-exclusive 2026-12-13 \
  --previous "$root/task150-portland-city-reports"
```

后续新一轮需使用新的 --output 和 --live，旧网页超过 24 小时也须指定新的 --guide 目录，以重新检查市府访问规则与页面链接。--previous 可指定上一轮更早日期的输出目录。模板固定为市府官网这份独立 PDF，不能自动切换来源。Discovery 来源负责人下一步需确认合法且可读的商业申请明细及原件附件入口，以申请号与地址、单元、用途逐条核对，再走联系人规则；在此之前仅能比较申请队列。
