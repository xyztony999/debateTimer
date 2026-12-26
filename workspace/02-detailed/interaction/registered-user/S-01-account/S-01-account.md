# PageSpec — 账号与安全（注册用户与管理员视角）

| 属性 | 值 |
|------|-----|
| 文档性质 | 交互规格【R20】起：v1.0 与 v1.1【R23】、v1.2【R24】增量均已按本篇实现在线上（v1.2 为设置页分栏重构，2026-12-20，PR #95）；v1.3 增量以【R27】标注（通行密钥——已发布（2026-12-26，PR #98）） |
| 版本 | v1.3 |
| 状态 | 已发布（v1.0【R20】，2026-11-24，PR #91；v1.1【R23】，2026-12-19，PR #94，邮件通道待启用；v1.2【R24】，2026-12-20，PR #95）+ v1.3【R27】已发布（2026-12-26，PR #98）（2026-12-25） |
| 最后更新 | 2026-12-26 |
| 用户类型 | 注册用户（自愿两步验证、本人登录记录、隐私说明确认；【R23】绑定并验证邮箱）；管理员（强制绑定两步验证、隐私说明确认；【R23】同样经本区块绑定自己的邮箱） |
| 覆盖页面 | ① `/gate` 登录后引导页（新页面）② 【R24 v1.2】`/settings` 设置页「账号与安全」栏（分栏后的第三栏，网址 `/settings/account`——分栏骨架见 §5.0；本区块两张卡【R20】两步验证、我的登录记录 +【R23】邮箱卡与引导卡原样挂载于该栏）③ 【R23】`/verify-email` 邮箱验证落地页（新页面；【R24】单因子化后规格移至 password-recovery PageSpec §5.4——D152，本册 §5.5 保留历史与指路）；④ 【R27】同栏新增「通行密钥」卡（§5.1a），引导页的强制绑定步骤增两条路（§4.3a） |
| 上游依据 | FL v1.8 §2.2.1.1 / §2.2.2.1 / §2.3.1.1；AA v1.6 §2.2.1.4~§2.2.1.7 / §2.4.4；S-01 PRD v1.3 §5.5~§5.7、§5.10、§5.12、§5.14；API 文档 api-S-01-auth.md v1.3（ME/TOTP-*/PRIVACY-*/STATUS 的 `mailReady`/EMAIL-REQUEST-VERIFICATION/EMAIL-VERIFY 单因子修订）、api-P-04-audit.md v1.3（AUDIT-LOGINS，自见 8 类）；【R24】设计方案 R24-分区与邮件设计说明.md §1（D153 分栏模型）、用户裁定 D115（三栏与保存归属）、D117；R23 决策 D86、D97、D109、D110、D111；【R24】D152/D153；【R27】S-01 PRD v1.6 §5.15（通行密钥规则）、§5.16、§13 G-10；FL v1.11 注册用户「通行密钥」行；api-S-01-auth.md v1.5（TOTP-STATUS 的 `passkeyReady` / `passkeyCount`、PASSKEY-SETUP / CONFIRM / LIST / RENAME / REMOVE、§3.5 门控放行）；api-P-04-audit.md v1.7 §4.1.6（自见类型 12 类）；设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1（D322~D327） |
| 规划落点 | `src/GatePage.jsx`；`src/components/account/`（`TotpEnrollPanel`、`TotpCard`、`MyLoginsCard`、`PrivacyNoticeBody`；【R23】`EmailCard`、`EmailVerifyPage`）；`src/services/accountService.js`；`src/App.jsx`（路由）；`src/DebateSetting.jsx`（【R24】改造为三栏骨架：AppBar 下 Tab + 栏路由）；【R27】规划落点：`src/components/account/`（`PasskeyCard.jsx`、`PasskeyAddPanel.jsx`——引导页与设置页共用、`PasskeyWaiting.jsx`——与登录页入口共用的等待态）、`src/GatePage.jsx`（强制绑定步骤的两条路）、`src/components/account/AccountSecuritySection.jsx`（状态读取上提、卡序）、`src/services/accountService.js`（五个方法）、`src/utils/webauthn.js` |
| 交互确认方式 | d4 分册 Step 4 的七项确认以「用户裁定 + 设计默认取舍」替代：v1.0 依据用户裁定 D44、D46、D50 与 R20 §11.1 的 Q1、Q8；v1.1 的【R23】增量依据用户裁定 D86（设置页绑定并验证、新用户一次引导）与决策 D97（提示关闭只记本机）、D109（验证落地页并入本册）、D110（`mailReady` 探测）、D111（密码证明按 code 展开）；v1.2 的【R24】增量依据用户裁定 D115（设置页三栏、保存按钮只属赛制模板栏）与决策 D152（验证规格移册）、D153（分栏路由与守卫）、设计方案 §1.6 自查；v1.3 的【R27】增量依据负责人裁定 D271（管理员强制要求口令或通行密钥任一即满足）与 D3 决策 D305、D306、D313、D316（api-S-01-auth.md v1.5），呈现方式由设计方案 R27 §1 的自查定下（设计决策 D322~D327），D285「管理员两种方式的互斥操作」已按默认落地（主会话代裁 2026-12-26；负责人可推翻）。确认记录见 §8.0 |

> 组件命名说明：本栈为 MUI 函数组件 + hooks（profiles/react-vite-web/skills/frontend-specs/SKILL.md）。引导页与登录页共用 AuthShell 氛围壳与隐私说明正文组件。

## 1. 模块元信息

| # | 项 | 值 |
|---|----|----|
| FX-001 | 模块编码/名称 | 页面归属 S-01 账号与准入（S-01-04 两步验证、S-01-05 隐私告知与同意）与 P-04 审计日志（本人登录记录）；归档 `registered-user/S-01-account` |
| FX-002 | 所属 App / 技术栈 | debate-timer SPA（React 19 + Vite + MUI）。`/gate` 为新增路由，懒加载；`/settings` 为既有路由（ProtectedRoute），本篇只规定其底部新增区块 |
| FX-003 | 业务类型 | master_data（账号聚合上的设置项与只读记录） |
| FX-004 | 页面类型 | `/gate`：config（AuthShell 单卡，按待办步骤切换视图）。设置页区块：config（两张卡加一个绑定弹窗）；局部 code 交互一处——二维码由按需加载的库在本地生成 |
| FX-005 | 布局骨架 | `/gate`：AuthShell 卡（maxWidth 480），卡头含语言切换与暗色切换，正文为当前步骤的视图，底部为步骤按钮。设置页区块：位于「底部动作区」之后、页面末尾，两张 Card 纵向排列，有自己的小标题 |

## 2. Action 定义

### 2.1 引导页 `/gate`

| 编码 | 名称 | 触发 | 前置条件 | 调用接口 | 成功反馈 | 失败反馈 |
|------|------|------|---------|---------|---------|---------|
| A01 | resolveGate | 页面挂载、每次步骤完成后 | 无 | 无（读取 `useAuth().user.pending`） | 按 `pending` 决定停留或跳转（§4.1） | — |
| A02 | fetchNotice | 进入隐私说明确认步骤 | 无 | GET /api/privacy/notices/current?lng= | 渲染说明全文 | 卡内错误文案 + 重试 |
| A03 | acceptPrivacy | 「我已阅读并同意」 | 说明全文已加载 | POST /api/privacy/consent/accept `{version}` | 更新 `user.pending`，进入下一步或跳转 | 409：重新拉取说明并提示已更新；其他：直显消息，可重试 |
| A04 | declineAndLogout | 「不同意并退出」 | 无 | POST /api/auth/logout | 跳转 `/login` | 直显消息 |
| A05 | fetchTotpStatus | 进入强制绑定步骤 | 无 | GET /api/auth/totp/status | 得到 `needsPassword` | 卡内错误文案 + 重试 |
| A06 | startEnroll | 密码确认后点「继续」，或无需密码时自动 | 无 | POST /api/auth/totp/setup `{password?}` | 得到 otpauth 链接与密钥，进入扫码视图 | 密码不正确：表单内提示；503：卡内提示；其他：直显消息 |
| A07 | confirmEnroll | 输入 6 位动态口令后点「确认」 | 已 `startEnroll` | POST /api/auth/totp/confirm `{code}` | 进入恢复码视图 | 口令错误：表单内提示；尝试次数已用尽（429）：表单内提示并禁用确认，不按口令错误处理（FX-147a）；绑定超时：回到扫码视图重新开始 |
| A08 | finishEnroll | 勾选「我已保存恢复码」后点「完成」 | 已勾选 | GET /api/auth/me（`refresh()`） | 按 `pending` 跳转 | 刷新失败：直显消息，可重试 |
| A09 | logout | 卡内「退出登录」 | 无 | POST /api/auth/logout | 跳转 `/login` | 直显消息 |
| 【R27】A10 | addPasskey | 强制绑定步骤选「添加通行密钥」→（必要时先输密码）→「继续」 | 不再欠 `privacy_consent`；账号下不足 5 条；通行密钥可用且浏览器支持 | POST /api/auth/passkey/setup `{ name?, password? }` → 浏览器创建凭据 → POST /api/auth/passkey/confirm `{ name, registration }`（S-01 PASSKEY-SETUP / PASSKEY-CONFIRM，门控放行） | 面板关闭、页面提示 `account.passkey.added`；执行 A08 重读账号，不再欠本步即跳转 | 密码不正确、400 `PASSKEY_TAKEN` / `PASSKEY_VERIFICATION_FAILED` / `CHALLENGE_INVALID` / `PASSKEY_LIMIT_REACHED`、503：面板内各词条（FX-224）；取消回表单不报错 |

### 2.2 设置页「账号与安全」区块

| 编码 | 名称 | 触发 | 前置条件 | 调用接口 | 成功反馈 | 失败反馈 |
|------|------|------|---------|---------|---------|---------|
| B01 | fetchTotpStatus | 区块挂载；每次绑定或关闭成功后 | 无 | GET /api/auth/totp/status | 卡片状态（§5.1） | 卡内错误文案 + 重试 |
| B02 | openEnroll | 「开启两步验证」或「重新绑定」 | `available` 为 true | 先 POST /api/auth/totp/setup（必要时先输密码，同 A06） | 弹窗内进入扫码视图 | 同 A06 |
| B03 | confirmEnroll | 弹窗内输入 6 位动态口令 | 已 `startEnroll` | POST /api/auth/totp/confirm | 弹窗内显示恢复码（仅一次） | 同 A07 |
| B04 | closeEnroll | 恢复码视图点「我已保存，关闭」 | 已勾选已保存 | 无 | 关闭弹窗；重新拉取状态；页面提示 `account.totp.bindDone` | — |
| B05 | disableTotp | 「关闭两步验证」→ 确认 → 输入密码 → 提交 | `enabled` 为 true 且非管理员 | POST /api/auth/totp/disable `{password}` | 关闭弹窗；重新拉取状态；页面提示 `account.totp.turnedOff` | 密码不正确：弹窗内提示；其他：直显消息 |
| B06 | listMyLogins | 区块挂载；点「上一页」「下一页」 | 无 | GET /api/audit/logins/list?page=&pageSize=20 | 表格与分页信息 | 卡内错误文案 + 重试 |
| B07 | copyToClipboard | 「复制」（密钥）、「复制全部恢复码」 | 无 | 无（浏览器剪贴板） | 页面提示已复制 | 剪贴板不可用时回退为选中文本，不报错 |
| 【R27】B08 | fetchPasskeyList | 通行密钥卡挂载（`passkeyReady === true` 时） | 不欠门控步骤（接口受门控） | GET /api/auth/passkey/list（S-01 PASSKEY-LIST） | 列表与上限 `limit` | 卡内错误文案 + 重试 |
| 【R27】B09 | addPasskey | 卡内「添加通行密钥」→ 对话框里「继续」 | 账号下不足 5 条；浏览器支持 | POST /api/auth/passkey/setup → 浏览器创建凭据 → POST /api/auth/passkey/confirm | 对话框关闭、页面提示 `account.passkey.added`、列表换成响应里的列表 | 同 A10（FX-224） |
| 【R27】B10 | renamePasskey | 行内「改名」→「保存」 | 无（不需要证明） | POST /api/auth/passkey/rename `{ id, name }`（S-01 PASSKEY-RENAME，受门控） | 对话框关闭、页面提示 `account.passkey.renamed` | 400 `PASSKEY_NAME_INVALID`：表单内提示；404：刷新列表并提示；其他直显（FX-226） |
| 【R27】B11 | removePasskey | 行内「删除」→ 确认框 → 输入密码 →「删除」 | 不是管理员的最后一种方式（否则按钮不显示） | POST /api/auth/passkey/remove `{ id, password }`（S-01 PASSKEY-REMOVE，受门控） | 对话框关闭、页面提示 `account.passkey.removed`、列表换成响应里的列表 | 密码缺失或不正确：表单内提示；403 `PASSKEY_LAST_METHOD`：对话框内说明；404 同改名（FX-228） |

