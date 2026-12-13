# Existing onboarding and local auth repair

2026-12-07 — unnumbered production bug reports; existing stage only. Task150 remains IN_PROGRESS; its contact regionalization is not complete and its unrelated changes are not included here.

## Observed and contract

- OBSERVED: user screenshot shows bootstrap success followed by the legacy source-sync error. Vercel production dpl_3hXsc3EvVvgtnmjwf3Q1rAEAK7ru has POST /api/sources/sync 502 followed by 202; no runtime error detail was emitted. Do not claim a persistent upstream outage or a specific failing provider without evidence.
- OBSERVED: a real local GET at http://localhost:3000/auth/google/start?next=%2Fopportunities generates redirect_to=http://[::]:3000/auth/callback?next=%2Fopportunities. The bind address must not become the browser callback authority.
- OBSERVED: the email form passes the bare origin as emailRedirectTo, losing both the PKCE callback and the requested destination.
- OUR DESIGN: successful workspace bootstrap navigates to the safe requested route and existing database archive reads; creating a workspace does not trigger a legacy Austin backfill as a prerequisite. Bootstrap failure remains visible; a network error re-enables the form. Do not silently claim a source sync succeeded.
- OUR DESIGN: use the incoming loopback Host authority only when Next exposes a wildcard local bind origin; require a matching port and a strictly loopback authority, reject arbitrary Host/forwarded headers. Canonical production origins are unchanged. Email uses the same safe callback destination as Google.

## Parallel preflight and ownership

Root owns onboarding client/form/tests and auth request-origin/routes/tests; independent diagnostics/tests may run concurrently. Three existing subagents were checked and remain unavailable due to usage limits until Dec10; no delegation is claimed. Shared Git/release and any cloud mutation are serialized. No UI redesign, landing artifact edits, dependencies, database/schema/Auth configuration changes, fake account, email sending, or reset. Existing tenant bootstrap is exercised only by the user's real session.

## Acceptance

RED regressions must reproduce wildcard-host callback and post-bootstrap dependency; GREEN scoped tests plus actual local start redirects. Browser interaction verifies single bootstrap, failure retry, safe navigation, five widths and keyboard; simulated response boundaries are labeled as such, never as real authentication or tenant-write evidence. Production uses an isolated copy of the existing deployed revision plus this bounded repair; private files/credentials and unrelated dirty work are excluded. Read back Ready and actual route behavior before claiming deployed. Google/mail provider completion and the user's existing workspace entry remain user-session checks.

2026-12-07 verification: real local wildcard callback RED reproduced; regression RED 4 failures/5 passed → GREEN58. Typecheck/scoped ESLint exit0. Controlled form boundary five viewports/keyboard/retry/idempotent-replay navigation/email target passed, zero source-sync requests and zero actual writes. First Vite run had dependency re-optimization/React duplication; independent cache and eager dependency entry fixed the harness, original failure retained. Existing locked Next dependencies were synced with frozen install after the test launcher attempted an offline update; no package/lock version changes.

Production deployment dpl_Fk4Ye8WHrcgwDLWV6hDjDHgZn2Sv is Ready, aliases confirmed. Ordinary public Chromium returned200, awaited the actual Sign shop name form and verified the new repair bundle while old blocking text was absent. Real Google start307 has https://signflow.cn/auth/callback?next=%2Fopportunities; browser stopped at provider boundary. Python client403 is not called a site outage. Protected-origin CLI read was rejected by auto-review and not executed; ordinary public browser completed a safer verification with no protection bypass. Full real-user provider completion and workspace entry remain pending the user session; no fake Auth user/tenant, DB/Auth config write, email, protected deployment bypass or UI redesign.

Committed test log copies normalize trailing whitespace only; original /private/tmp test logs remain unchanged. No assertion, exception, failure count, or outcome was altered.

2026-12-07用户确认本地使用Continue with Google后复核：运行中的3000端口真实start307读回redirect_to=http://localhost:3000/auth/callback?next=%2Fopportunities，缺code的callback307保持localhost/login。未完成provider授权或读取实际用户会话，不能将URL检查作为完整登录验收；已请用户关闭旧授权页重新发起。local-recheck.json为本次读回，代码仍f0d6353，无新增Auth配置、租户或DB写。初次沙箱本地网络EPERM，正常审批后的同一只读检查exit0。
