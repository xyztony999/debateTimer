# PageSpec — 忘记密码与重置完成（访客视角）

| 属性 | 值 |
|------|-----|
| 文档性质 | 交互规格【R23】：已按本篇实现，并于 2026-12-19 随发版 PR #94 上线——管理员通道可用；邮件表单在服务器配置 SMTP 并发布新版隐私说明之后才出现。v1.1 增量以【R24】标注（§5.4 承接 `/verify-email` 规格移册与注册来源验证——D152，已随 R24 上线——2026-12-20，PR #95） |
| 版本 | v1.1 |
| 状态 | 已发布（v1.0，2026-12-19 随发版 PR #94 上线——管理员签发通道；邮件通道待启用；交付门控第 3 轮复查 WARN、无阻断项）+ 已发布（v1.1【R24】，2026-12-20，PR #95） |
| 最后更新 | 2026-12-19 |
| 用户类型 | 访客（主角色：忘记口令的账号持有人以未登录状态操作，FL v1.8 §2.4.1.1「密码找回」；【R24】§5.4 增注册时填写邮箱的验证——同为无登录态访客流程）；管理员为间接角色（通道一签发链接后由本页消费，签发界面在 admin-page PageSpec §4.4【R23】） |
| 覆盖页面 | ① `/forgot-password` 忘记密码页（新页面）② `/reset-password` 重置完成页（新页面，`?token=<64-hex>` 为必要查询参数）③ 【R24 v1.1】`/verify-email` 邮箱验证落地页（规格自 S-01-account PageSpec §5.5 移入——D152：改令牌单因子后为无登录态访客流程，判定理由与 D108 同型；原册保留路由事实与指路）——三页共用 AuthShell 氛围壳 |
| 上游依据 | FL v1.8 §2.4.1.1；AA v1.6 §2.2.1.7；S-01 PRD v1.3 §5.11、§5.12、§5.14（注册可选邮箱与单因子验证路径）、§9；API 文档 api-S-01-auth.md v1.3（PASSWORD-RESET-REQUEST、PASSWORD-RESET-COMPLETE、STATUS `mailReady`、EMAIL-VERIFY 单因子修订——D145/D146）；api-D-01-admin.md v1.3（A8——链接的来源，本页只消费）；R23 决策 D94、D106、D108、D110；【R24】决策 D130/D152、S-01 模块决策 D29/D30（全局 D145/D146） |
| 规划落点 | `src/PasswordRecoveryPage.jsx`（忘记密码页）与 `src/ResetPasswordPage.jsx`（重置完成页）——或一个路由组件按路径分支（实现取舍，代码阶段定）；`src/services/authService.js` 扩展（requestResetEmail / completeReset）；【R24】`src/EmailVerifyPage.jsx` 改造（移除登录前置流程，按 §5.4 重写状态机）；`src/App.jsx`（公开路由不变） |
| 交互确认方式 | d4 分册 Step 4 的七项确认以「用户裁定 + 设计默认取舍」替代：依据用户裁定 D83（两种找回方式都做、链接 24 小时单次有效）与决策 D94/D106（统一提示与统一成功响应）、D108（独立成册判定）、D110（`mailReady` 探测）；【R24】v1.1 增量依据用户裁定 D118（注册邮箱选填、验证不依赖登录——修订 R23 D86/D109）与设计决策 D130（令牌单因子）、D152（规格移册）。确认记录见 §8.0 |

> 组件命名说明：本栈为 MUI 函数组件 + hooks（profiles/react-vite-web/skills/frontend-specs/SKILL.md）。两页共用登录页的 AuthShell 氛围壳与隐私说明弹窗组件（`PrivacyNoticeBody`，S-01-account PageSpec 复用件）。

## 1. 模块元信息（FX-001~005）

### 1.1 元信息表

| # | 项 | 值 |
|---|----|----|
| FX-001 | 模块编码/名称 | 页面归属 S-01 账号与准入（S-01-07 密码找回，FL v1.4 §2.4.1.1）；归档 `guest/password-recovery` |
| FX-002 | 所属 App / 技术栈 | debate-timer SPA（React 19 + Vite + MUI）。`/forgot-password`、`/reset-password` 均为**新增公开路由**，懒加载（与 `/login` 同级，不包 ProtectedRoute） |
| FX-003 | 业务类型 | master_data（账号聚合上的找回流程；页面只消费令牌与提交口令，不展示任何账号数据） |
| FX-004 | 页面类型 | config（AuthShell 单卡表单页 ×2；无列表、无详情、无 Tab） |
| FX-005 | 布局骨架 | 与 `/login` 同构：AuthShell 全屏氛围壳 + 居中卡（maxWidth 420）+ 卡头（品牌行、LanguageSwitcher、暗色切换）+ 垂直 Stack 表单 |

### 1.2 独立成册判定（决策 D108，应 ask「并入还是新建」）

**判定：新建 PageSpec，不并入 login.md。** 理由四条：

