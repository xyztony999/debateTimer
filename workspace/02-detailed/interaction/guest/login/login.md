# PageSpec — 登录页（访客视角）

| 属性 | 值 |
|------|-----|
| 文档性质 | v1.0 部分为逆向归档：如实反映现有实现。v1.1 增量以【R20】标注、v1.2 增量以【R23】标注、v1.3 增量以【R24】标注——均已随发版上线，属现网事实；v1.4 增量以【R27】标注（通行密钥登录——已发布（2026-12-26，PR #98）） |
| 版本 | v1.4 |
| 状态 | 稳定（v1.0）+ 已发布（v1.1【R20】，2026-11-24，PR #91；v1.2【R23】，2026-12-19，PR #94，邮件通道待启用；v1.3【R24】，2026-12-20，PR #95）+ v1.4【R27】已发布（2026-12-26，PR #98）（2026-12-25） |
| 最后更新 | 2026-12-26 |
| 用户类型 | 访客（主角色，FL §2.4.1.1「账号注册」+ 登录入口；【R23】FL v1.4 §2.4.1.1「密码找回」入口；【R24】注册可选邮箱）；注册用户/管理员为次角色（同一页面登录，FL §2.2.1.1） |
| 覆盖页面 | `/login` 登录页（src/LoginPage.jsx，登录/注册双模式单表单）+ AuthShell 氛围壳（src/components/AuthShell.jsx）；【R20】页面内的隐私说明弹窗与二次验证步骤；【R23】页面内新增「忘记密码？」链接（指向 `/forgot-password`）——忘记密码页与重置完成页是两个独立路由，规格在新建的 password-recovery PageSpec（判定理由见其 §1.2），本册只登记入口与跳转；【R24】注册模式增可选邮箱字段（§5.8）；【R27】登录模式表单下方的通行密钥入口（§5.10）与两步验证步骤里的通行密钥入口（§5.11）——引导页的两条路规格在 S-01-account PageSpec §4.3a，本册只登记入口关系（§5.12） |
| 上游依据 | FL v1.8 §2.4.1.1 / §2.2.1.1；AA v1.6 §2.2.1.1~§2.2.1.5 / §2.2.1.7；API 文档 api-S-01-auth.md v1.3（STATUS/REGISTER 可选 email/LOGIN/LOGOUT/ME/TOTP-VERIFY/TOTP-RECOVER/PRIVACY-NOTICE/EMAIL-VERIFY 单因子）；【R23】S-01 PRD v1.2 §5.11/§5.12；【R24】S-01 PRD v1.3 §5.14（注册可选邮箱规则）、§5.12（邮件未启用时注册页不变）；隐私说明正文草稿见 R20 §7（R24 §7 增补注册收集场景）；【R27】FL v1.11 访客「通行密钥登录」；AA v1.9 §2.2.1.8（D270 入口渐进增强）；S-01 PRD v1.6 §5.15（免密登录、两步验证页代替口令）、§5.16；api-S-01-auth.md v1.5（STATUS `passkeyReady`、LOGIN 的 `passkeyCount`、PASSKEY-LOGIN-OPTIONS / PASSKEY-LOGIN / PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY）；设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1（D317~D321、D329） |
| 实现锚点 | src/LoginPage.jsx、src/components/AuthShell.jsx、src/context/AuthContext.jsx、src/services/authService.js、src/utils/authCopy.js、src/App.jsx；【R27】规划落点：src/components/account/PasskeyEntry.jsx（登录页入口，按需加载）、src/components/account/TotpStep.jsx（两步验证页入口）、src/utils/webauthn.js（base64url 与字节互转、能力探测、序列化——纯函数带单测）、src/utils/authFlow.js（失败分类）、src/services/authService.js（两个免密接口与两个票据接口）、src/locales 三份词典 |
| 交互确认方式 | d4 分册 Step 4 七项确认在本流水线运行中无交互用户，v1.0 以「逐项对代码核对」替代；v1.1 的【R20】增量依据用户已裁定的决策（R20 D44、D46、D50）与 S-01 PRD v1.1 §5.5、§5.6；v1.2 的【R23】增量依据用户裁定 D83 与决策 D94/D108（密码恢复独立成册）；v1.3 的【R24】增量依据用户裁定 D118（注册邮箱选填——修订 R23 D86「注册页不动」）与设计决策 D129/D142/D143（S-01 API v1.3 REGISTER 增量）；v1.4 的【R27】增量依据负责人裁定 D270（登录页入口渐进增强）与 D3 决策 D304~D309、D312、D315（S-01 API v1.5），呈现方式由设计方案 R27 §1 的自查定下（设计决策 D317~D321、D329），确认记录见 §8.0 |

> 组件命名说明：本栈（react-vite-web）无 Scm* 组件映射（📎 vue3-engine 参考实现）；页面为 MUI 函数组件 + hooks（profiles/react-vite-web/skills/frontend-specs/SKILL.md）。
>
> 基线说明：注册页文案以 2026-11-24 已提交的热修复为准（提交 `7c94678`，`registerCopyKeys(hasUsers)` 在普通注册与首个管理员两套文案间选择）。v1.0 §3 所记 `registerTitle` 的取值是修复前的旧值，以 v1.1 为准。进入代码阶段前须重新读取 src/LoginPage.jsx、src/utils/authCopy.* 与三个语言文件的 `auth` 段。

## 1. 模块元信息（FX-001~005）

| # | 项 | 值 |
|---|----|----|
| FX-001 | 模块编码/名称 | S-01 账号与准入（FL 菜单「注册」= S-01-01、「登录」= S-01-02；【R20】隐私说明入口与注册同意归 S-01-05，二次验证步骤归 S-01-04）；页面归档 `guest/login` |
| FX-002 | 所属 App / 技术栈 | debate-timer SPA（React 19 + Vite + MUI），路由 `/login`，懒加载（src/App.jsx:10,26）；**公共路由**（不包 ProtectedRoute） |
| FX-003 | 业务类型 | master_data（聚合根=账号，api-S-01-auth.md「功能类型」）；注册准入为托管设置（D-02 app_settings，页面只读消费生效值） |
| FX-004 | 页面类型 | config（单卡居中表单页；AuthShell 全屏氛围底 + 居中 Card maxWidth 420，LoginPage.jsx:52）；【R20】页面内增加两个按需呈现的局部：隐私说明弹窗、二次验证步骤 |
| FX-005 | 布局骨架 | AuthShell：全屏渐变底 + 双装饰圆环（aria-hidden，AuthShell.jsx:45-77）+ 卡片（圆角 20px，AuthShell.jsx:79-97）；卡头为品牌行（BrandMark+`timer.title`）+ LanguageSwitcher + 暗色切换（AuthShell.jsx:106-131）；正文为垂直 Stack 表单（spacing 2.5，LoginPage.jsx:53） |

## 2. Action 定义（FX-006~016）

| Action | 触发控件 | 接口（API 文档编码） | 服务函数 | 前端锚点 |
|--------|---------|---------------------|---------|---------|
| fetchStatus | 页面挂载（AuthProvider 全局，非本页显式调用） | GET /api/auth/status（S-01 STATUS，匿名） | authService.status → useAuth().status（AuthContext.jsx:35-44；authService.js:21-23） | LoginPage 消费 |
| login | 主提交按钮（mode='login'） | POST /api/auth/login（S-01 LOGIN，限流 20 次/15min/IP） | useAuth().login → authService.login（AuthContext.jsx；authService.js） | LoginPage |
| register | 主提交按钮（mode='register'） | POST /api/auth/register（S-01 REGISTER，限流 10 次/60min/IP） | useAuth().register → authService.register | LoginPage；【R20】请求体增加 `agree`、`privacyVersion` |
| switchMode | 底部文字按钮「已有账号？去登录 / 需要账号？去注册」 | 无接口——纯前端 setState（清错误后 toggle） | — | LoginPage |
| logout | 无（本页无登出控件；登出在计时页/设置页/管理页 AppBar） | POST /api/auth/logout（S-01 LOGOUT） | useAuth().logout | — |
| 【R20】openPrivacyNotice | 「隐私说明」入口（位于表单之前）；注册模式勾选框标签内的链接 | GET /api/privacy/notices/current?lng=<界面语言>（PRIVACY-NOTICE，匿名，按 IP 限流） | privacyService.getNotice（新增） | 隐私说明弹窗（按需加载的组件） |
| 【R20】verifyTotp | 二次验证步骤的主按钮（输入 6 位动态口令） | POST /api/auth/totp/verify（S-01 TOTP-VERIFY） | authService.verifyTotp（新增） | 二次验证步骤（按需加载的组件） |
| 【R20】recoverWithCode | 二次验证步骤切换到恢复码后的主按钮 | POST /api/auth/totp/recover（S-01 TOTP-RECOVER） | authService.recoverWithCode（新增） | 同上 |
| 【R23】gotoForgotPassword | 密码输入框下方的「忘记密码？」链接 | 无接口——路由跳转 `/forgot-password`（忘记密码页规格在 password-recovery PageSpec §5.1；判定为独立 PageSpec 的理由见其 §1.2，决策 D108） | —（`navigate('/forgot-password')`，保留 `?next=` 不传递——找回流程结束统一回登录页） | 密码框下方 |
| 【R27】requestLoginOptions | 「使用通行密钥登录」点击之后；或支持自动填充的浏览器进入登录模式时 | POST /api/auth/passkey/request-login（S-01 PASSKEY-LOGIN-OPTIONS，匿名、门控放行 (b) 组；四个匿名通行密钥接口共用按 IP 60 次/15min） | authService.passkeyRequestLogin（新增，带 `skipAuthRedirect`） | PasskeyEntry（按需加载的新组件） |
| 【R27】passkeyLogin | 浏览器返回断言之后自动发出 | POST /api/auth/passkey/login（S-01 PASSKEY-LOGIN） | authService.passkeyLogin（新增） | PasskeyEntry → `useAuth().adoptSession` |
| 【R27】requestVerifyOptions | 两步验证步骤的「使用通行密钥」 | POST /api/auth/passkey/request-verify（S-01 PASSKEY-VERIFY-OPTIONS，凭预登录票据） | authService.passkeyRequestVerify（新增） | TotpStep |
| 【R27】passkeyVerify | 浏览器返回断言之后自动发出 | POST /api/auth/passkey/verify（S-01 PASSKEY-VERIFY，凭预登录票据） | authService.passkeyVerify（新增） | TotpStep → `useAuth().adoptSession` |

