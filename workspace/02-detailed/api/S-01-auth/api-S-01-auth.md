# S-01 账号与准入 API 设计

| 属性 | 值 |
|------|-----|
| 模块编码 | S-01（应用域：支撑业务域） |
| 文档性质 | v1.0 部分为逆向归档：系统已上线，如实反映现有实现（路径、状态码、错误文案均为现网事实）。v1.1 增量部分以【R20】标注、v1.2 增量部分以【R23】标注、v1.3 增量部分以【R24】标注——均已随发版上线，属现网事实；v1.4 增量部分以【R25】标注——已实现（2026-12-21 交付，待发版） |
| 版本 | v1.4 |
| 状态 | 稳定（v1.0）+ 已发布（v1.1【R20】，2026-11-24，PR #91；v1.2【R23】，2026-12-19，PR #94，邮件通道待启用；v1.3【R24】，2026-12-20，PR #95）；v1.4【R25】已实现（2026-12-21 交付，待发版） |
| 最后更新 | 2026-12-21 |
| 功能类型 | 主数据类（聚合根=账号，被 S-02/S-04/D-01 以 ownerId/userId 引用；生命周期=启用/禁用，无审批流） |
| 管理模式 | MIXED（账号本体自管：注册/登录驱动；注册开关设置为托管：存储属 D-02 app_settings 单例，本模块每次请求读取，写侧为管理台治理接口）。【R20】隐私说明正文与版本随代码发布，不在运行时写入。【R23】邮件投递托管给 P-06（本模块决定何时发、发什么、什么语言）。【R24】邮件主题与正文改为经 P-06 渲染取值（模板机制属 P-06，发送时机仍属本模块，D140）。【R25】邮件通道的配置来源扩展为「后台配置优先、服务器环境变量兜底」——判定与投递仍托管给 P-06，本模块的 HTTP 契约不变 |
| 上游依据 | S-01 PRD v1.3（决策 D92~D102 + §5.14【R24】）；BA v1.5 §2.1.1；AA v1.6 §2.2.1 / §2.4.6；FL v1.8 §2.2.1.1 / §2.3.1.1 / §2.4.1.1；R20 安全与合规设计说明；【R23】用户裁定 D83~D87；【R24】用户裁定 D114~D119 与设计决策 D120~D124（AA v1.6 更新记录）、D142~D147（本文 §1.3 D26~D31 为其模块落点）；【R25】S-01 PRD v1.4 §5.12（决策 D189）、P-06 PRD v1.2 §5.9.5、P-06 API v1.2 §4.1.8（本文 §1.3 D33 为全局 D198 / D205 的模块落点） |
| 实现锚点 | `server/routes/auth.js`、`server/routes/admin.js:41-102`（注册开关两接口）、`server/lib/authPolicy.js`、`server/lib/password.js`、`server/lib/session.js`、`server/lib/authMiddleware.js`、`server/lib/rateLimits.js`、`server/index.js:122,131`（挂载） |
| 【R20】规划落点 | `server/lib/totp.js`、`server/lib/totpCrypto.js`、`server/lib/preloginTickets.js`、`server/lib/authGates.js`、`server/lib/privacyNotices.js`、`server/routes/privacy.js`、`server/scripts/reset-totp.js`；`server/.env.example` |
| 【R23】规划落点 | `server/lib/mailer.js`（nodemailer 封装与 SMTP 配置探测）、`server/routes/auth.js` 扩展（PASSWORD-RESET-REQUEST、PASSWORD-RESET-COMPLETE、EMAIL-REQUEST-VERIFICATION、EMAIL-VERIFY）、`server/lib/authGates.js` 放行清单 +2、`server/index.js`（users 部分唯一索引、新限流器挂载）、`server/.env.example`（SMTP_* 与新限流 env） |
| 【R24】规划落点 | `server/routes/auth.js` 扩展（REGISTER 可选 `email` 与占用预检、EMAIL-VERIFY 改令牌单因子）、`server/lib/authGates.js` 放行清单 +1（EMAIL-VERIFY 入 (b) 组）、`server/lib/rateLimits.js` 新增 registerEmail 限流器、`server/index.js` 新增 `emailPending.tokenHash` 部分索引、`server/.env.example`（registerEmail 限流 env）；投递调用点改经 `mailTemplates.renderMailMessage`（P-06 API v1.0 §4.1.4，D140） |
| 【R25】规划落点 | `server/routes/auth.js` 的四处 `mailer.isMailReady(` 调用点加 `await` 与 `appSettings` 实参（STATUS、REGISTER、PASSWORD-RESET-REQUEST、EMAIL-REQUEST-VERIFICATION——`server/routes/auth.js:217,235,863,1032`）；三处投递调用点不变（已传 `templates: appSettings`）；无新增文件、无新增环境变量、无新增限流器；判定与生效配置的实现在 P-06（`server/lib/mailSettings.js`，P-06 API v1.2 §4.1.8） |

## 1. 模块设计概述

### 1.1 业务背景及目标

系统全部业务资产（模板、比赛记录）按账号归属隔离，账号是全站操作的前提（BA 附录A「账号与准入 → 全部 L3」）。本模块解决「谁能进入系统」：

- 访客自行注册（注册关闭时收到 403 与关闭提示）；
- 已注册用户以用户名/口令登录，登录态经会话 Cookie 跨页面保持；
- 管理员经管理台开放/关闭公开注册（首个管理员账号不受开关影响）。
- 【R20】登录可在口令之外追加第二道验证（两步验证）：管理员账号必须使用，普通用户自愿；
- 【R20】使用系统之前向用户说明个人数据的收集与使用：注册须同意，已注册用户再次使用时须确认最新版本；
- 【R20】注册、登录、两步验证、隐私同意等事件写入审计日志（P-04）。
- 【R23】忘记口令的账号经两条通道找回：管理员签发一次性重置链接（签发接口在 D-01 A8，完成接口在本模块），或用已验证邮箱自助请求重置邮件；
- 【R23】登录用户可在设置页绑定并验证邮箱、可更换（一邮箱一账号）；验证邮件与重置邮件经 P-06 投递，未配置 SMTP 时邮件面整体收起。
- 【R24】邮件功能启用后，注册请求可带邮箱（选填）：填写即写候选子文档并发验证邮件（与设置页绑定同一模板同一路径），验证不依赖登录（任意浏览器点开链接即可）；验证之前账号照常使用、只是不能用邮箱找回；不填时注册的请求与响应和 v1.2 逐字节一致（R24 用户裁定 D118，修订 R23 D86「注册页不动」）。
- 【R25】STATUS 的 `mailReady` 自 v1.4 起表示「邮件功能已对用户开放」（= 发信服务已配置 **且** 现行隐私说明已覆盖邮箱）。本轮隐私说明不升版，字段恒为 false——用户侧邮件界面与三处邮件入口继续隐藏（用户裁定 D167）；发信服务改由管理员在后台配置（P-06-03），三条发信路径取生效配置（后台配置优先、服务器环境变量兜底），本模块的 HTTP 契约不变。

### 1.2 边界说明

| 方向 | 内容 |
|------|------|
| 做什么 | 注册、登录、退出、当前用户查询、注册状态查询；注册开关的管理侧读/写两接口（本表收录并详设，路由文件属治理面）；【R20】两步验证的登录校验与绑定管理；【R20】隐私说明读取与同意提交；【R20】登录后门控；【R23】忘记密码两接口（邮件自助请求、完成重置）与邮箱绑定两接口（发起验证、完成验证）；【R23】重置链接的签发归 D-01 A8（`POST /api/admin/password-reset/issue`），本模块只承载完成侧与令牌子文档语义；【R24】REGISTER 增可选 `email`（占用预检仅查已验证地址、按邮箱限流）、EMAIL-VERIFY 改令牌单因子（不再要求会话） |
| 不做什么 | 用户清单/禁用/角色/改密/删除（D-01 `server/routes/admin.js:112-241`）；app_settings 存储模式本身（D-02）；登录/注册端点的限流机制实现（P-02，本模块只挂载）；改密自助、验证码、OAuth、注册审批（PRD §3.2 不做）；【R20】两步验证的管理员重置（D-01 A7）；【R20】审计日志的存储与查询（P-04）；【R20】用户自助导出或删除数据；【R23】SMTP 投递实现与配置探测细节（P-06 `server/lib/mailer.js`，本模块只调用投递并获得成功/异常）；【R25】发信服务的配置界面、两级可用性的判定与缓存（P-06-03，本模块只调用 `isMailReady(appSettings)` 取第二级结果）；【R23】管理员签发接口（D-01 A8）；【R23】解绑邮箱（PRD §3.2） |
| 边界注记 | `GET/PUT /api/admin/settings/registration` 代码位于 `admin.js`（D-01/D-02 治理面路由文件），因业务语义属 S-01 注册准入控制（FL S-01-03），接口详设归本档；D-01 文档侧只作引用，不重复详设。【R20】隐私说明读取接口挂独立的 `/api/privacy` 前缀，语义属本模块的「隐私告知与同意」子模块（AA 2.2.1.5）。【R23】邮箱绑定两接口与密码两接口都是三段式（api-path-rules.md §2 第 2 条）；邮件的文案与语言属本模块业务规则，投递属 P-06（AA v1.4 §2.4.6，按平台支撑域约定不标注对 P-06 的调用关系） |

### 1.3 设计决策

| # | 决策 | 理由（实现注释原义） |
|---|------|---------------------|
| D1 | 注册开关三参判定 `isRegistrationOpen(userCount, allowRegistration, adminSetting)`：无用户恒开 → 管理台值覆盖 → env 回落（`server/lib/authPolicy.js:11-23`） | 全新部署绝不能被陈旧的「关闭」配置锁死；管理台未设置时与纯 env 行为逐字节兼容 |
| D2 | `/status` 与 `/register` 共用 `registrationState()` 快照（一次 `countDocuments` + 一次单例读取，`server/routes/auth.js:35-54`） | 「首用户角色判定」与「开关判定」共用同一快照，不可能不一致 |
| D3 | 登录失败统一 401「Invalid username or password」（`server/routes/auth.js:120-123`） | 不泄露账号是否存在 |
| D4 | 会话令牌 32 字节随机 hex，服务端仅存 SHA-256 散列（`server/lib/session.js:6-12,30-40`） | 明文令牌只存在于 Cookie；库泄露不可回放 |
| D5 | 注册开关单例用固定字符串 `_id='registration'`（`server/lib/authPolicy.js:1-4`） | 非二十四位 hex，天然唯一免索引，备份往返不变形 |
| D6 | status/logout/me 不限流，login/register 限流（`server/routes/auth.js:27-33`） | 被限流的客户端仍能干净退出；匿名口令校验与注册是滥用面 |
| D7 | 首个注册用户 role=admin，并附带迁移遗留模板（`server/routes/auth.js:88-103`） | 无人系统 bootstrap；迁移失败不阻塞注册 |
| 【R20】D8 | 口令通过后、二次验证完成前只签发预登录凭据，不建立会话（R20 D52） | 第二道验证未过就不应有会话 |
| 【R20】D9 | 登录后待办步骤按请求实时派生，由全局中间件强制；不写入会话记录（R20 D51） | 存量会话不改、不销毁也能被门控；直接调接口绕不过去 |
| 【R20】D10 | TOTP 用 RFC 6238 标准参数（30 秒、6 位、SHA-1），允许前后各一步；判定与「记录已用时间步」是一次条件更新（R20 D53） | 兼容主流验证器；同一时间步的口令至多成功一次 |
| 【R20】D11 | 密钥以 AES-256-GCM 加密，认证数据绑定账号 id；主密钥取自 `TOTP_SECRET_KEY`，未配置即停用两步验证（R20 D54） | 用户硬要求：不得静默降级为明文 |
| 【R20】D12 | 二次验证按账号限流：动态口令、恢复码与绑定确认共用同一个失败计数（R20 D56） | 分开计数，恢复码或绑定确认就成了并行的猜测通道 |
| 【R20】D13 | 管理两步验证需要「近期密码证明」；管理员不可关闭（R20 D57） | 防止借用未退出的设备绑定他人验证器或关闭第二道验证 |
| 【R20】D14 | 隐私说明由服务端内容模块下发，版本为常量；同意记录只存 `{version, consentedAt}`（R20 D61、D65） | 同意对象与说明版本一一对应；文本随代码受版本控制与审阅 |
| 【R20】D15 | 存量数据零迁移：新字段按需追加，不改写既有文档（R20 D62） | 对线上数据的不破坏约束 |
| 【R20】D16 | 注册同意随注册请求校验（`agree` 与 `privacyVersion`）（R20 D63） | 同意必须发生在建号之前，且由服务端判定 |
| 【R23】D17 | 找回令牌与邮箱验证候选都是账号上的子文档（`passwordReset`、`emailPending`），不建新集合；邮箱唯一性靠 `users.email.address` 部分唯一索引（R23 D92） | 单活动令牌的「再签发作废旧链接」就是子文档覆盖语义；一邮箱一账号由数据库兜底 |
| 【R23】D18 | 令牌 32 字节随机 hex、库存 SHA-256、24 小时有效、单次使用、完成即清除子文档（R23 D93） | 沿预登录凭据与会话令牌的既有机制（D4）；过期在校验时惰性判定，无定时任务 |
| 【R23】D19 | 邮件自助请求对「未命中账号」「命中账号」「投递异常」返回同一句成功响应；重置完成对无效/过期/已用统一 400（R23 D94，完成提示两通道合一为 D3 修订 D106） | 账号存在性不得通过响应差异泄露；完成接口在令牌未命中时无从区分通道，统一提示只有一句 |
| 【R23】D20 | 邮件语言随请求 `lng`（EP-I18N-01），缺失或非法回退 `en`（R23 D95） | 沿 PRIVACY-NOTICE 的 `resolveLang` 先例（`server/lib/privacyNotices.js:251-252`） |
| 【R23】D21 | SMTP 配置探测=`SMTP_HOST` 与 `SMTP_FROM` 齐备；未配置时邮件面整体收起、发送类接口 503（R23 D96） | 与 TOTP 主密钥未配置的降级方式（D11）同一模式：整体停用、绝不半可用 |
| 【R23】D22 | 绑定与换绑需近期密码证明（10 分钟窗口或请求带当前口令）（R23 D97） | 沿两步验证的密码证明先例（D13）：防借设备挂他人邮箱后经邮件通道接管 |
| 【R23】D23 | 门控归位：密码两接口入 GATE_EXEMPT 预登录组；邮箱两接口不入任何豁免（R23 D3 决策 D103） | 预登录接口不作用调用方会话（既有放行清单 (b) 组注释）；邮箱绑定是登录后功能，欠 `privacy_consent` 时拒绝才能保证邮箱审计事件记 IP 有同意依据（沿「先同意后绑定」逻辑，见 §3.5） |
| 【R23】D24 | 限流：忘记密码请求按 IP 与按归一化邮箱双键；发送验证邮件按账号；完成类接口与 A8 不限流（R23 D3 决策 D104） | 双键防邮件轰炸与批量探测；令牌高熵单次无暴力面（PRD §5.4【R23】） |
| 【R23】D25 | ME 响应新增自见字段 `email` 与 `emailPending`；`publicUser` 三字段不变（R23 D3 决策 D105） | 完整地址仅本人可见（PRD §7）；管理面只拿脱敏值（D-01 A1） |
| 【R24】D26 | REGISTER 增可选 `email`：填写时做地址校验与**占用预检（仅查已验证地址 `email.address`）**，命中即 409；待验证地址不占唯一性（多账号可同持同址候选）；不填时请求与响应和 v1.2 逐字节一致（R24 D129，全局 D142） | 用户裁定 D118；待验证候选本就不在部分唯一索引覆盖内（I14 语义自然延伸） |
| 【R24】D27 | REGISTER 的占用错误：409 `EMAIL_TAKEN`、message `This email is already in use`（R24 D143） | 裁定要求提示直白（「这个邮箱已被使用」）；泄露面（匿名探测某邮箱是否绑定）显式登记于 PRD §13 G-6，由 per-IP + per-邮箱双限流约束量级 |
| 【R24】D28 | REGISTER 增**按邮箱**限流：请求带邮箱时按归一化地址另计一桶（per-邮箱 5 次/3600s，EP-PROTECT-05 扩行 `registerEmail`；无论地址是否占用都计数）（R24 D144） | 防止同一地址被反复发信（裁定原文）；「无论占用与否都计数」沿 PASSWORD-RESET-REQUEST 的防探测口径（D19） |
| 【R24】D29 | EMAIL-VERIFY 改**令牌单因子**：不再要求与候选所属账号同源的会话——按 `emailPending.tokenHash` 定位账号；入 GATE_EXEMPT (b) 组（与 PASSWORD-RESET-COMPLETE 同型：动作作用于令牌所属账号，与调用方会话无关）（R24 D130，全局 D145；**修订 R23 D22/D109 的会话因子**） | 用户裁定「任意浏览器点开链接即可」；令牌投递到候选地址即邮箱控制权证明（24h、单次、只存哈希），会话因子对该证明无增益；发起侧（EMAIL-REQUEST-VERIFICATION）的口令证明不变——那是登录会话里的账号数据变更 |
| 【R24】D30 | users 新增部分索引 `{ 'emailPending.tokenHash': 1 }`（partialFilterExpression 字段存在）——EMAIL-VERIFY 按 tokenHash 单独查号（匿名、不限流），每次尝试必须是索引 seek（R24 D146；镜像 R23 M-6 的 `passwordReset.tokenHash` 先例） | 单因子化后查号不再带 `_id` 前置条件，沿用 M-6 的索引结论 |
| 【R24】D31 | 审计 `email_bind_requested`/`email_bind_completed` 的 `action` 扩第三值 `register`（EP-IDENT-11；来源注明是注册，不新增事件类型）（R24 D131，全局 D147） | 注册路径沿用既有验证邮件事件，仅扩来源标注 |
| 【R24】D32 | 两处投递调用点（EMAIL-REQUEST-VERIFICATION 与 PASSWORD-RESET-REQUEST 后台任务）改经 `mailTemplates.renderMailMessage` 取主题与正文（管理员可编辑模板；未编辑用默认=R23 §8.2/§8.3 文案）（P-06 API §4.1.4，全局 D140） | 模板机制属 P-06（D120 边界修订）；对外请求/响应契约与既有错误码不变 |
| 【R25】D33 | `mailReady` 的判据自 v1.4 起改为 P-06 的第二级判定「邮件功能已对用户开放」= `await mailer.isMailReady(appSettings)` = 发信服务已配置 **且** 现行隐私说明已覆盖邮箱；本轮后一项恒为否（隐私说明仍为 2026.11.1），字段恒为 false。三处用户侧邮件入口（PASSWORD-RESET-REQUEST、EMAIL-REQUEST-VERIFICATION、REGISTER 带 `email`）的 503 条件随之改述为「邮件功能未对用户开放」；HTTP 契约零变更。两条邮件通道的投递入口 `sendResetMail` / `sendVerificationMail` 签名与调用点不变，内部改为取生效配置（后台配置优先、服务器环境变量兜底；来源为后台配置时链接基址取其配置值）（全局 D198 / D202 / D205） | S-01 PRD v1.4 §5.12（D189，修订 R23 D110 / D96 的判据表述）；P-06 PRD v1.2 §5.9.5；`isMailReady()` 改异步后调用点必须加 `await`——漏写会把 Promise 当真值、503 判据失效（`server/routes/auth.js:217,235,863,1032`） |