1. **路由原则**：d4 分册按页面/路由组织 PageSpec。忘记密码页与重置完成页是两个**新公开路由**，不是 `/login` 表单的分区或视图切换（对照：R20 二次验证是同一表单内的视图切换，故并入 login.md；本两页有独立 URL）。
2. **到达路径多元**：重置完成页的入口不止登录页——重置邮件里的链接、管理员转交的链接都可以在任意浏览器的任意状态下打开；把它挂在 login.md 下会让「覆盖页面」声明与路由表越界。
3. **先例一致**：R20 为新路由 `/gate` 新建了 S-01-account PageSpec，宿主（登录页）只登记跳转；R21 为跨页全局组件新建 announcement-banner。本判定沿同一方向：独立用户面独立成册，防规格碎片化。
4. **用户面差异**：忘记密码页有一条登录页没有的降级维度（`mailReady` 驱动的邮件表单整体收起）与 IP 事前告知行；并册会让登录页的形态机混入无关分支。

## 2. Action 定义（FX-006~016）

| 编码 | 名称 | 触发 | 前置条件 | 调用接口 | 成功反馈 | 失败反馈 |
|------|------|------|---------|---------|---------|---------|
| A01 | fetchStatus | 页面挂载 | 无 | GET /api/auth/status（S-01 STATUS，匿名；响应含就地修订新增的 `mailReady`，决策 D110） | 得到 `mailReady` 驱动忘记密码页形态（§5.1） | 静默：取不到时按 `mailReady:false` 的保守形态渲染（§5.1 降级注） |
| A02 | requestResetEmail | 「发送重置邮件」 | `mailReady === true` 且地址非空 | POST /api/auth/password/request-reset `{address, lng}`（S-01 PASSWORD-RESET-REQUEST，双键限流） | 恒定成功态（§5.1 FX-16） | 400 `EMAIL_FORMAT`：表单内提示；429：限流提示（`{{minutes}}` 取 Retry-After）；其他：直显服务端消息 |
| A03 | completeReset | 「重置密码」 | URL 携带合法形态的 `token` 且两次口令一致 | POST /api/auth/password/reset `{token, password}`（S-01 PASSWORD-RESET-COMPLETE，不限流） | 成功态（§5.2 FX-26） | 400 `LINK_INVALID`：失效态（§5.2 FX-25）；400 口令格式：表单内提示；其他：直显服务端消息 |
| A04 | gotoLogin | 「返回登录」「去登录」 | 无 | 无——`navigate('/login')` | — | — |

Action 后置统一行为：进行中禁用触发按钮；错误优先按 `code` 用本地词条表达（不解析 message），无对应词条时直显服务端消息；令牌只存在于组件 state 与 URL，不写 localStorage、不输出到控制台。

## 3. 字典 Key 清单（FX-017~020）

| Key | 来源 | 消费位置 |
|-----|------|---------|
| EP-I18N-01 `lng`（en/fr-CA/zh-Hans） | enum-pool.md §3.6 | A02 的 `lng` 参数（缺失或非法回退 `en`，服务端同规则双保险）；卡头语言切换 |
| 【R23】STATUS 的 `mailReady` | api-S-01-auth.md v1.2 §4.4（就地修订，D110） | 忘记密码页形态二分支（§5.1）；重置完成页不依赖它（不发邮件） |
| 【R23】EP-IDENT-10 `passwordResetChannel` | enum-pool.md v1.4 §3.1 | 本页不展示通道（统一提示两通道合一，D106）；仅注记完成接口的失败语义与通道无关 |
| i18n 词条组（新增） | src/locales/{zh-Hans,en,fr-CA}.json | `recovery.*`，三语取值见 §5.3；登录页入口词条 `auth.forgotPassword` 在 login.md §5.7 |

下拉数据源：无下拉。

## 4. 列表页（FX-021~051）

**不适用**——两页均无列表区块，整章裁剪。

## 5. 表单页（FX-052~112）

### 5.1 `/forgot-password` 忘记密码页

**正文顺序**：标题与副标题 → 通道说明（管理员通道，恒显）→（`mailReady === true` 时）邮件表单分组 →（`mailReady === true` 时）IP 事前告知行 → 底部「返回登录」。