成功后置行为：login/register 成功 → `setUser(result.data)` + `refreshStatus()`（AuthContext）→ 若 `user.pending` 为空，LoginPage 因 `user` 置真重渲染为 `<Navigate to={safeNextPath(searchParams.get('next'))} replace>`；【R20】若 `user.pending` 非空，改为跳转 `/gate?next=<同一 next 参数>`，由引导页接手（S-01-account PageSpec §4）。状态请求带 `skipAuthRedirect` 标记，401 不触发 axios 拦截器跳转（authService.js；apiClient.js），登录页不会循环重定向。

【R20】LOGIN 的两种成功响应由 `AuthContext.login` 分支：`data.status === 'ok'` 走上文的会话用户流程；`data.status === 'totp_required'` 不写入 `user`，把 `data.ticket` 交给页面，页面切换到二次验证步骤。`ticket` 只保存在步骤组件的本地状态里，不写 localStorage、不进 URL。

【R20】`authService` 的 `unwrap` 需把失败响应里的 `code` 与 `data` 一并透出（现只返回 `message`），供页面按 `code` 分支、按 `data.attemptsRemaining` 显示剩余次数。

【R27】通行密钥建立会话的两条路与密码登录汇合在同一个 `adoptSession`：PASSKEY-LOGIN 与 PASSKEY-VERIFY 的成功响应都是会话用户结构（api-S-01-auth.md v1.5「跨接口复用规则」），之后的去向完全同上——`pending` 非空去 `/gate`，否则按 `next` 跳转。两个免密接口与两个票据接口的调用都带 `skipAuthRedirect`：它们的 401 是「验证没有通过」，不是会话失效。

## 3. 字典Key清单（FX-017~020）

| Key | 来源 | 消费位置 |
|-----|------|---------|
| EP-IDENT-02 `registrationOpen` / 派生 `hasUsers` | enum-pool.md §3.1；api-S-01-auth.md STATUS（`registrationState()` 快照，首用户短路恒开） | 页面形态机三分支（§4.2）+ 注册模式自动进入 |
| userRole（隐式） | enum-pool.md EP-IDENT-01 | 本页不展示角色；首注册必为 admin 的业务语义只在没有用户时由 `auth.firstUserSubtitle` 表达 |
| EP-I18N-01 `lng`（en/fr-CA/zh-Hans） | enum-pool.md §3.6 | AuthShell 卡头 LanguageSwitcher；【R20】作为 PRIVACY-NOTICE 的 `lng` 参数 |
| 【R20】EP-IDENT-08 `loginStatus`（ok / totp_required） | enum-pool.md EP-IDENT-08 | LOGIN 响应分支（§2） |
| 【R20】EP-IDENT-07 `authGate` | enum-pool.md EP-IDENT-07 | `user.pending` 非空即跳转引导页 |
| i18n 词条组（既有） | src/locales/{zh-Hans,en,fr-CA}.json | `auth.loginTitle`/`registerTitle`/`firstUserTitle`/`loginSubtitle`/`registerSubtitle`/`firstUserSubtitle`/`username`/`password`/`usernameHint`/`passwordHint`/`login`/`register`/`failed`/`haveAccount`/`needAccount`/`registrationClosed`；`timer.title`、`timer.darkDark/darkLight` |
| 【R20】i18n 词条组（新增） | 同上三个语言文件 | `auth.privacy*`、`auth.totp.*`、`privacy.*`，取值见 §5.5、§5.6 |
| 【R23】i18n 词条组（新增） | 同上三个语言文件 | `auth.forgotPassword`，取值见 §5.7 末表；【R23】STATUS 响应的 `mailReady`（api-S-01-auth.md v1.2 §4.4，就地修订）本页不直接消费——忘记密码页消费它（password-recovery PageSpec §5.1） |
| 【R27】STATUS 的 `passkeyReady` | api-S-01-auth.md v1.5 §4.4 STATUS（新增布尔字段，D36） | 登录页通行密钥入口的显隐条件之一（§5.10 FX-088）；两步验证步骤入口同样看它（§5.11 FX-100）。只表达功能是否可用，不含账号信息；字段缺失按 false 处理 |
| 【R27】LOGIN 响应二的 `passkeyCount` | api-S-01-auth.md v1.5 §4.4 LOGIN（新增数字字段，D36） | 两步验证步骤是否显示「使用通行密钥」（`> 0` 才显示，§5.11 FX-100）；只有持正确口令、拿到票据的人才会看到这个数字 |
| 【R27】EP-IDENT-13 `loginMethod` / EP-IDENT-14 `passkeyLoginPath` | enum-pool.md v1.9 §3.1 | 本页不展示取值（服务端写审计事件时用）；「我的登录记录」的呈现见 S-01-account PageSpec §5.3a |
| 【R27】i18n 词条组（新增） | 同上三个语言文件 | `auth.passkey.*`，取值见 §5.13；复用 `common.cancel`、`auth.totp.tooMany`、`auth.totp.expired` |

下拉数据源（d4 §3.6 对照）：本页无下拉/字典接口消费。

## 4. 列表页（FX-021~051）

**不适用**——无列表区块（单表单页）。d4 §3.1 推断规则不适用，整章裁剪。

## 5. 表单页（FX-052~112）

### 5.1 登录/注册双模式表单（LoginPage.jsx）

| # | 项 | 值 |
|---|----|---|
| FX-052 | 表单类型 | 单页表单（Stack component="form"）；登录与注册**共用同一组字段**，以本地 state `mode`（'login'\|'register'，默认 'login'）切换标题/按钮文案与 autoComplete——**非两个路由、非 Dialog** |
| FX-053 | 字段清单 | ① username：TextField required，autoComplete="username"，helperText=`auth.usernameHint` ② password：TextField required type="password"，autoComplete 按 mode 切换 `new-password`/`current-password`，helperText=`auth.passwordHint` ③ 主按钮：Button variant="contained" size="large"，文案 `auth.register`（注册模式）/`auth.login`（登录模式） ④ 【R20】注册模式追加：同意勾选框（FormControlLabel + Checkbox，§5.5） ⑤ 【R24】注册模式追加：可选邮箱字段（§5.8——`mailReady` 驱动显隐，位于口令框与同意勾选框之间） |
| FX-054 | 客户端校验 | 仅 required；提交时 username trim。格式规则（用户名 `^[a-z0-9_]{3,32}$`、密码 8–200）**依赖服务端**（api-S-01-auth.md §3.4 错误码表 400 行），helperText 仅作提示不作校验。服务端错误消息为英文机器串直显（现状） |
| FX-055 | 提交行为 | submit：清错误 → submitting=true → 按 mode 调 login 或 register → submitting=false；失败 `setError(result.message || t('auth.failed'))`；成功由 §2 后置行为接管跳转 |
| FX-056 | 错误展示 | 表单顶部 `Alert severity="error"`；无 message 时回落 `auth.failed`。【R20】二次验证步骤的错误在步骤内部展示（§5.6） |
| FX-057 | 模式自动进入 | useEffect：`status.registrationOpen && !status.hasUsers` → `setMode('register')`——全新部署访客落到「创建管理员账号」形态（`registerCopyKeys(false)`） |
| FX-058 | 模式切换可见性 | 仅 `status.registrationOpen && status.hasUsers` 时渲染切换文字按钮；注册关闭 + 已有用户时改渲染关闭提示（FX-061）。【R20】切回登录模式时清空同意状态并关闭隐私说明弹窗 |
| FX-059 | 提交中状态 | submitting 禁用主按钮 |
| FX-060 | 标题/副标题 | 按 mode 切换：登录模式 `loginTitle`/`loginSubtitle`；注册模式取 `registerCopyKeys(status.hasUsers)` 返回的键（有用户时为普通注册文案） |
| 【R20】FX-059a | 主按钮的禁用条件 | `submitting`，或（注册模式且未勾选同意，或隐私说明尚未加载成功） |

### 5.2 注册关闭提示（LoginPage.jsx）

| # | 项 | 值 |
|---|----|----|
| FX-061 | 触发条件 | `status.hasUsers && !status.registrationOpen` |
| FX-062 | 形态 | `Typography variant="caption"` 灰字居中，文案 `auth.registrationClosed`——**非 Alert、不可点击、无跳转** |
| FX-063 | 生效语义 | 页面消费的是 `/api/auth/status` 的**生效值**（首用户短路 > 管理台存储值 > env 回落）；管理台翻转开关后，访客下次加载页面读到新值 |
| FX-064 | 注册关闭时提交 | 表单仍可提交（服务端 403 `Registration is closed` 兜底直显） |

### 5.3 首绘瞬时态注记（逆向如实登记）

status 的 Context 缺省值为 `{hasUsers:true, registrationOpen:false}`，`/api/auth/status` 返回前页面按该缺省渲染——已部署系统的访客会短暂看到「注册关闭」提示后切换为实际形态。加载期 `loading=true` 不阻塞本页渲染。已登记为现状行为，非缺陷修复项。

### 5.4 不适用项

无分步表单（d4 §3.5；【R20】二次验证步骤是同一表单内的视图切换，不是多路由分步表单）、无附件、无 modalSelect。【R20】注册模式多一个条件渲染的勾选框。

### 5.5 【R20】表单之前的隐私说明入口与注册同意