逆向归档差异注记：S-01 PRD §8 表格中「管理台写开关 400 非布尔」与实现一致；PRD §6「无『清除回落 env』操作」与本档收录的 PUT 语义一致（无删除/清空端点，恢复 env 语义需手工删除 app_settings 文档，见 `server/.env.example` 注释）。

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 账号（用户） | 聚合根 | users 集合；`publicUser` 三字段对外表示（`server/lib/authPolicy.js:42-51`），其 id 即全域 ownerId |
| 登录会话 | 域内对象·实体 | sessions 集合；N:1 账号；随禁用/改密/删除被批量销毁（D-01 触发 `destroyUserSessions`） |
| 注册开关设置 | 关联领域对象（托管） | app_settings 单例 `_id='registration'`；存储属 D-02，本模块读（`registrationState`），写侧为本档 REG-PUT 接口 |
| 登录态（前端） | 过程数据（P2） | AuthContext 中 user/status 快照，派生自 /me 与 /status，不入领域 |
| 【R20】两步验证凭据 | 域内对象·值对象 | `users.totp` 子文档；1:1 属于账号；整体替换，解绑或重置即整体移除 |
| 【R20】隐私说明同意记录 | 域内对象·值对象 | `users.privacy` 子文档；每次同意整体替换 |
| 【R20】预登录凭据 | 过程数据（P7） | 进程内存；只能用于二次验证，不是会话 |
| 【R20】待办步骤 | 过程数据（P2） | 每次请求按账号状态派生的 `pending` 数组，不落库 |
| 【R23】已验证邮箱 | 域内对象·值对象 | `users.email` 子文档（address 归一化小写 + verifiedAt）；存在即已验证；地址部分唯一索引；完整地址仅本人可见 |
| 【R23】邮箱验证候选 | 域内对象·值对象 | `users.emailPending` 子文档（address、tokenHash、expiresAt、requestedAt）；存在期间已验证邮箱不变；完成即转正并清除；【R24】来源扩三处——设置页绑定（口令证明）、设置页换绑（口令证明）、注册时填写（无会话，来源记审计 action 不落子文档字段） |
| 【R23】密码重置令牌 | 域内对象·值对象 | `users.passwordReset` 子文档（tokenHash、channel、expiresAt、requestedAt）；单活动令牌，覆盖即作废；完成即清除并连带清除 `emailPending` |

子流程：【R20】登录（已启用的账号跨两次请求，从签发预登录凭据到其作废）；【R20】两步验证绑定（口令证明 → 待确认密钥 → 一次动态口令确认）；【R23】密码找回（签发/请求 → 令牌 → 完成重置，跨两次请求）；【R23】邮箱绑定/换绑（发起验证 → 令牌 → 完成验证）。注册、退出、管理台开关读写仍是聚合根上的直接操作。

### 1.5 上下文映射

| 外部上下文 | 关系 | 映射模式 |
|-----------|------|---------|
| D-02 系统配置（app_settings） | 读注册开关单例；REG-PUT 为其唯一写入口 | 遵奉者（直接读写标准单例） |
| D-01 权限与用户治理 | 消费 disabled/role 对登录的影响；禁用/改密/删除触发会话批量销毁 | 共享内核（users 集合同源） |
| S-02 / S-04 | 账号 id 作为 ownerId 落于模板/记录 | 共享内核（ownerId 语义全域一致） |
| P-02 接口防护 | login/register 挂载限流器，429+Retry-After | 遵奉者 |
| C-01~S-04 全部 L3 | 登录态是一切写操作前提（requireAuth） | 发布语言（401 'Authentication required' 统一契约） |
| 【R20】P-04 审计日志 | 注册、登录、两步验证、同意的写入点调用 `recordAudit`；向 P-04 提供 `consentOf()` 所依赖的版本常量 | 遵奉者 |
| 【R20】D-01（两步验证重置） | D-01 A7 移除 `totp` 子文档后，本模块的登录流程与门控自动按新状态执行 | 共享内核 |
| 【R23】P-06 邮件发送 | PASSWORD-RESET-REQUEST 与 EMAIL-REQUEST-VERIFICATION 调用投递（`mailer.send`），获得成功/异常；SMTP 配置探测结果驱动邮件面整体收起；【R24】两处投递的主题与正文改经 `mailTemplates.renderMailMessage` 取值（模板机制属 P-06，D140），注册时填写的邮箱共用同一渲染路径 | 遵奉者（本模块不含 SMTP 细节） |
| 【R23】D-01（密码重置链接签发） | D-01 A8 写入本模块定义的 `passwordReset` 子文档；完成接口按令牌匹配消费之；A8 签发不销毁会话、完成时销毁 | 共享内核（users 集合同源） |

## 2. 跨聚合根设计（裁剪：不适用）

本模块单一聚合根（账号），无跨聚合根约束/编排。注册开关设置是 D-02 存储上的关联领域对象（见 1.4），不构成本域聚合根；其与本域的一致性由「共用 `registrationState()` 快照」这一读侧编排保证（1.3-D2），无独立不变量与跨根事务。

## 3. 应用/基础设施层设计

### 3.1 接口规范

- 前缀与挂载：`/api/auth`（`server/index.js:122`）；注册开关两接口挂载于 `/api/admin`（`server/index.js:131`）。【R20】隐私说明与同意两个接口挂载于新前缀 `/api/privacy`。
- 路径风格：现网为 `/domain/action` 两段式（如 `/api/auth/register`）与 `/domain/resource/action`（如 `/api/admin/settings/registration`）混用，如实归档；G1-08 三段式对照见 §6 自检记录。【R20】新增接口一律三段式（api-path-rules.md §2 第 2 条）。
- 方法语义：GET 只读；POST 触发动作（register/login/logout）；PUT 写单例设置。
- 请求体：`application/json`（全局 `express.json({limit:'1mb'})`，`server/index.js:45`）。
- 响应包络：成功 `{success:true, data?}`；失败 `{success:false, message}`（`server/routes/auth.js:58,61` 等；无 code 字段——code 仅 configurations 路由使用，见 S-02 §3.4）。【R20】新增的机器可判别失败场景在失败包络上附加 `code` 字段（见 §3.4），`message` 仍是给用户看的单一事实源。
- 鉴权：全局 `attachUser` 由 Cookie 恢复 `req.user`（`server/lib/authMiddleware.js:27-34`）；会话 Cookie `dt_session` httpOnly（`server/lib/session.js:14-28`）。【R20】`attachUser` 另在请求上挂载两项内部数据供门控与两步验证使用：完整账号文档与当前会话的创建时间（不进入任何响应）。
- 用户类型标注：每接口在 §4.4 详情标注；「匿名」指无 Cookie 也可调用。

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| users / sessions / appSettings 集合（MongoDB） | 存储 | username 唯一索引、tokenHash 唯一索引、expiresAt TTL（`server/index.js:104-106`） |
| ALLOW_REGISTRATION env | 配置 | 仅 `'true'`/`'1'`（大小写不敏感）为真，其余含未设置为假（`server/lib/authPolicy.js:6-9`） |
| SESSION_COOKIE_NAME / SESSION_TTL_MS / COOKIE_SAMESITE / COOKIE_SECURE env | 配置 | 见 `server/.env.example`；TTL 默认 30 天 |
| P-02 rateLimits | 组件 | `createLoginRateLimiter` 15min/20 次、`createRegisterRateLimiter` 60min/10 次，env 可调（`server/lib/rateLimits.js:18-31`） |
| migrateLegacyConfigurations | 附带动作 | 仅首用户注册时触发；失败不阻塞注册（`server/routes/auth.js:98-103`） |
| bcryptjs | 库 | cost=12（`server/lib/password.js:4`） |
| 【R20】node:crypto | 库（内建） | AES-256-GCM、HMAC-SHA1、随机数、SHA-256、`timingSafeEqual`；不新增第三方依赖 |
| 【R20】TOTP_SECRET_KEY env | 配置 | 32 字节随机数的 base64；缺失或长度不符时两步验证停用（§3.4 配置项） |
| 【R20】TOTP_ATTEMPT_RATE_WINDOW_MS / MAX env | 配置 | 默认 900000 / 5 |
| 【R20】PRIVACY_RATE_WINDOW_MS / MAX env | 配置 | 默认 60000 / 60 |
| 【R20】P-02 按键尝试限流器 | 组件 | `createAttemptLimiter`（P-02 API v1.1 §4.4.1 L6），供 TOTP-VERIFY、TOTP-RECOVER、TOTP-CONFIRM 使用（同一账号共用计数） |
| 【R20】P-04 auditLog | 组件 | `recordAudit`、`consentOf`（P-04 API §4.4.2） |
| 【R23】nodemailer | 库（新增依赖） | 经 `server/lib/mailer.js` 封装；`SMTP_HOST` + `SMTP_FROM` 齐备**且** `PUBLIC_ORIGIN` 为合法来源即视为已配置（端口默认 587，账号密码可选；【R23 复查修订 M-4】邮件链接基址不信任请求 Host 头）；未配置时 `isMailReady()` 为 false，发送类接口 503。【R25 修订】自 v1.4 起配置来源为「后台保存的发信服务配置优先、上述环境变量兜底」（P-06-03）；`isMailReady(appSettings)` 表第二级「邮件功能已对用户开放」（异步，调用点加 `await`），本轮恒为 false、发送类接口恒 503 |
| 【R23】SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM env | 配置 | HOST 与 FROM 必配、其余可选（无鉴权中继兼容）；键清单入 `server/.env.example` 与部署文档 |
| 【R23】AUTH_PASSWORD_RESET_RATE_WINDOW_MS / MAX、AUTH_PASSWORD_RESET_EMAIL_RATE_WINDOW_MS / MAX、EMAIL_BIND_RATE_WINDOW_MS / MAX env | 配置 | 默认 3 600 000 ms；MAX 默认 10（per-IP）/ 5（per-邮箱）/ 5（per-账号）；见 §3.4 配置项表 |
| 【R24】AUTH_REGISTER_EMAIL_RATE_WINDOW_MS / MAX env | 配置 | 默认 3 600 000 ms / 5 次——REGISTER 带 `email` 时按归一化地址的限流键（EP-PROTECT-05 扩行 `registerEmail`；无论地址是否占用都计数，D28） |
| 【R24】mailTemplates.renderMailMessage | 组件（P-06） | 发信路径取主题与正文：注册验证邮件、设置页绑定验证邮件、邮件自助重置邮件三处共用渲染路径；模板未编辑用默认（R23 §8.2/§8.3 文案）、渲染失败回退默认（P-06 API v1.0 §4.1.4，D32/D140） |
| 【R25】mailer.isMailReady / sendResetMail / sendVerificationMail | 组件（P-06） | `isMailReady(appSettings)`：第二级判定（发信服务已配置且现行隐私说明已覆盖邮箱），STATUS 与三处用户侧邮件入口调用；两个发信函数签名与调用点不变，内部取生效配置（传输参数、`from`、链接基址——后台配置优先、环境变量兜底；P-06 API v1.2 §4.1.8，D33） |
| 【R23】PUBLIC_ORIGIN env | 邮件通道必填（A8 签发可选） | 两条邮件通道拼接链接基址的唯一来源（【R23 复查修订 M-4】合法来源：http(s)、主机名非空、除单个斜杠外无路径、无查询串与片段，非法视同未配置——请求 Host 头可被伪造）；A8 管理员签发不依赖它（缺省用请求 Host 头，签发人看到的就是自己请求的地址） |

### 3.3 权限模型

| 角色 | STATUS | REGISTER | LOGIN | LOGOUT | ME | REG-GET/PUT | 【R20】TOTP-VERIFY / RECOVER | 【R20】TOTP-STATUS / SETUP / CONFIRM | 【R20】TOTP-DISABLE | 【R20】PRIVACY-NOTICE | 【R20】PRIVACY-CONSENT | 【R23】PASSWORD-RESET-REQUEST | 【R23】PASSWORD-RESET-COMPLETE | 【R23】EMAIL-REQUEST-VERIFICATION | 【R24】EMAIL-VERIFY |
|------|--------|----------|-------|--------|----|------------|------------------------------|------------------------------------|---------------------|-----------------------|------------------------|------|------|------|------|
| 访客 | ✓ | ✓（受开关+限流；【R24】带邮箱时另按邮箱键计数） | ✓（受限流） | ✓ | ✗ 401 | ✗ 401（未登录）/403 | ✓（持有效预登录凭据） | ✗ 401 | ✗ 401 | ✓ | ✗ 401 | ✓（双键限流） | ✓（持有效令牌） | ✗ 401 | ✓（持有效令牌） |
| 注册用户 | ✓ | ✓（已有账号再注册走同一开关） | ✓ | ✓ | ✓ | ✗ 403 'Admin access required' | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓（受门控：欠待办步骤时 403 GATE_REQUIRED） | ✓（门控放行 (b) 组，D29） |
| 管理员 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ 403（管理员不可关闭） | ✓ | ✓ | ✓ | ✓ | ✓（受门控同左） | ✓（门控放行 (b) 组，D29） |

【R23】鉴权与门控逐接口：PASSWORD-RESET-REQUEST 与 PASSWORD-RESET-COMPLETE 为匿名预登录接口、入 GATE_EXEMPT (b) 组（无会话参与，门控无意义）；EMAIL-REQUEST-VERIFICATION 为会话接口、**不入任何豁免清单**——账号欠 `privacy_consent` 或 `totp_enroll` 时返回 403 GATE_REQUIRED（D23：先同意后绑定，邮箱审计事件记 IP 才有同意依据；与 TOTP-SETUP/CONFIRM「仅在不再欠 privacy_consent 时放行」同一逻辑，但邮箱绑定不是门控完成步骤，因此连 AFTER_CONSENT 条件豁免也不需要——待办清空后自然可用）。【R24 修订】EMAIL-VERIFY 自 v1.3 起改**令牌单因子**（匿名持有效令牌，D29）——动作作用于令牌所属账号而非调用方会话，与 PASSWORD-RESET-COMPLETE 同型，**入 GATE_EXEMPT (b) 组**（R23 时其「会话受门控」的口径随会话因子一并废止）。

数据权限：无 ownerId 维度（账号即身份本身）。管理接口数据权限 = 角色门槛（requireAuth+requireAdmin 双中间件，`server/routes/admin.js:38-39`；守卫测试 `server/routes/adminRoutes.test.js:120-125`）。【R20】两步验证接口只作用于当前登录账号，不接受指定账号的参数；预登录凭据只指向签发它的那个账号。

### 3.4 公共规范

**响应包络**：`{success:true, data}` / `{success:false, message}`；错误 message 为服务端单一事实源（英文）。【R20】失败包络可带可选的 `code` 字段（机器可判别原因，见下表），调用方据此分支，不解析 message。

**错误码语义表**（本模块全量；【R20】行为 v1.1 新增）：