| # | 项 | 值 |
|---|----|----|
| FX-11 | 标题与副标题 | `recovery.title` / `recovery.subtitle` |
| FX-12 | 管理员通道说明（恒显） | `Typography variant="body2"`：`recovery.adminChannel`。不做任何输入与按钮（通道一的签发在管理后台 A8，本页只告知路径） |
| FX-13 | 邮件表单分组（`mailReady === true` 时渲染） | 小标题 `recovery.emailTitle`；TextField：label `recovery.emailLabel`、`type="email"`、`autocomplete="email"`、必填、提交时 trim；主按钮 `recovery.emailSubmit`。【R23 复查修订 M-4】`mailReady` 判定含 `PUBLIC_ORIGIN` 合法性——邮件里的链接基址只认该配置、不认请求 Host 头（伪造 Host 可把链接指到别处），未配置或非法时同 SMTP 未配置的降级形态 |
| FX-14 | 客户端校验 | 仅 required + trim；格式规则依赖服务端（400 `EMAIL_FORMAT` → 表单内提示词条 `recovery.emailInvalid`：「请输入有效的邮箱地址。」/「Please enter a valid email address.」/「Saisissez une adresse courriel valide.」） |
| FX-15 | IP 事前告知行（`mailReady === true` 时渲染，位于主按钮之下） | `Typography variant="caption"` + 行内「隐私说明」入口：文案 `recovery.ipNotice`，入口复用登录页的隐私说明弹窗组件与既有词条 `auth.privacyNoticeLink`/`auth.privacyLoading`/`auth.privacyLoadFailed`/`auth.privacyRetry`/`auth.privacyClose`（不新造弹窗实现）。事前告知是 `password_reset_email_requested` 记 IP 的依据（P-04 API v1.2 §4.1.4） |
| FX-16 | 提交成功（恒定成功态，D94/D19） | 表单分组整体替换为成功卡：`recovery.emailSent`（「如果这个邮箱对应一个账号，我们已经发送了重置邮件。请到邮箱里查收，链接 24 小时内有效。」）+「返回登录」。**不区分**账号是否存在与投递成败——响应差异只来自格式（400）、可用性（503）与限流（429），三者都与账号存在性无关；响应耗时也与账号存在性无关（服务端统一成功响应先于账号查询发出，【R23 复查修订 M-2】，签发与投递在响应后的后台任务完成） |
| FX-17 | 限流（429，双键任一命中） | Alert：`recovery.tooMany`，`{{minutes}}` 取响应头 `Retry-After` 换算（不足 1 分钟按 1 计）；主按钮禁用，提供「重试」只恢复可提交状态，是否放行由服务端决定 |
| FX-18 | 首绘降级（`mailReady === false`） | 不渲染邮件表单分组与 IP 告知行（FX-13~FX-15、FX-17），只保留标题、副标题与管理员通道说明（FX-11、FX-12）+「返回登录」。副标题在降级下语义仍成立（第二种方式不可用，第一种照常） |
| FX-19 | 降级判定与保守缺省 | A01 未返回（加载中）时：先按降级形态渲染（无表单），`mailReady:true` 到达后展开——短暂只有管理员通道说明是可接受的保守缺省；A01 失败时**停留在降级形态**并不报错（该页的核心路径——管理员通道——不依赖任何接口） |
| FX-20 | 503（`EMAIL_UNAVAILABLE`） | 理论上 `mailReady:false` 时表单不渲染；防御：收到 503 时隐藏表单分组、显示管理员通道说明加一行 `recovery.emailUnavailable`（「服务器未开启邮箱找回，请联系管理员。」/「Email recovery isn’t available on this server. Contact an administrator.」/「La récupération par courriel n’est pas disponible sur ce serveur. Contactez un administrateur.」） |
| FX-21 | 其他错误 | 直显服务端消息（表单内 Alert），表单值保留 |

### 5.2 `/reset-password` 重置完成页

**入口**：① 重置邮件里的链接 ② 管理员转交的链接（D-01 A8 响应，基址 `PUBLIC_ORIGIN`/Host）——均指向 `/reset-password?token=<64-hex>`。**深链形态注记**：SPA 托管沿根路径 404 跳转机制（site/404.html 编码回跳），`?token=` 查询串在跳转中的保真度须在实现前实测（R23 需求摘要的既定注记；实测结论回填本行）。**实测结论（2026-12-19，代码阶段 node 模拟 site/404.html 与应用入口 index.html 两段脚本，根路径与 /app/ 前缀两种入口 × 三个 64-hex 样例）**：`/reset-password?token=<64-hex>` 经 `/app/?/reset-password&token=<64-hex>` 中转后还原为 `/app/reset-password?token=<64-hex>`，token 逐字节一致、Router 按 `/reset-password` 匹配——保真成立，无需改用 §5.2 注记所述的替代形态（404 页的 `~and~` 编码还会还原查询值内的 `&`，链接只带单个 `?token=` 参数时往返无损耗）。

