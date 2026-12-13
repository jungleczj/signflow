# Jacksonville 固定来源续核，2026-12-13

OBSERVED：本包没有取到申请或联系人。登记source21/v1 `us-fl-jacksonville-epics-search`、region19仅DIRECTORY，权限REVIEW_REQUIRED。原来源只有2026-12-06网络URLError，不是已知403或robots禁止，因此进行了本次普通HTTPS健康复核。

实际终态是本机DNS `gaierror`，发生于robots请求前的公共DNS/SSRF校验。请求计数0、HTTP响应0、原始快照0；记录和联系人计数保持null，详情/联系人/附件NOT_RUN。没有跳过DNS/robots、指定IP、改代理、换镜像或用web工具代取业务记录。失败结果原文件保留，摘要记录该文件修改UTC（明确不是申请时间）；原结果未记录独立UTC字段，reader已为将来失败添加UTC，但没有为了补时间重试。没有云、Auth、Git、UI、外联或来源激活操作。

WEB_INDEX_OBSERVED_ONLY：当前[市政府电子提交说明](https://www.jacksonville.gov/departments/public-works/building-inspection-division/online-permit-submission)和[商业许可说明](https://www.jacksonville.gov/departments/public-works/building-inspection-division/commercial-permits/home-owner-permitting-page)仍指向同一JAXEPICS域名，没有证据证明已迁移。官方说明区分尚未提交、提交审查与签发后状态，要求商业申请附PDF；这不证明公众能读到每份PDF或原件联系人。[官方高级表单索引](https://jaxepics.coj.net/Search/AdvancedSearch/)显示Intake Date、Application Number/Type与Company Name可选项，但未取得真实机器字段、完整响应或日期语义，不能把intake直接当实际提交时间，不能用签发日替代。

OUR DESIGN / 下一条最短路径：只有当前origin DNS恢复且普通robots允许后，执行本包reader捕获高级表单，再沿页面明确公开的同源脚本/接口核实申请编号、提交日期及状态查询，随后用同编号/地址/suite逐条读取Location/Contacts/Documents。未提交草稿不能作真实申请；非住宅既有工程仍需排除维修、非店铺等，不因商业分类直接发布。原件申请人/设计师/总包分别保存，不升为老板或采购人，公众未能读的附件保持UNAVAILABLE/NOT_RUN。源目录/配置与云端写由Root另行审查。

验证：`python3 -B .scratch/discovery-task-150/jacksonville-current-20261213.verify.py` → exit0，核对source21版本/config hash、终态0请求、无原快照及null计数；不是申请读取通过。只新增本包文件，未修改共享代码/台账。任务150与Jacksonville记录级接通仍未完成。