Action 后置统一行为：两步验证状态在每次绑定或关闭成功后都重新拉取（B01）；页面提示走全局 `useFeedback().notify`；错误优先用本地词条按 `code` 表达，没有对应词条时直显服务端消息。【R27】两步验证状态改由区块读一次、两张卡共用（FX-211）；通行密钥的添加 / 改名 / 删除成功后用响应里的新列表刷新，不重读状态；添加对话框进行中不让关闭（沿绑定弹窗的做法）。

### 2.3 【R23】设置页「邮箱」卡与验证落地页

| 编码 | 名称 | 触发 | 前置条件 | 调用接口 | 成功反馈 | 失败反馈 |
|------|------|------|---------|---------|---------|---------|
| C01 | fetchMailReadiness | 「邮箱」卡挂载（与 B01 同期） | 无 | 无——读取 `useAuth().status.mailReady`（STATUS 就地修订字段，AuthContext 启动已拉取；决策 D110） | `mailReady === false` 时整卡不渲染 | —（字段缺失按 false 处理，保守不渲染） |
| C02 | requestVerification | 「绑定邮箱」或「更换邮箱」提交；「重发验证邮件」 | `mailReady === true` | POST /api/auth/email/request-verification `{address, password?, lng}`（S-01 EMAIL-REQUEST-VERIFICATION，per-账号限流） | 卡内切到「验证中」态（§5.4 FX-19c）；notify `account.email.requested` | 400 `EMAIL_FORMAT`：表单内提示；401/400 密码证明：表单内提示（D111 协议）；409 `EMAIL_TAKEN`：表单内提示；429：限流提示；503：卡未渲染的兜底提示；其他：直显 |
| C03 | dismissEmailPrompt | 引导卡「不再提示」 | 无 | 无——写本机 localStorage `email.promptDismissed`（决策 D97，与 R21 公告关闭键同模式） | 引导卡消失 | —（localStorage 不可用时静默忽略，下次仍显示） |
| C04 | verifyEmail | 验证落地页「完成验证」（通常由邮件链接进入后自动执行一次） | 已登录且 URL 携带合法形态 `token` | POST /api/auth/email/verify `{token}`（S-01 EMAIL-VERIFY，会话+令牌双因子） | 成功态（§5.5 FX-20e）+ 刷新 `useAuth().user`（重拉 `/me` 取新 `email`） | 400 `LINK_INVALID`：失效态（§5.5 FX-20d）；409 `EMAIL_TAKEN`：冲突态；其他：直显 |
| C05 | gotoSettings | 验证落地页「去设置页」 | 无 | 无——`navigate('/settings')` | — | — |

## 3. 字典 Key 清单

| Key | 来源 | 消费位置 |
|-----|------|---------|
| EP-IDENT-07 `authGate`（privacy_consent / totp_enroll） | enum-pool.md | 引导页的步骤判定（§4.1） |
| EP-IDENT-06 `totpChannel` | enum-pool.md | 不直接显示；绑定成功后的审计事件取值由服务端决定 |
| EP-AUDIT-01 的子集（login_succeeded、login_failed、totp_succeeded、totp_failed、recovery_code_used；【R23】增 password_reset_issued、password_reset_completed、email_bind_completed——自见类型 5→8，api-P-04-audit.md v1.2 §4.1.6） | enum-pool.md §3.7 | 「我的登录记录」的事件列 |
| EP-AUDIT-02 `auditResult` | enum-pool.md | 「我的登录记录」的结果列 |
| EP-AUDIT-03 `loginFailureReason` | enum-pool.md | 「我的登录记录」失败行的说明 |
| EP-I18N-01 `lng` | enum-pool.md | 隐私说明的语言参数；卡头语言切换；【R23】验证邮件的语言参数 |
| 【R23】STATUS 的 `mailReady` | api-S-01-auth.md v1.2 §4.4（就地修订，决策 D110） | 「邮箱」卡的整体显隐（C01）；字段缺失按 false 处理 |
| 【R23】EP-IDENT-11 `emailBindAction` | enum-pool.md v1.4 §3.1 | 本册不直接展示（EMAIL-REQUEST-VERIFICATION 响应的 `action` 用于区分成功文案「已发起绑定/更换」——如需区分，两态共用同一词条即可，实现可忽略） |
| 【R23】本地存储键 `email.promptDismissed` | enum-pool.md v1.4 §4 | 引导卡的关闭标记（C03） |
| i18n 词条组（新增） | src/locales/{zh-Hans,en,fr-CA}.json | `privacy.gate.*`、`account.totp.*`、`account.logins.*`、`audit.login.*`、`audit.loginReason.*`，取值见 §5.6；【R23】`account.email.*`，取值见 §5.4、§5.5；【R23】`audit.login.*` 三新键见 §5.6 末表；【R27】`account.passkey.*`、`account.totp.enrollChoose` / `enrollAuthenticator` / `enrollPasskeyOnly`、`audit.login.passkey_*`、`audit.loginReason.*` 两新键、`audit.loginPath.*`、`audit.loginMethod.*`，取值见 §5.6 |
| 【R27】EP-IDENT-13 `loginMethod` / EP-IDENT-14 `passkeyLoginPath` / EP-AUDIT-04 `passkeyFailureReason` | enum-pool.md v1.9 §3.1、§3.7 | 本页只读不写：「我的登录记录」里 `login_succeeded` 行的说明行（`detail.method`，§5.3a）、通行密钥登录成功行的路径说明（`detail.path`）、失败原因行（`detail.reason`，新增两个取值各有词条） |
| 【R27】EP-AUDIT-01 自见子集（8 → 12） | api-P-04-audit.md v1.7 §4.1.6 | 「我的登录记录」的事件列扩为十二类（§5.3a）；`passkey_renamed` 不进本人视图 |
| 【R27】TOTP-STATUS 的 `passkeyReady` / `passkeyCount` | api-S-01-auth.md v1.5 §4.4（D36，响应字段非枚举） | 强制绑定步骤两条路的可用性（§4.3a FX-153）；通行密钥卡的显隐、计数与默认名称序号（§5.1a）。字段缺失（旧服务器）按不可用 / 0 处理 |

下拉数据源：无下拉。

## 4. 引导页 `/gate`

### 4.1 进入、停留与离开

| # | 项 | 值 |
|---|----|----|
| FX-121 | 数据来源 | `useAuth().user.pending`。它来自应用启动时的 `/me`，或登录、注册、二次验证成功的响应。页面不重复请求 |
| FX-122 | 离开规则一 | `loading` 结束后 `user` 为空 → `<Navigate to="/login?next=<本页 next 参数>">` |
| FX-123 | 离开规则二 | `pending` 为空数组 → `<Navigate to={safeNextPath(next)} replace>`。**`next` 为 `/gate` 自身时回落 `/`**，避免与登录页的跳转形成循环 |
| FX-124 | 停留与步骤 | `pending` 非空 → 停留。`pending[0]` 为 `privacy_consent` 时渲染隐私说明确认；否则为 `totp_enroll` 时渲染强制绑定。步骤顺序与服务端一致（S-01 API §3.5） |
| FX-125 | 步骤完成后的刷新 | 隐私确认用响应里的 `pending` 更新本地 `user`；绑定完成调用 `refresh()` 重取 `/me`。之后回到 FX-122、FX-123 判定 |
| FX-126 | 存量会话 | 已登录用户加载新前端时，`/me` 返回的 `pending` 非空 → `ProtectedRoute` 把任何受保护路由重定向到 `/gate?next=<原路径>`。引导页的行为与「刚登录」完全相同 |
| FX-127 | 页面骨架 | AuthShell 卡：卡头（品牌、语言切换、暗色切换）；正文为当前步骤；底部为步骤按钮；再下一行是文字按钮「退出登录」（A09） |
| FX-128 | 防御 | 若 `pending` 含未知取值，按「无法处理」显示错误与「退出登录」，不白屏 |

`ProtectedRoute` 的改动：在现有「未登录 → /login」「非管理员 → /」两条判定之后增加一条——`user.pending?.length > 0` → `<Navigate to={/gate?next=<当前路径与查询>} replace />`。管理员后台 `/admin` 同样适用。

### 4.2 步骤一：隐私说明确认

| # | 项 | 值 |
|---|----|----|
| FX-131 | 标题与副标题 | `privacy.gate.title` / `privacy.gate.subtitle` |
| FX-132 | 正文 | 内嵌 `PrivacyNoticeBody` 组件（与登录页弹窗同一组件）：标题、版本与生效日期、运营者、引言、分节条目，全部纯文本。容器最大高度 55vh、可滚动，滚动条始终可见 |
| FX-133 | 加载态 | 正文区显示 `auth.privacyLoading`；主按钮禁用 |
| FX-134 | 加载失败 | 正文区显示 `auth.privacyLoadFailed` 与「重试」（A02）；主按钮禁用。说明展示不出来就不接受同意 |
| FX-135 | 主按钮 | `privacy.gate.accept`；点击后禁用直至 A03 返回 |
| FX-136 | 次按钮 | 文字按钮 `privacy.gate.decline`，其下 `privacy.gate.declineHint`。点击调用 A04 |
| FX-137 | 不要求滚动到底 | 不以「是否读完」作为同意的前提条件，只要求说明已成功展示 |
| FX-138 | 服务端返回 409（`PRIVACY_NOTICE_UPDATED`） | 清空缓存、重新执行 A02、主按钮恢复禁用直到新版本加载完成；顶部提示 `auth.privacyUpdated` |
| FX-139 | 语言 | 卡头切换语言后重新执行 A02，按钮状态回到加载态 |

### 4.3 步骤二：管理员强制绑定

进入时执行 A05。之后的视图在组件内按状态切换：`password`（条件出现）→ `enroll` → `codes`。

| # | 项 | 值 |
|---|----|----|
| FX-141 | 副标题 | `account.totp.enrollTitle`；其下说明 `account.totp.enrollRequired` |
| FX-142 | A05 加载与失败 | 加载：卡内线性进度；失败：错误文案 + 重试。`available` 为 false 时理论上不会进入本步骤（服务未配置主密钥时待办步骤不含 `totp_enroll`），作防御：显示 `account.totp.unavailable` 与「继续」，点击后执行 A08 |
| FX-143 | 密码确认视图 | 仅当 `needsPassword` 为 true（会话创建已超过 10 分钟，典型的是部署前就已登录的管理员）。一个 `type="password"` 的输入框，说明 `account.totp.passwordPrompt`，主按钮「继续」→ A06（带 `password`）。密码不正确：表单内提示 `account.totp.wrongPassword`。`needsPassword` 为 false 时跳过本视图，直接执行 A06（不带 `password`） |
| FX-144 | 扫码视图 · 步骤 1 | 说明 `account.totp.step1`。二维码：宽高 200，`img` 元素，alt 为 `account.totp.enrollTitle`。二维码下方两个等价的备用方式：① 链接 `account.totp.openInApp`，`href` 为 otpauth 链接（手机上点击直接拉起验证器）；② `account.totp.manualKey` 与分组显示的 Base32 密钥（8 组、每组 4 字符、空格分隔、等宽字体），右侧「复制」按钮（B07，复制时去掉空格） |
| FX-145 | 二维码的生成 | 组件挂载时 `import('qrcode-generator')`，用 otpauth 链接生成 Data URL，赋给 `img.src`。**不使用 `innerHTML` 渲染 SVG 字符串**。库加载或生成失败时显示 `account.totp.qrFailed`，步骤 1 的两个备用方式仍可用。二维码库只在本视图加载，不进入登录页与首页的首屏代码 |
| FX-146 | 扫码视图 · 步骤 2 | 说明 `account.totp.step2`。6 位数字输入框（`inputMode="numeric"`、`autocomplete="one-time-code"`、autoFocus、maxLength 6）与主按钮「确认」→ A07。非 6 位数字时按钮禁用 |
| FX-147 | 口令错误（401） | 表单内提示 `account.totp.codeWrong`，输入框清空并重新聚焦，可重试。该接口与登录二次验证共用同一账号的失败计数（默认 15 分钟 5 次，S-01 API §4.4「TOTP-CONFIRM」） |
| FX-147a | 尝试次数已用尽（429） | 表单内 Alert：`account.totp.tooMany`，`{{minutes}}` 取响应头 `Retry-After` 换算（不足 1 分钟按 1 计；读不到响应头时取默认窗口 15 分钟）。确认按钮禁用，其下提供「重试」——只恢复表单的可提交状态，是否放行仍由服务端决定。「退出登录」保持可用。不显示为「口令错误」 |
| FX-148 | 绑定超时（400，`SETUP_EXPIRED`） | 提示 `account.totp.setupExpired`，回到步骤 1 并重新执行 A06（生成新密钥） |
| FX-149 | 恢复码视图 | 说明 `account.totp.step3`。10 个恢复码，等宽字体列表，形如 `XXXXX-XXXXX`。按钮「复制全部恢复码」（B07）。下方勾选框 `account.totp.saved`，勾选后主按钮「完成」才可用 → A08 |
| FX-150 | 恢复码只显示一次 | 关闭或刷新后无法再次查看。界面不做「稍后再说」 |
| FX-151 | 其他设备下线 | 绑定成功后服务端销毁该账号除当前会话外的全部会话。恢复码视图用一行说明 `account.totp.otherDevicesOut` 告知 |
| FX-152 | 完成后的去向 | A08 取回的 `pending` 为空 → 按 FX-123 跳转。若服务端在绑定期间又发布了新的隐私说明版本，`pending` 会含 `privacy_consent`，页面回到步骤一 |

