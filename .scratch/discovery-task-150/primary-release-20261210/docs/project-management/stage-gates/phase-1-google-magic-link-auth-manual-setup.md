# Phase 1 Google 与 Magic Link 登录手动配置

> 状态：`IN_REVIEW`  
> 云端执行人：Product Owner / Tech Lead  
> 边界：研发代理只维护代码和本清单，不替用户修改云端 Supabase 或 Google Cloud 配置。

## 已实现的应用合同

- 已验收落地页的既有 `Sign in` 进入 `/login`；登录页提供 `Continue with Google` 与 Email Magic Link 两个入口。
- 邮箱入口使用 Supabase `signInWithOtp` 发送 Magic Link，密码字段数量为 `0`。
- Google 使用 PKCE；授权页在顶层窗口打开，避免被第三方 iframe 策略阻断。
- Google 回调为 `/auth/callback`，Magic Link 回调为 `/auth/confirm`。
- 回调只接受内部 `next` 路径；无效或外部路径回退 `/opportunities`。
- 已有 active Membership 的用户进入 `/opportunities`；没有 Membership 的新用户进入 `/onboarding`。
- 登录失败只显示通用错误，不泄露邮箱是否已注册；token hash 不保留在失败 URL。

## 1. Google Cloud 手动配置

在 Google Auth Platform 创建 `Web application` OAuth Client：

1. Authorized JavaScript origins 添加：
   - `http://127.0.0.1:3019`
   - 正式部署后再添加实际 HTTPS 应用 Origin。
2. Authorized redirect URIs 添加：
   - `https://cqgahycxekkmjgowwldo.supabase.co/auth/v1/callback`
3. 保存 Client ID 与 Client Secret；不得写入仓库、聊天、浏览器前端变量或日志。

## 2. Supabase Google Provider 手动配置

打开项目 `cqgahycxekkmjgowwldo`：

1. `Authentication → Providers → Google`。
2. 启用 Google。
3. 填入上一步的 Client ID 与 Client Secret。
4. 保存。

## 3. Supabase URL Configuration

进入 `Authentication → URL Configuration`：

1. 当前 MVP Site URL：`http://127.0.0.1:3019`。
2. Redirect URLs 至少加入：
   - `http://127.0.0.1:3019`
   - `http://127.0.0.1:3019/**`
3. 部署后以真实 HTTPS 域名增加对应的 Origin 与 `/auth/callback**`，不要删除当前本地入口，直到本地 MVP 验收结束。

## 4. Magic Link 邮件模板

在 `Authentication → Email Templates` 中，把 `Magic Link` 和 `Confirm signup` 两个模板的主链接都改为以下服务器验证形式：

```html
<a href="{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">
  Continue to SignFlow
</a>
```

邮件正文不得包含密码，不得把 access token、refresh token 或原始 OTP 写入查询日志。若要向任意真实客户邮箱发送邮件，配置受控的 Custom SMTP；关闭邮件供应商的链接跟踪，避免其重写一次性链接。

## 5. 人工验收

### Google

1. 从落地页点击 `Sign in`，进入 `/login?next=...` 后点击 `Continue with Google`。
2. Google 授权页必须在顶层打开，不得困在 iframe。
3. 已有成员返回安全的原始 `next` 路径；新账号返回 `/onboarding`。
4. URL 不包含 access token、refresh token 或 Client Secret。

### Email Magic Link

1. 点击 `Continue with email`，密码字段数量必须为 `0`。
2. 输入真实邮箱并发送；页面显示 `Check <email>` 和 60 秒重发倒计时。
3. 邮件到达后点击一次；回调成功建立 cookie session。
4. 已有成员返回 `/opportunities`；新账号返回 `/onboarding`。
5. 重复点击已消费链接必须安全失败并回到登录弹窗，不得泄露 token hash。

## 完成标准

- Google 既有用户、新用户：`2/2 PASS`。
- Magic Link 既有用户、新用户：`2/2 PASS`。
- 外部 `next` 跳转成功数：`0`。
- 登录界面密码输入框：`0`。
- 登录回调 URL 泄露 token/secret：`0`。
- 登录页 console/page error：`0`。
- 至少一次真实旅程完成 `Google → Supabase callback → session cookie → 原始 next 路径 → active membership 授权读写`；mock provider 或仅检查 `/authorize` URL 不计入 PASS。
- 云端配置完成并由 Product Owner 回传不含密钥的 PASS/FAIL 结果后，才可把本项从 `IN_REVIEW` 更新为 `DONE`。

## 2026-09-20 当前阻断证据

- 本地 `http://127.0.0.1:3019/login?next=%2Fopportunities` 已真实请求 hosted Supabase。
- hosted Supabase 返回 `400 validation_failed: Unsupported provider: provider is not enabled`。
- 结论：应用请求与回调地址已生成，但 Google Provider 尚未启用；当前状态为 `UNVERIFIED / NO_GO`。
- 解除条件：Product Owner 完成第 1–3 节配置后，仅回复“Google Provider 已启用”，研发代理再执行不读取密码、Cookie、token 或 Client Secret 的真实浏览器验证。