**位置**：卡片的正文顺序为「标题与副标题 → 隐私提示行 → 错误提示 → 用户名 → 密码 → 主按钮 → 模式切换」。隐私提示行在用户名输入框**之前**，登录与注册两种模式都显示。这是「未登录的失败尝试以事前告知覆盖」的界面落点（R20 D50、§5）。

| # | 项 | 值 |
|---|----|----|
| FX-065 | 隐私提示行 | `Typography variant="caption"` + 行内链接按钮。文案 `auth.privacyNoticeLine`，其后是入口 `auth.privacyNoticeLink`。入口是 `type="button"`，不会触发表单提交 |
| FX-066 | 隐私说明弹窗 | MUI Dialog（maxWidth sm，内容区最大高度 70vh 可滚动）。标题取接口返回的 `title`，其下依次渲染：版本与生效日期、运营者、`intro`、`sections[].heading` + `sections[].items[]`。全部按纯文本段落渲染，**不使用 HTML 注入**。右下角一个关闭按钮 |
| FX-067 | 弹窗内容加载 | 登录模式：点击入口时才请求。请求中弹窗内显示 `auth.privacyLoading`；失败显示 `auth.privacyLoadFailed` 与「重试」按钮（frontend-rules R3：加载与错误两态都要可见）。已加载过则直接展示，不重复请求 |
| FX-068 | 语言 | 请求参数 `lng` 取当前界面语言（`i18n.language`，取值不在三种支持语言内时传 `en`）。弹窗内可用卡头的语言切换器切换；切换后重新请求对应语言 |
| FX-069 | 注册模式的同意勾选框 | FormControlLabel，控件为 Checkbox，标签文本 `auth.privacyConsent`，标签内「隐私说明」四字是指向同一弹窗的链接。勾选状态默认为未选；切换到登录模式或切换到另一注册文案形态时重置为未选 |
| FX-070 | 勾选框的可用条件 | 进入注册模式时即预取说明全文；**预取成功之前勾选框禁用**，旁边显示 `auth.privacyLoading`；预取失败显示 `auth.privacyLoadFailed` 与「重试」，勾选框保持禁用。说明展示不出来就不接受同意 |
| FX-071 | 注册请求体 | `{ username, password, agree: <勾选状态>, privacyVersion: <已加载说明的 version> }`。未勾选时主按钮禁用，不会发出请求 |
| FX-072 | 服务端同意校验的失败分支 | 400：直显服务端消息并保持勾选状态。409 且 `code === 'PRIVACY_NOTICE_UPDATED'`：清空已缓存的说明并重新预取，取消勾选，提示 `auth.privacyUpdated` |

### 5.6 【R20】二次验证步骤

**触发**：LOGIN 返回 `data.status === 'totp_required'`。页面在同一张卡片内把「标题、用户名、密码、主按钮」整体替换为二次验证步骤；「返回登录」可回到口令步骤（用户名保留、密码清空）。步骤组件（含恢复码分支）放在**按需加载的独立代码块**里，只有走到这一步才下载（R20 §9.6 的体积约束）。

| # | 项 | 值 |
|---|----|----|
| FX-073 | 标题与副标题 | `auth.totp.title` / `auth.totp.subtitle` |
| FX-074 | 动态口令输入 | TextField：label `auth.totp.codeLabel`；`inputMode="numeric"`、`autocomplete="one-time-code"`、`autofocus`、maxLength 6；提交前去掉首尾空格。非 6 位数字时提交按钮禁用 |
| FX-075 | 主按钮 | `auth.totp.submit`；提交中禁用 |
| FX-076 | 恢复码分支 | 步骤内文字按钮 `auth.totp.useRecovery` 切换输入框：label `auth.totp.recoveryLabel`，`autocomplete="off"`，`spellcheck=false`；允许带或不带连字符。切换时清空另一分支的输入与错误 |
| FX-077 | 口令错误（401） | 表单内 Alert：动态口令 `auth.totp.invalid`，恢复码 `auth.totp.invalidRecovery`；`{{count}}` 取响应 `data.attemptsRemaining` |
| FX-078 | 次数用尽（429） | Alert：`auth.totp.tooMany`，`{{minutes}}` 取响应头 `Retry-After` 换算（不足 1 分钟按 1 计）。主按钮禁用，只保留「返回登录」；回到口令步骤重新登录后仍会被服务端拦下，直到窗口结束 |
| FX-079 | 凭据失效（400，`code === 'TICKET_INVALID'`） | 自动回到口令步骤，表单顶部提示 `auth.totp.expired` |
| FX-080 | 服务未就绪（503） | Alert 直显服务端消息；主按钮禁用，保留「返回登录」 |
| FX-081 | 成功 | 响应为会话用户结构，交给 `AuthContext` 写入 `user`，走 §2 的后置跳转。若恢复码分支的响应里 `recoveryCodesRemaining === 0`，登录后由设置页的「两步验证」卡提示重新绑定（S-01-account PageSpec §5.1） |
| FX-082 | 返回登录 | 文字按钮 `auth.totp.back`：丢弃 `ticket`，回到口令步骤 |
| FX-083 | 凭据的存放 | `ticket` 只在步骤组件的本地 state；不写 localStorage、不进 URL、不输出到控制台 |

### 5.7 【R20】新增界面词条（三语）

隐私相关：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.privacyNoticeLine` | 为防止账号被盗用，我们会记录每次登录尝试的时间和来源 IP。 | To protect accounts, we record the time and source IP of every sign-in attempt. | Pour protéger les comptes, nous consignons l’heure et l’adresse IP source de chaque tentative de connexion. |
| `auth.privacyNoticeLink` | 查看隐私说明 | Privacy notice | Avis de confidentialité |
| `auth.privacyConsent` | 我已阅读并同意隐私说明 | I have read and agree to the Privacy Notice | J’ai lu et j’accepte l’avis de confidentialité |
| `auth.privacyLoading` | 正在加载隐私说明… | Loading the privacy notice… | Chargement de l’avis de confidentialité… |
| `auth.privacyLoadFailed` | 隐私说明加载失败。请重试，加载成功后才能勾选同意。 | Could not load the privacy notice. Try again; you can consent once it has loaded. | Impossible de charger l’avis de confidentialité. Réessayez ; vous pourrez consentir une fois qu’il sera chargé. |
| `auth.privacyUpdated` | 隐私说明已更新。请阅读最新版本后重新确认。 | The privacy notice has been updated. Please read the latest version and confirm again. | L’avis de confidentialité a été mis à jour. Lisez la dernière version et confirmez de nouveau. |
| `auth.privacyRetry` | 重试 | Try again | Réessayer |
| `auth.privacyVersion` | 版本 {{version}} · 生效日期 {{date}} | Version {{version}} · Effective {{date}} | Version {{version}} · En vigueur le {{date}} |
| `auth.privacyOperator` | 运营者：{{name}} | Operator: {{name}} | Responsable : {{name}} |
| `auth.privacyClose` | 关闭 | Close | Fermer |

二次验证相关：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.totp.title` | 两步验证 | Two-step verification | Vérification en deux étapes |
| `auth.totp.subtitle` | 输入验证器应用中显示的 6 位动态口令。 | Enter the 6-digit code shown in your authenticator app. | Saisissez le code à 6 chiffres affiché dans votre application d’authentification. |
| `auth.totp.codeLabel` | 动态口令 | Code | Code |
| `auth.totp.submit` | 验证并登录 | Verify and sign in | Vérifier et se connecter |
| `auth.totp.useRecovery` | 无法使用验证器？改用恢复码 | Can’t use your authenticator? Use a recovery code | Impossible d’utiliser votre application ? Utilisez un code de récupération |
| `auth.totp.recoveryLabel` | 恢复码 | Recovery code | Code de récupération |
| `auth.totp.back` | 返回登录 | Back to sign-in | Retour à la connexion |
| `auth.totp.invalid` | 动态口令不正确，还可尝试 {{count}} 次。 | Incorrect code. {{count}} attempts left. | Code incorrect. {{count}} tentatives restantes. |
| `auth.totp.invalidRecovery` | 恢复码不正确或已使用，还可尝试 {{count}} 次。 | Incorrect or already-used recovery code. {{count}} attempts left. | Code de récupération incorrect ou déjà utilisé. {{count}} tentatives restantes. |
| `auth.totp.tooMany` | 尝试次数过多，请在 {{minutes}} 分钟后重新登录。 | Too many attempts. Sign in again in {{minutes}} minutes. | Trop de tentatives. Reconnectez-vous dans {{minutes}} minutes. |

