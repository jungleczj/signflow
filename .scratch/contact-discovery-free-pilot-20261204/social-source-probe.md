# 免费社媒来源只读验证

UTC: 2026-12-04T06:57:23.504178+00:00

本次只请求平台 robots 文件；不请求真实账号、不登录、不调用 API、不发送消息。所有账号 URL 仅允许在调用方内存中处理，落盘使用 allowlist 摘要。

| 平台      | HTTP | robots 结果                               | 无凭据 API 状态                                        |
| --------- | ---- | ----------------------------------------- | ------------------------------------------------------ |
| facebook  | 200  | ROBOTS_READ_ONLY                          | TOKEN_AND_PUBLIC_PAGE_ACCESS_REVIEW_REQUIRED           |
| instagram | 200  | ROBOTS_READ_ONLY                          | TOKEN_AND_PROFESSIONAL_ACCOUNT_REQUIRED_KNOWN_USERNAME |
| linkedin  | 200  | ROBOTS_READ_ONLY                          | NO_OPEN_STRANGER_PEOPLE_CONTACT_API                    |
| whatsapp  | 200  | ROBOTS_READ_ONLY                          | PUBLISHED_CLICK_TO_CHAT_ROUTE_NO_DIRECTORY_LOOKUP      |
| youtube   | 200  | ROBOTS_READ_ONLY                          | API_KEY_REQUIRED_FOR_PUBLIC_CHANNEL_API                |
| tiktok    | None | NETWORK_UNAVAILABLE_NO_PERMISSION_ASSUMED | USER_AUTHORIZATION_REQUIRED_DISPLAY_API                |
| x         | 200  | ROBOTS_READ_ONLY                          | API_AUTHORIZATION_AND_PAID_CREDITS_REQUIRED            |

OBSERVED：以上 HTTP 状态仅为本机真实 robots 请求结果；不能推导已获平台自动采集许可。官方 API 边界沿用当日已核验文档，链接见 JSON 的 source。

OUR DESIGN：调用 discover_social_links(html, base_url) 或 extract_official_social_links 同名别名；返回官网主动公布的候选账号。调用 summarize_social_links(records, sample_key) 后才可落盘，禁止直接序列化包含 url 的 records。

官网关联账号不等于平台认证、当地分店匹配、具名负责人或采购权限。排除分享按钮、登录、帖子/视频与伪造域名；支持 a[href] 与 JSON-LD sameAs，去追踪参数并去重。

WhatsApp 仅在官网公布具体 click-to-chat route 时标记共享渠道入口，不认为已取得负责人、号码有效性或营销 opt-in。其他平台本轮仅得账号链接，不得计为已取得联系人。

真实商户样本数本探针为 0；待主 pilot 调用函数后单独统计，不能把 robots 成功或 synthetic checks 算成商户联系人成功。

验证：合成 parser checks PASS；平台 robots 请求 7 次；平台取得联系人 0；真实账号请求 0。

执行记录：默认沙箱首轮 7 次均无 HTTP 响应；经自动审查许可的公开网络只读重试 7 次，6 个 robots 返回 HTTP 200，TikTok 无 HTTP 响应。两轮合计 14 次尝试；未请求真实账号。最终代码再次通过 9 项合成 parser 检查与 AST 解析（exit 0），未为格式检查重复发起网络请求。
