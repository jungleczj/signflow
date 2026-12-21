# Remote Google redirect diagnosis

Unnumbered user repair 2026-12-07; root owner. User explicitly reports remote Google login returns localhost. Scope: one production Supabase ref cqgahycxekkmjgowwldo, auth site URL/redirect allow-list and application origin only. No Auth users, credentials, providers, tenant data, sessions or DB schema writes.

OBSERVED: actual READY preview start route emits HTTPS same-preview /auth/callback?next=/opportunities. Local root config contains loopback defaults, but does not prove cloud config. Official docs state missing/mismatched allowed redirect falls back to Site URL. Existing CLI management login can access exactly intended project; direct management read should output only site URL/allow-list, never provider secret fields. Need prove cloud setting before patch.

If stale loopback default or missing exact deployed host is confirmed, preserve existing unrelated approved URLs and prepare a two-field PATCH: site_url and uri_allow_list only. Append production signflow.cn/www and verified project host callbacks; do not allow arbitrary *.vercel.app or broad external redirects. Readback exact fields and ensure all unrelated settings unchanged. Public app safe-next validation remains. No full config push with local defaults. Actual user provider/code/session travel remains UNVERIFIED until user re-login.

Parallel preflight: Vercel DNS request waiting for Aliyun owner; production minute Cron owner decision pending; no UI/layout or task150 shared-file changes from this repair.

Auto-review rejected production Auth URL PATCH before execution: requires explicit authorization for precise production security config and Vercel hostname wildcard scope. Original PATCH did not run. Prepared narrower exact-host five-rule plan, no wildcard hostname, retaining only previous localhost3000 local callback; owner confirmation pending. Do not execute old plan or use indirect tool. DNS on Aliyun and production Cron choices remain independent.

2026-12-07生产正式域名修复（OBSERVED）：用户再次报告生产登录后回localhost，并明确回复“允许修改为这三个地址”。重新只读确认SiteURL仍http://localhost:3000、allowlist空、beforehash3d99294d...；未重试旧通配预览方案。已通过正常审批仅PATCH site_url=https://signflow.cn、uri_allow_list=https://signflow.cn/**,https://www.signflow.cn/**,http://localhost:3000/**。实际GET回读相同，所有其他Auth配置逐键相等，无Auth用户或租户写入、schema变更0。执行actor system:production-auth-origin:20261207、幂等标签production-auth:534e5a...；脚本以beforehash阻止未知配置覆盖，不宣称ManagementAPI原生幂等支持。官方SupabaseCLI系统凭据仅内存使用，未记录或输出。结果auth-production-fix-result.json。回调构造本地6测试通过；真实Google用户同意→code交换→cookie及目标页的完整登录仍需用户在手机重登验收，不能把管理配置和start307当认证完成。

2026-12-07负责人实测确认：明确回复“已返回signflow.cn，登录正常”，记录为USER_VERIFIED完整Google登录回跳验收，代理未读取用户cookie。正式Auth回跳修复通过；电脑主域名访问仍是独立网络问题，手机已可访问，不扩大为所有客户端可达。