| HTTP | 触发 | message | code | 锚点 |
|------|------|---------|------|------|
| 400 | 用户名格式不符 | `Username must be 3–32 characters: lowercase letters, numbers, underscore` | — | `server/lib/password.js:10-15` |
| 400 | 口令长度不符 | `Password must be 8–200 characters` | — | `server/lib/password.js:17-22` |
| 400 | 开关值非布尔 | `registrationOpen must be a boolean` | — | `server/routes/admin.js:78-81` |
| 401 | 登录凭证错误（不存在或口令错，统一） | `Invalid username or password` | — | `server/routes/auth.js:120-123` |
| 401 | 无有效会话访问 /me 或管理开关 | `Authentication required` | — | `server/routes/auth.js:151-154`；`server/lib/authMiddleware.js:36-49` |
| 403 | 注册关闭（且系统已有用户） | `Registration is closed` | — | `server/routes/auth.js:68-71` |
| 403 | 禁用账号登录 | `Account is disabled` | — | `server/routes/auth.js:124-127` |
| 403 | 非管理员访问注册开关 | `Admin access required` | — | `server/lib/authMiddleware.js:51-57` |
| 409 | 用户名已占用（归一后查重） | `Username already taken` | — | `server/routes/auth.js:82-86` |
| 429 | 限流命中（P-02 统一格式，含 Retry-After 头） | 限流器 JSON body | — | `server/lib/rateLimits.js:18-31` |
| 500 | 服务端异常 | error.message | — | `server/routes/auth.js:59-62` 等 |
| 【R20】400 | 注册未带同意 | `Privacy notice consent is required` | `PRIVACY_CONSENT_REQUIRED` | REGISTER |
| 【R20】409 | 所同意的说明版本不是当前版本（注册或确认） | `Privacy notice has been updated, please review and consent again` | `PRIVACY_NOTICE_UPDATED` | REGISTER、PRIVACY-CONSENT |
| 【R20】400 | 预登录凭据缺失、无效或过期 | `Verification session expired or invalid` | `TICKET_INVALID` | TOTP-VERIFY、TOTP-RECOVER |
| 【R20】400 | 动态口令不是 6 位数字 | `Verification code must be 6 digits` | — | TOTP-VERIFY、TOTP-CONFIRM |
| 【R20】400 | 恢复码格式不符 | `Recovery code must be 10 characters` | — | TOTP-RECOVER |
| 【R20】401 | 动态口令错误 | `Invalid verification code` | — | TOTP-VERIFY、TOTP-CONFIRM（两者响应都带 `data.attemptsRemaining`，且都计入该账号的尝试次数） |
| 【R20】401 | 恢复码错误或已用过 | `Invalid recovery code` | — | TOTP-RECOVER |
| 【R20】429 | 该账号 15 分钟内二次验证失败已达 5 次 | `Too many verification attempts, please try again later` | — | TOTP-VERIFY、TOTP-RECOVER、TOTP-CONFIRM（含 Retry-After） |
| 【R20】503 | 服务器未配置两步验证主密钥 | `Two-factor verification is unavailable` / `Two-factor authentication is not available on this server` | `TOTP_UNAVAILABLE` | LOGIN、TOTP-VERIFY、TOTP-STATUS 不报错（`available:false`）、TOTP-SETUP、TOTP-CONFIRM |
| 【R20】400 | 需要密码证明而未提供 | `Password is required to change two-factor settings` | `PASSWORD_REQUIRED` | TOTP-SETUP、TOTP-DISABLE |
| 【R20】400 | 密码证明不正确 | `Password is incorrect` | — | TOTP-SETUP、TOTP-DISABLE |
| 【R20】400 | 没有待确认的绑定，或已超过 10 分钟 | `Setup session expired, start again` | `SETUP_EXPIRED` | TOTP-CONFIRM |
| 【R20】400 | 未启用两步验证时尝试关闭 | `Two-factor authentication is not enabled` | — | TOTP-DISABLE |
| 【R20】403 | 管理员尝试关闭两步验证 | `Administrators cannot disable two-factor authentication` | — | TOTP-DISABLE |
| 【R20】403 | 会话仍有待办步骤时访问未放行的接口 | `Additional steps are required before continuing` | `GATE_REQUIRED` | §3.5 |
| 【R23】400 | 邮箱地址格式不符 | `Please enter a valid email address` | `EMAIL_FORMAT` | EMAIL-REQUEST-VERIFICATION、PASSWORD-RESET-REQUEST |
| 【R23】400 | 重置或验证链接无效、过期或已用（不区分具体原因） | `Reset link is invalid or expired, please contact the administrator or request a new email`／`Verification link is invalid or expired, request a new email from settings` | `LINK_INVALID` | PASSWORD-RESET-COMPLETE、EMAIL-VERIFY（两接口 message 各一句、code 共用；D106 就地修订：完成提示两通道合一，见 §6） |
| 【R23】409 | 邮箱已被其他账号使用（预检或并发兜底） | `This email is already in use by another account` | `EMAIL_TAKEN` | EMAIL-REQUEST-VERIFICATION（预检，候选保留）、EMAIL-VERIFY（部分唯一索引兜底，候选保留可换地址重发） |
| 【R23】503 | 服务器未配置 SMTP——【R25 修订】触发条件改述为「邮件功能未对用户开放」（P-06 第二级判定），message 与 code 不变 | `Email features are not available on this server` | `EMAIL_UNAVAILABLE` | PASSWORD-RESET-REQUEST、EMAIL-REQUEST-VERIFICATION（PASSWORD-RESET-COMPLETE 与 EMAIL-VERIFY 不发邮件，不受此影响） |
| 【R23】400 | 需要密码证明而未提供 | `Password is required to change email settings` | `PASSWORD_REQUIRED` | EMAIL-REQUEST-VERIFICATION（code 复用、message 独立） |
| 【R23】400 | 密码证明不正确 | `Password is incorrect` | — | EMAIL-REQUEST-VERIFICATION（口令证明先于限流执行，口令错误不消耗该账号的发送限额，见 §4.4 EMAIL-REQUEST-VERIFICATION 第 3 步注） |
| 【R23】500 | 验证邮件投递失败（SMTP 异常） | `Verification email could not be sent, please try again` | — | EMAIL-REQUEST-VERIFICATION（发送类失败如实报错，不作统一响应；候选已写入可重试，受每账号限流约束） |
| 【R23】429 | 忘记密码请求命中 IP 键或邮箱键 | 限流器 JSON body（P-02 统一格式，含 Retry-After） | — | PASSWORD-RESET-REQUEST（两键任一命中即 429） |
| 【R23】429 | 发送验证邮件超过每账号限额 | 同上 | — | EMAIL-REQUEST-VERIFICATION |
| 【R24】400 | 注册请求携带的邮箱格式不符 | `Please enter a valid email address` | `EMAIL_FORMAT` | REGISTER（校验规则复用 §4.4 EMAIL-REQUEST-VERIFICATION 第 2 步） |
| 【R24】409 | 注册请求的邮箱已是其他账号的**已验证**邮箱（占用预检） | `This email is already in use` | `EMAIL_TAKEN` | REGISTER（code 复用、message 独立——面向访客的直白提示，泄露面登记 PRD §13 G-6；待验证地址不触发占用，D27/D142） |
| 【R24】429 | 注册请求携带同一邮箱超过按邮箱限额（无论是否占用都计数） | 限流器 JSON body（P-02 统一格式，含 Retry-After） | — | REGISTER（per-邮箱键，EP-PROTECT-05 `registerEmail`；与既有 per-IP 注册限流叠加） |

【R20】状态码取舍：已登录情境下的「口令不对」「动态口令不对」用 400 或 401 而不用 403，是为了与既有前端行为对齐——axios 拦截器只对 401 做跳转，且这两类接口的调用带 `skipAuthRedirect`（S-01-account PageSpec §2）。前端不解析 message 做分支。

**枚举定义**（已登记入池 enum-pool.md，编号如下）：

| 枚举 | 池编号 | 值 | 说明 |
|------|-----|------|------|
| userRole | EP-IDENT-01 | `admin` / `user` | 账号角色；首用户必为 admin（`server/routes/auth.js:93`） |
| registrationSource | EP-IDENT-04 | `env` / `admin` | 注册开关当前生效来源（`server/routes/admin.js:49,58`） |
| accountLifecycle | EP-IDENT-03 | enabled / disabled | 账号启停二态（布尔字段 disabled，非独立枚举存储） |
| 【R20】loginStatus | EP-IDENT-08 | `ok` / `totp_required` | LOGIN 响应的 `data.status` |
| 【R20】authGate | EP-IDENT-07 | `privacy_consent` / `totp_enroll` | `pending` 数组与门控拒绝响应的元素，顺序固定 |
| 【R20】totpMethod | EP-IDENT-05 | `code` / `recovery_code` | 二次验证方式；写入审计事件 `totp_failed` |
| 【R20】totpChannel | EP-IDENT-06 | `self` / `forced_enrollment` / `admin` / `cli` | 绑定、解绑、重置的渠道；写入审计事件 |
| 【R20】consentChannel | EP-IDENT-09 | `register` / `login_gate` | 同意来自注册页还是确认页 |
| 【R20】loginFailureReason | EP-AUDIT-03 | `invalid_credentials` / `account_disabled` | 审计事件 `login_failed` 的原因 |
| 【R20】lng | EP-I18N-01 | `en` / `fr-CA` / `zh-Hans` | PRIVACY-NOTICE 的 `lng` 参数与响应字段 |
| 【R23】passwordResetChannel | EP-IDENT-10 | `admin` / `email` / `script` | 重置通道；`passwordReset.channel` 子文档只取 `admin`/`email`（签发通道），审计 `password_reset_completed.detail.channel` 三值都可能（完成时的实际途径） |
| 【R23】emailBindAction | EP-IDENT-11 | `bind` / `change`；【R24】扩第三值 `register`（注册时填写邮箱并发验证邮件——沿用既有两事件注明来源，不新增事件类型，D31/D147） | 邮箱首次绑定还是更换还是注册时填写；审计 `email_bind_requested`、`email_bind_completed` 的 `detail.action`；EMAIL-REQUEST-VERIFICATION 的响应 `data.action` 只取 `bind`/`change`（该接口没有注册来源） |

**配置项**：ALLOW_REGISTRATION、SESSION_COOKIE_NAME、SESSION_TTL_MS、COOKIE_SAMESITE、COOKIE_SECURE、AUTH_LOGIN_RATE_WINDOW_MS/MAX、AUTH_REGISTER_RATE_WINDOW_MS/MAX（`server/.env.example`）。【R20】新增：

| 配置项 | 必填 | 默认 | 未配置时的行为 |
|--------|------|------|---------------|
| TOTP_SECRET_KEY | 启用两步验证必填 | 无 | 启动时 `console.error` 报错；TOTP-SETUP、TOTP-CONFIRM 返回 503；已启用账号登录时在口令通过后得到 503（不退回仅口令）；`pending` 不含 `totp_enroll`（管理员的强制绑定暂不生效）；TOTP-STATUS 返回 `available:false`，管理后台据此显示提示 |
| TOTP_ATTEMPT_RATE_WINDOW_MS | 否 | 900000 | 用默认值 |
| TOTP_ATTEMPT_RATE_MAX | 否 | 5 | 用默认值 |
| PRIVACY_RATE_WINDOW_MS | 否 | 60000 | 用默认值 |
| PRIVACY_RATE_MAX | 否 | 60 | 用默认值 |
| 【R23】SMTP_HOST | 邮件功能必填 | 无 | `isMailReady()` 为 false：PASSWORD-RESET-REQUEST、EMAIL-REQUEST-VERIFICATION 返回 503（code `EMAIL_UNAVAILABLE`）；设置页不显示邮箱一栏、绑定引导提示不出现、忘记密码页只显示联系管理员说明；管理员签发链接不受影响。【R25 修订】自 v1.4 起本键与下列 `SMTP_*`、`PUBLIC_ORIGIN` 退为兜底——没有后台保存的发信服务配置（P-06-03）时才生效，键名与取值不变；本行的「为 false」指第二级判定 |
| 【R23】SMTP_FROM | 邮件功能必填 | 无 | 同上（与 HOST、PUBLIC_ORIGIN 三者齐备即视为已配置；缺一视同未配置） |
| 【R23】SMTP_PORT / SMTP_USER / SMTP_PASS | 否 | 587 / 无 / 无 | 端口用默认；账号密码缺省即无鉴权（内网中继兼容） |
| 【R23】AUTH_PASSWORD_RESET_RATE_WINDOW_MS / MAX | 否 | 3600000 / 10 | 用默认值（忘记密码请求 per-IP） |
| 【R23】AUTH_PASSWORD_RESET_EMAIL_RATE_WINDOW_MS / MAX | 否 | 3600000 / 5 | 用默认值（忘记密码请求 per-归一化邮箱；无论地址是否命中账号都计数，避免通过计数差异探测存在性） |
| 【R23】EMAIL_BIND_RATE_WINDOW_MS / MAX | 否 | 3600000 / 5 | 用默认值（发送验证邮件 per-账号） |
| 【R24】AUTH_REGISTER_EMAIL_RATE_WINDOW_MS / MAX | 否 | 3600000 / 5 | 用默认值（REGISTER 带 `email` 时按归一化地址计数；无论地址是否被占用都计数，防止同一地址被反复发信——D28） |
| 【R23】PUBLIC_ORIGIN | 邮件功能必填（A8 可选） | 无 | 两条邮件通道的链接基址，只认此配置不认请求 Host 头（【R23 复查修订 M-4】伪造 Host 可把邮件链接指到别处）；非法格式视同未配置。A8 签发链接缺省用请求 Host 头。【R25 修订】自 v1.4 起退为兜底：来源为后台保存的发信服务配置时，两条邮件通道的链接基址取该配置里的站点链接基址（同样不认请求 Host 头）；A8 签发链接的规则不变、不读后台配置 |

主密钥的校验规则：base64 解码后必须恰好 32 字节，否则视同未配置。服务启动时校验一次并缓存结果。

### 3.5 【R20】登录后门控（enforceGates）

**待办步骤的派生**（`pendingGates(userDoc)`，`server/lib/authGates.js`）：

| 顺序 | 步骤 | 触发条件 | 完成条件 |
|------|------|---------|---------|
| 1 | `privacy_consent` | `userDoc.privacy?.version !== PRIVACY_NOTICE_VERSION` | PRIVACY-CONSENT 成功（或注册时已带同意） |
| 2 | `totp_enroll` | `userDoc.role === 'admin'` 且 `userDoc.totp?.enabled !== true` 且服务已配置主密钥 | TOTP-CONFIRM 成功 |

- 每次请求派生，不落库。`/me` 与登录类成功响应里的 `pending` 即此数组；为空表示可以直接使用。
- 步骤 1 先于步骤 2：确认隐私说明之后才做绑定，绑定事件的审计才有记录 IP 的依据。这条顺序由接口层保证：账号仍欠 `privacy_consent` 时，两个绑定接口与其余业务接口一样被门控拒绝（403 GATE_REQUIRED），不会因为带了正确密码而放行。

**中间件**：`enforceGates` 在 `attachUser` 之后、所有业务路由之前挂载。

```
放行清单（其余 /api/* 一律受门控约束）：
  POST /api/auth/logout
  GET  /api/auth/me
  GET  /api/auth/totp/status
  GET  /api/privacy/notices/current      （匿名接口，本身不受门控影响，列出以示完整）
  POST /api/privacy/consent/accept
  【R23】以下两项为预登录接口、不作用调用方会话，入 (b) 组无条件放行（D23）：
  POST /api/auth/password/request-reset
  POST /api/auth/password/reset
  【R24】以下一项自 v1.3 起入 (b) 组（改令牌单因子后与 PASSWORD-RESET-COMPLETE 同型：动作作用于令牌所属账号，与调用方会话无关——修订 R23 时其「会话受门控」的口径，D29）：
  POST /api/auth/email/verify
  以下两项仅在账号不再欠 privacy_consent 时放行（步骤有先后）：
  POST /api/auth/totp/setup
  POST /api/auth/totp/confirm
```

【R23】邮箱发起接口（`/api/auth/email/request-verification`）**不在任何放行清单内**：会话欠 `privacy_consent` 或 `totp_enroll` 时与其他业务接口一样返回 403 GATE_REQUIRED（D23，理由见 §3.3 注）。【R24】`/api/auth/email/verify` 已移入 (b) 组（见上）。

判定：请求带有会话（`req.user` 存在）、`pending.length > 0`、且不在放行清单内（`totp/setup`、`totp/confirm` 两项另以不欠 `privacy_consent` 为条件）→ 403 `{success:false, code:'GATE_REQUIRED', message:'Additional steps are required before continuing', gates:[...]}`。没有会话的请求不受影响，仍按各自规则得到 401、403 或正常响应。

**对存量会话的含义**：部署不销毁任何会话。已登录用户下一次请求（加载新前端时调用 `/me`）即得到 `pending`，前端据此进入引导页（S-01-account PageSpec §4）。

## 4. 聚合根详细设计

### 4.1 领域模型

**管理模式声明**：MIXED——账号本体自管（注册/登录驱动写入）；注册开关设置托管（D-02 单例存储，管理台写入，本模块运行时读取）。二者不共表：托管数据在 app_settings，权限管控以 requireAdmin 替代模式字段（Step 2.3 规约）。

**表结构组合**（MongoDB，无关系外键）：

users（聚合根存储）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| _id | ObjectId | — | 即 publicUser.id（字符串化后为全域 ownerId） |
| username | string | 归一（trim+小写）后唯一（唯一索引 `server/index.js:104`） | `^[a-z0-9_]{3,32}$`（`server/lib/password.js:3`） |
| passwordHash | string | bcrypt cost=12 | 不出域，任何响应不返回 |
| role | string | userRole 枚举 | 首用户 admin，其余 user |
| disabled | boolean | 缺省 false（写入时显式 false） | 禁用即拒登（中间件层 `server/lib/authMiddleware.js:20-22`） |
| createdAt | number | epoch-ms | 审计 |
| 【R20】totp | object（可选） | 见下表 | 两步验证凭据；不存在即未绑定 |
| 【R20】privacy | object（可选） | `{version: string, consentedAt: Date}` | 隐私说明同意记录；不存在即从未同意 |
| 【R23】email | object（可选） | 见下表 | 已验证邮箱；不存在即未绑定。address 部分唯一索引（§5.3） |
| 【R23】emailPending | object（可选） | 见下表 | 验证中的候选地址与令牌；不存在即无在途验证 |
| 【R23】passwordReset | object（可选） | 见下表 | 活动重置令牌；不存在即无活动链接 |