### 4.3a【R27】强制绑定的两条路（设计方案 R27 §1.3 ③；决策 D322；接口 PASSKEY-SETUP / PASSKEY-CONFIRM）

进入本步骤仍先执行 A05。自 v1.5 起该响应多了 `passkeyReady`；「既无口令验证器也无通行密钥」的管理员才会欠这一步（api-S-01-auth.md v1.5 §3.5），所以走到这里的人两种方式都还没有。

| # | 项 | 值 |
|---|----|----|
| FX-153 | 两条路各自的可用性 | 口令验证器可用 = `status.available === true`（现状 FX-142）；通行密钥可用 = `status.passkeyReady === true` 且浏览器支持（判定同 login PageSpec FX-088 ②：`PublicKeyCredential` 存在、`navigator.credentials.create` 是函数、安全上下文）。两个字段都缺失（旧服务器）→ 只有验证器一条路 |
| FX-154 | 两条都可用 | 标题 `account.totp.enrollTitle` 下的说明换成 `account.totp.enrollChoose`，其下是两个等宽的描边按钮：`account.passkey.add`（添加通行密钥）与 `account.totp.enrollAuthenticator`（绑定验证器应用）。并排，窄屏（<480）上下叠。谁也不是「推荐」——负责人裁定 D271 是任一即满足。未选之前按钮下方没有面板 |
| FX-155 | 只有验证器可用 | 不出现选择区：说明仍是 `account.totp.enrollRequired`，直接显示绑定面板。**页面与现网逐像素一致** |
| FX-156 | 只有通行密钥可用 | `available !== true` 且通行密钥可用：说明 `account.totp.enrollPasskeyOnly`，直接显示添加面板（与设置页共用，FX-221~224）。FX-142 原有的「一句说明 + 继续」只在两条都不可用时保留 |
| FX-157 | 添加通行密钥这条路 | 面板与设置页共用：显示名预填「通行密钥 N」，N = `status.passkeyCount + 1`（本页没有列表）；紧跟登录之后通常不再输密码——只有 `status.needsPassword` 为 true 时先出密码栏。成功 → 面板关闭、页面提示 `account.passkey.added` → 执行 A08（重读 `/me`）→ `pending` 不再含 `totp_enroll` 即按 FX-123 跳转 |
| FX-158 | 隐私确认重新出现 | 同 FX-152：添加期间站点发布了新的隐私说明，重读后 `pending` 含 `privacy_consent` → 回到步骤一（FX-131~139），标题、正文、按钮与「已更新」提示都不变。添加的两个接口只在不再欠 `privacy_consent` 时放行（api-S-01-auth.md v1.5 §3.5）；`pending` 的顺序是隐私确认在前，所以本页不会出现「仍欠确认却能添加」的次序 |
| FX-159 | 失败、取消与离开 | 失败分支同设置页 FX-224，提示显示在面板内；取消回表单、不报错（FX-223）；「退出登录」（A09）始终可用 |

### 4.4 状态与反馈矩阵（引导页）

| 状态 | 表现 |
|------|------|
| 任一请求进行中 | 触发按钮禁用；不使用全屏遮罩 |
| 请求失败且可重试 | 就地错误文案 + 「重试」或恢复按钮可用 |
| 服务端 503（未配置主密钥） | 就地提示 `account.totp.unavailable`，保留「退出登录」 |
| 绑定确认的尝试次数已用尽（429） | 就地提示 `account.totp.tooMany`，确认按钮禁用并提供「重试」，保留「退出登录」（FX-147a） |
| 请求失败且不可重试 | 直显服务端消息，保留「退出登录」 |
| 页面被刷新 | 一切从 FX-122 重新判定；待确认的绑定密钥已失效，回到步骤一或重新开始 |
| 【R27】添加通行密钥期间的等待与取消 | 面板显示等待面（说明 + 线性进度 + 「取消」）；取消回表单、不报错（FX-223） |
| 【R27】添加通行密钥失败 | 面板内按情形用词条提示、各有出路（FX-224）；「退出登录」保持可用 |
| 【R27】两条路都不可用 | 说明 `account.totp.unavailable` + 「继续」（FX-142 的现状分支，仍然保留） |
| 【R27】页面被刷新 | 同上：出题后未完成的添加作废，两条都可用时回到选择区 |

## 5. 设置页「账号与安全」区块

### 5.0【R24 v1.2】设置页三栏骨架（设计方案 §1.4 ⑦；用户裁定 D115、决策 D153）

设置页由单条长页改为三栏（AppBar 下 Tab 行），**每栏一个网址**；本区块（账号与安全）整体成为第三栏，卡片规格（§5.1~§5.4）不变。

| # | 项 | 值 |
|---|----|----|
| FX-15a | 三栏与网址 | 「赛制模板」`/settings`（默认栏——直达 `/settings` 即本栏，Tab 首位即本栏）、「计时器设置」`/settings/timer`（提示音与语音播报，原 SoundSettingsPanel）、「账号与安全」`/settings/account`（本区块三卡）。Tab 文案三语：`settings.tabTemplates` 赛制模板 / `settings.tabTimer` 计时器设置 / `settings.tabAccount` 账号与安全；当前栏 Tab 指示条（AppBar 主色下划线，MUI Tabs 既有样式）（【R27 2026-12-26 走查修复，主会话确认归属本轮；Gate 2 W-5】窄屏 <600px 下 Tab 行由 R26 的 `scrollable` + 滚动按钮改为等宽（`fullWidth`）+ 标签可换行（`whiteSpace: normal`、`px: 1`），消除 375 英文/法文三栏横向溢出与裁切——`src/settings/SettingsPage.jsx`；走查实测 375 英文行高 48→59px，中文与 ≥768 宽仍为 48px，无裁切、无横向滚动） |
| FX-15b | 保存按钮归属 | **「保存」按钮只属于「赛制模板」栏**（原页尾「重置为默认」「保存」两键随模板内容迁入该栏，保存一次写完模板相关全部内容——行为不变）；「计时器设置」与「账号与安全」两栏**没有保存按钮**：提示音/语音播报是本机偏好即时生效，账号与安全的动作各自带即时按钮（绑定/重发等）——按钮的缺席即说明（D115 裁定原文「保存按钮只属于这一栏」） |
| FX-15c | 未保存改动跨栏保留 | 赛制模板栏的未保存改动在**切换到另两栏时保留在内存**（不落盘、不弹窗、回来还在）；离开设置页（去计时台/后台/退出）且该栏有未保存改动时，弹出应用内确认框——标题 `settings.unsavedTitle`（「有未保存的改动」）、正文 `settings.unsavedBody`（「赛制模板栏有未保存的改动，离开将丢失这些改动。」）、按钮「离开并丢弃」（destructive 色）/「留在本页」；刷新/关闭标签页由浏览器原生拦截兜底（`beforeunload`，三语不可控，已由应用内拦截前置）。判定=既有脏状态快照对比（v1.x 同口径，改为跨栏存活） |
| FX-15d | 深链参数 | `?ownerId=`（管理员代管）与 `?name=`（深链预选）**照旧有效**：携带任一参数进入 `/settings`（或 `/settings/timer`、`/settings/account`）时，若当前不在赛制模板栏则切到该栏并承载参数（后台模板台账的「编辑」深链落在赛制模板栏，D153）；参数语义与 v1.x 一致（本人模板无归属警告） |
| FX-15e | 键盘与焦点 | Tab 行为标准 MUI Tabs（左右箭头在 Tab 间移动、Enter/空格选择、选中即切换网址）；切栏后焦点移到该栏标题；未保存确认框为模态（焦点圈定，沿全局 confirm 模式） |
| FX-15f | 公告横幅 | 全局公告横幅照常显示于 AppBar 之上（`/settings` 与两个子路径都在横幅白名单内——announcement-banner 册同步，本册只登记依赖） |
| FX-15g | 窄屏顶栏形态（【2026-12-20 W-6 负责人裁定】保留现状不改代码） | 375 等窄屏下设置页 AppBar **折成两行**（语言选择器掉到第二行）；与后台顶栏（admin-page §4.0 FX-18f：窄屏保持单行）形态不同系有意保留——设置页 AppBar 左端返回箭头 + 标题 + 右侧语言/帮助/退出，窄屏一行放不下即自然换行，不为其压缩控件。（【R25 2026-12-21 补记，Gate 2 复查 W-9 负责人确认归属】窄屏 <sm 下管理员账号的「管理」按钮由工具条移到标题行、工具条允许换行并限制最大宽度——`src/settings/SettingsPage.jsx` 随 R25 交付；语言选择器与其余控件不压缩、普通用户布局不变，消除 375 顶部 7px 横向溢出） |

**新增词条**（`settings.tab.*` 与 `settings.unsaved*`，三语）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `settings.tabTemplates` | 赛制模板 | Debate templates | Modèles de débat |
| `settings.tabTimer` | 计时器设置 | Timer settings | Réglages du chronomètre |
| `settings.tabAccount` | 账号与安全 | Account & security | Compte et sécurité |
| `settings.unsavedTitle` | 有未保存的改动 | Unsaved changes | Modifications non enregistrées |
| `settings.unsavedBody` | 赛制模板栏有未保存的改动，离开将丢失这些改动。 | The Debate templates tab has unsaved changes; leaving will discard them. | L’onglet Modèles de débat comporte des modifications non enregistrées ; quitter les perdra. |
| `settings.unsavedLeave` | 离开并丢弃 | Leave and discard | Quitter et abandonner |
| `settings.unsavedStay` | 留在本页 | Stay on this page | Rester sur la page |

### 5.1 「两步验证」卡

区块以 `React.lazy` 引入，挂在 `DebateSetting` 页面末尾（底部动作区之后）。挂载时执行 B01。【R27】状态读取改由区块统一发起、与通行密钥卡共用（FX-211）；本卡其余不变。

| 条件 | 显示 |
|------|------|
| B01 加载中 | 卡内线性进度 |
| B01 失败 | `common.loadFailed` + 「重试」 |
| `available === false` | 说明 `account.totp.unavailable`；没有任何操作按钮 |
| `available === true`，`enabled === false` | 状态标签「未开启」；说明 `account.totp.cardDesc`；主按钮「开启两步验证」（B02） |
| `enabled === true`，`recoveryCodesRemaining > 0` | 状态标签「已开启」；`account.totp.recoveryLeft`（`{{count}}`）；按钮「重新绑定」（B02）；`enforced === false` 时另有「关闭两步验证」（B05） |
| `enabled === true`，`recoveryCodesRemaining === 0` | 同上一行，另加警告提示 `account.totp.recoveryEmpty` |
| `enabled === true`，`enforced === true` | 同上，不显示「关闭两步验证」，改为一行说明 `account.totp.adminNoOff` |

- 「开启两步验证」与「重新绑定」打开同一个弹窗，内含与引导页共用的 `TotpEnrollPanel`（密码确认 → 扫码 → 恢复码），行为同 FX-143~FX-151。弹窗标题区分：首次为「绑定两步验证」，重新绑定时副标题为 `account.totp.rebindHint`。
- 恢复码视图的按钮为「我已保存，关闭」（B04）。关闭后重新拉取状态，并提示 `account.totp.bindDone`。
- 「关闭两步验证」：先经全局确认框（消息 `account.totp.turnOffConfirm`），再弹出一个带密码输入框的弹窗，提交 B05。成功后提示 `account.totp.turnedOff`。

