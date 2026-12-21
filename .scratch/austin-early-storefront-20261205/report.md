# Austin 近一个月店面装修候选：首批核验结果

2026-12-05，范围为 Austin 市官方公开资料。用户条件：近期装修申请、属于店铺、同一店铺没有招牌申请。本轮可交付的是“当前公开来源内未匹配到招牌记录”的候选，不是对所有已提交申请不存在的保证，采购供应商状态均 UNCONFIRMED。

## 实际取得与核验

- 已取得 [Austin Plan Review Cases](https://data.austintexas.gov/d/n8ck-xkda) 中申请日为 2026-11-05 至 2026-12-05 的商业 Remodel / Addition and Remodel 记录 201 条。PR 源更新到 2026-12-04，包含尚未签发的申请，解决了仅查询 Issued BP 的时点缺口。
- 基于明确提出的店面用途和装修范围，首批选出 15 条核查招牌；不把全部 201 条都算商机，也不宣称已逐条完成全市门店身份调查。用途按拟变更后的功能判断，办公室改餐厅可以入选，改成办公室则不能。
- 每个店址同时查 [Sign/Banner 数据](https://data.austintexas.gov/d/8wgz-z8nv) 和 [Construction 中的 Sign Permit](https://data.austintexas.gov/d/3syk-w9eu)。按门牌号扩大检索，再核对街道别名、街道序数、单元和历史记录；有界查询达到 500 行视为截断，不能当无匹配。
- 15 条中：8 条有同址招牌历史、3 条单元不明、1 条查询截断、机器筛出 3 条无匹配。人工又发现其中 78 Rainey 的邻近半号地址存在 2026-130556 SB，建筑／物业是否相同未确认，单独保留不放入最终清单。**最终首批候选 2 条。**历史招牌不一定属于本次新租户，因此前述 8 条不是“供应商已确定”的证据，保留后续身份复核机会。
- 招牌源为 Weekly 更新，存在缺地址等限制。读取成功和同一门户不能证明公开数据实时全量；负向结论必须随公开范围一起展示。

## 可逐条验证的清单

| 拟经营用途                       | 店面地址                 | 装修申请日 | 申请号／当前阶段                             | 招牌核验                                       |
| -------------------------------- | ------------------------ | ---------- | -------------------------------------------- | ---------------------------------------------- |
| 新餐厅，商户名称未在所取字段披露 | 4410 E WILLIAM CANNON DR | 2026-12-02 | 2026-156125 PR；In Review                    | 当前两类公开数据内未匹配到该店址招牌记录       |
| 咖啡店，商户名称未在所取字段披露 | 1212 E 7TH ST UNIT 101   | 2026-11-10 | 2026-147857 PR；Prerequisite Review Approved | 当前两类公开数据内未匹配到该店址／单元招牌记录 |

第一条描述办公室改为约 1,152 平方英尺餐厅，包括前廊围合、新厕所和隔油设施。[装修源头](https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13812621&%24select=permit_number,project_name,folder_description,applied_date,status_current)。第二条描述原拟办公室的 shell 空间改约 1,300 平方英尺咖啡店，前置审查通过不等于整个工程已批准。[装修源头](https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13803182&%24select=permit_number,project_name,folder_description,applied_date,status_current)。两者尚未核实商户品牌、实际营业入口、买方或供应商选择，不能生成这些缺失事实。

完整的两个招牌反查 URL、候选读取时间、源散列和状态保存在 [verified-candidates.json](verified-candidates.json) 和 [CSV 清单](verified-candidates.csv)。门牌号查询可能返回同号不同街道记录，数字是原始命中数，不能把它误作目标店面招牌数量；最终结论基于街道／单元核对。

## 复现与验证

1. `python3 .scratch/austin-early-storefront-20261205/probe.py`，退出 0：Issued BP 基线 64 条、合格店面 0；此结果仅属于已签发数据集，不代表全市无早期商机。
2. PR 源由独立研究包读取，原始选定字段／精确 URL／hash 见 [plan-review-source.json](plan-review-source.json)，来源、状态聚合与实际查询验证见 [plan-review-source.md](plan-review-source.md)。未取联系人列，描述中联系方式格式扫描为 0。
3. `python3 .scratch/austin-early-storefront-20261205/check-pr.py`，最后一次退出 0：真实店面 PR 15 条，全部请求 HTTP 200；逐店保存查询范围和是否截断。结果为 [pr-sign-results.json](pr-sign-results.json)。从原始街道前缀查询改为门牌号宽查后，又人工核查 78 Rainey 的半号地址；没有将归一化不同直接视为不同店铺。
4. `python3 .scratch/austin-early-storefront-20261205/export.py`，退出 0：人工地址保留 1 条，最终 CSV／JSON 各 2 条。回读 CSV 行数 2，日期窗口、来源结果和公式前缀检查通过。人工保留事实与源 URL 随导出 JSON 保存，不覆盖机器原始判定。

没有修改产品 UI、业务资格、数据库或发起外联。原 Discover 页面仍未接入本轮新 PR 连接器，不能将研究产物称为运行时发现能力已经上线。

## 当前未闭合项

Owner 为主代理／数据负责人。影响：公开来源时效与缺地址使“未提交招牌”仍为待核查；商户品牌、门店经营者和采购窗口未经确认。下一动作是先复核这两条源头与实际门店身份，再按用户认可的条件接入申请级 PR；其余同址历史／单元不明与截断记录保留原因，不静默变成零，也不通过扩大到其他城市补足数量。