| # | 项 | 值 |
|---|----|----|
| FX-22 | 参数校验 | 挂载时读 `?token=`：缺失或非 64 位 hex → 直接渲染失效态（FX-25），不渲染表单 |
| FX-23 | 表单 | 标题 `recovery.reset.title` / 副标题 `recovery.reset.subtitle`；① 新密码：`type="password"` + 明文切换图标按钮，label `recovery.reset.newPassword`，helperText `recovery.reset.passwordHint`（「8–200 个字符。」）② 确认新密码：同型，label `recovery.reset.confirmPassword` ③ 主按钮 `recovery.reset.submit`（「重置密码」） |
| FX-24 | 客户端校验 | 两输入 required；两次不一致 → 表单内提示 `recovery.reset.mismatch` 且按钮禁用；长度 8–200 前端预校验（不符时按钮禁用，helperText 变红）——提交给服务端的只剩真正的令牌校验 |
| FX-25 | 失效态（400 `LINK_INVALID`） | 整卡替换为失效卡：图标 + `recovery.reset.invalidLink`（「链接无效或已过期，请重新联系管理员或重新请求重置邮件。」）+「返回登录」。**不区分**无效/过期/已用（D106 两通道提示合一）；不提供在页内重发邮件的入口（重发在忘记密码页） |
| FX-26 | 成功态 | 整卡替换为成功卡：`recovery.reset.done`（「密码已重置。现在可以用新密码登录了。」）+ 主按钮「去登录」（`recovery.reset.goLogin` → A04）。已启用两步验证的账号下次登录仍需动态口令（绑定不动，D83）——成功卡加一行小字说明 `recovery.reset.totpNote`（「如果你的账号开启了两步验证，登录时还需要输入动态口令。」/「If your account uses two-step verification, you’ll still enter a code when you sign in.」/「Si votre compte utilise la vérification en deux étapes, un code vous sera toujours demandé à la connexion.」） |
| FX-27 | 提交中 | 主按钮禁用；表单值保留 |
| FX-28 | 口令格式服务端兜底 | 400 `Password must be 8–200 characters`：表单内直显（前端已预校验，正常流不会到达） |
| FX-29 | 令牌的存放 | `token` 只来自 URL、只进 A03 请求体；成功/失败后不写任何存储、不输出到控制台；浏览器历史中残留的链接因令牌单次有效而天然失效，不做主动清除。【R23 复查修订 M-5】本页所在的 index.html 声明 `no-referrer`（先于第三方字体请求），带令牌的完整网址不会作为 Referer 发给任何第三方；应用不读取 `document.referrer` |
| FX-30 | 会话语义 | 两页全程不建立会话、不触碰 Cookie；完成重置后由用户自行登录（成功卡引导） |

### 5.3 新增界面词条（三语；命名空间 `recovery.*`，决策 D112——本页私有前缀，与登录页 `auth.*`、设置页 `account.email.*`、管理页 `admin.resetPassword.*` 不共用键名）

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `recovery.title` | 重置密码 | Reset your password | Réinitialiser votre mot de passe |
| `recovery.subtitle` | 忘记密码有两种找回方式：请管理员帮你重置，或（已绑定邮箱时）用邮箱自助重置。 | Forgot your password? Two ways back in: ask an administrator to reset it, or — if you have an email on file — reset it yourself. | Mot de passe oublié ? Deux façons de le retrouver : demandez à un administrateur, ou — si un courriel est associé à votre compte — réinitialisez-le vous-même. |
| `recovery.adminChannel` | 没有绑定邮箱？请联系管理员，管理员会给你一个一次性的重置链接。 | No email on file? Contact an administrator — they can give you a one-time reset link. | Pas de courriel associé ? Contactez un administrateur ; il vous donnera un lien de réinitialisation à usage unique. |
| `recovery.emailTitle` | 用邮箱自助重置 | Reset by email | Réinitialiser par courriel |
| `recovery.emailLabel` | 绑定的邮箱地址 | Your account’s email address | Adresse courriel du compte |
| `recovery.emailSubmit` | 发送重置邮件 | Send reset email | Envoyer le courriel de réinitialisation |
| `recovery.emailInvalid` | 请输入有效的邮箱地址。 | Please enter a valid email address. | Saisissez une adresse courriel valide. |
| `recovery.emailSent` | 如果这个邮箱对应一个账号，我们已经发送了重置邮件。请到邮箱查收，链接 24 小时内有效。 | If this email belongs to an account, we’ve just sent a reset email. Check your inbox; the link works for 24 hours. | Si ce courriel correspond à un compte, nous venons d’envoyer un courriel de réinitialisation. Vérifiez votre boîte de réception ; le lien est valable 24 heures. |
| `recovery.tooMany` | 请求太频繁，请在 {{minutes}} 分钟后再试。 | Too many requests. Try again in {{minutes}} minutes. | Trop de demandes. Réessayez dans {{minutes}} minutes. |
| `recovery.ipNotice` | 提交后会记录这次请求的来源 IP。 | Submitting records the source IP of this request. | L’envoi consigne l’adresse IP source de cette demande. |
| `recovery.emailUnavailable` | 服务器未开启邮箱找回，请联系管理员。 | Email recovery isn’t available on this server. Contact an administrator. | La récupération par courriel n’est pas disponible sur ce serveur. Contactez un administrateur. |
| `recovery.backToLogin` | 返回登录 | Back to sign-in | Retour à la connexion |
| `recovery.reset.title` | 设置新密码 | Set a new password | Définir un nouveau mot de passe |
| `recovery.reset.subtitle` | 你的重置链接有效。请设置新密码，然后用新密码登录。 | Your reset link is valid. Choose a new password, then sign in with it. | Votre lien de réinitialisation est valide. Choisissez un nouveau mot de passe, puis connectez-vous avec. |
| `recovery.reset.newPassword` | 新密码 | New password | Nouveau mot de passe |
| `recovery.reset.confirmPassword` | 确认新密码 | Confirm new password | Confirmer le nouveau mot de passe |
| `recovery.reset.toggleVisibility` | 显示或隐藏密码 | Show or hide the password | Afficher ou masquer le mot de passe |
| `recovery.reset.passwordHint` | 8–200 个字符。 | 8–200 characters. | 8 à 200 caractères. |
| `recovery.reset.mismatch` | 两次输入的密码不一致。 | The two passwords don’t match. | Les deux mots de passe ne correspondent pas. |
| `recovery.reset.submit` | 重置密码 | Reset password | Réinitialiser le mot de passe |
| `recovery.reset.done` | 密码已重置。现在可以用新密码登录了。 | Your password has been reset. You can now sign in with your new password. | Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter avec le nouveau. |
| `recovery.reset.totpNote` | 如果你的账号开启了两步验证，登录时还需要输入动态口令。 | If your account uses two-step verification, you’ll still enter a code when you sign in. | Si votre compte utilise la vérification en deux étapes, un code vous sera toujours demandé à la connexion. |
| `recovery.reset.goLogin` | 去登录 | Go to sign-in | Aller à la connexion |
| `recovery.reset.invalidLink` | 链接无效或已过期，请重新联系管理员或重新请求重置邮件。 | This link is invalid or expired. Contact an administrator or request a new email. | Ce lien est invalide ou expiré. Contactez un administrateur ou redemandez un courriel. |

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji。