### 5.1a【R27】「通行密钥」卡（设计方案 R27 §1.3 ④；决策 D323~D326；接口 PASSKEY-LIST / PASSKEY-SETUP / PASSKEY-CONFIRM / PASSKEY-RENAME / PASSKEY-REMOVE）

位置：「两步验证」卡之后、「我的登录记录」卡之前，同一 `React.lazy` 区块内。**卡恒显示**——不可用时是一句说明，不整卡隐藏（邮箱卡在邮件未开放时整卡隐藏，是另一种取舍：账号上可能已经有通行密钥，换域名或改配置之后它们会失效，这里要给得出解释）。

| # | 项 | 值 |
|---|----|----|
| FX-211 | 取数 | 区块挂载时读一次 TOTP-STATUS（B01），两步验证卡与通行密钥卡**共用这一份状态**（原来由两步验证卡单独读，`AccountSecuritySection.jsx:60-76`；上提后两步验证卡每次刷新状态，通行密钥卡同步拿到新的 `passkeyReady`）。`passkeyReady === true` 时另读 PASSKEY-LIST（B08），得 `{ limit, passkeys[] }`。通行密钥的添加 / 改名 / 删除成功后用响应里的新列表刷新，不重读状态 |
| FX-212 | 加载与失败 | 列表加载中：卡内线性进度；失败：`common.loadFailed` + 「重试」（`common.retry`）。403 `GATE_REQUIRED`（欠门控步骤）由既有拦截器处理——跳 `/gate?sync=1` |
| FX-213 | 未启用（服务器不可用） | `passkeyReady !== true`（含字段缺失）：说明 `account.passkey.cardDesc` + `Alert severity="info"` `account.passkey.unavailable`；**没有任何按钮**，不发列表请求。与两步验证卡在主密钥未配置时的做法一致（§5.1 表第 3 行） |
| FX-214 | 浏览器不支持 | 通行密钥可用但浏览器不支持（判定同 login PageSpec FX-088 ②）：`Alert severity="info"` `account.passkey.unsupported` 顶替「添加通行密钥」按钮的位置；列表、改名、删除照常 |
| FX-215 | 说明行 | `CardHeader title={account.passkey.cardTitle}`（无副标题）；正文第一段 body2 `account.passkey.cardDesc`，`{{limit}}` 取列表响应的 `limit`（缺失按 5） |
| FX-216 | 空态 | 列表为空：`account.passkey.empty`（body2，雾色）+ 实心按钮 `account.passkey.add`（Action `addPasskey`，B09） |
| FX-217 | 计数与上限 | 列表非空：caption `account.passkey.count`（`{{count}}` = 条数、`{{limit}}` = 上限）。条数达到上限时没有添加按钮，换成 body2 `account.passkey.full` |
| FX-218 | 列表 | **堆叠列表，不做表格**：每行名称（body1）；其下一行 caption——`account.passkey.addedAt`（`{{date}}` 按界面语言格式化为日期，`title` 为完整时间戳），后接「最近使用」`account.passkey.lastUsed`（`lastUsedAt` 为 null 时 `account.passkey.neverUsed`）；行尾两个小号文字按钮 `account.passkey.rename`、`account.passkey.remove`。行间 1px `divider`，顺序沿接口（添加时间升序）。不显示公钥（接口不返回公钥；凭据标识原样返回，只在改名与删除时带回，不展示） |
| FX-219 | 管理员的保底 | `status.enforced === true && status.enabled !== true && passkeys.length === 1`：唯一的「删除」按钮不渲染，原位 caption `account.passkey.lastMethod`（D285 默认，已按默认落地——主会话代裁 2026-12-26；负责人可推翻——S-01 PRD v1.6 §13 G-10）。服务端仍以 403 `PASSKEY_LAST_METHOD` 兜底，命中时显示同一句 |
| FX-220 | 卡底说明 | caption `account.passkey.domainNote`（S-01 PRD v1.6 §5.15「换域名后的既有凭据」要求写进卡的说明文字） |
| FX-221 | 添加对话框 | 点「添加通行密钥」→ `Dialog`（`fullWidth`、`maxWidth="xs"`，标题 `account.passkey.add`，右上关闭图标按钮；进行中的请求不让关闭，沿 `keepOpenWhileBusy`）。每次打开都是新的一次（`key` 递增，沿两步验证卡 `AccountSecuritySection.jsx:80-86` 的做法），不带上一次的输入。两个面：**表单**——`status.needsPassword === true` 时先有密码栏（说明 `account.totp.passwordPrompt`、`type="password"`、`autoComplete="current-password"`、label 复用 `auth.password`）；名称栏 label `account.passkey.nameLabel`、helperText `account.passkey.nameHint`、预填 `account.passkey.defaultName`（`{{n}}` = 当前列表条数 + 1）；按钮「取消」（`common.cancel`）/「继续」（`account.totp.continue`）。**等待面**——点「继续」后对话框内容换成 `account.passkey.waiting` + 不确定进度的线性进度 + 「取消」。引导页复用同一面板，内嵌在卡内而不是对话框里（FX-156~157） |
| FX-222 | 添加的四步 | ① Action `addPasskey`：POST `/api/auth/passkey/setup`，请求体 `{ name }`，`needsPassword` 时另带 `password`；名称去首尾空白，为空则用预填的默认名。② 取 `data.publicKey`，把其中 base64url 的 `challenge`、`user.id`、`excludeCredentials[].id` 解成字节后调 `navigator.credentials.create({ publicKey })`。③ 断言经 `toJSON()` 序列化（没有该方法时由 `src/utils/webauthn.js` 按同形序列化）→ POST `/api/auth/passkey/confirm`，请求体 `{ name, registration }`。④ 成功响应是新列表 → 对话框关闭、页面提示 `account.passkey.added`、卡内列表换成响应里的列表 |
| FX-223 | 等待面的「取消」 | 中止浏览器调用（AbortController）→ 回到表单，名称保留、密码清空，**不显示错误**。用户在浏览器弹窗里点了取消（调用抛 `NotAllowedError`）结果相同 |
| FX-224 | 添加的失败分支 | 见下表；除注明外提示显示在对话框内，并给「重试」（回到表单） |
| FX-225 | 改名对话框 | 点「改名」→ `Dialog`（标题 `account.passkey.renameTitle`），输入框预填现名（label `account.passkey.nameLabel`，maxLength 64，`autoFocus`），按钮「取消」/「保存」（`account.passkey.save`）。Action `renamePasskey`（B10）：POST `/api/auth/passkey/rename` `{ id, name }`；成功 → 关闭、页面提示 `account.passkey.renamed`、列表换新。名称与现值相同时服务端直接返回列表、不写事件——界面照常关闭并提示。改名不需要密码（不是降级方向，D289） |
| FX-226 | 改名的失败 | 前端预检：去首尾空白后 1–64 个字符且不含换行，不满足时「保存」禁用。400 `PASSKEY_NAME_INVALID` → 表单内 Alert `account.passkey.nameInvalid`；404 `PASSKEY_NOT_FOUND` → 关闭对话框、重读列表、页面提示 `account.passkey.notFound`；其他 → 直显服务端消息 |
| FX-227 | 删除 | 点「删除」→ 全局确认框（title `settings.confirmTitle`，message `account.passkey.removeConfirm`，`{{name}}` = 该行名称，confirmColor warning）→ 密码对话框（标题 `account.passkey.removeTitle`，说明 `account.totp.passwordPrompt`，label `auth.password`，`autoComplete="current-password"`；按钮「取消」/ `account.passkey.remove`，`color="error"`）。**每次都要输密码**，不看会话有多新（沿关闭两步验证，D289）。Action `removePasskey`（B11）：POST `/api/auth/passkey/remove` `{ id, password }`；成功 → 关闭、页面提示 `account.passkey.removed`、列表换新。不销毁任何会话——确认框里写明「密码和其他通行密钥不受影响」 |
| FX-228 | 删除的失败 | 400 `PASSWORD_REQUIRED` / 密码不正确 → 密码框标红 + 表单内 `account.totp.wrongPassword`；403 `PASSKEY_LAST_METHOD` → 对话框内 Alert `account.passkey.lastMethod`；404 → 同 FX-226；其他 → 直显 |
| FX-229 | 代码落点 | `src/components/account/PasskeyCard.jsx`、`PasskeyAddPanel.jsx`（引导页与设置页共用的表单 + 等待面）、`PasskeyWaiting.jsx`（与登录页入口共用的等待态）；`src/components/account/AccountSecuritySection.jsx`（状态读取上提；`:509-511` 的卡序改为两步验证、通行密钥、我的登录记录、邮箱）；`src/services/accountService.js` 增五个方法；`src/utils/webauthn.js`。新写的 MUI 布局属性一律经 `sx` |

**FX-224 添加的失败分支**（按响应状态与 `code`）：

| 情形 | 对话框内表现 |
|------|-------------|
| 400 `PASSWORD_REQUIRED`（界面预判失误：以为不需要密码） | 回到表单并展开密码栏，提示 `account.totp.passwordPrompt` |
| 400，密码不正确（不带 `code`） | 表单内 `account.totp.wrongPassword`，密码框标红并清空 |
| 400 `PASSKEY_LIMIT_REACHED`（并发下已到上限） | 关闭对话框；卡内换成 `account.passkey.full`，重读列表 |
| 400 `PASSKEY_TAKEN`（凭据标识已属于某个账号——含本人） | `account.passkey.alreadyAdded` + 「关闭」 |
| 400 `PASSKEY_VERIFICATION_FAILED` | `account.passkey.addFailed` + 「重试」 |
| 400 `CHALLENGE_INVALID`（出题后超过 5 分钟，或请求体残缺） | 提示 `account.passkey.addExpired`，自动回到表单重新开始 |
| 浏览器调用抛 `InvalidStateError`（这个验证器上已经登记过本站的凭据——出题的排除清单命中） | `account.passkey.alreadyAdded` + 「关闭」 |
| 浏览器调用抛 `SecurityError`（页面地址与站点登记的适用域不一致） | `account.passkey.addFailed`，并在其后附 `auth.passkey.wrongAddress`（复用 login册的词条） |
| 503（通行密钥在本站不可用） | 关闭对话框；卡转为 FX-213 的未启用形态 |
| 其他异常、网络错误、5xx | `common.actionFailed` + 「重试」 |

### 5.2 绑定面板的复用

`TotpEnrollPanel` 是引导页与设置页共用的唯一实现，内部依次完成：取状态（可选）→ 密码确认 → `TOTP-SETUP` → 扫码与输入 → `TOTP-CONFIRM` → 恢复码。两处的差别只有两处：是否需要自带「取状态」（引导页需要），以及结束时的回调。【R27】通行密钥的添加面板（`PasskeyAddPanel`）也是引导页与设置页共用的唯一实现：表单（密码按需）→ 等待面 → 结果；两处的差别只有容器（引导页内嵌在卡里、设置页放在对话框里）与默认名称序号的来源（引导页取 `status.passkeyCount + 1`，设置页取列表条数 + 1）。

### 5.3 「我的登录记录」卡

| # | 项 | 值 |
|---|----|----|
| FX-171 | 数据源 | GET /api/audit/logins/list，`pageSize` 固定 20，`page` 从 1 起。服务端强制只返回当前账号的登录类事件 |
| FX-172 | 表头说明 | `account.logins.cardDesc` |
| FX-173 | 列 | ① 时间：按界面语言格式化为日期加时间，`title` 属性为完整时间戳 ② 事件：词条 `audit.login.<type>`；失败行在其下以小字显示 `audit.loginReason.<detail.reason>`（有则显示）；【R23】自见类型由五类扩为八类（api-P-04-audit.md v1.2 §4.1.6）——新增 `password_reset_issued`（有人为你签发了重置链接）、`password_reset_completed`（密码被重置）、`email_bind_completed`（邮箱已验证）三行，词条见 §5.6 末表；`password_reset_issued` 行的 IP 为脱敏值（服务端已按操作者非本人规则脱敏，前端原样显示） |
| FX-174 | IP 的呈现 | 服务端已对失败事件脱敏（如 `203.0.113.*`），前端不做二次处理，也不尝试还原 |
| FX-175 | 排序 | 服务端按时间倒序，前端不排序 |
| FX-176 | 分页 | 底部「上一页」「下一页」与 `account.logins.pageInfo`。第一页禁用「上一页」；最后一页禁用「下一页」 |
| FX-177 | 空态 | `account.logins.empty` |
| FX-178 | 加载与错误 | 首次加载显示线性进度；翻页时表格半透明且按钮禁用；失败显示 `common.loadFailed` + 「重试」 |
| FX-179 | 不提供的操作 | 无导出、无删除、无筛选 |