【R23】新增 1 键：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.forgotPassword` | 忘记密码？ | Forgot password? | Mot de passe oublié ? |

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji，不直出系统术语。

### 5.8 【R24】注册模式的可选邮箱字段（用户裁定 D118——修订 R23 D86「注册页不动」；S-01 API v1.3 REGISTER）

| # | 项 | 值 |
|---|----|----|
| FX-52a | 显隐 | **仅注册模式**且 `status.mailReady === true` 时渲染（STATUS 响应字段，AuthContext 已拉取；`mailReady` 缺失或为 false 时字段不渲染——邮件未启用时注册页与现在完全一样，D118）；登录模式不渲染。位置：口令框之后、同意勾选框之前 |
| FX-52b | 字段本身 | TextField：label `auth.emailOptional`（「邮箱（可选）」）；`type="email"`、`autocomplete="email"`；留空即不填——不填也能注册（请求体不带 `email`，请求与响应和 v1.2 逐字节一致）；helperText `auth.emailHint`（「填写后会收到一封验证邮件，验证之前账号照常使用。」——把后果说在前头） |
| FX-52c | 客户端校验 | 留空跳过；非空时仅做「含 @」最小预检（与既有字段同口径——格式细则依赖服务端 `EMAIL_FORMAT`）；提交时 trim |
| FX-52d | 提交携带 | 注册请求体增 `email`（仅当非空）；REGISTER 处理次序与响应结构不变（S-01 API v1.3 §4.4 REGISTER——响应不因邮箱而变化） |
| FX-52e | 失败提示 | 400 `EMAIL_FORMAT` → 表单内 Alert `auth.emailFormatError`（「邮箱格式看起来不对，请检查后重试。」）；409 `EMAIL_TAKEN` → 表单内 Alert `auth.emailTakenError`（「这个邮箱已被使用。换一个邮箱，或留空继续注册。」——**说清结果与两条出路**，泄露面为服务端既定取舍，S-01 PRD v1.3 §13 G-6）；其余错误沿 FX-056 页面级口径 |
| FX-52f | 提交后提示 | 注册成功：沿既有成功后置行为（自动登录跳转）；**带邮箱时**另发 notify `auth.emailSentHint`（「验证邮件已发送到 {{email}}。验证之前账号照常使用，验证后可用邮箱找回密码。」）——在跳转后的目标页显示（FeedbackContext 全局 notify，跨路由存活）；不带邮箱时无此提示（请求与响应和现在完全一致） |
| FX-52g | 限流提示 | 429（per-IP 或 per-邮箱键命中）→ 沿限流器 JSON body 直显 + `Retry-After` 语义不变（表单顶部 Alert） |

**新增词条**（`auth.email*` 追加 **5 键**，三语——emailOptional/emailHint/emailFormatError/emailTakenError/emailSentHint）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.emailOptional` | 邮箱（可选） | Email (optional) | Courriel (facultatif) |
| `auth.emailHint` | 填写后会收到一封验证邮件，验证之前账号照常使用。 | If you add one, we’ll send a verification email; your account works as usual until it’s verified. | Si vous en ajoutez un, un courriel de vérification sera envoyé ; votre compte fonctionne normalement avant la vérification. |
| `auth.emailFormatError` | 邮箱格式看起来不对，请检查后重试。 | That email address doesn’t look right — check it and try again. | L’adresse courriel semble incorrecte — vérifiez-la et réessayez. |
| `auth.emailTakenError` | 这个邮箱已被使用。换一个邮箱，或留空继续注册。 | This email is already in use. Use a different one, or leave it empty to continue. | Ce courriel est déjà utilisé. Choisissez-en un autre, ou laissez le champ vide pour continuer. |
| `auth.emailSentHint` | 验证邮件已发送到 {{email}}。验证之前账号照常使用，验证后可用邮箱找回密码。 | A verification email was sent to {{email}}. Your account works as usual before verifying; after that you can recover your password by email. | Un courriel de vérification a été envoyé à {{email}}. Votre compte fonctionne normalement avant la vérification ; ensuite, vous pourrez récupérer votre mot de passe par courriel. |

### 5.9 【R23】「忘记密码？」入口（【R24 v1.3】节号由 5.8 顺延——新增 5.8 可选邮箱字段节，见其更新记录）

| # | 项 | 值 |
|---|----|----|
| FX-084 | 位置与形态 | 登录模式下密码输入框与主按钮之间的一行：`Button variant="text" size="small"` 文字链接 `auth.forgotPassword`，居中。仅登录模式显示（注册模式不显示——注册中的用户不存在找回问题）。不做邮箱输入，不做内嵌流程 |
| FX-085 | 行为 | 点击 → `navigate('/forgot-password')`（Action `gotoForgotPassword`，§2）。忘记密码页与重置完成页的完整规格在 password-recovery PageSpec（新建 PageSpec 的判定理由见其 §1.2，决策 D108） |
| FX-086 | 恒显条件 | 该链接**恒显**（不做按 `mailReady` 的条件隐藏）：SMTP 未配置时忘记密码页仍然开放——管理员签发的重置链接照常可用，页面只收起邮件表单（password-recovery PageSpec §5.1 降级规则） |
| FX-087 | 与模式切换的关系 | 切换到注册模式时该链接随之隐藏；切回登录模式恢复。进入二次验证步骤时整卡替换为步骤视图，链接不参与 |

### 5.10 【R27】登录页的通行密钥入口（设计方案 R27 §1.3 ①；决策 D317~D320、D329；接口 PASSKEY-LOGIN-OPTIONS / PASSKEY-LOGIN）

用指纹、面容或设备 PIN 登录，不输密码、不必先输用户名。入口是表单下方「或」分隔的独立入口；**入口不出现时，页面与 v1.3 逐像素一致**。

| # | 项 | 值 |
|---|----|----|
| FX-088 | 显示条件 | 三个条件同时成立才渲染：① `useAuth().status.passkeyReady === true`（STATUS 响应字段，AuthContext 启动时已拉取；字段缺失按 false 处理——旧服务器上入口不出现）；② 浏览器支持：`window.PublicKeyCredential` 存在、`navigator.credentials.get` 是函数、`window.isSecureContext` 为 true；③ 当前是登录模式且处于口令步骤（注册模式与两步验证步骤都不渲染）。任一不满足：分隔线、按钮、说明句都不渲染，用户名框的 `autoComplete` 保持 `username`。**不用** `isUserVerifyingPlatformAuthenticatorAvailable()` 设门槛——带用户验证的安全钥匙与手机也能用 |
| FX-089 | 位置与形态 | 登录主按钮之后、模式切换按钮（或「注册已关闭」灰字）之前，三行：分隔线（两侧 1px `divider`，中间 caption `auth.passkey.or`）→ `Button variant="outlined" size="large"`，文案 `auth.passkey.signIn`，与主按钮同宽、同高（`py: 1.25`）→ 居中 caption `auth.passkey.hint`。层级：实心只有「登录」一个，通行密钥是描边，「忘记密码 / 去注册」仍是文字 |
| FX-090 | 三种形态（按浏览器能力） | **A 支持条件式自动填充**（`PublicKeyCredential.isConditionalMediationAvailable()` 为 true）：用户名框 `autoComplete="username webauthn"`，并在 FX-088 成立时发起一次条件式请求 `navigator.credentials.get({ mediation: 'conditional', publicKey })`，出题来自 `requestLoginOptions`——浏览器在用户名框里列出本站已保存的通行密钥，选中即登录；按钮与说明句照常显示。**B 支持 WebAuthn 但不支持条件式**：不加 `webauthn` 记号、不发条件式请求，只显示按钮。**C 不支持**：无入口（即 FX-088 的不满足形态）。本机实测：headless Chromium 里两个能力探测都返回 true，而真正的创建与验证调用在该地址下抛 `SecurityError`——所以探测只决定显示不显示，调用失败按 FX-095 处理 |
| FX-091 | 点击之后的四步 | ① 有挂起的条件式请求先中止（FX-096）；② Action `requestLoginOptions`（无请求体），取 `data.publicKey`，把其中 base64url 的 `challenge` 解成字节后调 `navigator.credentials.get({ publicKey: { challenge, rpId, timeout, userVerification }, signal })`——`signal` 来自一个 AbortController；③ 断言序列化（有 `toJSON()` 用它，没有则由 `src/utils/webauthn.js` 按同形序列化）→ Action `passkeyLogin`，请求体 `{ assertion }`；④ 成功响应是会话用户 → `adoptSession` → 去向与密码登录相同：`pending` 非空去 `/gate?next=…`，否则 `safeNextPath(next)` |
| FX-092 | 等待态与「取消」 | 自步骤 ② 起入口块整块替换为等待态：`auth.passkey.waiting`（body2）+ 不确定进度的 `LinearProgress` + 文字按钮「取消」（`common.cancel`）。出题请求在途也用这一面（通常几十毫秒，不另设状态）。点「取消」→ 调 `abort()` 中止浏览器调用 → 回到 FX-089 的静态入口，**不显示任何错误**。点「取消」之前浏览器弹窗可能已经关了（用户在弹窗里点了取消），结果相同：回到静态入口 |
| FX-093 | 提交态 | 拿到断言、`passkeyLogin` 在途：说明句换成 `auth.passkey.signingIn`，没有「取消」；成功即跳转，这一面通常一闪而过 |
| FX-094 | 自动填充选中后 | 条件式请求返回断言后，从 FX-091 的 ③ 继续走；期间显示 FX-093 的提交态。失败分支同 FX-095，Alert 显示在入口块内 |
| FX-095 | 失败分支 | 见下表。Alert 显示在入口块内（分隔线下方），不占表单顶部的错误位——密码表单的错误位仍只属于密码登录（FX-056）。除 503 外，失败后都回到静态入口，可以重试 |
| FX-096 | 条件式请求的中止 | 用户提交密码表单、切换到注册模式、进入两步验证步骤、点击通行密钥按钮或离开页面时，中止挂起的条件式请求——否则浏览器列表可能盖在两步验证页上 |
| FX-097 | 不涉及账号信息 | 出题不指定账号（凭据可发现，由验证器让用户选）；页面不读、不清空用户名框的内容。失败提示对「凭据不属于任何账号」「验证没有通过」「该账号失败次数已达上限」是同一句——服务端对这三者是同一响应（S-01 PRD v1.6 §5.15 不泄露账号是否存在） |
| FX-098 | 内存与存储 | 挑战与断言只存在于组件内存，不写 localStorage、不进 URL、不输出到控制台（与票据同口径，FX-083） |
| FX-099 | 代码落点 | `src/components/account/PasskeyEntry.jsx`（入口与等待态，`React.lazy` 按需加载——不进登录页首屏，R20 §9.6 的体积约束）；`src/utils/webauthn.js`（base64url ↔ 字节、能力探测、序列化——纯函数，`bun test` 单测覆盖）；`src/utils/authFlow.js` 的失败分类新增通行密钥分支；`src/services/authService.js` 增 `passkeyRequestLogin` / `passkeyLogin`；三份词典。新写的 MUI 组件布局属性一律经 `sx` |

**FX-095 失败分支**（按响应状态与 `code`，全部用词条、不直显服务器消息）：