### 5.4 【R24】`/verify-email` 邮箱验证落地页（规格自 S-01-account §5.5 移入——D152；注册来源与无登录态验证）

邮件里的验证链接指向 `/verify-email?token=<64-hex>`（深链沿根路径 404 跳转机制，保真度实测已于 2026-12-19 通过，结论同 §5.2）。**【R24 修订 R23 D109】**验证完成改**令牌单因子**（S-01 API v1.3 EMAIL-VERIFY 匿名持有效令牌——D145/D146；令牌投递到候选地址本身就是邮箱控制权的证明：24 小时、单次、只存哈希；会话因子对「证明收到邮件的人控制着邮箱」没有增益，只对「在别的设备点开」构成阻碍）。据此本页**全程不要求登录**——下表把「别的设备点开」「没有登录态」作为常规路径而非特例处理。R23 的「未登录 → 提示先登录 → 带 `next` 回跳自动继续」流程废止（词条 `account.email.verify.loginFirst` 停用）。

| # | 项 | 值 |
|---|----|----|
| FX-31a | 进入判定 | AuthShell 卡（与忘记密码页同壳）。读 `?token=`：缺失或非 64 位 hex → 直接渲染失效态（FX-31d）。**不看登录态**——登录与否只影响成功后的引导按钮（FX-31e 注），不影响验证本身 |
| FX-31b | 自动执行 | `token` 格式合法：挂载即自动执行一次 C04（EMAIL-VERIFY，`{token}`；不需要用户点任何按钮）。未登录 → 请求照常发出（匿名接口，S-01 API v1.3——**没有登录态的请求与已登录的请求走同一接口**）；已在任意浏览器登录过其它或同一账号 → 同样照常发出（验证作用于令牌所属账号，与调用方会话无关——D145）。进行中显示线性进度；StrictMode 双挂载防抖（ref 标记已执行，沿 R23 既有实现） |
| FX-31c | 异地/无登录态的呈现语义 | 成功与失败卡片对两种情形**完全同形**（同一卡片、同一文案）——验证完成后：已登录且登录的是同一账号 → 「去设置页」按钮 + 调用 `refresh()` 重拉 `/me`；已登录但是别的账号、或未登录 → 主按钮按情形给「去设置页」或「去登录页」（见 FX-31e 分支表）。**不出现**「请先登录」「请在原设备打开」一类文案——验证已经完成，登录只是后续可选动作 |
| FX-31d | 失效态（400 `LINK_INVALID`） | 图标 + `account.email.verify.invalid`（「链接无效或已过期，请在设置页重新发送验证邮件。」）+ 主按钮分支见 FX-31e。不区分无效/过期/已用（沿 D106 统一口径）。**注册来源的失效引导差异**：注册时填写的邮箱若验证链接失效，账号照常可用（注册成功不受影响）——失效卡加一行小字 `account.email.verify.invalidRegisterNote`（「注册本身已成功，账号可以照常使用；需要邮箱找回密码的话，可以登录后在设置页重新发送验证邮件。」）——**只在能判定为注册来源时显示**（判定依据：S-01 API v1.3 EMAIL-VERIFY 失败响应不含来源信息，无法区分——故该行**恒显于失效卡**，对设置页来源的用户同样成立且无害；取舍登记 §8.0） |
| FX-31e | 成功态与后续引导 | 成功卡：`account.email.verify.done`（**既有键，引用值照 src/locales 现值**：zh「邮箱验证完成：{{address}}」/ en "Email verified: {{address}}" / fr « Courriel vérifié : {{address}} »；`{{address}}` 取响应 `email`）+ 一行小字 `account.email.verify.doneNote`（「现在可以用这个邮箱找回密码了。」）。主按钮按登录态分支：① 未登录 → 「去登录页」（`account.email.verify.goLogin` → `/login`——不携带 token，验证已完成）② 已登录且为同一账号（/me 的 `emailPending` 刚被清、`email` 命中响应地址）→ 「去设置页」（`account.email.verify.goSettings` 既有键，en 现值 "Go to settings" → `/settings/account`）+ `refresh()` ③ 已登录但是别的账号 → 「去设置页」同②（登录别的账号只是碰巧同浏览器，验证结果与它无关，回设置页看自己的邮箱状态即可）。三分支共用同一成功卡文案，按钮各异 |
| FX-31f | 409 `EMAIL_TAKEN`（并发冲突） | Alert `account.email.taken`（「这个邮箱已被其他账号使用。」）+ 说明行 `account.email.verify.takenNote`（「验证没有完成。如果你刚注册，账号本身不受影响。」）+ 主按钮分支同 FX-31e（候选保留在所属账号上，可换地址重发） |
| FX-31g | 网络与 500 | 线性进度后失败：`common.loadFailed` + 「重试」（重新执行 C04；令牌未消费时可重试——单次有效指成功即清除，失败尝试不消耗） |
| FX-32a | 词条命名空间 | 沿用既有 `account.email.verify.*` 组（R23 已实现的页面，键名不迁移——D112 的 `recovery.*` 判定针对本册自有两页，verify 页沿用其既有组避免纯扰动）；新增 4 键见下表 |
| FX-32b | 会话语义 | 全程不建立会话、不触碰 Cookie；成功后是否登录由用户自主选择（分支按钮）；URL 中的 `token` 成功后已作废，不做主动清除（沿 §5.2 FX-29 口径）；`no-referrer` 入口声明沿用（M-5） |