【R20】`users.totp` 子文档：

| 字段 | 类型 | 说明 |
|------|------|------|
| enabled | `true` | 已启用 |
| secretEnc | string | 密钥的 AES-256-GCM 密文（base64url，20 字节明文对应 20 字节密文） |
| iv | string | 本次加密的 12 字节随机初始向量（base64url） |
| authTag | string | 16 字节认证标签（base64url） |
| boundAt | Date | 最近一次绑定确认成功的时间 |
| lastUsedStep | number | 最近一次成功使用的 TOTP 时间步；防重放 |
| recoveryCodeHashes | string[] | 未使用的恢复码散列（SHA-256 hex）；用一个少一个；无重复 |
| pending | object（可选） | 待确认的绑定 `{secretEnc, iv, authTag, expiresAt}`；确认成功后整体被新的启用态替换，过期后由下一次 TOTP-SETUP 覆盖 |

- 加密的认证数据（AAD）为字符串 `totp:<账号 id>`。密文换到别的账号上解密必失败。
- 明文密钥只出现在 TOTP-SETUP 的响应里，明文恢复码只出现在 TOTP-CONFIRM 的响应里；都不写日志、不落库。
- 字段名不以 `Id` 结尾且不存放 24 位 hex 字符串，备份脚本的 `reviveDeep` 不会误改它们。

【R23】`users.email` 子文档（已验证邮箱）：

| 字段 | 类型 | 说明 |
|------|------|------|
| address | string | 归一化小写地址；users 集合部分唯一索引（§5.3），一邮箱最多一个账号 |
| verifiedAt | Date | 验证完成时间；换绑生效时刷新 |

- 子文档存在 ⇔ 已验证；「验证中」的候选在 `emailPending`，不存在「未验证地址挂在账号上」的状态。
- 完整地址只出现在本账号自己的 ME 响应与设置页；`publicUser`、D-01 A1（只有 `emailMasked`）都不含完整值。

【R23】`users.emailPending` 子文档（验证中的候选）：

| 字段 | 类型 | 说明 |
|------|------|------|
| address | string | 候选地址（归一化小写）；未确认前不属于账号的已验证数据，不进任何管理面响应 |
| tokenHash | string | 一次性验证令牌的 SHA-256 hex；明文令牌只在验证邮件链接里出现一次 |
| expiresAt | Date | 发起 + 24 小时（EMAIL_VERIFY_TTL_MS） |
| requestedAt | Date | 发起时间 |

【R23】`users.passwordReset` 子文档（活动重置令牌）：

| 字段 | 类型 | 说明 |
|------|------|------|
| tokenHash | string | 一次性重置令牌的 SHA-256 hex；明文令牌只在签发响应（D-01 A8）或重置邮件链接里出现一次 |
| channel | string | EP-IDENT-10 的子集：`admin`｜`email`（签发通道；`script` 不经子文档——脚本直接改口令并清除本子文档） |
| expiresAt | Date | 签发 + 24 小时（PASSWORD_RESET_TTL_MS） |
| requestedAt | Date | 签发时间 |

- 单活动令牌：再签发（任一通道）即 `$set` 覆盖，旧链接自然作废；完成即随口令更新一并 `$unset`。
- 【R23】备份恢复注意：`restoreInto()` 的日期还原清单需补 users 的两处 `expiresAt` 与 `verifiedAt`（沿 P-04 §5.6 修复先例——字符串日期会让过期比较失效）。

sessions（域内实体存储）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| tokenHash | string | SHA-256 hex，唯一索引（`server/index.js:105`） | 明文令牌不落库 |
| userId | ObjectId | — | N:1 账号 |
| createdAt / expiresAt | Date | expiresAt TTL 索引（`server/index.js:106`） | TTL 默认 30 天；【R20】`createdAt` 另用于「近期密码证明」判定 |

app_settings 注册开关单例（托管，存储属 D-02）：

| 字段 | 类型 | 说明 |
|------|------|------|
| _id | string | 固定 `'registration'`（REGISTRATION_SETTING_ID，`server/lib/authPolicy.js:4`） |
| registrationOpen | boolean | 管理台写入值 |
| updatedAt | number | epoch-ms |
| updatedBy | string\|null | 最后修改管理员用户名（`server/routes/admin.js:82-88`） |

【R20】预登录凭据（进程内存，不落库）：`Map<ticketHash, {userId, expiresAt}>`。`ticketHash` 是凭据明文的 SHA-256；凭据明文为 32 字节随机数的 hex，只在 LOGIN 的响应里出现一次。懒清理：每次签发或消费时顺带移除已过期的条目。进程重启即清空，用户回到口令步骤重新登录即可。

**领域对象及角色**：账号=聚合根；登录会话=域内实体（独立标识 tokenHash，生命周期依附账号）；注册开关设置=关联领域对象（1.4）；【R20】两步验证凭据与同意记录=账号聚合内的值对象（整体替换）。

**不变量**：

| # | 不变量 | 强制点 |
|---|--------|--------|
| I1 | username 归一后全域唯一 | 唯一索引 + 预查重 409（`server/routes/auth.js:82-86`） |
| I2 | role ∈ {admin, user}；系统无用户时新注册必为 admin | `server/routes/auth.js:88-96` |
| I3 | 口令仅以 bcrypt(12) 散列存在 | `server/lib/password.js:24-26` |
| I4 | 禁用账号不产生/不恢复登录态 | 登录 403（`auth.js:124-127`）+ 中间件拒载（`authMiddleware.js:20-22`） |
| I5 | 会话校验先验过期再验用户存在与启用 | `server/lib/authMiddleware.js:11-22` |
| I6 | 开关判定优先级：userCount=0 恒开 > adminSetting!==undefined 取布尔 > env 布尔 | `server/lib/authPolicy.js:11-23` |
| 【R20】I7 | `totp.enabled` 为 true 时 `secretEnc`、`iv`、`authTag`、`boundAt` 齐全；明文密钥不出现在任何存储或日志中 | TOTP-CONFIRM 的写入结构；TOTP-SETUP、TOTP-CONFIRM 的响应不记日志 |
| 【R20】I8 | 服务未配置有效主密钥时，不写入任何 `totp` 字段，不签发预登录凭据 | TOTP-SETUP、TOTP-CONFIRM 先判 `totpReady`；LOGIN 在签发凭据前判 |
| 【R20】I9 | 每个恢复码至多成功使用一次 | `recoveryCodeHashes` 无重复；使用走条件 `$pull`，修改数为 0 即失败 |
| 【R20】I10 | 同一时间步的动态口令至多成功一次；`lastUsedStep` 单调不减 | TOTP-VERIFY 的条件更新（修改数为 0 即失败） |
| 【R20】I11 | 管理员账号不会经本模块被解绑 | TOTP-DISABLE 对 `role='admin'` 返回 403 |
| 【R20】I12 | 二次验证完成之前不存在该次登录的会话 | LOGIN 对已启用账号不调用 `createSession`；只有 TOTP-VERIFY、TOTP-RECOVER 成功后才调用 |
| 【R20】I13 | 同意记录只表示「同意过某个版本」；是否有效只看版本是否等于当前版本 | `pendingGates` 与 `consentOf` 用同一比较 |
| 【R23】I14 | `email.address` 归一化小写后全域唯一 | 部分唯一索引（§5.3）+ 写时预检 409（EMAIL-REQUEST-VERIFICATION；预检排在每账号限流之后，409 消耗配额——【R23 复查修订 M-3】，防登录用户不限次探测地址占用）+ 完成时索引兜底 409（EMAIL-VERIFY） |
| 【R23】I15 | `email` 子文档存在 ⇔ 该账号有已验证邮箱；验证期间旧地址不变 | EMAIL-VERIFY 只在候选转正时写入；`emailPending` 存在不触碰 `email` |
| 【R23】I16 | `passwordReset` 与 `emailPending` 每账号至多一个、库中只有令牌哈希、单次使用、完成即清除 | 子文档 `$set` 覆盖；条件更新修改数为 0 即失败（沿 I9/I10 的条件更新模式） |
| 【R23】I17 | 口令重置完成同时清除 `emailPending` | PASSWORD-RESET-COMPLETE 的同一次 `$unset`（组合防护：凭据级事件使在途邮箱变更一并失效，防「先挂验证链接、后完成重置接管」） |
| 【R23】I18 | 未配置 SMTP（或 `PUBLIC_ORIGIN` 不是合法来源，M-4）时不发送任何邮件、不写入任何令牌子文档 | PASSWORD-RESET-REQUEST、EMAIL-REQUEST-VERIFICATION 先判 `isMailReady()`（沿 I8 模式）；PASSWORD-RESET-COMPLETE 与 EMAIL-VERIFY 不依赖 SMTP（D-01 A8 签发与管理员链接照常） |
| 【R23】I19 | 明文令牌与邮箱全文不出现在任何日志；审计只记脱敏地址 | 响应不记日志；审计 detail 只允许 `maskedAddress`（P-04 写入器校验） |

**领域服务**：

| 服务 | 文件 | 职责 |
|------|------|------|
| password | `server/lib/password.js` | normalizeUsername / validateUsername / validatePassword / hashPassword / verifyPassword |
| authPolicy | `server/lib/authPolicy.js` | isRegistrationOpen / parseAllowRegistration / publicUser / resolveOwnerId / canAccessConfig / REGISTRATION_SETTING_ID |
| session | `server/lib/session.js` | generateSessionToken / hashSessionToken / getCookieOptions / createSession / destroySession / destroyUserSessions |
| authMiddleware | `server/lib/authMiddleware.js` | attachUser / requireAuth / requireAdmin / loadUserFromRequest |
| 【R20】totp | `server/lib/totp.js` | generateSecret / toBase32 / hotp / findMatchingStep / buildOtpauthUri / generateRecoveryCodes / hashRecoveryCode / normalizeRecoveryCode |
| 【R20】totpCrypto | `server/lib/totpCrypto.js` | isTotpReady / encryptSecret(userId, secret) → {iv, secretEnc, authTag} / decryptSecret(userId, enc) → Buffer |
| 【R20】preloginTickets | `server/lib/preloginTickets.js` | issue(userId) → ticket / resolve(ticket) → userId 或 null / revoke(ticket) |
| 【R20】authGates | `server/lib/authGates.js` | pendingGates(userDoc) / enforceGates 中间件 |
| 【R20】privacyNotices | `server/lib/privacyNotices.js` | PRIVACY_NOTICE_VERSION / getNotice(lng) / SUPPORTED_LNGS |
| 【R23】mailer | `server/lib/mailer.js` | isMailReady() / sendVerificationMail({to, lng, token}) / sendResetMail({to, lng, token})——nodemailer 封装；SMTP 配置探测；纯文本三语模板（文案属本模块业务规则，P-06 只投递） |
| 【R23】resetTokens | `server/lib/resetTokens.js`（规划名） | issueToken() → 32 字节 hex / hashToken(token) → SHA-256 hex / maskEmail(address) → `a***@example.com`——重置与验证令牌共用；maskEmail 亦供审计调用点使用 |
| 【R20】auditLog（属 P-04） | `server/lib/auditLog.js` | recordAudit / consentOf |

**业务常量**：USERNAME_RE=`^[a-z0-9_]{3,32}$`；BCRYPT_ROUNDS=12；SESSION_TTL_MS 默认 30 天；口令 8–200 字符。【R20】新增：

| 常量 | 值 | 说明 |
|------|-----|------|
| TOTP_STEP_SECONDS | 30 | RFC 6238 步长 |
| TOTP_DIGITS | 6 | 口令位数 |
| TOTP_WINDOW_STEPS | 1 | 允许前后各一步 |
| TOTP_SECRET_BYTES | 20 | 密钥长度（160 位）；Base32 编码后 32 字符 |
| OTPAUTH_ISSUER | `Debate Timer` | otpauth 链接里的 issuer 与标签前缀 |
| TICKET_TTL_MS | 300000 | 预登录凭据有效期 |
| PENDING_ENROLL_TTL_MS | 600000 | 待确认绑定的有效期 |
| RECENT_PASSWORD_WINDOW_MS | 600000 | 近期密码证明窗口 |
| RECOVERY_CODE_COUNT | 10 | 恢复码个数 |
| RECOVERY_CODE_LENGTH | 10 | 每个恢复码的字符数 |
| RECOVERY_ALPHABET | `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` | 32 字符，去掉 0、O、1、I |
| MAX_TICKETS | 10000 | 预登录凭据表上限；超过时先清过期项，仍超过则移除最早到期的 |
| 【R23】PASSWORD_RESET_TTL_MS | 86400000 | 重置令牌有效期（24 小时，用户裁定） |
| 【R23】EMAIL_VERIFY_TTL_MS | 86400000 | 邮箱验证令牌有效期（24 小时，与重置令牌同参） |
| 【R23】RESET_TOKEN_BYTES | 32 | 令牌长度（同会话令牌 D4）；hex 编码 64 字符 |

标签池：无（本模块无标签体系）。

### 4.2 状态模型

无多状态业务单据（主数据类的数据生命周期即账号启用/禁用二态，禁用侧写操作归 D-01）：

```
账号: enabled --D-01 禁用--> disabled --D-01 恢复--> enabled
      （disabled 期间: 登录 403;既有会话被 D-01 批量销毁,attachUser 拒载）
```

注册开关来源态（运行时判定，非存储状态机）：

```
未设置(source=env) --REG-PUT--> 已设置(source=admin)
已设置 --再次 REG-PUT--> 已设置(覆盖值;本版本无清除操作)
判定优先级恒为: userCount=0 恒开 > 存储值 > env
```

无驳回/撤回、无状态历史（开关单例仅存最后一次 updatedAt/updatedBy，PRD §11 如实记录）。

【R20】登录流程（v1.1 新增）：

```
口令步骤 ──口令错误──────────────→ 结束（401；审计 login_failed）
         ──账号已禁用────────────→ 结束（403；审计 login_failed）
         ──未启用两步验证────────→ 会话已建立
         ──已启用两步验证────────→ 二次验证步骤（预登录凭据 5 分钟）
                                      ──动态口令或恢复码正确──→ 会话已建立
                                      ──错误（15 分钟内 <5 次）→ 停留（401）
                                      ──第 5 次失败────────────→ 结束（429）
                                      ──凭据过期────────────────→ 结束（400）

会话已建立 → pending = [privacy_consent?, totp_enroll?] → pending 为空 → 正常使用
```

【R20】两步验证绑定状态（v1.1 新增）：

```
未绑定 ──TOTP-CONFIRM（self / forced_enrollment）──→ 已启用
已启用 ──TOTP-SETUP + TOTP-CONFIRM（rebind）──→ 已启用（新密钥、新恢复码）
已启用 ──TOTP-DISABLE（仅普通用户）／D-01 A7 重置／服务器脚本重置──→ 未绑定
```

触发角色：绑定、重新绑定、关闭=账号本人（关闭仅普通用户）；重置=管理员或服务器脚本。

【R23】密码重置令牌状态（v1.2 新增；每账号至多一个活动令牌，到期校验时惰性判定）：

```
无令牌 ──D-01 A8 签发 / PASSWORD-RESET-REQUEST 命中账号──→ 活动（24 小时）
活动 ──PASSWORD-RESET-COMPLETE（令牌匹配且未过期）──→ 清除（口令更新、全部会话销毁、emailPending 一并清除）
活动 ──任一通道再签发──→ 活动（$set 覆盖，旧链接作废）
活动 ──到期后使用──→ 400 LINK_INVALID（惰性清除）
```

【R23】邮箱绑定状态（v1.2 新增；【R24】入口扩注册路径、完成改单因子）：

```
未绑定 ──EMAIL-REQUEST-VERIFICATION（口令证明 + 预检 409）──→ 验证中（emailPending，24 小时）
未绑定 ──【R24】REGISTER 带 email（占用预检仅查已验证地址；无会话）──→ 验证中（来源 register，验证邮件响应后投递）
验证中 ──EMAIL-VERIFY（令牌匹配且未过期 + 索引兜底；【R24】不再要求会话）──→ 已验证（email 写入）
已验证 ──EMAIL-REQUEST-VERIFICATION（口令证明）──→ 验证中（旧地址持续有效，仍可用于自助找回）
已验证 ──换绑 EMAIL-VERIFY──→ 已验证（地址整体替换、verifiedAt 刷新）
验证中 ──重新发起──→ 验证中（覆盖）
验证中 ──到期后使用 / 口令被重置──→ 回到发起前状态（清除；已验证账号保持不变）
```

### 4.3 子流程设计

v1.0 结论：无独立生命周期的过程。首用户注册时的遗留模板迁移为附带动作而非子流程——无独立 I/O 契约，失败静默不阻塞注册（`server/routes/auth.js:98-103`）。

【R20】v1.1 新增两个子流程：