| 情形 | 页面表现 |
|------|---------|
| 401——验证没过、凭据不属于任何账号、该账号的通行密钥失败次数已达上限（服务端是同一响应，不带 `code`、不带剩余次数） | Alert error `auth.passkey.rejected`：「可以重试，或改用密码登录」——密码表单就在上方 |
| 400，`code === 'CHALLENGE_INVALID'`（挑战过期或已用过） | `auth.passkey.expired` |
| 403（账号已禁用；只有持有这把凭据的人会看到） | `auth.passkey.disabled` |
| 429（按 IP 的限流命中） | `auth.totp.tooMany`（复用），`{{minutes}}` 取响应头 `Retry-After` 换算，读不到取 15（与 FX-078 同口径） |
| 503（通行密钥在本站不可用） | `auth.passkey.unavailable`；同时把内存里的 `status.passkeyReady` 置为 false → 入口收起，这句提示留在原位直到用户下一次操作 |
| 浏览器调用抛 `SecurityError`（页面地址与站点登记的适用域不一致、IP 地址或非 HTTPS 页面） | `auth.passkey.wrongAddress` |
| 浏览器调用抛 `NotAllowedError`（用户在弹窗里取消，或验证超时） | 回到静态入口，不显示错误 |
| 其他异常、网络错误、5xx | `auth.passkey.failed` |

### 5.11 【R27】两步验证页的通行密钥入口（设计方案 R27 §1.3 ②；决策 D319~D321；接口 PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY）

口令通过、拿到票据之后，这一步除动态口令与恢复码外多一条路。口令与恢复码两条分支的规格（FX-073~083）**零变更**：通行密钥不是第三个「切换」，是主按钮下方的一次性动作。

| # | 项 | 值 |
|---|----|----|
| FX-100 | 显示条件 | 进入本步骤的 LOGIN 响应带 `data.passkeyCount > 0`，且 `status.passkeyReady === true`，且浏览器支持（判定同 FX-088 ②）；处于锁定态（`tooMany` / `unavailable`）时不显示。位置：主按钮与「无法使用验证器？改用恢复码」之间，文字按钮 `auth.passkey.use`。字段缺失（旧服务器）按 0 处理——这一行不出现，页面与 v1.3 一致 |
| FX-101 | 点击之后的四步 | ① Action `requestVerifyOptions`，请求体 `{ ticket }`，取 `data.publicKey`；② `navigator.credentials.get`——`allowCredentials` 取响应里该账号的凭据标识（逐个由 base64url 解成字节）、`challenge` 同 FX-091、同样带 `signal`；③ Action `passkeyVerify`，请求体 `{ ticket, assertion }`；④ 成功响应是会话用户 → `adoptSession` → 去向同 FX-081。票据与收尾动作和动态口令那条路相同；两套失败计数各管各的（通行密钥 5 次、口令与恢复码合计 5 次） |
| FX-102 | 等待与取消 | 点击后整卡换成与 FX-092 相同的等待态。点「取消」→ 中止浏览器调用 → 回到口令表单，输入框重新聚焦；**票据不作废**（出题接口不消耗票据，票据自己的 5 分钟继续走），用户可以接着输口令 |
| FX-103 | 失败分支 | 400 `TICKET_INVALID` → 走既有 `onExpired`（回口令步骤、表单顶部提示 `auth.totp.expired`，FX-079）。401 → 回到口令表单，表单内 Alert `auth.passkey.rejectedTotp`。429（该账号的通行密钥失败次数已达上限，服务端同时作废票据）→ 回到口令步骤，表单顶部提示 `auth.totp.tooMany`（`{{minutes}}` 取 `Retry-After`）。403 → 表单内 Alert `auth.passkey.disabled`。503 → 表单内 Alert `auth.passkey.unavailableTotp`。浏览器调用抛 `SecurityError` → `auth.passkey.wrongAddress`；抛 `NotAllowedError` → 取消（FX-102）。其他 → `auth.passkey.failedTotp` |
| FX-104 | 与口令分支的关系 | 口令输入框仍自动聚焦——走到这一页的人多半要输口令，通行密钥是另一条路。票据的存放沿 FX-083；本节不新增任何存储 |

### 5.12 【R27】引导页的两条路与隐私确认重新出现（入口关系；规格在 S-01-account PageSpec §4.3a）

| # | 项 | 值 |
|---|----|----|
| FX-105 | 去向不变 | 登录成功且 `pending` 含 `totp_enroll` → `/gate?next=…`（FX-125）。通行密钥建立的会话同样适用；已开启口令验证器的账号用通行密钥登录即完成那一步验证，不进两步验证页 |
| FX-106 | 强制绑定页的三种呈现 | 两条路都可用（口令验证器可用、通行密钥可用且浏览器支持）→ 标题下一个等宽的两个描边按钮「添加通行密钥 / 绑定验证器应用」；只有验证器可用 → 页面与现网逐像素一致；只有通行密钥可用 → 一句说明加添加面板。逐控件规格见 S-01-account PageSpec §4.3a（FX-153~159） |
| FX-107 | 隐私确认重新出现 | 机制与文字都不变（S-01-account PageSpec FX-131~139、FX-152）。添加通行密钥的两个接口只在不再欠 `privacy_consent` 时放行（api-S-01-auth.md v1.5 §3.5），所以它只会在「绑定期间站点发布了新的隐私说明」时出现：添加成功后重读账号，`pending` 里出现 `privacy_consent`，整卡换成隐私确认视图。通行密钥这条路不绕过它 |
| FX-108 | 本页注册的两条路 | ① 用户名密码登录、`pending` 含 `totp_enroll` 的入口不变；② 通行密钥登录、`pending` 含 `totp_enroll`（既无口令验证器也无通行密钥的管理员）——同一入口。本册不改 `/gate` 的路由与守卫（S-01-account PageSpec FX-181~184） |

### 5.13 【R27】新增界面词条（三语，15 键）

登录页入口与等待态：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.passkey.or` | 或 | or | ou |
| `auth.passkey.signIn` | 使用通行密钥登录 | Sign in with a passkey | Se connecter avec une clé d’accès |
| `auth.passkey.hint` | 浏览器会请你用指纹、面容或设备 PIN 完成登录。 | Your browser will ask you to sign in with a fingerprint, your face or a device PIN. | Votre navigateur vous demandera de vous connecter par empreinte, visage ou code PIN de l’appareil. |
| `auth.passkey.waiting` | 在你的设备上完成验证… | Finish on your device… | Terminez sur votre appareil… |
| `auth.passkey.signingIn` | 正在登录… | Signing in… | Connexion en cours… |

失败提示（登录页）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.passkey.rejected` | 通行密钥验证没有通过。可以重试，或改用密码登录。 | The passkey didn’t verify. Try again, or sign in with your password. | La clé d’accès n’a pas été vérifiée. Réessayez, ou connectez-vous avec votre mot de passe. |
| `auth.passkey.expired` | 验证已超时，请再试一次。 | Verification timed out. Try again. | La vérification a expiré. Réessayez. |
| `auth.passkey.disabled` | 账号已被禁用。请联系管理员。 | This account is disabled. Contact an administrator. | Ce compte est désactivé. Contactez un administrateur. |
| `auth.passkey.unavailable` | 本站暂时不能使用通行密钥登录。请用密码登录。 | Passkey sign-in isn’t available on this site right now. Sign in with your password. | La connexion par clé d’accès n’est pas disponible sur ce site pour le moment. Connectez-vous avec votre mot de passe. |
| `auth.passkey.wrongAddress` | 这个地址不能用通行密钥登录。请改用本站的正式网址，或用密码登录。 | Passkeys don’t work at this address. Use the site’s main address, or sign in with your password. | Les clés d’accès ne fonctionnent pas à cette adresse. Utilisez l’adresse principale du site, ou connectez-vous avec votre mot de passe. |
| `auth.passkey.failed` | 没能完成通行密钥登录。请用密码登录，或稍后再试。 | Passkey sign-in didn’t complete. Sign in with your password, or try again later. | La connexion par clé d’accès n’a pas abouti. Connectez-vous avec votre mot de passe, ou réessayez plus tard. |

两步验证步骤：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `auth.passkey.use` | 使用通行密钥 | Use a passkey | Utiliser une clé d’accès |
| `auth.passkey.rejectedTotp` | 通行密钥验证没有通过。可以重试，或改用动态口令。 | The passkey didn’t verify. Try again, or enter a code instead. | La clé d’accès n’a pas été vérifiée. Réessayez, ou saisissez un code. |
| `auth.passkey.unavailableTotp` | 本站暂时不能使用通行密钥。请输入动态口令。 | Passkeys aren’t available on this site right now. Enter a code instead. | Les clés d’accès ne sont pas disponibles sur ce site pour le moment. Saisissez un code. |
| `auth.passkey.failedTotp` | 没能用通行密钥完成这一步。请输入动态口令，或返回登录后重试。 | The passkey step didn’t complete. Enter a code, or go back and sign in again. | L’étape par clé d’accès n’a pas abouti. Saisissez un code, ou revenez à la connexion pour réessayer. |

复用既有词条（不新增）：`common.cancel`（取消 / Cancel / Annuler）；`auth.totp.tooMany` 及其英文单数变体 `auth.totp.tooMany_one`（两种 429）；`auth.totp.expired`（票据失效）。

【D4 补登】下列 5 键代码里已在用、此前没有进本册词条表（取值按 src/locales 现值照录），本轮一并登记：