**词条登记**（`account.email.verify.*` 组；**真新增 4 键** = doneNote/invalidRegisterNote/goLogin/takenNote——【Gate 1 第 2 轮 W-3 按实测更正】原记口径把既有键 `goSettings` 计入新增且漏 `takenNote`；`goSettings` 为 R23 既有键沿用，en 现值 "Go to settings"（小写 s），此处照现值登记备查；`account.email.verify.loginFirst` 停用删除）：

| 键 | zh-Hans | en | fr-CA | 备注 |
|----|---------|----|-------|------|
| `account.email.verify.doneNote` | 现在可以用这个邮箱找回密码了。 | You can now recover your password with this email. | Vous pouvez désormais récupérer votre mot de passe avec ce courriel. | 新增 |
| `account.email.verify.invalidRegisterNote` | 注册本身已成功，账号可以照常使用；需要邮箱找回密码的话，可以登录后在设置页重新发送验证邮件。 | Signing up itself already succeeded and the account works as usual; to recover by email later, sign in and request a new verification email from Settings. | L’inscription a réussi et le compte fonctionne normalement ; pour récupérer par courriel plus tard, connectez-vous et renvoyez un courriel de vérification depuis les paramètres. | 新增 |
| `account.email.verify.goLogin` | 去登录页 | Go to sign-in | Aller à la connexion | 新增 |
| `account.email.verify.takenNote` | 验证没有完成。如果你刚注册，账号本身不受影响。 | The verification didn’t finish. If you just signed up, the account itself is unaffected. | La vérification n’a pas abouti. Si vous venez de vous inscrire, le compte n’est pas concerné. | 新增（Gate 1 第 2 轮 W-3 补行） |
| `account.email.verify.goSettings`（既有键沿用） | 去设置页（现值） | Go to settings（现值，小写 s） | Aller aux paramètres（现值） | R23 既有键，非新增；en 值照 src/locales 现值抄录更正（原表误作 "Go to Settings"） |

## 6. 详情页（FX-113~121）

**不适用**——无详情区块，整章裁剪。

## 7. 路由定义（FX-122~125）

| # | 项 | 值 |
|---|----|----|
| FX-122 | 路由声明 | `/forgot-password` 与 `/reset-password` → `React.lazy` 独立代码块，**无守卫包裹**（公开路由，与 `/login` 同级注册于 src/App.jsx）；【R24】`/verify-email` 为第三条公开路由（R23 起已注册于 src/App.jsx，规格自本版起在本册 §5.4——D152），同样无守卫包裹、在 axios 公共路径清单内 |
| FX-123 | 深链与查询 | `/reset-password?token=` 的 `token` 为一次性查询参数；`/forgot-password` 无参数。SPA 托管的深链经根路径 404 跳转机制回站（site/404.html），`?token=` 保真度实现前实测（§5.2 注记）——**已实测通过（2026-12-19，token 逐字节一致，替代形态不必启用）** |
| FX-124 | 入口 | ① 登录页「忘记密码？」（login.md §5.9——【R24】节号顺延）② 重置邮件与管理员转交的链接（直开）③ `/verify-email` 等其他页面不设入口 |
| FX-125 | 出口 | 全部通向 `/login`（`recovery.backToLogin`、`recovery.reset.goLogin`）；不做登录态判断——已登录用户打开本两页照常可用（给自己另一个账号找回是合法场景），不强制跳走 |

