# #150 官方Hub目录动态注册，2026-12-13

OBSERVED：从已登记Des Moines source36和Minneapolis source54派生两个精确官方Hub目录。实际DCAT分别65与284数据集，不是349商机或联系人。目录中的contactPoint是数据维护方，不当成门店联系人。Minneapolis的CCS_Permits与Food_Inspections仅固定为来源引用；其真实数据服务origin历史403，本轮不请求、不经下载镜像绕过。Jacksonville入口在robots前DNS失败，无HTTP，单独留证，不作零机会。

Des Moines原CSS两次500后切换官方独立data.dsm.city。根页实际ArcGIS Hub；最初误按Socrata查目录404已保留，随后按Esri官方公开DCAT路径读取成功。两地robots均规定60秒间隔，复用有效原策略并核UTC间隔，不将限速误当禁止；受限应用403仍立即停止。没有登录、Cookie、付费API或技术控制绕过。

新通用hub_catalog_archive程序不固定城市数组，从登记父source/region和已审查官方root、manifest取计划。实际注册source380/381，各1个CATALOG、3快照和1地区DIRECTORY路由；保持DISCOVERED/REVIEW_REQUIRED、earlyLeadReady=false。原始政策/页面/feed不可变，版本/父配置CAS、URL/hash/UTC/限速核查不通过即拒绝。新来源目录能在后续数据库读取时复用，不变更现有来源或误激活扫描。

大feed使用显式HTTP_RESPONSE_BODY_BASE64_GZIP_V1无损元数据记录，raw_hash仍为原HTTP未压缩字节；无物理表迁移。解码器限定8MB、单gzip成员、CRC、EOF、无尾随字节和原hash，反例拒绝。读回6/6原hash正确，其中2压缩，单事务SQL均小于1MB，避免大包413。既有V1记录未更改。

实际每源新增5行（目录1/快照3/路由1），同命令重放changed=0；再用DB真实身份/配置恢复来源并生成增量命令，newCaptureIdentities=0且实际changed=0。不凭上一份计划冒充已归档证明。未触及租户/Auth、未激活来源、未建立商机或联系人，商机总48不变。

验证：8项新合同测试exit0、当前全部联系人程序669项exit0、workspace exit0、diff检查通过。相邻verify.py重放私有DB读回、原件解码、权限、路由和两类重复命令，输出actual.json；附属Minneapolis/Jacksonville离线verifier已由Root实际重跑。

格式边界：新证据MD的Prettier检查通过；技术合同文档的全文件检查仍因既有多余空行警告失败。用HEAD原文单独检查复现同一警告，保留format-baseline.txt，未为本任务改排历史段落。Owner为文档维护，影响仅全文件格式检查，解除条件为后续独立空行整理并重跑；不影响本包原件/SQL/哈希验证。

剩余：原始申请日期语义、商业门店用途、同店招牌申请、原件联系人/附件和有效决策人均未由目录证明。Root持有后续数据源审查；固定源恢复或找到独立允许的官方服务并完成真实记录门后才能接业务采集。任务150仍IN_PROGRESS，没有增加已跑通城市计数。源披露许可、机器人策略和目录开放不能代替每个数据集的实际使用授权。