### 5.3a【R27】「我的登录记录」里的通行密钥事件

| # | 项 | 值 |
|---|----|----|
| FX-179a | 新事件与说明行 | 自见类型由 8 类扩为 12 类（api-P-04-audit.md v1.7 §4.1.6；D313）。新增四行：`passkey_login_succeeded`——词条 `audit.login.passkey_login_succeeded`，其下一行小字说明走的是哪条路：`detail.path === 'passwordless'` → `audit.loginPath.passwordless`，`'second_factor'` → `audit.loginPath.second_factor`；`passkey_login_failed`——`audit.login.passkey_login_failed`，失败原因行沿 FX-173 的做法：`audit.loginReason.verification_failed` 或 `audit.loginReason.counter_regression`（两个新取值各有词条），`account_disabled` 的词条已有；`passkey_added`、`passkey_removed`——各一行，没有说明行。既有的 `login_succeeded` 行在 `detail.method === 'passkey'` 时多一行小字 `audit.loginMethod.passkey`；`method` 缺失（R27 之前写入的存量事件）或为 `password` 时不加行。`passkey_renamed` 不进本人视图（噪声），列表里不会出现。表格与堆叠两套布局共用同一份取值函数（`AccountSecuritySection.jsx:350-366`），改一处两处生效 |

### 5.4 【R23】「邮箱」卡（第三张卡，S-01-06）

位于「我的登录记录」卡之后（区块内第三张卡，同 `React.lazy` 按需加载）。挂载时执行 C01。

| 条件 | 显示 |
|------|------|
| C01：`mailReady === false`（或字段缺失） | **整卡不渲染**——设置页不显示邮箱一栏，绑定引导卡也不渲染（S-01 PRD §5.12 降级；决策 D110） |
| C01：`mailReady === true`，账号未绑定（`user.email` 为 null），且本机未关闭引导 | 「邮箱」卡 + 顶部引导卡（见下） |
| `mailReady === true`，账号未绑定，本机已关闭引导 | 只显示「邮箱」卡（无引导卡） |
| `mailReady === true`，`user.email` 非 null 且 `user.emailPending` 为 null | 已验证态 |
| `mailReady === true`，`user.emailPending` 非 null | 验证中态 |

**引导卡**（新用户绑定引导，用户裁定 D86；卡置于「账号与安全」区块内、邮箱卡上方）：

| # | 项 | 值 |
|---|----|----|
| FX-19a | 显隐条件 | 未绑定邮箱（`user.email == null`）且本机未关闭（`localStorage['email.promptDismissed']` 不存在）；两者任一不满足即不渲染 |
| FX-19b | 内容与动作 | `Alert severity="info"`：标题 `account.email.promptTitle`，正文 `account.email.promptBody`，右侧两个按钮——「绑定邮箱」（滚动聚焦到邮箱卡的地址输入框，纯前端行为）与文字按钮 `account.email.promptDismiss`（「不再提示」，C03 写 localStorage） |
| FX-19c | 「注册后给一次提示」语义 | 该卡对所有未绑定账号显示，新注册用户自然首次看到；关闭只记本机浏览器，换设备会再显示一次（D97，与公告关闭键同模式）；已绑定账号永不显示。不在计时台等页面另设弹窗（避免新增全局组件，保持提示与操作同屏） |

**邮箱卡状态机**（组件内按 `user.email` / `user.emailPending` 派生，`user` 来自 `/me`）：

| 态 | 展示与动作 |
|----|-----------|
| 未绑定 | 说明 `account.email.cardDesc`；地址输入框（label `account.email.addressLabel`，`type="email"`，autocomplete="email"，提交时 trim）；主按钮「绑定邮箱」（`account.email.bind`，C02，首投不带 `password`） |
| 验证中（`emailPending` 非 null） | 说明行 `account.email.pendingSince`（`{{address}}` 取候选地址、`{{time}}` 取 `requestedAt` 按界面语言格式化，`title` 为完整时间戳）；一行小字 `account.email.changeHint`（验证完成前旧地址仍可用于找回——仅换绑场景下显示，未绑定时不显示）；按钮「重发验证邮件」（`account.email.resend`，C02，重发即覆盖旧候选与旧链接）；已验证用户另有「更换邮箱」入口 |
| 已验证（`email` 非 null，无在途候选） | 地址行：完整地址（本人可见，等宽字体）+ `account.email.verified`（「已验证」）。【代码阶段注记】原设计此处带验证时间（`{{time}}` 取 `verifiedAt`），但 ME 响应（S-01 API v1.2 §4.4）`email` 只回地址字符串、验证落地页的 EMAIL-VERIFY 响应也不含时间，前端无从取得该时间——就地修订为不带时间的「已验证」标签，词条改用 `account.email.verified`；按钮「更换邮箱」（`account.email.change`）→ 展开地址输入框，提交走同一 C02（`action` 由服务端判定为 `change`） |
| 密码证明（D111 协议） | 首投不带 `password`；收到 `code === 'PASSWORD_REQUIRED'` 时在地址框下方展开密码输入框（label 复用文案 `account.email.passwordPrompt`），其后每次提交都带上；密码不正确（400 `Password is incorrect`）→ 表单内提示 `account.email.wrongPassword`。不预取 TOTP-STATUS 的 `needsPassword`（省一次接口；服务端窗口与会话创建时间对齐，两处口径一致） |
| 409 `EMAIL_TAKEN` | 表单内 Alert `account.email.taken`（「这个邮箱已被其他账号使用。」）；输入值保留，可改地址重试（换绑场景下候选保留在服务端，重新发起即覆盖） |
| 429 | 表单内 Alert `account.email.tooMany`（`{{minutes}}` 取 Retry-After） |
| 成功 | C02 成功 → 卡切到「验证中」态 + notify `account.email.requested`（「验证邮件已发送，请到邮箱查收并点击链接完成验证。」）；C04 成功（落地页完成后回到设置页或刷新 `/me`）→ 已验证态 + notify `account.email.bindDone`（「邮箱已验证」） |
| 503 兜底 | 正常流卡不渲染；防御：直显服务端消息 + 建议刷新页面 |

### 5.5 【R23】邮箱验证落地页 `/verify-email`（【R24 v1.2】规格移册——D152）

邮件里的验证链接指向 `/verify-email?token=<64-hex>`（深链沿根路径 404 跳转机制，保真度实测已于 2026-12-19 通过：token 经 404 中转逐字节一致，结论同 password-recovery §5.2）。R23 时页面归本册（D109：当时为「会话+令牌双因子」的会话面流程）。

**【R24 v1.2 修订】**：验证完成改为**令牌单因子**（S-01 API v1.3 EMAIL-VERIFY 匿名持令牌，D29/D145——不再要求会话，未登录在任意浏览器点开即可完成），该页随之成为**无登录态访客流程**；按 R23 D108 的同一判定（无登录态流程归 guest 分册、到达路径多元），本页交互规格**移至 password-recovery PageSpec §5.4**（含注册来源验证、异地点开、无登录态的全部状态与词条）——本册 §5.5 保留路由事实（FX-186a/186b：路由与 401 公共路径清单不变）与指路；R23 的 FX-20a「未登录先登录再继续」流程随会话因子废止（词条 `account.email.verify.loginFirst` 停用）。已登录用户从设置页「验证中」态点链接回来的成功反馈（`account.email.bindDone`）由设置页自行处理，不受移册影响。

### 5.6 新增界面词条（三语）

引导页：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `privacy.gate.title` | 请阅读并确认隐私说明 | Please read and confirm the Privacy Notice | Veuillez lire et confirmer l’avis de confidentialité |
| `privacy.gate.subtitle` | 我们更新了隐私说明，确认后才能继续使用。确认之前，你的操作记录不包含来源 IP。 | We updated the Privacy Notice; confirm it to continue. Until you do, your activity records won’t include your source IP. | Nous avons mis à jour l’avis de confidentialité ; confirmez-le pour continuer. D’ici là, vos relevés d’activité n’incluent pas votre adresse IP source. |
| `privacy.gate.accept` | 我已阅读并同意 | I have read and agree | J’ai lu et j’accepte |
| `privacy.gate.decline` | 不同意并退出 | Disagree and sign out | Refuser et se déconnecter |
| `privacy.gate.declineHint` | 退出后账号会保留。再次登录时仍需确认说明才能使用。 | Your account stays. You’ll be asked to confirm the notice again next time you sign in. | Votre compte est conservé. Vous devrez confirmer l’avis à votre prochaine connexion. |

两步验证：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `account.totp.cardTitle` | 两步验证 | Two-step verification | Vérification en deux étapes |
| `account.totp.cardDesc` | 登录时在密码之外，再输入验证器应用生成的动态口令。 | Sign in with your password plus a code from your authenticator app. | Connectez-vous avec votre mot de passe et un code généré par votre application d’authentification. |
| `account.totp.statusOn` | 已开启 | On | Activée |
| `account.totp.statusOff` | 未开启 | Off | Désactivée |
| `account.totp.enrollTitle` | 绑定两步验证 | Set up two-step verification | Activer la vérification en deux étapes |
| `account.totp.enrollRequired` | 管理员账号必须开启两步验证，完成绑定后才能继续使用。 | Administrator accounts must use two-step verification. Finish setting it up to continue. | Les comptes administrateurs doivent utiliser la vérification en deux étapes. Terminez l’activation pour continuer. |
| `account.totp.rebindHint` | 重新绑定会生成新的密钥和新的恢复码，旧的全部作废。 | Rebinding generates a new key and new recovery codes; the old ones stop working. | La réactivation génère une nouvelle clé et de nouveaux codes de récupération ; les anciens cessent de fonctionner. |
| `account.totp.turnOn` | 开启两步验证 | Turn on | Activer |
| `account.totp.rebind` | 重新绑定 | Rebind authenticator | Changer d’application |
| `account.totp.turnOff` | 关闭两步验证 | Turn off | Désactiver |
| `account.totp.adminNoOff` | 管理员账号必须开启两步验证，不能关闭。换手机时请用「重新绑定」。 | Administrator accounts must keep two-step verification on. Use “Rebind authenticator” when you change phones. | Les comptes administrateurs doivent conserver la vérification en deux étapes. Utilisez « Changer d’application » si vous changez de téléphone. |
| `account.totp.recoveryLeft` | 剩余恢复码 {{count}} 个 | {{count}} recovery codes left | {{count}} codes de récupération restants |
| `account.totp.recoveryEmpty` | 恢复码已用完。请重新绑定，生成新的恢复码。 | No recovery codes left. Rebind to generate new ones. | Plus aucun code de récupération. Réactivez pour en générer de nouveaux. |
| `account.totp.passwordPrompt` | 为确认是你本人操作，请输入登录密码。 | To confirm it’s you, enter your sign-in password. | Pour confirmer qu’il s’agit bien de vous, saisissez votre mot de passe. |
| `account.totp.wrongPassword` | 密码不正确。 | Wrong password. | Mot de passe incorrect. |
| `account.totp.step1` | 1. 用验证器应用扫码，或手动输入密钥。 | 1. Scan the QR code with your authenticator app, or enter the key manually. | 1. Scannez le code QR avec votre application d’authentification, ou saisissez la clé manuellement. |
| `account.totp.openInApp` | 在手机上点此添加到验证器 | Tap here on your phone to add it to your authenticator | Touchez ici sur votre téléphone pour l’ajouter à votre application |
| `account.totp.manualKey` | 手动输入密钥 | Manual entry key | Saisie manuelle de la clé |
| `account.totp.copy` | 复制 | Copy | Copier |
| `account.totp.copied` | 已复制 | Copied | Copié |
| `account.totp.qrFailed` | 二维码生成失败。你仍然可以手动输入密钥。 | Couldn’t generate the QR code. You can still enter the key manually. | Impossible de générer le code QR. Vous pouvez toujours saisir la clé manuellement. |
| `account.totp.step2` | 2. 输入验证器应用当前显示的 6 位动态口令，确认绑定。 | 2. Enter the 6-digit code currently shown in your authenticator app to confirm. | 2. Saisissez le code à 6 chiffres actuellement affiché dans votre application pour confirmer. |
| `account.totp.confirm` | 确认 | Confirm | Confirmer |
| `account.totp.codeWrong` | 动态口令不正确。请检查手机时间是否准确后重试。 | Incorrect code. Check that your phone’s clock is correct and try again. | Code incorrect. Vérifiez que l’heure de votre téléphone est juste et réessayez. |
| `account.totp.setupExpired` | 绑定已超时，请重新开始。 | Setup timed out. Please start again. | La configuration a expiré. Recommencez. |
| `account.totp.tooMany` | 尝试次数过多，请在 {{minutes}} 分钟后再试。 | Too many attempts. Try again in {{minutes}} minutes. | Trop de tentatives. Réessayez dans {{minutes}} minutes. |
| `account.totp.step3` | 3. 保存恢复码。每个只能使用一次，丢失验证器时用它登录。此页面只显示这一次。 | 3. Save your recovery codes. Each works once; use them to sign in if you lose your authenticator. This is the only time they’re shown. | 3. Enregistrez vos codes de récupération. Chacun sert une seule fois ; utilisez-les pour vous connecter si vous perdez votre application. Ils ne sont affichés que cette fois. |
| `account.totp.copyAllCodes` | 复制全部恢复码 | Copy all codes | Copier tous les codes |
| `account.totp.saved` | 我已保存恢复码 | I’ve saved my recovery codes | J’ai enregistré mes codes de récupération |
| `account.totp.otherDevicesOut` | 绑定后，你在其他设备上的登录会失效。 | After setup, you’ll be signed out on your other devices. | Après l’activation, vous serez déconnecté de vos autres appareils. |
| `account.totp.finish` | 完成 | Done | Terminer |
| `account.totp.savedClose` | 我已保存，关闭 | Saved, close | Enregistré, fermer |
| `account.totp.bindDone` | 两步验证已开启 | Two-step verification is on | La vérification en deux étapes est activée |
| `account.totp.turnOffConfirm` | 关闭后，登录只需要密码。确定关闭两步验证吗？ | After turning it off, signing in needs only your password. Turn off two-step verification? | Après désactivation, la connexion ne nécessite que votre mot de passe. Désactiver la vérification en deux étapes ? |
| `account.totp.turnedOff` | 两步验证已关闭 | Two-step verification is off | La vérification en deux étapes est désactivée |
| `account.totp.unavailable` | 服务器尚未配置两步验证，暂时无法开启。 | Two-step verification isn’t configured on this server yet, so it can’t be turned on. | La vérification en deux étapes n’est pas encore configurée sur ce serveur et ne peut pas être activée. |