## 8. 全局一致性（FX-126~137）

### 8.0 交互确认记录（d4 Step 4 七项）

| 确认项 | 结论 |
|--------|------|
| 1 模块元信息 | §1.1；【R24】v1.1 三页均 config、AuthShell 单卡（FX-004/005） |
| 2 查询条件 | 不适用（无列表，§4 裁剪） |
| 3 表格列 | 不适用 |
| 4 operList | 不适用；页面级 Action 见 §2 |
| 5 表单分组 | 忘记密码页两组件（管理员通道说明恒显 + 邮件表单按 `mailReady` 条件渲染）；重置页单表单；成功/失效为整卡替换态。【R24】§5.4 验证页为自动执行单卡（进行中/成功/失效/冲突四态，无表单）。依据用户裁定 D83 与决策 D94/D106/D108/D110、【R24】D130/D152 |
| 6 详情 Card | 不适用 |
| 7 页面类型覆盖 | 无 hybrid/code 覆盖 |

### 8.1 一致性项

| # | 项 | 实现 |
|---|----|------|
| FX-126 | i18n | 全文案走 `useTranslation`；三语词条见 §5.3；无硬编码 JSX 文案 |
| FX-127 | 错误反馈 | 表单内 Alert + 按 `code` 用词条表达（`EMAIL_FORMAT`/`LINK_INVALID`）；429 带 Retry-After 换算；其余直显服务端消息 |
| FX-128 | 加载反馈 | 提交按钮 submitting 禁用；STATUS 未返回期间按保守降级形态渲染（FX-19），无静默空白 |
| FX-129 | 暗色模式 | AuthShell 双分支；成功/失效卡沿用 MUI 主题，无单独配色 |
| FX-130 | 语言切换 | 卡头 LanguageSwitcher；切换后已提交成功态的文案随界面语言刷新（响应语言只影响邮件正文，页面不缓存响应文案） |
| FX-131 | 会话安全 | 全程无会话；令牌只在 URL 与请求体；口令只在受控输入框；不写 localStorage、不输出到控制台 |
| FX-132 | 无障碍 | 新密码框 `autocomplete="new-password"`；明文切换按钮带 aria-label 与 aria-pressed；失效/成功卡的图标 aria-hidden；标题 Typography h1 |
| FX-133 | 响应式 | 卡宽 420，窄屏自适应；成功/失效文案自然换行 |
| FX-134 | 离线 | OfflineBanner 全局挂载；提交离线失败按网络错误直显，表单值保留 |
| FX-135 | 跳转安全 | 出口固定 `/login`，不携带用户输入；`token` 不进入任何跳转参数 |
| FX-136 | XSS/注入面 | `token` 只作为请求体字段，不插入 DOM；全部文案经 React 文本节点渲染 |
| FX-137 | 与 API 文档一致性 | A02/A03 与 api-S-01-auth.md v1.2 的 PASSWORD-RESET-REQUEST/PASSWORD-RESET-COMPLETE 逐字段对读（请求 `{address,lng}`/`{token,password}`；错误码 `EMAIL_FORMAT`/`LINK_INVALID`/429/503）；A01 的 `mailReady` 与 STATUS 就地修订一致 |

## 9. 文档版本与变更记录（FX-138~141）

