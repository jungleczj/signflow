# 联系人新增来源核验（2026-12-04）

OBSERVED表示官方字段/权限可观察，不等于实际取得采购人。当前用户选择先Contacts展示与来源扩展，暂不入库。来源研究子代理完成metadata验证后遇资源限制，主智能体汇合；没有将未执行项标为完成。

| 来源               | 实际状态                                        | 数据价值与限制                                                                   |
| ------------------ | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| Overture Places    | 区域身份和匹配ID渠道实读成功，接入中            | 官网、门店电话、邮箱、社媒；非采购权。来源版本、原始发布文件/hash保留            |
| AllThePlaces       | 免费品牌文件实读成功，接入中                    | 官方store locator汇编CC0；可能与Overture同一上游，不双算独立佐证                 |
| OpenStreetMap      | 原产品路径已接，存在超时                        | 商户渠道；非老板直线                                                             |
| 商户官网           | 原产品安全读取器已接                            | JSON-LD人物/门店渠道，普通About正文人物待完善                                    |
| TABC现有许可证     | 官方Socrata元数据及聚合已读                     | 7hf9-qc9f，Austin5768条；phone全表为空。法律经营主体辅助，不是电话源             |
| TABC待批申请       | 官方Socrata元数据及聚合已读                     | mxm5-tdpj，Austin22条；phone全表为空。近期经营主体/申请时间辅助                  |
| Austin餐饮检查     | 官方元数据与聚合已读                            | ecmv-9xxi，6443 facility_id，最新检查2026-11-10；无电话邮箱，不能视为实时开店流  |
| TDLR TABS项目页    | 一条真实店址页面已人工回溯                      | Tenant/Owner/Design/RAS各角色分开，有项目联系人；自动搜索/解析尚未接入           |
| TDLR店铺CSV        | 官方HEAD200，未下载记录                         | robots明确Disallow /\*.csv，停止自动读取；虽然有BUSINESS PHONE字段，不能据此绕过 |
| CMS NPPES组织      | 原产品免费来源已接                              | 仅医疗行业组织办公电话；不能用医生/医疗联系人充普通门店                          |
| 加盟披露FDD Item20 | 官方规则已核实，未批量读                        | 当前加盟经营者及门店电话；文件年份/州公开限制，不能把前加盟商或私人电话导入      |
| 商会会员/开业公告  | 公开入口已研究，未建立批量许可                  | 角色与官网种子；不保证允许自动汇编/导出                                          |
| Facebook           | 目录/官网公布链接可接；真实Page API未接         | 陌生Page资料需token/用途准入；账号链接不等于管理员直达                           |
| Instagram          | 目录/官网公布链接可接；Business Discovery未授权 | 已知username与专业账号授权，不是任意电话邮箱目录                                 |
| LinkedIn           | 官网/目录的链接可接；陌生人物API未接            | 帮助核验角色，开放email仅授权人自己；不得绕限制抓取                              |
| WhatsApp           | 官网主动公布的click-to-chat路由可接             | 已知商务渠道而非陌生号码目录，公开链接不等于opt-in                               |
| YouTube/TikTok/X   | 链接分类已支持；联系人API未接                   | 各需key/授权/付费条件，不能把链接解析说成批量读取联系人                          |
| Google Places/Yelp | 比较保留，未接生产                              | 有套餐和存储/导出/地图许可限制，本轮不开户付费                                   |

官方入口：[TABC current](https://data.texas.gov/resource/7hf9-qc9f.json)、[TABC pending](https://data.texas.gov/resource/mxm5-tdpj.json)、[Austin food](https://data.austintexas.gov/resource/ecmv-9xxi.json)、[TDLR robots](https://www.tdlr.texas.gov/robots.txt)、[TDLR格式](https://www.tdlr.texas.gov/dbproduction2/lrformat.txt)、[TABS实例](https://www.tdlr.texas.gov/TABS/Projects/TABS2026028404)。社媒逐平台官方权限引用见同日docs/research/2026-12-04-contact-discovery-social-research.md。

本轮实际新增目录接入是Overture与AllThePlaces；十余来源是核验矩阵，不能声称全部已经接入。TDLR CSV自动读取被robots禁止，相关记录请求数0。TABC city须upper(city)='AUSTIN'，不能小写不一致误判无数据。