我的登录记录：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `account.sectionTitle` | 账号与安全 | Account and security | Compte et sécurité |
| `account.logins.cardTitle` | 我的登录记录 | My sign-in history | Historique de mes connexions |
| `account.logins.cardDesc` | 最近 184 天内与你的账号有关的登录记录。失败记录的来源 IP 隐去了最后一段。 | Sign-in activity on your account from the last 184 days. The last part of the IP is hidden for failed attempts. | Activité de connexion de votre compte sur les 184 derniers jours. La dernière partie de l’adresse IP est masquée pour les tentatives échouées. |
| `account.logins.time` | 时间 | Time | Date et heure |
| `account.logins.event` | 事件 | Event | Événement |
| `account.logins.result` | 结果 | Result | Résultat |
| `account.logins.ip` | 来源 IP | Source IP | Adresse IP source |
| `account.logins.noIp` | 未记录 | Not recorded | Non enregistrée |
| `account.logins.empty` | 还没有登录记录。 | No sign-in activity yet. | Aucune connexion enregistrée. |
| `account.logins.prev` | 上一页 | Previous | Précédente |
| `account.logins.next` | 下一页 | Next | Suivante |
| `account.logins.pageInfo` | 第 {{page}} / {{pages}} 页，共 {{total}} 条 | Page {{page}} of {{pages}}, {{total}} entries | Page {{page}} sur {{pages}}, {{total}} entrées |
| `common.loadFailed` | 加载失败 | Couldn’t load | Échec du chargement |
| `common.retry` | 重试 | Try again | Réessayer |
| `audit.result.success` | 成功 | Success | Succès |
| `audit.result.failure` | 失败 | Failed | Échec |

事件与原因标签：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.login.login_succeeded` | 登录成功 | Signed in | Connexion réussie |
| `audit.login.login_failed` | 登录失败 | Sign-in failed | Échec de la connexion |
| `audit.login.totp_succeeded` | 两步验证通过 | Two-step code accepted | Code à deux étapes accepté |
| `audit.login.totp_failed` | 两步验证失败 | Two-step code rejected | Code à deux étapes refusé |
| `audit.login.recovery_code_used` | 使用了恢复码 | Recovery code used | Code de récupération utilisé |
| `audit.loginReason.invalid_credentials` | 用户名或密码错误 | Wrong username or password | Nom d’utilisateur ou mot de passe erroné |
| `audit.loginReason.account_disabled` | 账号已被禁用 | Account disabled | Compte désactivé |

【R23】登录记录新事件（自见类型扩围，api-P-04-audit.md v1.2 §4.1.6）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.login.password_reset_issued` | 有人为你签发了重置链接 | A reset link was issued for you | Un lien de réinitialisation a été émis pour vous |
| `audit.login.password_reset_completed` | 密码被重置 | Your password was reset | Votre mot de passe a été réinitialisé |
| `audit.login.email_bind_completed` | 邮箱已完成验证 | Your email was verified | Votre courriel a été vérifié |

【R23】邮箱卡与验证落地页（`account.email.*`，三语；命名空间归置见决策 D112）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `account.email.cardTitle` | 邮箱 | Email | Courriel |
| `account.email.cardDesc` | 绑定并验证邮箱后，忘记密码可以自助重置。邮箱只用于找回密码，不用于其他用途。 | A verified email lets you reset a forgotten password yourself. It’s used only for account recovery. | Un courriel vérifié vous permet de réinitialiser un mot de passe oublié vous-même. Il ne sert qu’à la récupération de compte. |
| `account.email.none` | 未绑定 | Not set | Aucun |
| `account.email.addressLabel` | 邮箱地址 | Email address | Adresse courriel |
| `account.email.bind` | 绑定邮箱 | Add email | Ajouter le courriel |
| `account.email.change` | 更换邮箱 | Change email | Changer le courriel |
| `account.email.resend` | 重发验证邮件 | Resend verification email | Renvoyer le courriel de vérification |
| `account.email.pendingSince` | 验证邮件已于 {{time}} 发往 {{address}}，24 小时内有效。 | A verification email was sent to {{address}} at {{time}}; it works for 24 hours. | Un courriel de vérification a été envoyé à {{address}} le {{time}} ; il est valable 24 heures. |
| `account.email.changeHint` | 验证完成之前，当前邮箱仍可用于找回密码。 | Your current email keeps working for recovery until the new one is verified. | Votre courriel actuel reste valable pour la récupération jusqu’à ce que le nouveau soit vérifié. |
| `account.email.verified` | 已验证 | Verified | Vérifié |

【代码阶段词条注记】上表相对 v1.1 原表的两处出入（2026-12-19 代码阶段就地修订）：① 原 `account.email.verifiedAt`（「已验证 · {{time}}」）改为 `account.email.verified`（「已验证」）——ME 响应不含验证时间（见 §5.4 已验证行注记），词条总数不变；② 新增 `account.email.invalid`（「请输入有效的邮箱地址。」三语同 recovery.emailInvalid 句式）——C02 的 400 `EMAIL_FORMAT` 分支需要表单内提示，原表漏配此键；新增 `recovery.reset.toggleVisibility`（password-recovery 册）与 `audit.detail.maskedAddress`、`audit.detail.action`（admin 册详情列键名）同理为规格表外补充，现均已回登记到对应册的词条表（password-recovery.md §5.3 补行、admin-page.md §4.8 补注记，2026-12-19 Gate 2 复查 W-1 就地修订），本注记只保留偏离原因，不再承担登记职责。
| `account.email.passwordPrompt` | 为确认是你本人操作，请输入登录密码。 | To confirm it’s you, enter your sign-in password. | Pour confirmer qu’il s’agit bien de vous, saisissez votre mot de passe. |
| `account.email.wrongPassword` | 密码不正确。 | Wrong password. | Mot de passe incorrect. |
| `account.email.taken` | 这个邮箱已被其他账号使用。 | This email is already in use by another account. | Ce courriel est déjà utilisé par un autre compte. |
| `account.email.requested` | 验证邮件已发送，请到邮箱查收并点击链接完成验证。 | Verification email sent. Check your inbox and click the link to finish. | Courriel de vérification envoyé. Ouvrez-le et cliquez sur le lien pour terminer. |
| `account.email.tooMany` | 发送太频繁，请在 {{minutes}} 分钟后再试。 | Too many emails. Try again in {{minutes}} minutes. | Trop de courriels. Réessayez dans {{minutes}} minutes. |
| `account.email.bindDone` | 邮箱已验证 | Email verified | Courriel vérifié |
| `account.email.promptTitle` | 绑定邮箱，找回密码更方便 | Add an email for easier password recovery | Ajoutez un courriel pour retrouver plus facilement votre mot de passe |
| `account.email.promptBody` | 绑定并验证邮箱后，忘记密码可以自助重置，不用再找管理员。 | Once your email is verified, you can reset a forgotten password yourself without contacting an administrator. | Une fois votre courriel vérifié, vous pourrez réinitialiser un mot de passe oublié sans passer par un administrateur. |
| `account.email.promptDismiss` | 不再提示 | Don’t show again | Ne plus afficher |
| `account.email.verify.title` | 验证邮箱 | Verify email | Vérifier le courriel |
| `account.email.verify.done` | 邮箱验证完成：{{address}} | Email verified: {{address}} | Courriel vérifié : {{address}} |
| `account.email.verify.invalid` | 链接无效或已过期，请在设置页重新发送验证邮件。 | This link is invalid or expired. Request a new verification email from settings. | Ce lien est invalide ou expiré. Demandez un nouveau courriel de vérification depuis les paramètres. |
| `account.email.verify.loginFirst` | 请先登录，登录后会自动继续验证。 | Sign in first; the verification continues automatically after. | Connectez-vous d’abord ; la vérification se poursuivra automatiquement. |
| `account.email.verify.goSettings` | 去设置页 | Go to settings | Aller aux paramètres |

【R27】引导页的两条路（3 键；「添加通行密钥」按钮的词条 `account.passkey.add` 在下一张表，按钮、对话框标题与成功提示用同一个名字）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `account.totp.enrollChoose` | 管理员账号必须开启两步验证。添加一个通行密钥，或绑定验证器应用，任选其一；完成后就能继续使用，之后可以在设置页更改。 | Administrator accounts must use two-step verification. Add a passkey or set up an authenticator app, whichever you prefer. You can change it later in settings. | Les comptes administrateurs doivent utiliser la vérification en deux étapes. Ajoutez une clé d’accès ou configurez une application d’authentification, au choix. Vous pourrez changer plus tard dans les paramètres. |
| `account.totp.enrollAuthenticator` | 绑定验证器应用 | Use an authenticator app | Utiliser une application d’authentification |
| `account.totp.enrollPasskeyOnly` | 管理员账号必须开启两步验证。请添加一个通行密钥，完成后就能继续使用。 | Administrator accounts must use two-step verification. Add a passkey to continue. | Les comptes administrateurs doivent utiliser la vérification en deux étapes. Ajoutez une clé d’accès pour continuer. |