| 键 | zh-Hans | en | fr-CA | 用在哪 |
|----|---------|----|-------|--------|
| `auth.privacyConsentLink` | 隐私说明 | Privacy Notice | avis de confidentialité | 注册模式同意句里的链接词（FX-069） |
| `auth.privacyVersionOnly` | 版本 {{version}} | Version {{version}} | Version {{version}} | 隐私说明弹窗在没有生效日期时的版本行 |
| `auth.totp.useCode` | 改用动态口令 | Use the code from your authenticator instead | Utiliser plutôt le code de l’application | 恢复码分支切回口令的按钮（FX-076） |
| `auth.totp.expired` | 验证已超时，请重新登录。 | Verification timed out. Sign in again. | La vérification a expiré. Reconnectez-vous. | 票据失效（FX-079、FX-103） |
| `auth.totp.tooMany_one` | 尝试次数过多，请在 1 分钟后重新登录。 | Too many attempts. Sign in again in 1 minute. | Trop de tentatives. Reconnectez-vous dans 1 minute. | `auth.totp.tooMany` 的英文 / 法文单数形（`{{minutes}}` 为 1 时由 i18next 选用） |

**本册词条合计**：`auth.passkey.*` 本轮新增 **15 键**（三种语言各 15 条，无复数变体）。`auth.*` 命名空间现网 48 键（src/locales/en.json 实测，含 `_one` 变体 1 键）→ 本轮后 **63 键**；其中 `auth.logout` 属全局退出按钮，不在本页。本册词条表累计登记：v1.0 16 + v1.1 20 + v1.2 1 + v1.3 5 + 本轮补登 5 + v1.4 新增 15 = **62 键**。

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji，不出现接口、代码、环境变量这类词。法文沿 src/locales 既有写法用弯引号（U+2019）。

### 5.14 【R27】端到端测试逐文件调整清单与通行密钥 e2e 方案（设计稿，待代码阶段执行）

**策略（决策 D329）**：沿本项目的既定做法——`bun run build && preview`，全部 `/api` 流量按用例拦截模拟（`playwright.config.js:4-5`、`:19-21`）。通行密钥这一层同样模拟：**用页面注入脚本替换 `navigator.credentials` 与两个能力探测函数**，不用 Playwright 的虚拟验证器。

理由四条：

1. 虚拟验证器在本项目的预览地址上用不了。本机实测（设计方案 R27 §1.0）：在 `http://127.0.0.1:39173`（`playwright.config.js:19`）上经 CDP 启用虚拟验证器后，`navigator.credentials.create()` 与 `get()` 一律抛 `SecurityError: This is an invalid domain.`，带不带 `rp.id` 都一样。
2. 服务端在 e2e 里本就不参与——接口全部是模拟的，真实验证器算出来的真实签名没有任何东西去验。
3. 注入脚本能驱动界面需要的全部分支：三种形态（把探测函数换成固定返回值、或把 `navigator.credentials` 置为 undefined 并删掉 `PublicKeyCredential`）、取消（让 `get` 拒绝一个 `NotAllowedError`）、超时、成功（返回带 `toJSON()` 的断言对象）。
4. 不依赖 CDP 会话，与浏览器内核无关；脚本里可以记录调用参数（`rp.id`、`mediation`、`allowCredentials` 条数），用来断言页面把出题响应转成了正确的浏览器调用。

留给上线前手工验证的（自动化覆盖不到）：真实设备上的添加与登录、浏览器自动填充列表的出现、系统弹窗里的指纹 / 面容 / PIN。

**`e2e/mocks.js` 要加的东西**：

| 项 | 内容 |
|----|------|
| `mockPasskeyCredentials(page, { form, behaviour })` | `page.addInitScript`：`form: 'autofill'`（两个探测函数都返回 true）/ `'button'`（`isConditionalMediationAvailable` 返回 false）/ `'unsupported'`（删掉 `navigator.credentials` 与 `PublicKeyCredential`）；`behaviour` 决定 `navigator.credentials.get` 的结果：返回断言对象、拒绝 `NotAllowedError`、拒绝 `SecurityError`、挂起直到用例调用取消。每次调用的参数记到 `window.__passkeyCalls`，供断言 |
| 夹具 | `PASSKEY_LOGIN_OPTIONS`（`challenge`、`rpId`、`timeout`、`userVerification`）；`PASSKEY_VERIFY_OPTIONS`（多一个 `allowCredentials`）；`PASSKEY_LIST`（两条，名称「我的手机」「笔记本」，一条 `lastUsedAt: null`）；`PASSKEY_EMPTY`；错误应答 401、400 `CHALLENGE_INVALID`、429、503 `PASSKEY_UNAVAILABLE` |
| 现有夹具的缺省值 | `AUTH_STATUS`（:11）与 `authStatus()`（:14）增 `passkeyReady`，缺省 false；`TOTP_REQUIRED`（:197）增 `passkeyCount: 0`；`totpStatus()`（:216）增 `passkeyReady`、`passkeyCount`；`adminUser()`（:417）与 `overviewSummary()` 的 `selfTotp`（:471）增 `passkeyCount: 0`——缺省都是「未启用 / 没有」，既有用例的页面不变 |
| `NOTICE_VERSION`（:156） | `'2026.11.1'` → `'2026.12.1'`（随隐私说明升版本，api-S-01-auth.md v1.5 §3.6） |
| `mockBaseApi`（:757） | 增九个通行密钥接口的缺省应答：列表返回空、其余 503 `PASSKEY_UNAVAILABLE`——与「未启用」的缺省一致；用例自己注册的路由优先 |

**新文件 `e2e/passkey.e2e.js`**（语言固定英文以便精确断言，沿 `account-admin.e2e.js` 的做法）：

| # | 用例 | 要点 |
|---|------|------|
| 1 | 服务器未启用时登录页不变 | `passkeyReady` 缺失 / false：「Sign in with a passkey」按钮数为 0，用户名框 `autocomplete` 仍为 `username` |
| 2 | 形态 B：只有按钮 | 探测：自动填充 false → 按钮可见、无 `webauthn` 记号、没有条件式请求 |
| 3 | 形态 A：自动填充 + 按钮 | 记录到一次 `mediation: 'conditional'` 的调用，`challenge` 与出题响应一致；用户名框 `autocomplete` 为 `username webauthn` |
| 4 | 形态 C：不支持 | `'unsupported'` → 按钮数为 0，页面其余与用例 1 相同 |
| 5 | 免密登录成功 | 点按钮 → 出题 → `get` → `passkey/login` 收到 `{ assertion }` → 跳到 `next`；URL 里没有票据与挑战 |
| 6 | 等待态与取消 | `get` 挂起时显示「Finish on your device…」与「Cancel」；点取消后回到静态入口、没有 Alert，`get` 收到中止信号 |
| 7 | 用户在弹窗里取消 | `NotAllowedError` → 同用例 6 的「没有 Alert」 |
| 8 | 401 / 400 / 429 / 503 / 403 / `SecurityError` | 各显示对应词条；503 之后入口收起 |
| 9 | 提交密码表单时中止条件式请求 | 形态 A 下直接提交密码：记录到条件式调用被中止 |
| 10 | 两步验证步骤：账号没有通行密钥 | `passkeyCount` 缺失 / 0 → 「Use a passkey」按钮数为 0 |
| 11 | 两步验证步骤：有通行密钥，成功 | 点按钮 → `passkey/request-verify` 带 `{ ticket }` → `get`（`allowCredentials` 条数与响应一致）→ `passkey/verify` 带 `{ ticket, assertion }` → 跳转 |
| 12 | 两步验证步骤：取消后票据还在 | 取消回到口令表单；接着输口令仍用同一个票据验证成功 |
| 13 | 两步验证步骤：401 与 429 | 401 → 口令表单 + 词条；429 → 回口令步骤 + 「Too many attempts」 |
| 14 | 引导页两条路 | `totpStatus({ passkeyReady: true, passkeyCount: 0 })` 且支持 → 两个按钮；点「Add passkey」走设置页同一添加面板（用例 15 的步骤）→ `/me` 重读 → 跳 `next` |
| 15 | 设置页：未启用与不支持 | `passkeyReady: false` → 一句说明、按钮数为 0；浏览器不支持 → 另一句，添加按钮不出现 |
| 16 | 设置页：添加（免密码 / 需密码） | `needsPassword: false`：名称预填「Passkey 1」→ `create` → `passkey/confirm` 收到 `{ name, registration }` → 对话框关闭、提示「Passkey added」、列表多一行；`needsPassword: true`：先出密码栏，400 `PASSWORD_REQUIRED` / 密码错误各有词条 |
| 17 | 设置页：添加失败 | 取消回表单无错误；`PASSKEY_TAKEN`、`PASSKEY_VERIFICATION_FAILED`、`CHALLENGE_INVALID`、到上限各自词条 |
| 18 | 设置页：改名与删除 | 改名保存后提示「Name updated」、名称校验词条；删除：确认框 → 密码框 → `passkey/remove` 带 `{ id, password }` → 提示「Passkey removed」；密码错误词条 |
| 19 | 管理员最后一种方式 | `enforced: true`、`enabled: false`、只剩一条 → 「Remove」按钮数为 0 与说明句 |
| 20 | 我的登录记录 | 通行密钥四事件与两个原因的词条；`login_succeeded` 带 `method: 'passkey'` 时多一行 |
| 21 | 密码重置成功后通行密钥清空（D330） | 模拟接口下走完密码重置（`PASSWORD-RESET-COMPLETE` 成功）后用新口令登录并进入设置页：`passkey/list` 返回空列表（模拟 D330 后的服务端结果），通行密钥卡显示空态 `account.passkey.empty`，原通行密钥不再出现；口令验证器绑定不动的表现不变。服务端真实清空由 R27 §8.3 真实库核对第 15 条核对 |

后台三处的用例写在既有文件里（见下表第 4、5 行）。

**既有文件逐文件清单**（与 e2e 目录现状对齐：20 个文件 = 19 份 `*.e2e.js` + `mocks.js`）：