**版本号规则**：`vMAJOR.MINOR`；路由集合或页面形态不兼容变更升 MAJOR。
**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v1.1 | 2026-12-19 | structural / route_changed / copy_changed | 【R24】`/verify-email` 规格移入本册（新增 §5.4；D152——EMAIL-VERIFY 改令牌单因子后为无登录态访客流程，判定理由与 R23 D108 同型；S-01-account §5.5 保留路由事实 FX-186a/186b 与指路，R23 的「未登录先登录再继续」流程废止）：全程不要求登录——**未登录与在别的设备点开是常规路径而非特例**（FX-31b/31c：匿名请求与已登录请求走同一接口，成功/失效卡片对两种情形完全同形）；自动执行 C04 不变；成功态按登录态三分支给后续按钮（去登录页/去设置页，FX-31e）+ 新行 `doneNote`（「现在可以用这个邮箱找回密码了。」）；失效卡恒显注册来源小字 `invalidRegisterNote`（注册本身已成功、账号照常可用——失效响应无来源信息无法区分，恒显对设置页来源无害，取舍登记 §8.0）；409 加 `takenNote`；词条沿用 `account.email.verify.*` 既有组（页面已上线，键名不迁移——纯扰动不做），新增 4 键、停用 `account.email.verify.loginFirst`。覆盖页面、上游依据、规划落点同步。【Gate 1 第 2 轮 W-3 修订（就地，2026-12-20）】FX-31e 的 `done` 引用值照 src/locales 现值更正（zh「邮箱验证完成：{{address}}」/ en "Email verified: {{address}}" / fr « Courriel vérifié : {{address}} »）；词条表 `goSettings` 移出新增、注明既有键沿用且 en 现值 "Go to settings"（小写 s，原表误作 "Go to Settings"）；补 `takenNote` 三语行——真新增四键为 doneNote/invalidRegisterNote/goLogin/takenNote，键数口径 4 不变、组成更正 |
| v1.0 | 2026-12-19 | copy_changed | 发版登记（就地修订，规格零变更）：已随发版 PR #94 于 2026-12-19 上线——管理员签发通道可用；服务器未配置 SMTP，`mailReady=false`，邮件表单按 FX-13 整体不渲染，待新版隐私说明发版并配置 SMTP 后出现。文档性质与状态两行同步 |
| v1.0 | 2026-12-19 | copy_changed | 状态登记（就地修订，规格零变更）：已按本篇实现——R23 代码阶段于 2026-12-19 交付，交付门控第 3 轮复查 WARN、无阻断项；尚未提交、未发版。文档性质与状态两行同步 |
| v1.0 | 2026-12-19 | copy_changed | 复查修订（M-5，就地，版本号不变）：FX-29 补注页面声明 `no-referrer`（index.html `<meta name="referrer">`，先于第三方字体请求；应用不读取 `document.referrer`）——带令牌的网址不随 Referer 外发 |
| v1.0 | 2026-12-19 | copy_changed | 复查修订（M-4，就地，版本号不变）：FX-13 补注 `mailReady` 判定含 `PUBLIC_ORIGIN` 合法性——邮件链接基址只认配置不认请求 Host 头；未配置或非法时降级形态与 SMTP 未配置一致。§5.2 入口的「基址 PUBLIC_ORIGIN/Host」不变：那是 A8 管理员签发通道，签发人看的就是自己请求的地址（保留 Host 回退） |
| v1.0 | 2026-12-19 | copy_changed | 复查修订（M-2，就地，版本号不变）：FX-16 补注响应耗时也与账号存在性无关——服务端统一成功响应先于账号查询发出，签发与投递在响应后的后台任务完成（接口侧见 S-01 API §4.4 M-2 修订） |
| v1.0 | 2026-12-19 | copy_changed | Gate 2 复查修订（W-1，就地，版本号不变）：§5.3 词条表补 `recovery.reset.toggleVisibility`（「显示或隐藏密码」/「Show or hide the password」/「Afficher ou masquer le mot de passe」，三语逐字取自 src/locales 现值）——FX-132 明文切换按钮的 aria-label，代码阶段新增而规格表漏配，此前只在 S-01-account.md:339 注记；词条 23 → 24 |
| v1.0 | 2026-12-19 | copy_changed | Gate 1 复查修订（W-1，就地，版本号不变）：§5.3 词条表实测 23 键，本节更新记录与 INDEX D4 记录的「22 条」按实测更正为 23 |
| v1.0 | 2026-12-19 | initial | R23 新增：忘记密码页与重置完成页两个公开路由（`/forgot-password`、`/reset-password`）；`mailReady` 驱动的邮件表单降级（SMTP 未配置时只留管理员通道说明，决策 D110）；恒定成功响应与统一失效提示（D94/D106）；管理员通道恒显（D83——SMTP 未配置时链接签发照常可用）；IP 事前告知行（复用登录页隐私弹窗）；23 条三语词条。独立成册判定见 §1.2（D108） |

### 输出自检记录（d4 输出校验：机械自检表 + FX 逐条核查）

| # | 项 | 结果 |
|---|----|------|
| M1 | 九章节结构完整（🔒 1/2/3/7/8/9 章全存在；5 章实设；4/6 章裁剪标注） | ✅ |
| M2 | 每个 Action 有接口编码对应且 API 编码在对应 API 文档中存在 | ✅ A01 对读 api-S-01-auth.md v1.2 STATUS（含 `mailReady` 就地修订）；A02 对读 PASSWORD-RESET-REQUEST；A03 对读 PASSWORD-RESET-COMPLETE；A04 标注「无接口——路由跳转」 |
| M3 | 字典 Key 均在 enum-pool.md 有定义 | ✅ EP-I18N-01、EP-IDENT-10（enum-pool.md v1.4）；`mailReady` 为响应字段非枚举 |
| M4 | 占位符残留 | ✅ 无（`{{minutes}}` 是 i18n 插值占位） |
| M5 | 变更记录含本次更新行 | ✅ §9 v1.0 行 |
| FX 核查 | FX-16/FX-25 的文案与 api-S-01-auth.md §3.4 错误码表、S-01 PRD §5.11（D106 合一后口径）逐条对读；FX-18/FX-19/FX-20 与 S-01 PRD §5.12 降级规则一致；FX-15 与 P-04 API v1.2 §4.1.4 的事前告知行一致 | ✅ |
