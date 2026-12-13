# Minneapolis 当前来源验证，2026-12-13

OBSERVED：已登记 source54/v1、region47 只具有 DIRECTORY 路由、REVIEW_REQUIRED、无机器endpoint，本包未把它升级为实际申请来源。当前新商机/联系人写入为0；原始申请、联系人数量仍未知，不是零商机。

独立文件包仅新增本前缀脚本/证据及私有minneapolis-current原件，不修改共享代码、台账、UI、DB、Git或认证。真实9次普通HTTPS GET，12条捕获中3条明确为旧robots引用，不能当新增HTTP或独立证据。原字节/UTC/hash保留于0700/0600目录，verifier逐项回放。

1. 官方 [Property research](https://www.minneapolismn.gov/business-services/licenses-permits-inspections/construction-permits/property-research/) robots200、内容200，给出Property Information与Historic permits dashboard。捕获关联到旧source54，不把市政府311当商机联系人。
2. 按真实href读取 [Property Information说明](https://www.minneapolismn.gov/resident-services/property-housing/property-information-search/) robots200、内容200。它说明可查物业所有者、估值、租赁等，并链接独立AddressPortalApp；这些不证明本次租户/申请。
3. `https://apps.ci.minneapolis.mn.us/robots.txt` 当前真实403后立即停止；未请求AddressPortalApp首页、地址、联系人或附件。
4. OpenData robots200，明确 `Crawl-delay:60`。初始脚本保守RATE_REVIEW后，校验缓存原hash/UTC且过60秒，再读其明示的sitemap200（523URL）及sitemap明示的datasets目录200；随后按父代理核实的[Esri官方DCAT-US说明](https://doc.esri.com/en/arcgis-hub/latest/build/federate-data.html)，读取[同源公开feed](https://opendata.minneapolismn.gov/api/feed/dcat-us/1.1.json)200。4次该origin真实请求间均≥60秒。非零延迟不是禁止访问，不能把初始保守停止记作源不可读。
5. 官方sitemap的521个content UUID不含标题，datasets目录仅含Hub加载配置。实际DCAT-US有284个数据集，明确CCS_Permits的官方item df4bfccbe60b42a6a93fb7bc1fd84cc0、public与CC0，目录modified2026-12-12只说明元数据时间，不证明申请时效。原始分发URL正式指向历史真实403的services.arcgis.com；依父代理硬约束，该origin请求0，也未借Hub CSV下载/镜像绕过。
6. 同一官方feed发现Food_Inspections身份/联系人来源候选，但未读其字段和记录；不把dataset contactPoint当某门店联系人。该发现的metadata进入相邻source-proposal候选材料，尚未由Root代码写入数据库或通过来源激活/联系人门。

OUR DESIGN：source-proposal只提出可读官方目录的新候选，scanRecipe/申请日/联系人字段均空、权限待审、不可激活。它没有动态登记到数据库；Root持有所有云端和动态来源整合权限，不能只凭此JSON宣称新来源已接入。若后续入库须由代码追加版本并经过精确预检/回读。

核心未满足：近期商业门店装修申请、同店招牌核对、原申请详情/Contacts/公开附件、外部联系人交叉验证全部NOT_RUN；当前城市未跑通。Owner Root。解除条件为合法恢复独立公共记录入口或获取允许访问且实际有申请日期的官方服务，之后才实现记录配方和原件联系人。不得重试已拒绝origin或拿签发/元数据更新时间替代提交日。

验证命令：`python3 -B .scratch/discovery-task-150/minneapolis-current-20261213.verify.py` → exit0，9真实请求/12捕获/3缓存引用、284目录项、7脚本AST解析通过；包内文件diff检查exit0。证据见相邻actual.json。不以此窄验证支持全国或当前城市核心能力完成。