| 文件 | 调整 |
|------|------|
| `e2e/mocks.js` | 必改：`NOTICE_VERSION`（:156）升到 `'2026.12.1'`；增 `mockPasskeyCredentials`、通行密钥夹具、既有夹具的缺省字段与九个接口的缺省应答（见上表） |
| `e2e/registration-email.e2e.js` | 必改：`:73`、`:100`、`:123`、`:141` 四处写死的 `'2026.11.1'`（注册请求体里的 `privacyVersion` 断言）改为 `'2026.12.1'` |
| `e2e/security.e2e.js` | 应改：`:182`、`:210`、`:216`、`:470`、`:482`、`:492`、`:495` 七处的 `'2026.12.1'` 是「说明更新后的新版本」夹具（两段用例：`:182` / `:210` / `:216` 与 `:470` / `:482` / `:492` / `:495`）——现行版本升到 2026.12.1 之后，这七处要换成再下一个版本（如 `'2027.1.1'`），否则「更新」用例里新旧版本相同。两步验证与引导页的既有用例不动：`TOTP_REQUIRED` 不带 `passkeyCount`、`totpStatus()` 不带 `passkeyReady`，入口与第二条路不出现 |
| `e2e/account-admin.e2e.js` | 调整：用户表用例（`:415-447`）增两种新状态——`adminUser({ totpEnabled: false, passkeyCount: 2 })` 显示「仅通行密钥」的英文词条、`totpEnabled: true, passkeyCount: 1` 显示「验证器 + 通行密钥」的英文词条；`:429`、`:444`、`:484` 的 `On` / `Off` 断言不变（夹具不带 `passkeyCount`）。重置用例（`:449-487`）：`:472-474` 的确认文案改为新文案（admin-page PageSpec §4.12）；增一例「对方只有通行密钥时按钮也显示」。审计筛选若断言选项数或分组，由 35 / 九组改为 40 / 九组（`auth` 分组增五项）。我的登录记录的用例（`:310-370`）不动，新事件的断言写在新文件 |
| `e2e/admin-home.e2e.js` | 调整：`:96`、`:197` 的两态断言不变（夹具不带 `passkeyCount`）；增一例 `selfTotp: { enabled: false, passkeyCount: 1 }` 显示第三种状态 |
| `e2e/admin-site-branding.e2e.js` | 待核对：站点对外地址字段的说明增一句「换域名后通行密钥失效」（admin-page PageSpec §4.12）——用例若断言该字段说明文字的全文，补上新句；代码阶段跑一遍确认 |
| `e2e/settings-tabs.e2e.js` | 预计不动：`/settings/account` 下断言的是 Tab、标题与「没有保存按钮」（`:56-75`）；多一张恒显示的通行密钥卡不影响。代码阶段跑一遍确认 |
| `e2e/password-recovery.e2e.js` | 预计不动：设置页用例按卡标题定位邮箱卡（`:241-334`）；登录页用例不带 `passkeyReady`，入口不出现 |
| `e2e/announcements.e2e.js`、`e2e/admin-deeplink.e2e.js` | 预计不动：只访问 `/settings/account` 看横幅与深链（`:78`、`:96`），不涉及本栏的卡 |
| `e2e/registration-toggle.e2e.js` | 预计不动：注册模式不渲染入口，`AUTH_STATUS` 缺省不带 `passkeyReady` |
| `e2e/admin-areas.e2e.js`、`fonts.e2e.js`、`site-branding.e2e.js` | 不动：访问但不涉及新增元素。`fonts.e2e.js` 三次打开登录页（`:42`、`:51`、`:75`；它自己应答 `/api/auth/status`，`:15-17`，不带 `passkeyReady`），`site-branding.e2e.js` 两次打开登录页（`:68`、`:103`；缺省夹具的 `passkeyReady` 为 false）——入口都不出现；`admin-areas.e2e.js` 访问 `/admin/users` 与总览接口（`:108`、`:123-125`、`:134`；夹具的 `passkeyCount` 为 0）——用户表与首页摘要的状态不变 |
| `e2e/mail-settings.e2e.js`、`mail-templates.e2e.js`、`display.e2e.js`、`gallery.e2e.js`、`records.e2e.js`、`timer-control.e2e.js` | 不动：不涉及登录页、引导页、账号与安全栏与后台三处（只打开 `/admin/mail`、`/display`、`/gallery`、`/records` 与计时台） |

**单测落点**（`bun test src/`）：`src/utils/webauthn.test.js`（新建：base64url ↔ 字节往返、能力探测的三种返回、序列化）；`src/utils/authFlow.test.js`（失败分类的通行密钥分支：401 / `CHALLENGE_INVALID` / 429 / 503 / 403）；`src/utils/auditView.test.js`（`auth` 分组增五项与新取值类型）。

## 6. 详情页（FX-113~121）

**不适用**——无详情区块，整章裁剪。

## 7. 路由定义（FX-122~125）

| # | 项 | 值 |
|---|----|----|
| FX-122 | 路由声明 | `/login` → `React.lazy(() => import('./LoginPage'))`，**无守卫包裹**（src/App.jsx） |
| FX-123 | 深链回跳 | 支持任意公共/业务路径携 `?next=` 进入：`safeNextPath` 白名单——仅接受以单个 `/` 开头的站内路径，拒绝空值、外链与 `//` 开头，非法回落 `/`；成功后 `<Navigate replace>` 跳转。【R20】该函数需被引导页复用，代码阶段把它从 LoginPage 提到 `src/utils/`（纯函数，带既有行为的单测） |
| FX-124 | 入口 | ① axios 401 拦截器：非公共路径任一业务请求 401 → `window.location.assign('/login?next=…')` ② ProtectedRoute 未登录重定向（含 `/admin`）③ 登出后显式跳转 ④ URL 直达。【R20】二次验证接口的调用带 `skipAuthRedirect`，其 401 不会触发拦截器跳转 |
| FX-125 | 出口 | 登录/注册成功 → next 深链或 `/`；已登录访问本页立即重定向。【R20】`user.pending` 非空时 → `/gate?next=<同一参数>`（引导页规格见 S-01-account PageSpec §4）。【R23】「忘记密码？」→ `/forgot-password`（出站在 password-recovery PageSpec §5.1；找回完成统一回 `/login`，不带 `next`） |

## 8. 全局一致性（FX-126~137）

### 8.0 交互确认记录（d4 Step 4 七项确认）

| 确认项 | 结论 |
|--------|------|
| 1 模块元信息 | §1；页面类型 config（FX-004） |
| 2 查询条件 | 不适用（无列表，§4 裁剪） |
| 3 表格列 | 不适用 |
| 4 operList | 不适用；页面级 Action 见 §2 |
| 5 表单分组 | 单组双模式表单，无 Card 分组（§5.1）；【R20】追加条件渲染的同意勾选框、隐私说明弹窗与二次验证步骤（§5.5、§5.6）。依据用户裁定 D44、D46、D50 与 R20 §11.1 Q1、Q8 |
| 6 详情 Card | 不适用 |
| 7 页面类型覆盖 | 无 hybrid/code 覆盖 |

### 8.1~8.12 一致性项

| # | 项 | 实现 |
|---|----|------|
| FX-126 | i18n | 全文案走 `useTranslation`；AuthShell 同；三语词条组见 §3。【R20】新增词条三语齐备（§5.7），无硬编码 JSX 文案；说明正文的数字与日期用 `Intl` 按界面语言格式化 |
| FX-127 | 错误反馈 | 表单级 Alert + 服务端消息直显；限流 429 经 unwrap 呈现。【R20】二次验证步骤按 `code` 与 `data.attemptsRemaining` 分支（FX-077~FX-080）；隐私说明加载失败有错误与重试两态 |
| FX-128 | 加载反馈 | 主按钮 submitting 禁用；status 未返回期间按缺省值渲染（§5.3）。【R20】隐私说明加载中在弹窗内显示加载文案；注册模式下勾选框在加载完成前禁用 |
| FX-129 | 暗色模式 | AuthShell 底色/渐变/阴影/边框全量按 darkMode 双分支；【R20】弹窗与二次验证步骤沿用 MUI 主题，无单独配色 |
| FX-130 | 语言切换 | 卡头 LanguageSwitcher + 暗色切换并置；【R20】切换语言后隐私说明重新请求对应语言 |
| FX-131 | 会话安全 | 会话 Cookie httpOnly——本页不触碰令牌；登录态判定全依赖 /me。【R20】二次验证完成之前服务端没有会话；`ticket` 只在内存 |
| FX-132 | 无障碍 | autoComplete 语义属性；装饰圆环 aria-hidden；标题 Typography h1。【R20】同意勾选框为原生 Checkbox（role=checkbox，可由键盘操作）；隐私说明弹窗焦点落入弹窗、Esc 关闭；动态口令输入框 autofocus |
| FX-133 | 响应式 | 卡宽 maxWidth 420，内边距 xs/sm 两档；【R20】隐私提示行在窄屏自动换行；弹窗宽度跟随视口 |
| FX-134 | 离线 | OfflineBanner 全局挂载；status 请求失败时 status 维持缺省值。【R20】隐私说明加载失败按 FX-067、FX-070 处理（重试；注册模式下不能勾选） |
| FX-135 | 跳转安全 | next 白名单校验（防开放重定向）；【R20】引导页跳转沿用同一校验 |
| FX-136 | XSS/注入面 | 无 URL 参数直插 DOM；服务端消息经 React 文本节点渲染。【R20】隐私说明正文按纯文本渲染，不使用 `dangerouslySetInnerHTML` |
| FX-137 | 与 API 文档一致性 | Action 与 api-S-01-auth.md 的 STATUS/REGISTER/LOGIN/LOGOUT/TOTP-VERIFY/TOTP-RECOVER 及 P-04 API 的 PRIVACY-NOTICE 一一对应；页面消费字段（hasUsers/registrationOpen/会话用户结构/ticket/expiresIn/attemptsRemaining/说明结构）与 API 响应逐字段对读 |

