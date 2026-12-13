# 固定州／市平台目录与马里兰州汇总来源

OBSERVED / 2026-12-13。当前任务150登记102地区节点含国家1、州级51、城市49、县1。通过当前生产目录明确的Socrata域名复用固定目录查询，访问10个官方数据站，每站robots和目录各1请求，216个不同数据集元数据完整返回。限额两站并行、最多3页、仅按permit查询，不代表目录里的全部业务类别，也不代表各州各城市均已完成真实申请采集。跨站中央目录robots301未取得可解析策略，该路径停止；本包直接使用已登记的官方公开站点目录。

从马里兰目录发现[Statewide Building Permit Data](https://opendata.maryland.gov/d/bjy7-trsw)，按官方元数据及只计数聚合验证，113313条记录、13个报告辖区、最新签发日2026-11-08。该表仅有签发日期、经营用途、施工描述和地点，无申请日期或联系人字段。Baltimore County与Baltimore市分别核对，实际没有Baltimore市，未为市创建继承路由。只有取得本地申请前置信号之后才可作为补充。详见同前缀actual.json及maryland-statewide-20261213.read.py。

OUR DESIGN。共同程序regional_catalog.py读取当前数据库注册的域名、regions、routes和最新来源版本，以真实robots/当前版本/24h快照、页数及计数校验取得元数据，离线重放必须逐字节匹配。catalog_archive.py生成限定SQL，不执行连接。目录行仅作为候选来源索引，字段名提示不作为日期语义或真实联系人。州级汇总许可源保留本次实际13辖区和来源延迟。新目录10条均DISCOVERED/REVIEW_REQUIRED，汇总许可源1条DISCOVERED/PUBLIC_READ，ACTIVE新增0。

OBSERVED。唯一云端项目cqgahycxekkmjgowwldo，预检已核父来源id/版本/config hash、去重、地区、actor和共享非租户归属。首次提交因接口413拒绝，读回零变化；随后按独立来源分11批。首批时间戳JSON文本比较触发事务回滚，独立读回零变化；类型比较确认是格式差异而非时间变化后改用数据库类型。最终11批每批读回并原样重跑，总计新增11来源、24不可变元数据/汇总快照、11路由、30映射，重跑新增0。当前目录219来源版本、217路由、277映射。商机仍48条，无联系人写入、无租户/项目/Auth/外联操作。source/ref/原件hash/region/scope均在写命令核对。

重复使用同一capture及更新后的真实注册表，10目录生成新增记录0，再重复仍0，来源配置版本不变。新原始响应可追加观察记录，不覆盖原快照；元数据变化需要重新审查后追加来源版本。10条当前目录无需重新猜网址，新数据集可从各自已存私有目录原文发现。该机制不直接授权消费新的数据集记录。

验收命令均在本轮当前文件执行。PYTHONPATH=scripts/contacts python3 -B -m unittest test_catalog_archive test_regional_catalog共10项退出0；python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py'共628项退出0；node scripts/verify-workspace.mjs退出0；python3 -B .scratch/discovery-task-150/regional-catalog-20261213.verify.py与actual.json逐字节一致。后续只追加重放证明和报告，没有改变被测试代码。原件、实际SQL、CLI日志均保存在权限收紧的private/discovery-contact-review-20261205/incremental-refresh-20261212，脱敏parts.json保留每批sha256及数量。

IN_REVIEW。未闭合项由Discovery来源负责人继续推进，10目录仍需逐个审查有效申请数据集；原始详情、联系人栏、附件以及经营主体和具体招牌工程适用性不得以目录检查替代。没有把216数据集或113313签发记录计为商机，也未把本包称为全国流程完成。