| 子流程 | 触发条件 | 输入 | 输出 | 输出写入 |
|--------|---------|------|------|---------|
| 登录（含二次验证） | 已启用两步验证的账号口令通过 | 预登录凭据 + 动态口令或恢复码 | 登录会话 | sessions 集合（insertOne）；内存凭据表（移除）；恢复码走 `$pull`；动态口令走 `lastUsedStep` 条件更新 |
| 两步验证绑定 | 用户开始绑定，或管理员进入强制引导 | 口令证明 → 待确认密钥 → 一次动态口令 | 已启用的 `totp` 子文档、10 个恢复码明文（仅一次） | users 集合（`totp` 整体替换） |
| 【R23】密码找回（两通道） | 账号持有人忘记口令 | 通道一：D-01 A8 指定目标签发（管理员转交）；通道二：address + lng（邮件自助） | 新口令生效、该账号全部会话销毁、在途邮箱验证候选清除 | users（`passwordHash`、`passwordReset`）、sessions（deleteMany） |
| 【R23】邮箱绑定 / 换绑 | 登录用户发起（口令证明）；【R24】注册时填写（无会话，占用预检 + 按邮箱限流承担防护） | 候选地址 | 已验证邮箱写入或替换 | users（`email`、`emailPending`） |

### 4.4 接口设计

**接口清单**：

| # | 编码 | 方法 | 路径 | 鉴权 | 用户类型 | 限流 | 说明 |
|---|------|------|------|------|---------|------|------|
| 1 | STATUS | GET | `/api/auth/status` | 匿名 | 访客+全部 | 不限 | 注册状态查询 |
| 2 | REGISTER | POST | `/api/auth/register` | 匿名 | 访客 | 10 次/60min/IP；【R24】带 `email` 时另按归一化邮箱 5 次/3600s（`registerEmail`，无论占用与否都计数） | 注册并自动登录【v1.1 变更】【v1.3 请求体增可选 `email`】 |
| 3 | LOGIN | POST | `/api/auth/login` | 匿名 | 访客/注册用户/管理员 | 20 次/15min/IP | 登录【v1.1 变更】 |
| 4 | LOGOUT | POST | `/api/auth/logout` | Cookie 可选 | 全部 | 不限 | 退出并销毁会话 |
| 5 | ME | GET | `/api/auth/me` | 会话 | 注册用户/管理员 | 不限 | 当前登录用户【v1.1 变更】 |
| 6 | REG-GET | GET | `/api/admin/settings/registration` | requireAuth+requireAdmin | 管理员 | 无 | 读注册开关（来源语义） |
| 7 | REG-PUT | PUT | `/api/admin/settings/registration` | requireAuth+requireAdmin | 管理员 | 无 | 写注册开关 |
| 【R20】8 | TOTP-VERIFY | POST | `/api/auth/totp/verify` | 匿名，持预登录凭据 | 访客/注册用户/管理员 | 每账号 5 次失败/15min | 二次验证：动态口令 |
| 【R20】9 | TOTP-RECOVER | POST | `/api/auth/totp/recover` | 匿名，持预登录凭据 | 同上 | 同上（与 VERIFY 共用计数） | 二次验证：恢复码 |
| 【R20】10 | TOTP-STATUS | GET | `/api/auth/totp/status` | 会话（门控放行） | 注册用户/管理员 | 不限 | 两步验证状态 |
| 【R20】11 | TOTP-SETUP | POST | `/api/auth/totp/setup` | 会话（门控放行） | 注册用户/管理员 | 不限 | 开始绑定或重新绑定 |
| 【R20】12 | TOTP-CONFIRM | POST | `/api/auth/totp/confirm` | 会话（门控放行） | 注册用户/管理员 | 每账号 5 次失败/15min（与 VERIFY、RECOVER 共用计数） | 输入一次动态口令确认绑定 |
| 【R20】13 | TOTP-DISABLE | POST | `/api/auth/totp/disable` | 会话 | 仅注册用户（非管理员） | 不限 | 关闭两步验证 |
| 【R20】14 | PRIVACY-NOTICE | GET | `/api/privacy/notices/current` | 匿名 | 访客+全部 | 60 次/min/IP | 读取当前版本隐私说明 |
| 【R20】15 | PRIVACY-CONSENT | POST | `/api/privacy/consent/accept` | 会话（门控放行） | 注册用户/管理员 | 不限 | 确认当前版本隐私说明 |
| 【R23】16 | PASSWORD-RESET-REQUEST | POST | `/api/auth/password/request-reset` | 匿名（门控放行 (b) 组） | 访客/全部 | per-IP 10 次/3600s + per-邮箱 5 次/3600s（双键任一命中即 429） | 邮件自助请求重置邮件（D-01 A8 是通道一的签发口） |
| 【R23】17 | PASSWORD-RESET-COMPLETE | POST | `/api/auth/password/reset` | 匿名（门控放行 (b) 组），持有效令牌 | 访客（账号持有人经链接） | 不限（令牌高熵单次） | 完成口令重置 |
| 【R23】18 | EMAIL-REQUEST-VERIFICATION | POST | `/api/auth/email/request-verification` | 会话（受门控） | 注册用户/管理员 | per-账号 5 次/3600s | 发起绑定或换绑，发送验证邮件 |
| 【R23】19 | EMAIL-VERIFY | POST | `/api/auth/email/verify` | 【R24 v1.3 修订】匿名（门控放行 (b) 组），持有效令牌（原为会话接口——令牌单因子化，D29） | 访客（候选所属账号持有人经任意浏览器）/全部 | 不限（令牌高熵单次） | 完成邮箱验证（候选转正；按 `emailPending.tokenHash` 定位账号） |

动作接口：无独立动作子资源（register/login/logout 与 totp 下的各操作即动作）。
服务依赖清单：users/sessions/appSettings 集合、password/authPolicy/session/rateLimits/migrateLegacyConfigurations 组件（§3.2）；【R20】totp、totpCrypto、preloginTickets、authGates、privacyNotices、auditLog。
工作流回调：无（无审批）。
MQ 事件：无。标签重建：无。

**接口详情**：

#### STATUS — GET /api/auth/status

- 请求：无参数、无请求体；匿名。
- 处理：`registrationState()` 一次快照（countDocuments + 单例读取）+【R23】`isMailReady()`（SMTP 配置探测结果，启动时缓存）。【R25 修订】改为 `await mailer.isMailReady(appSettings)`——判定移入 P-06（要读数据库里的后台配置，故由同步改异步），结果经 P-06 进程内缓存。
- 响应 200：

```json
{ "success": true, "data": { "hasUsers": true, "registrationOpen": false, "mailReady": false } }
```

- 语义：`hasUsers=false` 时 `registrationOpen` 恒为 true（I6 优先级 1）；前端据此驱动登录页形态与首用户引导。500 仅数据库异常。
- 【R23】`mailReady`（v1.2 就地修订，决策 D110）：服务器是否已配置邮件面——`SMTP_HOST` 与 `SMTP_FROM` 齐备**且** `PUBLIC_ORIGIN` 是合法来源（【R23 复查修订 M-4】：邮件链接只认配置的基址，不认请求 Host 头——伪造的 Host 会把邮件里的链接指到别处；非法格式视同未配置）。消费方：① 忘记密码页（password-recovery PageSpec §5.1）据此渲染/收起邮件表单——未配置时页面只留管理员通道说明，`POST /api/auth/password/request-reset` 的 503 只是兜底；② 设置页「邮箱」卡（S-01-account PageSpec §5.4）据此整体显隐。选挂载在 STATUS 而非 /me 的理由：忘记密码页是匿名页，而 AuthContext 启动时本就拉取 /status，一个字段同时服务匿名与登录两面。
- 【R25 修订】（决策 D33，全局 D205；修订 R23 D110 的判据）`mailReady` 自 v1.4 起表示**邮件功能是否已对用户开放** = 发信服务已配置（P-06 第一级：后台保存的配置优先、服务器环境变量兜底；主机、发件人、站点链接基址齐备且密码封套可解）**且**现行隐私说明已覆盖邮箱相关内容。本轮隐私说明不升版（仍为 2026.11.1，不改 `server/lib/privacyNotices.js`），后一项恒为否——**`mailReady` 恒为 false，用户侧邮件界面与三处邮件入口照旧不出现**，与现网表现一致（用户裁定 D167）。响应结构不变（仍是一个布尔字段）、消费方不变、门控放行不变。它**不是**「发信服务是否已配置」——那一个事实只在后台接口里给（P-06 API v1.2 §4.4.12），管理员在后台配好发信服务后本字段仍然是 false，直到新版隐私说明上线。
- 锚点：`server/routes/auth.js:56-63`（R23 归档时）；现为 `:210-222`（【R25】按现码更正）。

#### REGISTER — POST /api/auth/register

- 请求体：`{ "username": string, "password": string, "agree": boolean, "privacyVersion": string }`。【R20】后两个字段 v1.1 起必填。【R24】可选 `email`（string，邮件功能启用后接受；**不填时请求与响应和 v1.2 逐字节一致**——`mailReady` 为假时该字段被忽略，注册页本就不显示邮箱栏；【R25 修订】`mailReady` 自 v1.4 起表示「邮件功能已对用户开放」，本轮恒为假——注册页照旧不显示邮箱栏、带了 `email` 也被忽略）。【R24】可选 `lng`（EP-I18N-01 三值；只随 `email` 一起携带——验证邮件的语言随注册页界面语言，缺失或非法回退 `en`；不填 `email` 时不带该字段，请求与响应保持逐字节一致）。
- 处理顺序（每步失败即返回；【R24】次序固化——隐私同意、开关、字段校验的先后不可改坏）：①开关判定（403）→ ②【R20】同意校验 → ③格式校验（400；【R24】含可选 `email` 的地址格式）→ ④查重（409）→ ④a.【R24】邮箱占用预检（仅当带了 `email`）→ ⑤建号（首用户 admin）→ ⑥首用户附带迁移 → ⑦【R20】审计 → ⑧签发会话 → ⑨【R24】后台投递验证邮件（带 `email` 时）。注意限流中间件先于处理器，注册关闭期间请求仍计数（测试锚点 `server/routes/authRoutes.test.js:175`）；【R24】带 `email` 的请求另过 `registerEmail` 按邮箱键限流（与 per-IP 键叠加，任一命中即 429）。
- 【R20】同意校验（②）：
  - `agree !== true` → 400 `Privacy notice consent is required`，code `PRIVACY_CONSENT_REQUIRED`；
  - `privacyVersion !== PRIVACY_NOTICE_VERSION` → 409 `Privacy notice has been updated, please review and consent again`，code `PRIVACY_NOTICE_UPDATED`。前端收到后重新拉取说明全文；
  - 两项都通过才继续。
- 【R24】邮箱处理（③/④a，仅当带了 `email`）：
  - 格式校验与归一化复用 EMAIL-REQUEST-VERIFICATION 第 2 步的规则（`EMAIL_FORMAT`）；不做可达性探测；
  - **占用预检只查已验证地址**：`users.findOne({ 'email.address': address })` 命中（他人已验证的地址）→ 409 `This email is already in use`，code `EMAIL_TAKEN`（D27；泄露面登记 PRD §13 G-6）；**待验证地址不触发占用**——另一账号可用同一地址注册（各自候选互不阻塞，先完成验证者占用地址，后完成者 409，I18）；
  - 建号时随账号写入 `emailPending: { address, tokenHash, expiresAt, requestedAt }`（无 `email` 子文档；来源记审计 `action:'register'`，不落子文档字段）；
  - 验证邮件在**响应之后**经后台任务投递（沿 R23 M-2 统一响应先行的先例）：注册响应不等邮件发完；投递失败不回滚注册（账号照常创建，用户可在设置页重发验证邮件）；
  - 主题与正文经 `mailTemplates.renderMailMessage('email_verify', lng, link)` 取值（D32/D140；`lng` 随注册请求界面语言，缺失或非法回退 `en`）。
  - 【R25】后台投递调用 `mailer.sendVerificationMail` 的签名与调用点不变（已传 `templates: appSettings`），内部取生效配置——后台保存的发信服务配置优先、服务器环境变量兜底（D33）。
- 【R20】建号文档在 v1.0 字段之外增加 `privacy: {version: privacyVersion, consentedAt: new Date()}`。
- 【R20】审计（⑦）：先写 `registered`（detail `{role}`，consent `consented`），再写 `privacy_consented`（detail `{version, channel:'register'}`，consent `consented`）。【R24】带 `email` 时在投递成功后再写 `email_bind_requested`（actor 与 subject 均为新账号；detail `{ action:'register', maskedAddress }`，consent `consented`——同意发生在同一请求内；投递在后台任务中完成，事件随后台任务写入）。任一前台审计失败则 500（账号已建成但没有会话）；后台任务的审计失败只写脱敏日志、不影响已发出的响应。
- 响应 201 + Set-Cookie（dt_session）：

```json
{ "success": true, "data": { "status": "ok", "id": "…24-hex…", "username": "alice", "role": "user", "pending": [] } }
```

- `status` 与 `pending` 为 v1.1 新增字段（旧客户端忽略它们，仍读取 id、username、role）。全新部署的首个账号 `role` 为 `admin`，在已配置主密钥的服务器上其 `pending` 为 `["totp_enroll"]`。【R24】响应结构**不因携带 `email` 而变化**（会话用户响应不追加邮箱字段，D105 口径沿用）。
- 错误：403 `Registration is closed`；【R20】400 与 409（同意校验）；400 用户名/口令格式（§3.4 表）；【R24】400 `EMAIL_FORMAT`（邮箱格式）；409 `Username already taken`；【R24】409 `EMAIL_TAKEN`（占用预检）；429 限流（per-IP；【R24】带邮箱时另按邮箱键）；500。
- 锚点：`server/routes/auth.js:65-113`（【R24】扩展）。

#### LOGIN — POST /api/auth/login

- 请求体：`{ "username": string, "password": string }`（v1.1 不变）。
- 处理：归一后查用户 → verifyPassword → 【R20】审计 `login_failed`（不存在与口令错统一 401）→ disabled 检查（403，【R20】并审计）→ 【R20】分支：
  - 账号未启用两步验证：签发会话 → 审计 `login_succeeded` → 立即会话响应；
  - 账号已启用两步验证：**不签发会话**，签发预登录凭据 → 二次验证挑战响应；
  - 账号已启用但服务未配置主密钥：503。
- 【R20】审计细则：
  - 口令错误：`login_failed`，`reason: 'invalid_credentials'`，actor 为空，所涉账号为被尝试的账号（存在时），consent `anonymous_attempt`（记 IP）；被尝试的用户名不存在且符合用户名格式时，`detail.attemptedUsername` 记录该用户名，否则不写该键。
  - 账号禁用：`login_failed`，`reason: 'account_disabled'`，consent 取 `consentOf(user)`。
- 响应一（会话已建立）200 + Set-Cookie：

```json
{ "success": true, "data": { "status": "ok", "id": "…24-hex…", "username": "alice", "role": "user", "pending": [] } }
```

- 响应二（【R20】需要二次验证）200，**无 Set-Cookie**：

```json
{ "success": true, "data": { "status": "totp_required", "ticket": "…64-hex…", "expiresIn": 300 } }
```

- 【R20】对旧客户端的含义：旧前端不认识 `status`，会把挑战响应当成已登录并跳转，随后因没有会话被弹回登录页。这只发生在「已启用两步验证的账号 + 旧前端」的组合下，而启用两步验证必须经由新前端，因此只在 Service Worker 尚未更新的短时间内出现。
- 错误：401 `Invalid username or password`；403 `Account is disabled`；【R20】503（code `TOTP_UNAVAILABLE`）；429（第 21 次起，`server/routes/authRoutes.test.js:131`）；500。
- 锚点：`server/routes/auth.js:115-136`。

#### LOGOUT — POST /api/auth/logout

- 请求：无请求体；Cookie 中的会话令牌（可缺失）。
- 处理：删除服务端会话记录 + `clearCookie`（maxAge:0）。未登录调用同样安全返回（token 缺失时 destroySession 直接返回，`server/lib/session.js:42-47`）。
- 响应 200：`{ "success": true }`（无 data 字段）。
- 锚点：`server/routes/auth.js:138-147`。

#### ME — GET /api/auth/me

- 请求：无参数；依赖全局 attachUser 已恢复的 `req.user`。
- 响应 200：

```json
{ "success": true, "data": { "status": "ok", "id": "…", "username": "alice", "role": "user", "pending": [] } }
```

- 【R20】`status` 与 `pending` 为 v1.1 新增字段；结构与会话已建立的 LOGIN 响应一致（统称「会话用户」）。`publicUser()` 本身仍是三字段，这两个字段在路由层追加。
- 【R23】响应在 v1.2 追加两个自见字段（D25）：

```json
{ "success": true, "data": { "status": "ok", "id": "…", "username": "alice", "role": "user", "pending": [],
  "email": "alice@example.com", "emailPending": { "address": "new@example.com", "requestedAt": 1766000000000 } } }
```

| 字段 | 取值 | 说明 |
|------|------|------|
| `email` | string 或 null | 本人完整邮箱地址；未绑定（无 `email` 子文档）为 null。仅出现在本人的 ME 响应 |
| `emailPending` | `{address, requestedAt}` 或 null | 在途验证的候选地址与发起时间（自见，用于设置页展示「验证中」）；无在途验证为 null。令牌不在其中 |

- LOGIN / REGISTER / TOTP-VERIFY / TOTP-RECOVER 的会话响应**不追加**这两个字段（登录时刻设置页未展示邮箱，避免登录响应体积与信息面扩大；前端进设置页时以 ME 为准）。
- 错误：401 `Authentication required`（Cookie 缺失/过期/账号被禁用均表现为无 user）。
- 锚点：`server/routes/auth.js:149-160`。

#### REG-GET — GET /api/admin/settings/registration

