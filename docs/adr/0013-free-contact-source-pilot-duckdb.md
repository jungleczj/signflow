# ADR-0013：免费联系人验证的临时地理查询工具

2026-12-04，OUR DESIGN，限定本轮只读来源验证。

动机：Overture 免费开放 Places 为 GeoParquet，本机当前没有对应解析器；AllThePlaces 已观察部分下载 403。需要真正按 Austin 范围读记录，不能用“存在数据源”替代验证。

决定：允许在 `/private/tmp` 中隔离安装固定版本的 DuckDB Python 包，仅用于本轮公开 GeoParquet 范围查询；不新增应用依赖、不改 lockfile、不创建外部账号。DuckDB 为 MIT；Overture 的数据许可另按来源核验。工具本身免费，使用本地 CPU/内存及网络；无付费服务调用。

约束：仅公开 Overture HTTPS/S3 数据端点，设查询时间/内存和文件范围上限；联系人只内存处理，落盘只去敏计数、来源版本和散列。不载入租户、邮箱、secret 或云端数据库。查询不成功记真实失败，不启用无界扫描或重试。

替代方案：现有 OSM 单源不足；AllThePlaces 有访问失败；Overture Explorer 的可视化浏览不构成本地可复放批量路径；购买联系人 API 超出本轮免费范围。

风险与验收：工具链和远程扫描可能仍失败；必须实际读到有界区域记录并报告字段填充，再在相同商机样本匹配，才算来源实读。仅安装成功不算通过。该决定不授权产品生产接入、联系人持久化或外联。

执行结果：临时固定版本 DuckDB Python 包安装已通过自动审批并成功。随后 `INSTALL httpfs FROM core` 扩展安装被自动审批拒绝，理由是本轮原约束不安装依赖，研究 ADR 不构成扩大授权。已移除该扩展安装分支；后续只尝试加载现有扩展，缺失即记录阻断。没有通过换源或改调用方式重试被拒的安装；AllThePlaces 的免费公开读取继续验证。

后续授权与解除：用户随后明确回复“安装”，允许本次临时官方扩展。已在 `/private/tmp/signflow-contact-evaluation-20261204/extensions` 执行 `INSTALL httpfs FROM core` 与 `LOAD httpfs`，退出0；DuckDB 1.4.3 回读 `loaded=true / installed=true / install_mode=REPOSITORY / installed_from=core`。未修改应用依赖或lockfile。原拒绝保留为历史，当前安装阻断已解除；区域读取与同样本联系人结果须另行实测。