【R27】一致性补注（v1.4）：**FX-126** 词条——新增 15 键三语齐备（§5.13），无硬编码文案，另复用 3 个既有键、补登 5 键。**FX-127** 错误反馈——新入口的失败按响应状态与 `code` 用词条分支（FX-095、FX-103），不直显服务器消息；每条都带出路。**FX-128** 加载反馈——等待态与提交态都可见（FX-092、FX-093）；取消回到原样、不报错。**FX-131** 会话安全——验证通过之前服务端没有会话；挑战与断言只在内存（FX-098）。**FX-132** 无障碍——等待态容器带 `role="status"`（读屏播报「在你的设备上完成验证…」），出现时焦点落到「取消」，取消后焦点回到通行密钥按钮；浏览器自己的弹窗与自动填充列表由浏览器负责，页面不另加弹窗；分隔线上的「或」是文字节点，读屏照常读出。**FX-133** 响应式——分隔线、描边按钮与说明句随卡片宽度，360 宽下与「登录」按钮同宽。**FX-135** 跳转安全——去向仍经 `safeNextPath` 与 `/gate` 的 `next` 透传。**FX-136** 注入面——出题响应只用来构造浏览器调用参数，不进 DOM；断言只作为请求体回传。**FX-137** 与 API 一致——四个新 Action 与 api-S-01-auth.md v1.5 §4.4 的 PASSKEY-LOGIN-OPTIONS / PASSKEY-LOGIN / PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY 一一对应，消费字段（`passkeyReady`、`passkeyCount`、`publicKey.challenge` / `rpId` / `timeout` / `allowCredentials`）与响应逐字段对读。

### 8.13 现状注记（v1.1 登记，非本轮修复项）

| # | 缺口 | 影响 | v1.1 状态 |
|---|------|------|----------|
| G1 | 服务端错误消息为英文机器串直显（如 `Invalid username or password`），未按界面语言翻译 | 非中文用户界面下错误提示只有英文 | 未处理（不在本轮范围）。【R20】新增的二次验证失败提示由前端按 `code` 用词条表达，不走机器串直显；注册同意校验的 400/409 仍是机器串直显 |

## 9. 文档版本与变更记录（FX-138~141）

**版本号规则**：`vMAJOR.MINOR`；Action 集或页面形态机不兼容变更升 MAJOR。
**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v1.4 | 2026-12-26 | field_added | 【负责人裁定修订（就地，版本号不变）】D330（2026-12-26 负责人裁定，修订 D286）：§5.14 `e2e/passkey.e2e.js` 用例表补第 21 例「密码重置成功后通行密钥清空」——重置完成后登录设置页，`passkey/list` 返回空、通行密钥卡显示空态 `account.passkey.empty`（服务端真实清空由 R27 §8.3 第 15 条核对）；词条与既有 FX 零变更 |
| v1.4 | 2026-12-25 | copy_changed | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】W-2：§5.14 既有文件逐文件清单两处登记更正：① `e2e/security.e2e.js` 里的 `'2026.12.1'` 字面量实为七处——补上 `:216` 与 `:482`（原记五处）；② 原来九个「不动」文件里，`fonts.e2e.js`、`site-branding.e2e.js` 实际打开登录页（`:42` / `:51` / `:75`、`:68` / `:103`），`admin-areas.e2e.js` 实际访问 `/admin/users` 与总览接口（`:108` / `:123-125` / `:134`）——「不动」的结论不变，理由句改为「访问但不涉及新增元素」（缺省夹具 `passkeyReady` 为 false、`passkeyCount` 为 0），并与其余六个不涉及这些页面的文件分成两行。改前实读了这些行；用例只读、未运行。Action、词条与 FX 零变更 |
| v1.4 | 2026-12-25 | action_added / field_added / copy_changed | 【R27】通行密钥登录（设计稿、未实现；负责人裁定 D270，D3 决策 D304~D309、D312、D315；设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1——frontend-design 方法，设计决策 D317~D321、D329）：新增 §5.10 登录页通行密钥入口（FX-088~099：服务器 `passkeyReady`、浏览器能力、登录模式三个条件同时成立才渲染；三种形态——自动填充 / 仅按钮 / 不显示，不显示时页面与 v1.3 逐像素一致；等待态与取消；八个失败分支全部用词条）、§5.11 两步验证步骤的通行密钥入口（FX-100~104，仅当登录响应 `passkeyCount > 0`；出题不消耗票据）、§5.12 引导页两条路与隐私确认重现的入口关系（FX-105~108，规格在 S-01-account PageSpec §4.3a）、§5.13 新增三语词条 `auth.passkey.*` 15 键并补登 5 个既有键、§5.14 端到端逐文件清单（20 个文件）与通行密钥 e2e 方案（页面注入脚本模拟 `navigator.credentials`——D329，本机实测虚拟验证器在预览地址上抛 `SecurityError`）；§2 增四个 Action；§3 增四行字典 Key；§8.1 增一致性补注。口令与恢复码两条分支、注册模式、密码表单零变更 |
| v1.3 | 2026-12-19 | field_added / copy_changed | 【R24】注册模式增可选邮箱字段（§5.8 新节；用户裁定 D118 修订 R23 D86「注册页不动」）：`mailReady === true` 时在口令框与同意框之间渲染「邮箱（可选）」——留空请求与响应和 v1.2 逐字节一致（FX-52b/52d）；提交带 `email` 走 REGISTER 占用预检（409 `EMAIL_TAKEN` 提示「换一个邮箱，或留空继续注册」——两条出路，泄露面 S-01 PRD v1.3 §13 G-6）与 `EMAIL_FORMAT` 表单内提示（FX-52e）；成功且带邮箱时 notify `auth.emailSentHint`（验证邮件已发到 {{email}}、验证前账号照常使用，FX-52f）；新增三语词条 `auth.emailOptional`/`emailHint`/`emailFormatError`/`emailTakenError`/`emailSentHint` 5 键；§5.8/§5.9 节号顺延（忘记密码入口节由 5.8 改 5.9，password-recovery.md FX-124 引用同步） |
| v1.2 | 2026-12-19 | action_added / copy_changed / route_changed | 【R23】增量设计：登录模式密码框下新增「忘记密码？」文字链接（恒显，不随 `mailReady` 隐藏——SMTP 未配置时找回页仍走管理员通道）；新增 1 条三语词条 `auth.forgotPassword`；跳转目标 `/forgot-password`（忘记密码页与重置完成页判定为**新建 PageSpec** `guest/password-recovery`，决策 D108——两个新公开路由而非登录页分区，本册只登记入口与出口）。登录页自身表单与流程零变更 |
| v1.1 | 2026-11-24 | field_added / action_added / copy_changed / route_changed | R20 增量设计：表单之前新增隐私提示行与隐私说明入口（弹窗，纯文本渲染）；注册模式新增必须勾选的同意项并在说明加载成功前禁用；新增二次验证步骤（动态口令与恢复码两个分支，按需加载）；登录成功且有待办步骤时跳转引导页；新增 20 条三语词条；登记注册页文案热修复后的基线 |
| v1.0 | 2026-11-11 | initial | 逆向归档首次生成：登录页双模式单表单（login/register 共字段）、页面形态机三分支（注册开放可切换/关闭提示/空库自动入注册）、next 深链白名单回跳、首绘瞬时态注记，依现有实现成文 |

### 输出自检记录（d4 输出校验：机械自检表 + FX 逐条核查）

| # | 项 | 结果 |
|---|----|------|
| M1 | 九章节结构完整（🔒 1/2/3/7/8/9 章全存在；5 章实设；4/6 章裁剪标注） | ✅ v1.1 在第 5 章内新增 5.5、5.6、5.7 三节；v1.2 新增 5.8 节，章节编号未变 |
| M2 | 每个 Action 有接口编码对应且 API 编码在对应 API 文档中存在 | ✅ §2 对照表逐条对读（STATUS/LOGIN/REGISTER/LOGOUT/TOTP-VERIFY/TOTP-RECOVER/PRIVACY-NOTICE 均见 api-S-01-auth.md v1.2 §4.4）；【R23】`gotoForgotPassword` 标注「无接口——路由跳转」 |
| M3 | 字典 Key 均在 enum-pool.md 有定义 | ✅ EP-IDENT-02、EP-IDENT-01、EP-I18N-01、EP-IDENT-07、EP-IDENT-08（enum-pool.md）；【R23】STATUS 的 `mailReady` 为响应字段非枚举（api-S-01-auth.md v1.2 §4.4 就地修订） |
| M4 | 占位符残留 | ✅ 无（`{{count}}` 等是 i18n 插值占位，属词条语法，不是待填内容） |
| M5 | 变更记录含本次更新行 | ✅ §9 v1.3 行（【Gate 1 第 2 轮 I-5】指针由 v1.2 更正；v1.3 行 :263 在案） |
| FX 核查 | FX-059a、FX-065~FX-083 逐条对照 S-01 PRD v1.1 §5.5、§5.6 与 api-S-01-auth.md §4.4；【R23】FX-084~FX-087 逐条对照 S-01 PRD v1.2 §5.11/§5.12 与 password-recovery PageSpec | ✅ 剩余次数、429、凭据失效、503 的分支与接口错误码表一致；入口恒显与找回页降级规则一致 |
| 【R27】v1.4 核查 | M1~M5 复核；FX-088~FX-108 逐条对照 S-01 PRD v1.6 §5.15 与 api-S-01-auth.md v1.5 §3.5、§4.4；设计方案 R27 §1 | ✅ M1：第 5 章新增 5.10~5.14 五节，章节编号未变。M2：四个新 Action 对 PASSKEY-LOGIN-OPTIONS / PASSKEY-LOGIN / PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY（api-S-01-auth.md v1.5 §4.4）。M3：EP-IDENT-13 / EP-IDENT-14（enum-pool.md v1.9）；`passkeyReady`、`passkeyCount` 是响应字段不是枚举。M4：无占位符残留（`{{version}}`、`{{minutes}}` 是 i18n 插值）。M5：§9 v1.4 行在案。设计稿、未实现——代码阶段须重读 src/LoginPage.jsx、src/components/account/TotpStep.jsx 与三个语言文件的 `auth` 段 |