- 鉴权：requireAuth+requireAdmin（401 未登录 → `Authentication required`；403 非管理员 → `Admin access required`）。
- 来源语义（本接口核心）：返回值 `source` 区分当前生效来源——`env`（从未有管理台写入，`registrationOpen` 即 env 回落值）｜`admin`（管理台已写入，`registrationOpen` 即存储值）；`envDefault` 恒返回 env 回落值供对照；`updatedAt/updatedBy` 为最后一次管理台写入审计（未写入时 null）。首用户短路（userCount=0 恒开）是运行时语义，**不**体现在本接口返回值中（`server/routes/admin.js:41-44` 注释原义）。
- 响应 200：

```json
{ "success": true, "data": { "registrationOpen": false, "source": "admin", "envDefault": false, "updatedAt": 1762800000000, "updatedBy": "alice" } }
```

- 锚点：`server/routes/admin.js:65-74`（GET）、`45-63`（payload 组装）。

#### REG-PUT — PUT /api/admin/settings/registration

- 请求体：`{ "registrationOpen": boolean }`（非布尔 → 400 `registrationOpen must be a boolean`，`server/routes/admin.js:78-81`；测试锚点 `adminRoutes.test.js:155-161`）。
- 处理：upsert 单例（`$set: {registrationOpen, updatedAt, updatedBy}`），`updatedBy` 取当前管理员用户名。
- 【R20】审计：写入成功后，若存储值发生了变化，写 `registration_setting_changed`（detail `{from, to}`；首次写入时 `from` 为 null；consent 取 `consentOf(管理员)`）。同值重写不产生事件。
- 响应 200：结构同 REG-GET，恒 `source:'admin'`。
- 错误：400 / 401 / 403 / 500。无 404（upsert 语义）。
- 锚点：`server/routes/admin.js:76-102`。

#### 【R20】TOTP-STATUS — GET /api/auth/totp/status

- 鉴权：requireAuth；门控放行。
- 响应 200：

```json
{ "success": true, "data": {
  "available": true, "enabled": false, "enforced": false,
  "needsPassword": true, "recoveryCodesRemaining": null } }
```

| 字段 | 含义 |
|------|------|
| `available` | 服务是否配置了有效主密钥 |
| `enabled` | 当前账号是否已启用两步验证 |
| `enforced` | 当前账号是否为管理员（必须绑定且不可关闭） |
| `needsPassword` | 当前会话是否超出「近期密码证明」窗口（成立时 TOTP-SETUP 须带 `password`） |
| `recoveryCodesRemaining` | 未使用的恢复码数量；未启用时为 null |

- 用途：设置页「两步验证」卡渲染状态；管理员后台据 `available` 显示「服务器未配置两步验证密钥」的提示。
- 错误：401；500。

#### 【R20】TOTP-SETUP — POST /api/auth/totp/setup

- 鉴权：requireAuth；门控放行。
- 请求体：`{ "password"?: string }`。
- 处理顺序：
  1. 服务未配置有效主密钥 → 503 `Two-factor authentication is not available on this server`（code `TOTP_UNAVAILABLE`）。
  2. 密码证明：当前会话创建于 `RECENT_PASSWORD_WINDOW_MS`（10 分钟）之内则免输；否则必须提供 `password`——未提供 400（code `PASSWORD_REQUIRED`），不正确 400 `Password is incorrect`。
  3. 生成新密钥（20 字节随机），以账号 id 作认证数据加密，写入 `users.totp.pending = {secretEnc, iv, authTag, expiresAt}`（`$set`，覆盖上一次待确认的绑定）。此步不改变 `totp.enabled` 与已启用的密钥。
  4. 组装 otpauth 链接：`otpauth://totp/Debate%20Timer:<username>?secret=<Base32>&issuer=Debate%20Timer&algorithm=SHA1&digits=6&period=30`（用户名经 `encodeURIComponent`；用户名本身只含 `[a-z0-9_]`）。
- 响应 200（`Cache-Control: no-store`）：

```json
{ "success": true, "data": {
  "otpauthUri": "otpauth://totp/Debate%20Timer:alice?secret=JBSWY3DPEHPK3PXP…&issuer=Debate%20Timer&algorithm=SHA1&digits=6&period=30",
  "secret": "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  "expiresIn": 600 } }
```

- `secret` 为不带空格的 Base32（32 字符）；前端分组显示为 8 组 4 字符供手动输入，并用 `otpauthUri` 在本地生成二维码。
- 不产生审计事件（此步没有改变任何已生效的安全设置）。
- 服务端不得把本响应体写入任何日志。
- 错误：400（`PASSWORD_REQUIRED`、密码不正确）；401；503；500。

#### 【R20】TOTP-CONFIRM — POST /api/auth/totp/confirm

- 鉴权：requireAuth；门控放行。
- 请求体：`{ "code": string }`（6 位数字，否则 400）。
- 处理顺序：
  1. 服务未配置有效主密钥 → 503。
  2. `totp.pending` 不存在或已过期 → 400 `Setup session expired, start again`（code `SETUP_EXPIRED`）。
  3. `code` 不是 6 位数字 → 400 `Verification code must be 6 digits`（不计入尝试次数）。
  4. 该账号在尝试限流窗口内的失败数已达上限 → 429（带 `Retry-After`）；此时不论 `code` 是否正确。
  5. 解密待确认密钥，在当前时间步前后各一步内校验 `code`。不匹配 → 审计 `totp_failed`（detail `{ method: 'code' }`，actor 与 subject 均为本人，consent 取 `consentOf(user)`）→ 该账号的失败计数加一：达到上限 → 429（带 `Retry-After`）；未达上限 → 401 `Invalid verification code`，响应带 `data: { attemptsRemaining }`。
  6. 条件更新：`updateOne({ _id, 'totp.pending.secretEnc': <待确认密文> }, { $set: { totp: { enabled: true, secretEnc, iv, authTag, boundAt, lastUsedStep: <匹配的时间步>, recoveryCodeHashes } } })`。`$set` 整个 `totp`，待确认项随之消失。修改数为 0（待确认项已被另一次 TOTP-SETUP 替换）→ 400 `SETUP_EXPIRED`。
  7. 该账号的失败计数清零。
  8. 生成 10 个恢复码：每个从 `RECOVERY_ALPHABET` 取 10 个字符；库中只存 SHA-256 hex；明文只在本次响应返回。
  9. 销毁该账号除当前会话外的全部会话（`sessions.deleteMany({ userId, tokenHash: { $ne: 当前会话 } })`）。
  10. 审计 `totp_bound`：detail `{ channel, rebind, recoveryCodeCount: 10 }`。`channel` 在「管理员账号且此前未启用」时为 `forced_enrollment`，否则为 `self`；`rebind` 为此前是否已启用。
- 响应 200（`Cache-Control: no-store`）：

```json
{ "success": true, "data": { "recoveryCodes": ["A1B2C-D3E4F", "…共 10 个…"] } }
```

- 恢复码以 `XXXXX-XXXXX` 形式返回，仅此一次。前端要求用户确认已保存后才允许离开。
- 强制绑定引导在此完成：响应之后该管理员账号的 `pending` 不再含 `totp_enroll`（若 `privacy_consent` 也已完成则为空）。前端随后重新调用 `/me`。
- 尝试限流：与 TOTP-VERIFY、TOTP-RECOVER 共用同一账号的失败计数（默认 15 分钟 5 次，`TOTP_ATTEMPT_RATE_*` 可调；EP-PROTECT-03）。三个接口任一失败都计入；本接口确认成功时清零该账号的计数。计数在进程内存，重启清零。
- 错误：400（格式不符、`SETUP_EXPIRED`）；401（带 `data.attemptsRemaining`）；429（带 `Retry-After`）；503；500。

#### 【R20】TOTP-DISABLE — POST /api/auth/totp/disable

- 鉴权：requireAuth。不在门控放行清单内。
- 请求体：`{ "password": string }`（必填，不论会话新旧）。
- 处理顺序：
  1. `role === 'admin'` → 403 `Administrators cannot disable two-factor authentication`（I11）。
  2. 未启用 → 400 `Two-factor authentication is not enabled`。
  3. 密码未提供 → 400（code `PASSWORD_REQUIRED`）；不正确 → 400 `Password is incorrect`。
  4. `$unset: { totp: '' }`，整体移除两步验证凭据。
  5. 审计 `totp_unbound`（detail `{ channel: 'self' }`）。
- 响应 200：`{ "success": true, "data": { "enabled": false } }`。
- 会话处理：不移除任何会话。
- 错误：400；401；403；500。

#### 【R20】TOTP-VERIFY — POST /api/auth/totp/verify

- 鉴权：匿名；凭请求体中的预登录凭据定位账号。
- 请求体：`{ "ticket": string, "code": string }`。
- 处理顺序：
  1. 预登录凭据无效或过期 → 400 `Verification session expired or invalid`（code `TICKET_INVALID`）。
  2. `code` 去空格后不是 6 位数字 → 400 `Verification code must be 6 digits`。
  3. 尝试限流：该账号在窗口内的失败次数已达上限 → 429（带 `Retry-After`）。
  4. 服务未配置有效主密钥，或账号已不再启用两步验证 → 503 `Two-factor verification is unavailable`。
  5. 解密密钥，在当前时间步前后各一步内查找匹配且大于 `lastUsedStep` 的时间步；找不到 → 失败。
  6. 条件更新（I10）：`updateOne({ _id, 'totp.enabled': true, 'totp.secretEnc': <同一密文>, $or: [{ 'totp.lastUsedStep': { $exists: false } }, { 'totp.lastUsedStep': { $lt: step } }] }, { $set: { 'totp.lastUsedStep': step } })`。修改数为 1 → 成功；为 0 → 失败（同一个口令被重放，或并发提交中已有一次成功）。
  7. 成功：作废该凭据 → 清零该账号的失败计数 → 签发会话 → 审计 `totp_succeeded`、`login_succeeded` → 响应。
  8. 失败：失败计数加一 → 审计 `totp_failed`（detail `{ method: 'code' }`，consent `anonymous_attempt`）→ 计数未达上限返回 401，达到上限则作废凭据并返回 429。
- 响应 200 + Set-Cookie：会话用户结构（同 LOGIN 响应一）。
- 401 响应体带剩余次数：

```json
{ "success": false, "message": "Invalid verification code", "data": { "attemptsRemaining": 3 } }
```

- 429：`Retry-After` 取窗口内最早一次失败到窗口结束的秒数。窗口内即使重新走口令步骤拿到新凭据，仍会被第 3 步拦下。
- 错误：400；401；429；503；500。

#### 【R20】TOTP-RECOVER — POST /api/auth/totp/recover

- 鉴权、限流、凭据校验与 TOTP-VERIFY 相同；失败计数与 TOTP-VERIFY 共用。
- 请求体：`{ "ticket": string, "recoveryCode": string }`。归一：转大写并去掉字母数字以外的字符，须匹配 `^[A-Z0-9]{10}$`，否则 400 `Recovery code must be 10 characters`。
- 处理：`hash = SHA-256(归一后的码)`；条件更新 `updateOne({ _id, 'totp.recoveryCodeHashes': hash }, { $pull: { 'totp.recoveryCodeHashes': hash } })`。修改数为 1 → 成功；为 0 → 失败（错误或已用过）。
- 成功：作废凭据 → 清零失败计数 → 签发会话 → 审计 `recovery_code_used`（detail `{ remaining }`）、`login_succeeded` → 响应。
- 响应 200 + Set-Cookie：会话用户结构，另加一个字段：

```json
{ "success": true, "data": { "status": "ok", "id": "…", "username": "alice", "role": "user", "pending": [], "recoveryCodesRemaining": 4 } }
```

- `recoveryCodesRemaining` 为 0 时，前端提示恢复码已用完，建议重新绑定。
- 失败：审计 `totp_failed`（detail `{ method: 'recovery_code' }`）→ 401 `Invalid recovery code`（带 `data.attemptsRemaining`）；达到上限返回 429。
- 错误：400；401；429；503；500。

#### 【R20】PRIVACY-NOTICE — GET /api/privacy/notices/current

- 鉴权：匿名；挂载级按 IP 限流（60 次/分钟，`PRIVACY_RATE_*`）。
- 查询参数：`lng`，取值 `en`、`fr-CA`、`zh-Hans`。缺省或不在取值内时回落 `en`，不报错。
- 响应 200（`Cache-Control: no-store`）：

```json
{ "success": true, "data": {
  "version": "2026.11.1",
  "effectiveDate": "2026-11-24",
  "lng": "zh-Hans",
  "operator": { "name": "张心一", "contactEmail": "hi@tonyxyz.com" },
  "title": "隐私说明",
  "intro": "本说明介绍 Debate Match Timer（辩论赛计时器）收集哪些个人信息……",
  "sections": [
    { "heading": "一、我们收集的信息", "items": ["账号信息：……", "两步验证信息：……"] }
  ] } }
```

- `effectiveDate` 的取值在代码阶段按实际发布日填写（R20 §7.2）。
- 内容全部为纯文本，按 `sections[].items[]` 逐条渲染，不含 HTML。
- 正文、版本号、生效日期、运营者与联系方式都是 `server/lib/privacyNotices.js` 中的常量（D65）；`version` 即 PRIVACY-CONSENT 与 REGISTER 所对照的 `PRIVACY_NOTICE_VERSION`。
- 错误：429；500。

#### 【R20】PRIVACY-CONSENT — POST /api/privacy/consent/accept

- 鉴权：requireAuth；门控放行。
- 请求体：`{ "version": string }`。
- 处理：
  1. `version !== PRIVACY_NOTICE_VERSION` → 409 `Privacy notice has been updated, please review and consent again`（code `PRIVACY_NOTICE_UPDATED`）。前端收到后重新拉取说明。
  2. `users.updateOne({ _id }, { $set: { privacy: { version, consentedAt: new Date() } } })`。重复确认同一版本是幂等的，只刷新时间。
  3. 审计 `privacy_consented`（detail `{ version, channel: 'login_gate' }`，consent `consented`）。
- 响应 200：

```json
{ "success": true, "data": { "version": "2026.11.1", "consentedAt": 1763985600000, "pending": [] } }
```

- `pending` 为更新后的待办步骤；前端据此进入下一步或离开引导页。
- 错误：400（`version` 缺失或不是字符串）；401；409；500。

**跨接口复用规则**：「会话用户」结构（`{status:'ok', id, username, role, pending}`）为 REGISTER、LOGIN 响应一、ME、TOTP-VERIFY、TOTP-RECOVER 共用，由路由层在 `publicUser` 之上追加；错误包络与 401/403 语义由 authMiddleware 统一。【R20】`PRIVACY_NOTICE_UPDATED` 与 `GATE_REQUIRED` 两个 code 是跨接口复用的机器可判别原因。【R23】`LINK_INVALID`、`EMAIL_UNAVAILABLE`、`EMAIL_FORMAT`、`EMAIL_TAKEN` 同为跨接口复用 code（见 §3.4）；`LINK_INVALID` 在 PASSWORD-RESET-COMPLETE 与 EMAIL-VERIFY 两个接口共用、message 各自独立。**服务方法规格**见 §4.1 领域服务表。**枚举定义**见 §3.4。

#### 【R23】PASSWORD-RESET-REQUEST — POST /api/auth/password/request-reset

- 鉴权：匿名；门控放行（(b) 组，D23）。限流：per-IP 与 per-归一化邮箱双键（D24），任一命中即 429（带 `Retry-After`）。
- 请求体：`{ "address": string, "lng"?: string }`。
- 处理顺序（每步失败即返回）：
  1. `isMailReady()` 为 false（SMTP 或 `PUBLIC_ORIGIN` 未配置）→ 503 `Email features are not available on this server`（code `EMAIL_UNAVAILABLE`）——【R25 修订】判据为 P-06 第二级「邮件功能未对用户开放」（`await mailer.isMailReady(appSettings)`；本轮恒为 503），message 与 code 不变；
  2. 地址格式不符 → 400（code `EMAIL_FORMAT`）；归一化（trim + 转小写）；
  3. 双键限流：per-IP 键由中间件在处理器之前计数（400、503 也计数）；per-邮箱键排在 503 判定与格式校验之后、无论地址是否命中账号都计数——这两类响应不进邮箱键（任一命中即 429，带 `Retry-After`）；
  4. **立即返回统一成功响应**（【R23 复查修订 M-2】响应不等任何账号相关处理）：
  5. 响应之后的后台任务（`deliverInBackground`，进程内记录在途任务，失败只交给路由写脱敏日志、不成未处理 rejection）：
     - 按 address 查用户（`email.address` 等值匹配；`emailPending` 的候选地址不参与查找——候选未确认前不属于账号）；**未命中**：后台什么都不写——不写令牌、不产生审计事件（决策 D94/D98；不存在账号无可挂靠）；
     - **命中**：生成令牌（32 字节 hex）→ `$set: { passwordReset: { tokenHash, channel:'email', expiresAt, requestedAt } }`（覆盖可能存在的旧令牌，旧链接作废）→ 经 `mailer.sendResetMail({to, lng, token})` 投递（`lng` 按 D20 归一：不在 EP-I18N-01 内按 `en`，不报错；链接基址 = `PUBLIC_ORIGIN`，【R23 复查修订 M-4】不认请求 Host 头；【R25】投递入口的签名与调用点不变，内部改为取生效配置——来源为后台保存的发信服务配置时，链接基址、`from` 与传输参数都取自那份配置，同样不认请求 Host 头）→ 投递成功或失败都审计 `password_reset_email_requested`（actor null、subject 该账号、consent `anonymous_attempt`、detail `{ maskedAddress }`）；
     - **投递异常**：捕获并写投递失败日志——只记事件名与脱敏摘要 `describeDeliveryError`，错误对象不进日志：服务商拒信文本常回显收件地址，邮箱全文不入日志，D19；