【R27】通行密钥卡（`account.passkey.*`，31 键）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `account.passkey.cardTitle` | 通行密钥 | Passkeys | Clés d’accès |
| `account.passkey.cardDesc` | 用指纹、面容或设备 PIN 登录，不用输密码。每个账号最多添加 {{limit}} 个。 | Sign in with a fingerprint, your face or a device PIN instead of a password. Up to {{limit}} per account. | Connectez-vous par empreinte, visage ou code PIN de l’appareil plutôt qu’avec un mot de passe. Jusqu’à {{limit}} par compte. |
| `account.passkey.unavailable` | 本站还没有开放通行密钥：站点要用域名访问并启用 HTTPS 之后才能使用。已添加的通行密钥会保留。 | Passkeys aren’t available on this site yet: the site has to be reached by a domain name over HTTPS first. Passkeys already added are kept. | Les clés d’accès ne sont pas encore disponibles sur ce site : il doit d’abord être accessible par un nom de domaine en HTTPS. Les clés déjà ajoutées sont conservées. |
| `account.passkey.unsupported` | 这个浏览器不支持通行密钥。要添加，请换用支持的浏览器。 | This browser doesn’t support passkeys. To add one, use a browser that does. | Ce navigateur ne prend pas en charge les clés d’accès. Pour en ajouter une, utilisez un navigateur compatible. |
| `account.passkey.empty` | 还没有添加通行密钥。 | No passkeys yet. | Aucune clé d’accès pour le moment. |
| `account.passkey.count` | 已添加 {{count}} / {{limit}} 个 | {{count}} of {{limit}} added | {{count}} sur {{limit}} ajoutées |
| `account.passkey.full` | 已达上限（{{limit}} 个）。要添加新的，先删除一个。 | Limit reached ({{limit}}). Remove one before adding another. | Limite atteinte ({{limit}}). Supprimez-en une avant d’en ajouter une autre. |
| `account.passkey.addedAt` | 添加于 {{date}} | Added {{date}} | Ajoutée le {{date}} |
| `account.passkey.lastUsed` | 最近使用：{{date}} | Last used {{date}} | Dernière utilisation {{date}} |
| `account.passkey.neverUsed` | 还没用过 | Not used yet | Jamais utilisée |
| `account.passkey.rename` | 改名 | Rename | Renommer |
| `account.passkey.remove` | 删除 | Remove | Supprimer |
| `account.passkey.defaultName` | 通行密钥 {{n}} | Passkey {{n}} | Clé d’accès {{n}} |
| `account.passkey.nameLabel` | 名称 | Name | Nom |
| `account.passkey.nameHint` | 写清是哪个设备，方便以后认出来，例如「我的手机」。 | Say which device it is so you can tell later, like “My phone”. | Indiquez de quel appareil il s’agit pour vous y retrouver, par exemple « Mon téléphone ». |
| `account.passkey.nameInvalid` | 名称需为 1–64 个字符，且不能换行。 | The name must be 1–64 characters on one line. | Le nom doit compter de 1 à 64 caractères, sur une seule ligne. |
| `account.passkey.add` | 添加通行密钥 | Add passkey | Ajouter une clé d’accès |
| `account.passkey.waiting` | 浏览器会请你用指纹、面容或设备 PIN 创建通行密钥。 | Your browser will ask you to create a passkey with a fingerprint, your face or a device PIN. | Votre navigateur vous demandera de créer une clé d’accès par empreinte, visage ou code PIN de l’appareil. |
| `account.passkey.added` | 通行密钥已添加 | Passkey added | Clé d’accès ajoutée |
| `account.passkey.addFailed` | 添加没有完成。请重试，或换一个设备。 | Adding didn’t complete. Try again, or use another device. | L’ajout n’a pas abouti. Réessayez, ou utilisez un autre appareil. |
| `account.passkey.alreadyAdded` | 这把通行密钥已经添加过，可以直接用它登录。 | This passkey has already been added. You can sign in with it directly. | Cette clé d’accès a déjà été ajoutée. Vous pouvez l’utiliser directement pour vous connecter. |
| `account.passkey.addExpired` | 添加已超时，请重新开始。 | Adding timed out. Start again. | L’ajout a expiré. Recommencez. |
| `account.passkey.renameTitle` | 给通行密钥改名 | Rename passkey | Renommer la clé d’accès |
| `account.passkey.renamed` | 名称已更新 | Name updated | Nom mis à jour |
| `account.passkey.save` | 保存 | Save | Enregistrer |
| `account.passkey.removeTitle` | 删除通行密钥 | Remove passkey | Supprimer la clé d’accès |
| `account.passkey.removeConfirm` | 删除后，就不能再用「{{name}}」登录本站。密码和其他通行密钥不受影响。 | After you remove “{{name}}”, it can no longer sign in to this site. Your password and other passkeys are not affected. | Après la suppression de « {{name}} », elle ne pourra plus servir à se connecter à ce site. Votre mot de passe et vos autres clés d’accès ne sont pas touchés. |
| `account.passkey.removed` | 通行密钥已删除 | Passkey removed | Clé d’accès supprimée |
| `account.passkey.lastMethod` | 管理员账号必须至少保留一种验证方式。先开启验证器应用，或添加另一个通行密钥，再删除这一个。 | An administrator account must keep at least one verification method. Turn on an authenticator app, or add another passkey, before removing this one. | Un compte administrateur doit conserver au moins un moyen de vérification. Activez une application d’authentification ou ajoutez une autre clé d’accès avant de supprimer celle-ci. |
| `account.passkey.notFound` | 这把通行密钥已经不在了，列表已更新。 | That passkey is no longer there. The list has been refreshed. | Cette clé d’accès n’existe plus. La liste a été mise à jour. |
| `account.passkey.domainNote` | 通行密钥只在添加时的站点地址下有效。站点更换域名后，需要重新添加。 | Passkeys work only on the site address they were added on. If the site changes its address, they must be added again. | Les clés d’accès ne fonctionnent qu’à l’adresse du site où elles ont été ajoutées. Si le site change d’adresse, il faut les ajouter à nouveau. |

【R27】「我的登录记录」的通行密钥事件与说明行（9 键）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.login.passkey_login_succeeded` | 通行密钥登录成功 | Signed in with a passkey | Connexion par clé d’accès |
| `audit.login.passkey_login_failed` | 通行密钥登录失败 | Passkey sign-in failed | Échec de la connexion par clé d’accès |
| `audit.login.passkey_added` | 添加通行密钥 | Passkey added | Clé d’accès ajoutée |
| `audit.login.passkey_removed` | 删除通行密钥 | Passkey removed | Clé d’accès supprimée |
| `audit.loginReason.verification_failed` | 通行密钥验证没有通过 | Passkey didn’t verify | Clé d’accès non vérifiée |
| `audit.loginReason.counter_regression` | 通行密钥可能被复制，登录被拒绝 | Passkey may be cloned; sign-in refused | Clé d’accès possiblement clonée ; connexion refusée |
| `audit.loginPath.passwordless` | 没有输密码 | Without a password | Sans mot de passe |
| `audit.loginPath.second_factor` | 密码之后的那一步 | The step after the password | L’étape après le mot de passe |
| `audit.loginMethod.passkey` | 用通行密钥 | With a passkey | Avec une clé d’accès |

【R27】复用既有词条（不新增）：`common.cancel`、`common.retry`、`common.loadFailed`、`common.actionFailed`、`auth.password`、`auth.passkey.wrongAddress`（login册 v1.4）、`account.totp.passwordPrompt`、`account.totp.wrongPassword`、`account.totp.continue`、`account.totp.enrollTitle`、`account.totp.enrollRequired`、`account.totp.unavailable`、`settings.confirmTitle`、`audit.loginReason.account_disabled`。

**本册词条合计**：本轮新增 **43 键**（三种语言各 43 条，无复数变体）——引导页两条路 3 键 + 通行密钥卡 31 键 + 我的登录记录 9 键。按 src/locales 命名空间实测（en.json）：`account.*` 现网 79 键（含 `_one` 变体 1 键）→ 本轮后 113 键；`audit.login.*` 8 → 12；`audit.loginReason.*` 2 → 4；新增 `audit.loginPath.*` 2 键、`audit.loginMethod.*` 1 键；`privacy.gate.*` 6 键不变。统一用词「通行密钥 / Passkey / Clé d’accès」；法文沿既有写法用弯引号（U+2019）。

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji。

## 6. 详情页（裁剪：不适用）

没有详情路由。恢复码视图是绑定流程内的一个视图，不是可再次进入的详情页。

## 7. 路由定义

| # | 项 | 值 |
|---|----|----|
| FX-181 | 路由声明 | `/gate` → `React.lazy(() => import('./GatePage'))`，元素 `<GatePage />`，**不包 ProtectedRoute**（会话与待办的判定在组件内，FX-122~FX-124） |
| FX-182 | 路由位置 | 与 `/login` 一样视为公开路由：`apiClient` 的 401 拦截器对 `/gate` 不跳转。会话失效时由 FX-122 导向登录页 |
| FX-183 | 入口 | ① 登录、注册、二次验证成功且 `pending` 非空（login PageSpec v1.1 FX-125）② `ProtectedRoute` 对任何受保护路由的重定向（FX-126），携带 `next` 为原路径与查询 |
| FX-184 | 出口 | `pending` 清空后跳 `safeNextPath(next)`；`next` 缺省或为 `/gate` 自身时跳 `/`（FX-123）；退出登录跳 `/login` |
| FX-185 | `/settings` | 【R24 v1.2】路由扩为三条：`/settings`（默认=赛制模板栏）、`/settings/timer`、`/settings/account`（本区块所在栏）——均既有 ProtectedRoute；分栏骨架见 §5.0（D153）。v1.x 的「页末区块」形态由栏承载 |
| 【R23】FX-186a | `/verify-email` 路由声明 | 新增公开可直达路由（带 `?token=`）：`React.lazy(() => import('./EmailVerifyPage'))`。守卫语义特殊——【R23 原文】未登录不跳登录墙外，而是页内提示并带 `next` 进入登录页；【R24 v1.2 修订】改令牌单因子后未登录**不再导向登录**（D29/D145/D152），交互规格移至 password-recovery PageSpec §5.4；仍**不包 ProtectedRoute**，axios 401 拦截器对 `/verify-email` 不自动跳转（公共路径清单不变） |
| 【R23】FX-186b | 入口与出口 | 入口：① 验证邮件里的链接（唯一正规入口）② 设置页「验证中」态说明旁的提示（重发而非直达）。出口：`/settings`（C05）；未登录分支出 `/login?next=` |

## 8. 全局一致性

### 8.0 交互确认记录（d4 Step 4 七项）

| 确认项 | 结论 |
|--------|------|
| 1 模块元信息 | §1；两处页面类型均为 config，局部 code 交互为二维码生成；【R23】覆盖页面增 `/verify-email`（FX-186a，登录态判定在组件内） |
| 2 查询条件 | 「我的登录记录」无筛选，只有分页 |
| 3 表格列 | §5.3 FX-173：时间、事件、结果、来源 IP；【R23】事件列扩为八类自见事件 |
| 4 operList | 不适用；页面级 Action 见 §2 |
| 5 表单分组 | 引导页按步骤分视图；设置页把绑定流程放进弹窗；【R23】邮箱卡为状态机三态卡（未绑定/验证中/已验证）+ 条件渲染引导卡与密码证明框（D111 协议），验证落地页为整卡替换态（成功/失效/冲突） |
| 6 详情 Card | 不适用 |
| 7 页面类型覆盖 | 无 hybrid 覆盖 |

### 8.1 一致性项

| # | 项 | 实现 |
|---|----|------|
| FX-186 | i18n | 全部文案走 `useTranslation`，三语词条见 §5.4；无硬编码 JSX 文案 |
| FX-187 | 错误反馈 | 就地 Alert 或表单内提示；优先按 `code` 用词条表达；无词条时直显服务端消息；可重试的失败都给出「重试」 |
| FX-188 | 加载反馈 | 每个请求都有进行中态（按钮禁用或线性进度），没有静默等待 |
| FX-189 | 暗色模式 | 全部使用 MUI 主题变量；二维码以白底黑码放在固定白色圆角容器内，不随主题反色 |
| FX-190 | 语言切换 | 引导页卡头的语言切换会重新请求隐私说明；恢复码与密钥不受语言影响 |
| FX-191 | 会话安全 | 密钥与恢复码只在内存与界面上存在，离开视图即丢弃；不写 localStorage、不进 URL、不输出到控制台 |
| FX-192 | 无障碍 | 6 位输入框 autoFocus 与 `autocomplete="one-time-code"`；二维码 `img` 有 alt；勾选框可键盘操作；弹窗焦点落入、Esc 关闭（进行中的请求除外） |
| FX-193 | 响应式 | 引导页卡宽 480；恢复码列表在窄屏单列；登录记录表在窄屏横向滚动 |
| FX-194 | 离线 | OfflineBanner 全局挂载；请求失败按错误态处理 |
| FX-195 | 跳转安全 | `next` 沿用 `safeNextPath` 白名单（login PageSpec v1.1 FX-123）；`/gate` 自身回落 `/` |
| FX-196 | XSS/注入面 | 隐私说明按纯文本渲染；二维码用 Data URL 赋给 `img.src`，不使用 `innerHTML`；otpauth 链接来自服务端，只作为 `href` 使用，协议固定为 `otpauth:` |
| FX-197 | 体积 | `/gate`、账号安全区块、二维码库三者都是独立代码块，按需加载；不进入首页与登录页的首屏（R20 §9.6） |
| FX-198 | 与 API 文档一致性 | §2 的 Action 与 api-S-01-auth.md v1.1 的 ME、TOTP-STATUS、TOTP-SETUP、TOTP-CONFIRM、TOTP-DISABLE、PRIVACY-NOTICE、PRIVACY-CONSENT 及 api-P-04-audit.md 的 AUDIT-LOGINS 一一对应；消费字段与接口响应逐字段对读 |

【R27】一致性补注（v1.3）：**FX-186** 词条——新增 43 键三语齐备（§5.6），无硬编码文案。**FX-187** 错误反馈——添加 / 改名 / 删除的失败按响应状态与 `code` 用词条分支（FX-224、FX-226、FX-228），每条都带出路；取消不是失败（FX-223）。**FX-188** 加载反馈——列表加载有线性进度；添加等待面可见；对话框进行中不让关闭。**FX-190** 语言切换——名称是用户自填的数据，不随界面语言变化；默认名称「通行密钥 N」在切换语言后只影响之后新添的行。**FX-191** 会话安全——挑战与断言只在内存；删除必须输密码，密码只随请求发出、不保留；添加 / 改名 / 删除都不动会话。**FX-192** 无障碍——等待面容器带 `role="status"`，出现时焦点落到「取消」，取消后焦点回到「添加通行密钥」；行内「改名 / 删除」是带文字的按钮，读屏名称即按钮文字；两个对话框都 `aria-labelledby` 标题。**FX-193** 响应式——堆叠列表在任何宽度都是一行三样；窄屏下名称独占一行、时间与按钮折到下一行；强制绑定页的两个描边按钮在 <480 上下叠。**FX-194** 离线——请求失败按错误态处理；浏览器调用不依赖网络。**FX-196** 注入面——名称是用户自填内容，按纯文本渲染；出题响应只用来构造浏览器调用参数，不进 DOM。**FX-197** 体积——通行密钥卡、添加面板与 `src/utils/webauthn.js` 都在账号栏的按需代码块里，不进登录页与首页首屏；登录页入口的等待态复用同一组件。**FX-198** 与 API 一致——A10 与 B08~B11 对 api-S-01-auth.md v1.5 §4.4 的 PASSKEY-SETUP / PASSKEY-CONFIRM / PASSKEY-LIST / PASSKEY-RENAME / PASSKEY-REMOVE 一一对应；消费字段（`passkeyReady`、`passkeyCount`、`needsPassword`、`limit`、`passkeys[].id / name / addedAt / lastUsedAt`、`publicKey.challenge / rp / user / excludeCredentials`）与响应逐字段对读；「我的登录记录」消费 `detail.method` / `detail.path` / `detail.reason`（api-P-04-audit.md v1.7 §4.4.4）。

## 9. 文档版本与变更记录

**版本号规则**：`vMAJOR.MINOR`；步骤集合或路由不兼容变更升 MAJOR。
**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v1.3 | 2026-12-26 | copy_changed | 【Gate 2 W-5 登记（就地，版本号不变；报告 05-reports/gate2-incremental-r27-passkey.md；主会话确认归属本轮）】§5.0 FX-15a 补现状注记：窄屏 <600px 设置页 Tab 由 R26 的 `scrollable` + 滚动按钮改为等宽 + 标签可换行（`src/settings/SettingsPage.jsx`），修 375 英文/法文三栏溢出与裁切；走查实测 375 英文行高 48→59px、中文与 ≥768 宽 48px、无裁切无横向滚动。Tab 文案、三网址、保存归属与既有卡片规格零变更；W-7 同步：FX-219 的 G-10 标注改为已按默认落地（主会话代裁 2026-12-26；负责人可推翻） |
| v1.3 | 2026-12-25 | copy_changed | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】W-4①：词条 `account.passkey.lastMethod` 的中文由「口令验证器」改为现有界面的叫法「验证器应用」（与 `account.totp.enrollAuthenticator` 等既有词条一致；en / fr 不变）。I-4：FX-218 的括注更正为「不显示公钥」——PASSKEY-LIST 原样返回凭据标识 `id` 供改名与删除时带回，只是不展示（api-S-01-auth.md v1.5 PASSKEY-LIST）。Action、步骤集合与其余词条零变更 |
| v1.3 | 2026-12-25 | structural / action_added / field_added / copy_changed | 【R27】通行密钥登录（设计稿、未实现；负责人裁定 D271，D3 决策 D305、D306、D313、D316；设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1——frontend-design 方法，设计决策 D322~D327）：新增 §4.3a 强制绑定的两条路（FX-153~159——两条都可用才显示等宽的两个描边按钮，只有一条时页面与现网逐像素一致；隐私确认重新出现的机制不变）、§5.1a「通行密钥」卡（FX-211~229——卡恒显示：未启用一句说明 / 浏览器不支持另一句；堆叠列表、计数与上限、添加对话框（密码按需 + 名称预填）→ 等待面 → 结果、改名的对话框、删除的确认 + 必输密码、管理员最后一种方式的前端保底、卡底的换域名说明）、§5.3a 我的登录记录里的通行密钥事件（FX-179a，自见类型 8→12）；§2.1 增 A10、§2.2 增 B08~B11；§3 增三行字典 Key；§4.4 矩阵增四行；§5.6 新增三语词条 43 键；§8.1 增一致性补注。顺手删去 §5.1 重复的标题行（v1.2 遗留，内容不变）。两步验证卡、绑定面板、邮箱卡、登录记录的既有规格零变更 |
| v1.2 | 2026-12-21 | copy_changed | 【R25 Gate 2 第 2 轮复查 W-9 回写，负责人确认归属，就地修订】§5.0 FX-15g 补记：窄屏（<sm）下管理员账号的「管理」按钮由工具条移到标题行、工具条允许换行并限制最大宽度（`src/settings/SettingsPage.jsx` 随 R25 交付）；语言选择器与其余控件不压缩、普通用户布局不变，消除 375 顶部 7px 横向溢出（2026-12-20「保留现状不改代码」的裁定修订为：仅上述布局调整、不压缩控件）。接口契约与步骤集合零变更 |
| v1.2 | 2026-12-20 | copy_changed | 【Gate2 走查 W-6 回写，负责人裁定，就地修订】§5.0 新增 FX-15g 窄屏顶栏形态：375 等窄屏下设置页 AppBar 折成两行（语言选择器掉到第二行），与后台顶栏的单行（admin-page §4.0 FX-18f）形态不同系有意保留——设置页 AppBar 左端返回箭头 + 标题 + 右侧语言/帮助/退出，窄屏一行放不下即自然换行，不为其压缩控件。接口契约与步骤集合零变更 |
| v1.2 | 2026-12-19 | structural / route_changed / copy_changed | 【R24】设置页分栏重构（待代码阶段实现；设计方案 R24-分区与邮件设计说明.md §1，决策 D152/D153/D155）：新增 §5.0 三栏骨架——三网址（`/settings` 默认赛制模板栏、`/settings/timer` 计时器设置、`/settings/account` 账号与安全=本区块）、AppBar 下 Tab（`settings.tab.*` 三语）、**保存按钮只属赛制模板栏**（本区块两即时卡与邮箱卡动作各自即时，无保存按钮——FX-15b）、未保存改动跨栏保留内存 + 离开设置页应用内确认 + beforeunload 兜底（FX-15c）、`?ownerId=`/`?name=` 深链落在赛制模板栏（FX-15d）、键盘与焦点（FX-15e）；`/verify-email` 单因子化后规格移册至 password-recovery PageSpec §5.4（D152——无登录态访客流程归 guest 分册，判定理由与 R23 D108 同型），本册 §5.5 保留路由事实与指路、FX-20a 登录优先流程废止（词条 `account.email.verify.loginFirst` 停用）；设置页路由 FX-185 扩为三条。新增三语词条 `settings.tab.*` 3 键 + `settings.unsaved*` **4 键**（unsavedTitle/unsavedBody/unsavedLeave/unsavedStay——Gate 1 W-2 按实测更正，原记 3 键；命名空间沿设置页既有 `settings.*` 组） |
| v1.1 | 2026-12-19 | structural / action_added / field_added / copy_changed / route_changed | 【R23】增量设计：设置页「账号与安全」增第三张卡「邮箱」（S-01-06：未绑定/验证中/已验证三态；绑定与更换共用一表单；首投不带口令、收到 `PASSWORD_REQUIRED` 再展开口令框——D111；409 冲突保留输入；per-账号限流提示）；新用户绑定引导卡（未绑定且本机未关闭时显示，关闭写 localStorage `email.promptDismissed`——D97）；新增 `/verify-email` 邮箱验证落地页（会话+令牌双因子自动执行；未登录带 `next` 去登录后自动继续——D109 并入本册；【R24 v1.2 已移册，见 §5.5】）；「我的登录记录」事件列扩为八类（3 条新词条）；「邮箱」卡显隐由 STATUS 就地修订的 `mailReady` 驱动（D110——未配置 SMTP 整卡不渲染，沿 S-01 PRD §5.12）；新增 24 条三语词条 + 3 条登录记录新事件词条 |
| v1.0 | 2026-11-24 | initial | R20 新增：登录后引导页 `/gate`（隐私说明确认、管理员强制绑定）与设置页「账号与安全」区块（两步验证卡、我的登录记录卡）；共用的绑定面板；三语词条 |

### 输出自检记录（d4 输出校验：机械自检表 + FX 逐条核查）

| # | 项 | 结果 |
|---|----|------|
| M1 | 九章节结构完整（🔒 1/2/3/7/8/9 章全存在；4、5 章实设；6 章裁剪标注） | ✅ v1.1 在第 5 章内新增 5.4、5.5 两节，原词条节改编号 5.6（§3 引用同步）；v1.2 新增 5.0 节（编号沿用既有顺序，位于 5.1 之前） |
| M2 | 每个 Action 有接口编码对应且 API 编码在对应 API 文档中存在 | ✅ §2 逐条对读 api-S-01-auth.md v1.2 §4.4（【R23】C02 对 EMAIL-REQUEST-VERIFICATION、C04 对 EMAIL-VERIFY、C01 对 STATUS 的 `mailReady` 就地修订）与 api-P-04-audit.md §4.4；A01、B07、C03、C05 明确标注「无接口」 |
| M3 | 字典 Key 均在 enum-pool.md 有定义 | ✅ EP-IDENT-06/07、EP-AUDIT-01/02/03、EP-I18N-01；【R23】EP-IDENT-11 与 `email.promptDismissed`（enum-pool.md v1.4）；`mailReady` 为响应字段非枚举 |
| M4 | 占位符残留 | ✅ 无（`{{count}}`、`{{address}}`、`{{time}}` 等是 i18n 插值占位） |
| M5 | 路由与守卫 | ✅ §7（含【R23】FX-186a/186b：`/verify-email` 组件内登录态判定、401 不自动跳转） |
| M6 | 全局组件复用一致性（反馈、主题、i18n、401） | ✅ §8 |
| M7 | 变更记录含本次行 | ✅ §9 v1.1 行 |
| FX 核查 | FX-143（`needsPassword`）、FX-147、FX-148（`SETUP_EXPIRED`）、FX-151（其他设备下线）、FX-123（`/gate` 自身回落）逐条对照 S-01 API v1.1 §4.4；【R23】FX-19a~19c（引导卡显隐与 localStorage）、5.4 状态机与 §5.4 409/429/密码证明分支、FX-20a~20f 逐条对照 S-01 API v1.2 EMAIL-REQUEST-VERIFICATION/EMAIL-VERIFY（错误码 `EMAIL_FORMAT`/`PASSWORD_REQUIRED`/`EMAIL_TAKEN`/`LINK_INVALID`/429/503）与 S-01 PRD v1.2 §5.10/§5.12、P-04 API v1.2 §4.1.6（自见 8 类） | ✅ |
| 【R27】v1.3 核查 | M1~M7 复核；FX-153~159、FX-211~229、FX-179a 逐条对照 S-01 PRD v1.6 §5.15、§13 G-10 与 api-S-01-auth.md v1.5 §3.5、§4.4（PASSKEY-SETUP / CONFIRM / LIST / RENAME / REMOVE、TOTP-STATUS 的 `passkeyReady` / `passkeyCount`）、api-P-04-audit.md v1.7 §4.1.6、§4.4.4；设计方案 R27 §1 | ✅ M1：第 4 章新增 4.3a、第 5 章新增 5.1a 与 5.3a，章节编号未变。M2：A10 与 B08~B11 对五个通行密钥接口（api-S-01-auth.md v1.5 §4.4）。M3：EP-IDENT-13 / 14、EP-AUDIT-04（enum-pool.md v1.9）、EP-AUDIT-01 自见子集（api-P-04-audit.md v1.7）；`passkeyReady` / `passkeyCount` 是响应字段。M4：无占位符残留（`{{limit}}`、`{{count}}`、`{{n}}`、`{{date}}`、`{{name}}` 是 i18n 插值）。M7：§9 v1.3 行在案。D285「管理员两种方式的互斥操作」已按默认落地（主会话代裁 2026-12-26；负责人可推翻）。设计稿、未实现——代码阶段须重读 src/GatePage.jsx、src/components/account/AccountSecuritySection.jsx 与三个语言文件的 `account` 段 |