- 响应 200（无论命中与否、投递成败，一律此结构，无 data）：

```json
{ "success": true }
```

- 语义：前端据此显示「如果这个邮箱对应一个账号，我们已经发送了重置邮件」。响应差异只允许来自地址格式（400）、服务可用性（503）与限流（429）——三者都与「账号是否存在」无关（D19）；**响应耗时同样与地址是否属于某个账号无关（M-2）**——签发、投递与审计在响应之后完成，进程重启时在途的邮件可能丢失，用户重新请求即可（限流配额已随请求消耗）。
- 错误：400 `EMAIL_FORMAT`；429（双键）；503 `EMAIL_UNAVAILABLE`；500（仅预响应同步步骤的异常）。

#### 【R23】PASSWORD-RESET-COMPLETE — POST /api/auth/password/reset

- 鉴权：匿名，持请求体令牌；门控放行（(b) 组）。不限流（令牌高熵单次，D24）。
- 请求体：`{ "token": string, "password": string }`。
- 处理顺序：
  1. `token` 不是 64 位 hex → 400（code `LINK_INVALID`；格式步不计任何计数——本接口本就无限流）；
  2. 条件更新（一次完成全部写入，I16/I17）：`updateOne({ 'passwordReset.tokenHash': hash, 'passwordReset.expiresAt': { $gt: now } }, { $set: { passwordHash: await hashPassword(password) }, $unset: { passwordReset: '', emailPending: '' } })`。校验顺序注：口令格式先于条件更新（`validatePassword` 不符 → 400 `Password must be 8–200 characters`），避免把一次注定失败的格式错误当成令牌消耗——令牌只在条件更新成功后才算「使用」；
     - 修改数为 0（未命中、已过期或已被再签发覆盖）→ 惰性清理过期项 → 400（code `LINK_INVALID`，message `Reset link is invalid or expired, please contact the administrator or request a new email`）；
     - 修改数为 1 → 继续；
  3. 销毁该账号全部会话（`destroyUserSessions(targetId)`）；
  4. 审计 `password_reset_completed`（actor null——持链接者匿名；subject 目标账号；detail `{ channel: <条件更新前读到的子文档 channel> }`；consent `consentOf(目标账号)`）。
- 响应 200：

```json
{ "success": true, "message": "Password has been reset. You can now sign in with your new password." }
```

- 前端随后引导到登录页；已启用两步验证的账号登录仍需动态口令（绑定不动，D83）。
- 隐私说明门控不受本接口影响：重置后的首次登录按账号当前状态走 `pending`（R23 升版本后即含 `privacy_consent`，既有机制）。
- 错误：400（口令格式、`LINK_INVALID`）；500。

#### 【R23】EMAIL-REQUEST-VERIFICATION — POST /api/auth/email/request-verification

- 鉴权：requireAuth；**受门控**（不入豁免，D23）。限流：per-账号 5 次/3600s（D24）。
- 请求体：`{ "address": string, "password"?: string, "lng"?: string }`。
- 处理顺序：
  1. `isMailReady()` 为 false → 503（code `EMAIL_UNAVAILABLE`）——设置页在未配置时本就不显示邮箱一栏，此 503 兜底直连调用。【R25 修订】判据为 P-06 第二级「邮件功能未对用户开放」（`await mailer.isMailReady(appSettings)`；本轮恒为 503）；
  2. 地址格式不符 → 400（code `EMAIL_FORMAT`）；归一化；`lng` 归一（同 D20）；
  3. 口令证明（D22，沿 TOTP-SETUP 第 2 步）：会话创建于 `RECENT_PASSWORD_WINDOW_MS` 内则免输；否则须带 `password`——缺失 400（code `PASSWORD_REQUIRED`），不正确 400 `Password is incorrect`。【R23 复查注（W-3）】本步先于第 4 步的每账号限流执行：口令不正确在第 3 步即返回，不计入该账号的发送限额（限额只对走到第 4 步的请求计数）；
  4. 每账号限流（429 带 `Retry-After`）。【R23 复查修订（M-3，就地）】本步先于第 5 步的唯一性预检执行——注册开放，若 409 预检不计数，任何登录用户可不限次探测某邮箱是否已绑定账号；预检的 409 与投递请求共用同一配额；
  5. 唯一性预检：`users.findOne({ _id: { $ne: 本人 }, $or: [{ 'email.address': address }] })` 命中 → 409（code `EMAIL_TAKEN`）。只对**已验证**地址预检；与他人的在途候选撞车留给完成时的索引兜底（I14）；
  6. 生成令牌 → `$set: { emailPending: { address, tokenHash, expiresAt, requestedAt } }`（覆盖旧的候选，旧验证链接作废）；
  7. 经 `mailer.sendVerificationMail({to, lng, token})` 投递——【R24 v1.3 修订】主题与正文改经 `mailTemplates.renderMailMessage('email_verify', lng, link)` 取值（管理员可编辑模板，未编辑用默认=R23 §8.3 文案的 HTML 排版版；渲染失败自动回退默认，P-06 API §4.1.4）；链接基址 = `PUBLIC_ORIGIN`（【R23 复查修订 M-4】不认请求 Host 头）。【R25】投递入口的签名与调用点不变，内部改为取生效配置（后台配置优先、服务器环境变量兜底；来源为后台配置时链接基址、`from` 与传输参数取自那份配置，不认请求 Host 头的规则不变）；
  8. 投递失败 → 500 `Verification email could not be sent, please try again`（如实报错，D19；候选已在库，重试覆盖即可）；
  9. 投递成功 → 审计 `email_bind_requested`（actor 与 subject 均为本人；detail `{ action, maskedAddress }`；`action` 为 `change` 当账号已有 `email` 子文档、否则 `bind`；consent `consentOf(user)`）。
- 响应 200：

```json
{ "success": true, "data": { "action": "change", "expiresIn": 86400 } }
```

- 错误：400（`EMAIL_FORMAT`、`PASSWORD_REQUIRED`、口令不正确）；401；409 `EMAIL_TAKEN`；429；503 `EMAIL_UNAVAILABLE`；500。

#### 【R23】【R24 v1.3 修订】EMAIL-VERIFY — POST /api/auth/email/verify

- 鉴权：【R24】改**匿名（持有效令牌）**、入 GATE_EXEMPT (b) 组（D29——**修订 R23 的会话因子**：R23 时为「requireAuth 且须为候选所属账号的会话」，会话+令牌双因子防邮件扫描器误触发与他人代验证；R24 用户裁定「不依赖登录也能完成验证（任意浏览器点开链接即可）」，令牌投递到候选地址本身就是邮箱控制权证明——24 小时、单次、高熵、只存哈希，会话因子对该证明无增益；发起侧 EMAIL-REQUEST-VERIFICATION 的口令证明**不变**，那是登录会话里的账号数据变更）。不限流（D24）。
- 请求体：`{ "token": string }`。
- 处理顺序：
  1. `token` 不是 64 位 hex → 400（code `LINK_INVALID`）；
  2. 【R24 v1.3 修订】按令牌定位账号：`users.findOne({ 'emailPending.tokenHash': hash, 'emailPending.expiresAt': { $gt: now } })`（不再要求 `_id` 为本人——调用方可能根本未登录；走新增的部分索引 `emailPending.tokenHash`，D30）；未命中 → 400（code `LINK_INVALID`，message `Verification link is invalid or expired, request a new email from settings`）；
  3. 条件更新（候选转正，I15）：`updateOne({ _id: 命中账号, 'emailPending.tokenHash': hash, 'emailPending.expiresAt': { $gt: now } }, [ { $set: { email: { address: '$emailPending.address', verifiedAt: '$$NOW' } } }, { $unset: ['emailPending'] } ] )`。修改数为 0 → 400（code `LINK_INVALID`；并发下他人先完成或候选在步骤 2 与 3 之间过期——同一句统一提示）；过期候选惰性清除；
     - 索引兜底：并发下他人先完成了同一地址 → 部分唯一索引抛 E11000 → 映射为 409（code `EMAIL_TAKEN`；候选保留，用户换地址重新发起，I14）；
  4. 审计 `email_bind_completed`（actor 与 subject 均为候选所属账号；detail `{ action, maskedAddress }`；【R24】`action` 按来源取值——设置页发起为 `bind`/`change`（按更新前账号是否已有 `email` 子文档），注册来源为 `register`；consent `consentOf(候选所属账号)`——令牌单因子下操作者即控制了候选邮箱的人，事件归属账号本身）。
- 响应 200：

```json
{ "success": true, "data": { "email": "new@example.com", "action": "change" } }
```

- `action` 取值随来源（EP-IDENT-11 三值）；响应结构不变。
- 前端验证落地页随后刷新（已登录时重拉 ME；未登录时按登录态展示后续提示——交互形态由 D4 细化，D109 的「未登录带 next 去登录后自动继续」流程随会话因子一并废止）。
- 换绑窗口语义：`email` 被覆盖前，旧地址持续有效、仍可用于自助找回（I15）；本接口成功即完成切换。
- 错误：400（格式、`LINK_INVALID`）；409 `EMAIL_TAKEN`；500。【R24】401 与 403 GATE_REQUIRED 不再出现于本接口（匿名 (b) 组）。

### 4.5 领域事件与集成

- 领域事件/MQ：无（单体 Express，无消息队列）。
- SSE：本模块不广播（用户删除由 D-01 广播 configurations change，见 S-02 §4.5）。
- 仓储契约：users/sessions/appSettings 三集合的直访（MongoDB 驱动，无仓储抽象层——如实记录，操作清单见 §5.2）。
- 关联域调用：D-01（禁用/改密 → destroyUserSessions，`server/routes/admin.js:202-204`；删除 → 级联删模板+广播，`server/routes/admin.js:233-236`）；反向：本模块注册时调用 migrateLegacyConfigurations 迁移遗留模板到首管理员名下。
- 【R20】审计事件（写入 P-04，是否记 IP 见 P-04 API §4.1.4）：REGISTER 写 `registered`、`privacy_consented`；LOGIN 写 `login_failed` 或 `login_succeeded`；TOTP-VERIFY 写 `totp_succeeded` 或 `totp_failed`、`login_succeeded`；TOTP-RECOVER 写 `recovery_code_used` 或 `totp_failed`、`login_succeeded`；TOTP-CONFIRM 写 `totp_bound`，口令不匹配时写 `totp_failed`（actor 与 subject 均为本人，consent 取 `consentOf(user)`）；TOTP-DISABLE 写 `totp_unbound`；PRIVACY-CONSENT 写 `privacy_consented`。登录被限流（429）不写事件。
- 【R23】新增写入点：PASSWORD-RESET-REQUEST 命中账号时写 `password_reset_email_requested`（consent `anonymous_attempt`，未命中不写）；PASSWORD-RESET-COMPLETE 写 `password_reset_completed`（consent `consentOf(目标账号)`）；EMAIL-REQUEST-VERIFICATION 投递成功后写 `email_bind_requested`；EMAIL-VERIFY 写 `email_bind_completed`（后两者 consent `consentOf(user)`；【R24】EMAIL-VERIFY 的 consent 改 `consentOf(候选所属账号)`——匿名持令牌完成，事件归属账号本身）。D-01 A8 与服务器脚本的写入点见 P-04 API §4.4.5 与 D-01 API §4.5。detail 只允许脱敏地址与通道/动作枚举（P-04 写入器校验，I19）。
- 【R24】REGISTER 带邮箱时在后台投递任务中写 `email_bind_requested`（detail `{ action:'register', maskedAddress }`，consent `consented`——同意发生在同一请求内；投递失败不写）；EMAIL-VERIFY 完成注册来源的候选时写 `email_bind_completed`（detail `action:'register'`）。`email_bind_*` 两事件的 `action` 取值域扩 `register`（EP-IDENT-11，D31/D147）——沿用既有事件、不新增类型；两处投递调用点改经 `mailTemplates.renderMailMessage`（模板机制属 P-06，D32/D140）。
- 【R20】备份：`users` 文档中的 `totp` 字段全部是密文与散列，由 `server/scripts/backup.js` 原样导出；主密钥不在备份内。【R23】`emailPending`/`passwordReset` 只含哈希与日期、`email` 是账号本人数据，均随 users 原样导出；恢复时日期还原清单补两处 `expiresAt` 与 `verifiedAt`（见 §4.1 注）。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 消费方 |
|------|--------|
| publicUser(user) → `{id, username, role}` | S-02/S-04 的 ownerId 语义、D-01 用户清单、全站登录态 |
| isRegistrationOpen / registrationState | 本模块 STATUS/REGISTER；管理台展示（REG-GET 不含首用户短路） |
| requireAuth / requireAdmin / attachUser | 全部业务路由（S-02/S-03 复制与下架/S-04/D-01） |
| createSession / destroySession / destroyUserSessions | 登录/注册/退出；D-01 治理动作 |
| 【R20】pendingGates / enforceGates | 全部 `/api/*` 路由（门控中间件） |
| 【R20】PRIVACY_NOTICE_VERSION / consentOf | P-04 审计写入器的 IP 策略；本模块 REGISTER、PRIVACY-CONSENT |
| 【R20】removeTotp(userId) | D-01 A7 与 `server/scripts/reset-totp.js` 共用的移除逻辑（`$unset: { totp: '' }` 加销毁该账号全部会话） |

### 5.2 集合操作清单

无 SQL（MongoDB）。集合操作清单：

| 集合 | 操作 | 位置 |
|------|------|------|
| users | countDocuments / findOne / insertOne | `server/routes/auth.js:40-45,82,90,105` |
| sessions | insertOne / deleteOne / deleteMany / findOne(tokenHash+expiresAt) | `server/lib/session.js:30-51`；`server/lib/authMiddleware.js:11-14` |
| app_settings | findOne(_id='registration') / updateOne(upsert) | `server/routes/auth.js:42-44`；`server/routes/admin.js:67-69,84-88` |
| 【R20】users | updateOne($set `totp.pending`) | TOTP-SETUP |
| 【R20】users | updateOne($set `totp`，条件 `totp.pending.secretEnc`) | TOTP-CONFIRM |
| 【R20】users | updateOne($set `totp.lastUsedStep`，条件单调) | TOTP-VERIFY |
| 【R20】users | updateOne($pull `totp.recoveryCodeHashes`，条件含该哈希) | TOTP-RECOVER |
| 【R20】users | updateOne($unset `totp`) | TOTP-DISABLE；D-01 A7；服务器脚本 |
| 【R20】users | updateOne($set `privacy`) | REGISTER（随 insertOne 写入）；PRIVACY-CONSENT |
| 【R23】users | updateOne($set `passwordReset`) | PASSWORD-RESET-REQUEST（channel=email）；D-01 A8（channel=admin） |
| 【R23】users | updateOne($set `passwordHash` + $unset `passwordReset`/`emailPending`，条件 tokenHash+未过期) | PASSWORD-RESET-COMPLETE |
| 【R23】users | updateOne($set `emailPending`) | EMAIL-REQUEST-VERIFICATION |
| 【R23】users | 聚合管道 updateOne（emailPending 转正为 email 并清除，条件 tokenHash+未过期） | EMAIL-VERIFY |
| 【R23】users | findOne(email.address) / findOne(_id≠本人 且 email.address=候选) | PASSWORD-RESET-REQUEST 查号、EMAIL-REQUEST-VERIFICATION 预检 |
| 【R24】users | findOne(email.address)（REGISTER 占用预检——仅查已验证地址，命中即 409 `EMAIL_TAKEN`） | REGISTER ④a |
| 【R24】users | findOne(emailPending.tokenHash + expiresAt 未过期)（无 _id 前置——【R24】D30 走新增部分索引，匿名不限流接口不做全表扫描；镜像 M-6 先例） | EMAIL-VERIFY 步骤 2 定位账号 |
| 【R23】users | findOne(passwordReset.tokenHash)（仅哈希等值、无 _id——【R23 复查修订 M-6】走专用部分索引，匿名不限流接口不做全表扫描） | PASSWORD-RESET-COMPLETE 查号 |
| 【R20】sessions | deleteMany(userId 且 tokenHash 不等于当前会话) | TOTP-CONFIRM |
| 【R23】sessions | deleteMany(userId) | PASSWORD-RESET-COMPLETE（经 `destroyUserSessions`） |
| 【R20】audit_logs | insertOne（经 P-04 的 `recordAudit`） | §4.5 列出的各写入点 |

### 5.3 DDL

无表结构 DDL（MongoDB schemaless）。索引（`server/index.js:104-106`）：

```js
users.createIndex({ username: 1 }, { unique: true })
sessions.createIndex({ tokenHash: 1 }, { unique: true })
sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
```

【R20】v1.1 不新增本模块的索引。

【R23】v1.2 新增两个索引（启动时与既有 `createIndex` 并列，幂等）：

```js
users.createIndex(
  { 'email.address': 1 },
  { unique: true, partialFilterExpression: { 'email.address': { $exists: true } } }
)
users.createIndex(
  { 'passwordReset.tokenHash': 1 },
  { partialFilterExpression: { 'passwordReset.tokenHash': { $exists: true } } }
)
```

- 部分唯一：只约束写入了 `email` 子文档的账号（未绑定账号无该字段，不受约束）；一邮箱最多一个账号由数据库兜底（I14）。
- 查询对应：PASSWORD-RESET-REQUEST 按 `email.address` 等值查号、EMAIL-REQUEST-VERIFICATION 预检走同一索引；【R24】REGISTER 占用预检同走该索引。
- 【R24】v1.3 新增第三个部分索引（启动时与既有 `createIndex` 并列，幂等；镜像 M-6 先例——EMAIL-VERIFY 改单因子后按 `emailPending.tokenHash` 无 `_id` 前置查号）：

```js
users.createIndex(
  { 'emailPending.tokenHash': 1 },
  { partialFilterExpression: { 'emailPending.tokenHash': { $exists: true } } }
)
```

- 查询对应：EMAIL-VERIFY 步骤 2 的令牌定位（§5.2【R24】行）；候选的写入/清除仍带 `_id` 前置，不需要该索引以外的支撑。
- 【R23 复查修订 M-6】`passwordReset.tokenHash` 部分索引：PASSWORD-RESET-COMPLETE 按 `passwordReset.tokenHash` 单独查号（匿名、不限流，每次尝试都必须是索引 seek 而非全表扫描）；部分索引只覆盖在途账号（无活动链接的账号无该字段）。其余按 tokenHash 的写（完成条件更新、惰性清除）与 `emailPending.tokenHash` 的查询都带 `_id` 前置条件，不需要额外索引。

## 6. 更新记录

**变更类型词汇表**：`initial`=首次生成；`structural`=章节增删重组；`interface_added/changed/removed`=接口增删改；`rule_added/changed`=规则增删改；`enum_added`=枚举新增；`field_added`=字段新增；`state_added`=状态或流转新增；`event_added`=领域事件新增（其余词汇见引擎分册，本档暂未涉及）。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。REGISTER 新增两个必填字段对旧客户端是不兼容变更，但旧客户端会收到明确的 400 提示且发布窗口很短，故按次版本登记。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.4 | 2026-12-20 | rule_changed | 【R25】STATUS `mailReady` 的语义修订（决策 D33，全局 D205 的模块落点；修订 R23 D110 / D96 的判据表述）：自 v1.4 起表示「邮件功能已对用户开放」= 发信服务已配置（P-06 第一级：后台保存的配置优先、服务器环境变量兜底）**且**现行隐私说明已覆盖邮箱；本轮隐私说明不升版，字段恒为 false，用户侧邮件界面继续隐藏。响应结构不变。PASSWORD-RESET-REQUEST / EMAIL-REQUEST-VERIFICATION 第 1 步与 REGISTER 可选邮箱分支的 503 判据随之改述为「邮件功能未对用户开放」，message 与 code 不变 | §1.3、§3.4、§4.4「STATUS」「REGISTER」「PASSWORD-RESET-REQUEST」「EMAIL-REQUEST-VERIFICATION」 |
| v1.4 | 2026-12-20 | rule_changed | 【R25】两条邮件通道的投递入口 `sendResetMail` / `sendVerificationMail`（含 REGISTER 后台投递）**签名与调用点不变**，内部改为取生效配置：传输参数与 `from` 取自后台保存的发信服务配置、没有时取服务器环境变量；链接基址在来源为后台配置时取其配置值（不认请求 Host 头的规则不变，P-06 D202）。进程内 `isMailReady()` 由同步改异步并带 `appSettings` 实参——四处调用点加 `await`（`server/routes/auth.js:217,235,863,1032`）；HTTP 契约、错误码、限流、门控放行清单零变更；无新增环境变量（既有的 `SMTP_*` 与 `PUBLIC_ORIGIN` 退为兜底） | §1.3、§3.2、§3.4、§4.4 |
| v1.3 | 2026-12-19 | interface_changed | 【R24】REGISTER 请求体增可选 `email`：带邮箱时走地址校验（`EMAIL_FORMAT`）→ 占用预检（仅查已验证地址，409 `EMAIL_TAKEN`、message `This email is already in use`）→ 建号随写 `emailPending` → 响应后后台投递验证邮件（不回滚注册）；**不填邮箱时请求与响应和 v1.2 逐字节一致**；限流加 per-邮箱键 `registerEmail`（无论占用与否都计数） | §4.4「REGISTER」、§3.2、§3.4、§5.2 |
| v1.3 | 2026-12-19 | interface_changed | 【R24】EMAIL-VERIFY 改**令牌单因子**（修订 R23 的会话因子，D29/全局 D145）：匿名持有效令牌、入 GATE_EXEMPT (b) 组；按 `emailPending.tokenHash` 定位账号（新增部分索引，D30）；401 与 403 GATE_REQUIRED 不再出现；`action` 响应值扩 `register` | §4.4「EMAIL-VERIFY」、§3.3、§3.5 |
| v1.3 | 2026-12-19 | rule_added | 【R24】设计决策 D26~D32（全局 D142~D147 落点：D142 占用预检、D143 占用错误、D144 registerEmail 限流、D145 单因子+豁免、D146 部分索引、D147 审计扩值、D140 渲染接入=D32）；邮箱绑定状态图加注册入口边；`emailPending` 来源扩三处 | §1.3、§4.2、§4.3 |
| v1.3 | 2026-12-19 | field_added | 【R24】users 新增部分索引 `{ 'emailPending.tokenHash': 1 }`（partialFilterExpression 字段存在；镜像 M-6 先例——EMAIL-VERIFY 改单因子后按令牌无 `_id` 前置查号） | §5.3 |
| v1.3 | 2026-12-19 | enum_value_added | 【R24】EP-IDENT-11（emailBindAction）扩第三值 `register`（enum-pool.md v1.5）；注册路径审计沿用 `email_bind_requested`/`email_bind_completed` 两事件、`action:'register'` 注明来源（不新增事件类型） | §3.4、§4.5 |
| v1.3 | 2026-12-19 | rule_changed | 【R24】两处投递调用点（EMAIL-REQUEST-VERIFICATION 第 7 步与 PASSWORD-RESET-REQUEST 后台任务）改经 `mailTemplates.renderMailMessage` 取主题与正文（模板机制属 P-06，全局 D140；未编辑用默认=R23 §8.2/§8.3 文案、渲染失败回退默认）——请求/响应契约与错误码零变更 | §1.5、§3.2、§4.4 |
| v1.2 | 2026-12-19 | field_added | 【R23 复查修订（M-6，就地，版本号不变）】users 新增部分索引 `{ 'passwordReset.tokenHash': 1 }`（partialFilterExpression 字段存在）——PASSWORD-RESET-COMPLETE 按令牌哈希单独查号，接口匿名且不限流，每次尝试必须是索引 seek；带 `_id` 前置的 tokenHash 读写与 `emailPending.tokenHash` 查询不需要索引。R23 v1.2 的索引计数由「一个」改「两个」 | §5.3 |
| v1.2 | 2026-12-19 | rule_changed | 【R23 复查修订（M-4，就地，版本号不变）】邮件面就绪判定与链接基址收紧：`isMailReady()` 增加 `PUBLIC_ORIGIN` 合法性条件（http(s)、主机名非空、除单个斜杠外无路径、无查询串与片段，非法视同未配置，缓存键计入）——两条邮件通道的链接基址只取 `publicLinkBase()`（仅读环境变量），不再接收请求（Host 头可被伪造，实测伪造 Host + 同值 Origin 能让邮件链接指向攻击者站点）；A8 签发保留 Host 回退（签发人看的就是自己请求的地址）。§3 两张配置表、STATUS `mailReady` 说明、I18、§4.4 两处投递句同步；错误码与响应结构零变更 | §3.2、§3.4、§4.1、§4.4 |
| v1.2 | 2026-12-19 | rule_changed | 【R23 复查修订（M-3，就地，版本号不变）】EMAIL-REQUEST-VERIFICATION 处理顺序调整：每账号限流（第 4 步）改在唯一性预检（第 5 步）之前执行，预检的 409 与投递共用同一 5 次/小时配额——注册开放，409 不计数会让登录用户不限次探测某邮箱是否已被占用；口令证明仍在限流之前（W-3 不变：口令错误不消耗配额）；I14 行同步注记 | §4.4、§4.1 |
| v1.2 | 2026-12-19 | rule_changed | 【R23 复查修订（M-2，就地，版本号不变）】PASSWORD-RESET-REQUEST 处理顺序改写：统一成功响应在双键限流之后、任何账号相关处理之前发出（响应耗时与地址是否属于账号无关，D19/D94），账号查询、令牌签发、投递与 `password_reset_email_requested` 审计挪到响应后的后台任务（`deliverInBackground`，失败只写脱敏日志、不成未处理 rejection）；投递失败仍不改变对外结果；进程重启时在途邮件可能丢失。请求/响应结构与错误码零变更 | §4.4 |
| v1.2 | 2026-12-19 | copy_changed | 【R23 复查修订（Gate 2 复查 W-2，就地，版本号不变）】补记上一轮 I-3 修订行：§4.4 PASSWORD-RESET-REQUEST「投递异常」行的日志表述由「只记事件类型与错误对象」改为「只记事件名与脱敏摘要 `describeDeliveryError`，错误对象不进日志（服务商拒信文本常回显收件地址）」——与 R23 设计说明 §8.1 日志约束及实现（`server/lib/mailer.js`）同步，当时未在本表登记（W-2）；M5 自检行数随之更正，changelog.md 逐章对比 §6 行数同步（后续 M-2~M-4/M-6 各行按实测 15 行计）；接口契约零变更 | §4.4 |
| v1.2 | 2026-12-19 | rule_changed | 【R23 复查修订（W-2/W-3，就地，版本号不变）】§3.4「密码证明不正确」行的落点注改为正常表述并指向 §4.4 第 3 步明注；§4.4 EMAIL-REQUEST-VERIFICATION 第 3 步补明注——口令证明先于第 5 步限流执行、口令错误不消耗该账号的发送限额；M5 自检的 §6 行数按实测更正（v1.2/v1.1 各 9 行，本修订行加入后 v1.2 为 10 行）；S-01 changelog 逐章对比 §6 行数同步更正 | §3.4、§4.4、§6 |
| v1.2 | 2026-12-19 | interface_changed | 【R23 D4 就地修订（D110，v1.2 尚未实现）】STATUS 响应新增 `mailReady`（boolean，SMTP 配置探测）：忘记密码页据此收起邮件表单、设置页「邮箱」卡据此整体显隐（password-recovery PageSpec §5.1、S-01-account PageSpec §5.4）；匿名页可用的公开字段，AuthContext 启动拉取即得 | §4.4「STATUS」 |
| v1.2 | 2026-12-19 | interface_added | 【R23】新增 4 个三段式接口：PASSWORD-RESET-REQUEST、PASSWORD-RESET-COMPLETE（`/api/auth/password/*`）、EMAIL-REQUEST-VERIFICATION、EMAIL-VERIFY（`/api/auth/email/*`） | §4.4 |
| v1.2 | 2026-12-19 | interface_changed | 【R23】ME 响应新增自见字段 `email`（完整地址或 null）与 `emailPending`（候选地址+发起时间或 null）；LOGIN/REGISTER/TOTP 会话响应不追加（登录时刻无需） | §4.4 |
| v1.2 | 2026-12-19 | field_added | 【R23】users 新增可选子文档 `email`（地址+验证时间）、`emailPending`（候选+令牌哈希+过期）、`passwordReset`（令牌哈希+通道+过期） | §4.1 |
| v1.2 | 2026-12-19 | rule_added | 【R23】设计决策 D17~D25（引用 R23 D92~D102 与 D3 决策 D103~D105）；不变量 I14~I19；门控放行清单 +2（密码两接口入 (b) 组，邮箱两接口受门控）；错误码 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`EMAIL_UNAVAILABLE`/`PASSWORD_REQUIRED`(复用)/投递失败 500；限流三组（per-IP 10/h、per-邮箱 5/h、per-账号 5/h，env 可调） | §1.3、§3.3~§3.5、§4.1 |
| v1.2 | 2026-12-19 | enum_added | 【R23】EP-IDENT-10（passwordResetChannel）、EP-IDENT-11（emailBindAction）入池 enum-pool.md v1.4；邮件语言复用 EP-I18N-01（回退 en） | §3.4 |
| v1.2 | 2026-12-19 | state_added | 【R23】重置令牌状态与邮箱绑定状态两组流转 | §4.2 |
| v1.2 | 2026-12-19 | event_added | 【R23】password_reset_email_requested、password_reset_completed、email_bind_requested、email_bind_completed 四个写入点接入 P-04（EP-AUDIT-01 扩值见 P-04 API v1.2） | §4.5 |
| v1.2 | 2026-12-19 | rule_changed | 【R23】D3 就地修订（D106）：完成接口的失效链接提示两通道合一为一句（`LINK_INVALID` 单 message），覆盖 PRD §5.11 的两通道两句口径——完成接口在令牌未命中时无从区分通道 | §3.4、§4.4 PASSWORD-RESET-COMPLETE |
| v1.1 | 2026-11-24 | interface_added | 新增 8 个三段式接口：TOTP-VERIFY、TOTP-RECOVER、TOTP-STATUS、TOTP-SETUP、TOTP-CONFIRM、TOTP-DISABLE（`/api/auth/totp/*`）；PRIVACY-NOTICE、PRIVACY-CONSENT（`/api/privacy/*`） | §4.4 |
| v1.1 | 2026-11-24 | interface_changed | REGISTER 请求体新增必填 `agree`、`privacyVersion`，新增 400 与 409 两个同意校验错误；LOGIN 对已启用两步验证的账号改为返回二次验证挑战且不签发会话，新增 503；REGISTER、LOGIN、ME 的会话响应新增 `status`、`pending` | §4.4 |
| v1.1 | 2026-11-24 | field_added | users 新增可选子文档 `totp`（密文三件套、绑定时间、已用时间步、恢复码散列、待确认绑定）与 `privacy`（版本、时间） | §4.1 |
| v1.1 | 2026-11-24 | state_added | 登录流程（口令 → 二次验证 → 会话）、两步验证绑定状态（未绑定 / 已启用 / 重新绑定） | §4.2 |
| v1.1 | 2026-11-24 | rule_added | 设计决策 D8–D16；不变量 I7–I13；登录后门控与放行清单（新节 §3.5）；按账号的二次验证尝试限流；近期密码证明；失败包络的可选 `code` 字段；REG-PUT 的审计事件 | §1.3、§3.4、§3.5、§4.1 |
| v1.1 | 2026-11-24 | enum_added | EP-IDENT-05~09、EP-AUDIT-03（已入 enum-pool.md v1.2） | §3.4 |
| v1.1 | 2026-11-24 | event_added | 注册、登录、两步验证、隐私同意五类审计事件接入 P-04 | §4.5 |
| v1.1 | 2026-11-24 | rule_changed | 代码阶段修订（v1.1 尚未发布，就地修订）：TOTP-CONFIRM 纳入按账号的二次验证尝试限流，与 TOTP-VERIFY、TOTP-RECOVER 共用同一账号的失败计数；其 401 响应新增 `data.attemptsRemaining`，新增 429（带 `Retry-After`）；口令不匹配时写审计事件 `totp_failed`，确认成功时清零该账号的计数 | §1.3-D12、§3.2、§3.4、§4.4「TOTP-CONFIRM」、§4.5 |
| v1.1 | 2026-11-24 | rule_changed | 代码阶段修订（v1.1 尚未发布，就地修订）：「步骤 1 先于步骤 2」改由接口层保证。原放行清单对 TOTP-SETUP、TOTP-CONFIRM 无条件放行，账号仍欠 `privacy_consent` 时即可直接调用；现改为仅在不再欠 `privacy_consent` 时放行，否则与其余业务接口一样返回 403 GATE_REQUIRED。TOTP-STATUS 仍无条件放行（只读） | §3.5 |
| v1.0 | 2026-11-11 | initial | 逆向归档首次生成：7 接口（5 auth + 2 注册开关）含来源语义与 400/401/403/409/429 全错误码；三参开关判定、账号/会话/开关领域模型依现有实现成文 | — |

### 模板符合性自检记录（M1~M5）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构完整（1.x/2.x/3.x/4.x/5.x/6.x 🔒 全存在；第 2 章为裁剪标注） | ✅ v1.1 新增 §3.5，其余章节编号未变；v1.2/v1.3 章节号零变化；v1.4 零变化（无新增章节） |
| M2 | 接口路径三段式 | ⚠️ v1.0 部分如实标注：`/api/auth/register\|login\|logout\|status\|me` 为两段式，路径为已上线事实，逆向归档不改路径；`/api/admin/settings/registration` 为三段式。【R20】新增的 8 个接口全部三段式 ✅。【R23】新增的 4 个接口全部三段式 ✅。【R24】零新增路径（REGISTER/EMAIL-VERIFY 为既有接口的契约修订），三段式口径不变 ✅。【R25】零新增路径（STATUS 与三处邮件入口为判据语义修订，HTTP 契约零变更）✅ |
| M3 | 枚举引用有定义 | ✅ userRole / registrationSource / accountLifecycle 及【R20】loginStatus / authGate / totpMethod / totpChannel / consentChannel / loginFailureReason / lng 均在 enum-pool.md 定义；【R23】EP-IDENT-10 / EP-IDENT-11 / EP-I18N-01 / EP-AUDIT-01 扩值在 enum-pool.md v1.4 定义；【R24】EP-IDENT-11 扩值 `register` 在 enum-pool.md v1.5 定义；【R25】零新增枚举引用（`mailReady` 为布尔；两级判定相关枚举登记在 P-06 / D-01 文档） |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录含本次更新行 | ✅ §6 v1.4 共 2 行（【R25】增量）；v1.3 共 6 行（【R24】增量）；v1.2 共 15 行（含复查修订各行）；v1.1 共 9 行（含代码阶段修订 2 行） |
