# S-01 账号与准入 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-S-01-auth.md](api-S-01-auth.md) v1.5 |
| 对比基线 | v1.4（2026-12-20，R25；2026-12-21 发布） |
| 生成日期 | 2026-12-26（v1.5 负责人裁定修订行）；2026-12-25（v1.5 行）；2026-12-20（v1.4 行）；2026-12-19（v1.3 行与 v1.2 行）；2026-11-24（v1.1 行） |
| 变更主题 | v1.5【R27】（已发布（2026-12-26，PR #98））：通行密钥登录与两步验证——新增 9 个三段式接口、三处既有响应各增字段、`totp_enroll` 判定修订与门控清单 +6、适用域与来源解析及停用判定、库选型定稿与可注入的适配层、审计五事件与 `login_succeeded` 的 `method`、隐私说明升版本的常量契约与调整清单；v1.4【R25】（已发布（2026-12-21，PR #96））：STATUS `mailReady` 语义改为「邮件功能已对用户开放」（= 发信服务已配置且现行隐私说明已覆盖邮箱；本轮恒 false），三处用户侧邮件入口的 503 判据随之改述；两条邮件通道的投递入口签名与 HTTP 契约零变更、内部改取生效配置（后台配置优先、环境变量兜底）；v1.3【R24】：REGISTER 可选邮箱（占用预检 + 按邮箱限流 + 后台投递）、EMAIL-VERIFY 改令牌单因子（修订 R23 会话因子）、审计 action 扩 register、渲染接入 P-06；v1.2【R23】：忘记密码两接口与邮箱绑定两接口（新增 4 接口）、ME 自见字段、令牌/邮箱子文档、门控放行 +2、限流三组；v1.1【R20】：两步验证（TOTP）、隐私告知与同意、登录后门控、登录类审计事件 |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
| v1.5 | 2026-12-26 | rule_changed | §5.3 | 【主会话真实库核对修订（发版前，就地）】`passkeys.id` 多键唯一索引改为部分唯一索引（`partialFilterExpression: { 'passkeys.id': { $exists: true } }`，照 `email.address` / `emailPending.tokenHash` 先例）：没有 `passkeys` 字段的账号在索引里按 null 建项，不加部分过滤时第二个无通行密钥的账号注册 500 E11000、存量账号上建索引失败；`server/index.js` 同步；查询与约束语义（I20）不变 |
| v1.5 | 2026-12-26 | rule_changed | §4.1、§4.2、§4.5、M5 | 【Gate 1 第 3 / 4 轮 W-7 / W-8 / W-9 修订（就地，版本号不变）】W-7：I28 与 §4.5 明确审计事件——管理员签发 / 邮件 / 服务器脚本三条路径仍写 `password_reset_completed`，D-01 A3 直接改密由 D-01 写 `password_reset`（detail `{}`）；两者均不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥；逐章对比说明同步 D330（I-17）。W-8：§4.2 通行密钥凭据状态图补「密码重置成功（D330）→ 已删除（整体清空；口令验证器绑定不动）」状态边，触发角色行补密码重置。W-9：M5 自检的 §6 v1.5 行数改 15 行 |
| v1.5 | 2026-12-26 | rule_changed | §4.1、§4.2、§4.4「PASSWORD-RESET-COMPLETE」「PASSKEY-REMOVE」、§4.5、§5.1、§5.2 | 【D330 修订（就地，版本号不变；2026-12-26 负责人裁定，修订 D286）】PASSWORD-RESET-COMPLETE 与服务器脚本 `reset-password.js` 重置成功后清空该账号的全部通行密钥（`$unset: { passkeys: '' }`，口令验证器绑定不动、全部会话失效）；管理员签发 / 邮件 / 服务器脚本三条路径与 D-01 A3 直接改密同样适用；审计沿用既有事件（三条路径 `password_reset_completed`、`channel` 不变；D-01 A3 写 `password_reset`），不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥（沿 `totp_reset` 清空通行密钥的既有口径，P-04 API v1.7 §4.4.5）。新增不变量 I28（2026-12-26 Gate 2 W-6 回写：清除不设共用服务方法，三处各自在同一次原子更新里内联 `$unset: { passkeys: '' }`）；错误码与响应体零变更；PASSKEY-REMOVE 的会话注补明重置密码会清空全部通行密钥 |
| v1.5 | 2026-12-25 | rule_changed | §1.3、§3.6、§4.4「PASSKEY-LOGIN」 | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】表述级更正、wire 契约零变更：`e2e/security.e2e.js` 的 `'2026.12.1'` 字面量由五处更正为七处（W-2）；PASSKEY-LOGIN 第 5 步与 D41 补「耗时口径的一处例外」——账号级限流命中在占位验签之前直接返回 401，可利用的前提是对方已持有该账号的有效凭据标识，不泄露账号是否存在（W-6）；§3.6 占位符说明对齐 S-01 PRD v1.6（运行时名 `{{PRIVACY_EFFECTIVE_DATE}}`，源码注释里的 `{{EFFECTIVE_DATE}}` 标为过时写法） |
| v1.5 | 2026-12-25 | interface_added | §3.3、§4.4 | 【R27】（设计稿、未实现）新增 9 个三段式接口 `/api/auth/passkey/*`：免密登录 `request-login` → `login`，两步验证页 `request-verify` → `verify`（凭票据，与 `/totp/verify`、`/totp/recover` 并列），管理 `list`、`setup` → `confirm`、`rename`、`remove`（D34，全局 D304）。匿名验签成功之前不建会话；成功后走与口令登录相同的 `signIn`——同一会话签发与同一条登录记录；功能停用时九个接口 503 |
| v1.5 | 2026-12-25 | interface_changed | §4.4 | 【R27】STATUS 增 `passkeyReady`（只表达功能是否可用，不含任何账号信息）；LOGIN 需要二次验证时增 `passkeyCount`；TOTP-STATUS 增 `passkeyReady` 与 `passkeyCount`（D36，全局 D306）。只增字段；`pending` 形状不变 |
| v1.5 | 2026-12-25 | rule_changed | §3.3、§3.5、§4.4 | 【R27】`totp_enroll` 标识不变、判定改为「管理员既无口令验证器也无通行密钥、且至少一种方式可用」；门控放行清单 +6——四个匿名端点入 (b) 组，`passkey/setup`、`passkey/confirm` 入 AFTER_CONSENT（依据：强制绑定页的第二条路，只在不再欠 `privacy_consent` 时放行，保证每把通行密钥都在确认现行说明之后登记）；`list` / `rename` / `remove` 受门控；`pendingGates` 改可异步（D35，全局 D305） |
| v1.5 | 2026-12-25 | rule_added | §1.3、§3.2、§3.4 | 【R27】适用域与来源：覆盖键 `PASSKEY_RP_ID` / `PASSKEY_ORIGIN` 成对合法时优先，否则由 P-08 `resolveSiteBranding` 解析出的 `settings.publicBaseUrl` 派生（适用域 = 主机名、来源 = 该地址；不能是 IP 地址，须 `https` 或 `http://localhost`）；本地开发两键指向 localhost；停用三项（地址拿不到 / 派生不合法 / 隐私说明版本或生效日期仍是占位符）与启动告警（沿 `TOTP_SECRET_KEY` 的做法）（D37 / D38，全局 D307 / D308）；`server/.env.example` 要新增的六个键写进配置项表 |
| v1.5 | 2026-12-25 | rule_added | §4.1 | 【R27】库选型定稿 `@passwordless-id/webauthn` 2.5.0——按标签复核的四处事实：库没有出题函数（参数自建）、自带挑战只有 18 字节（改用自产的 32 字节）、登记时不查算法（适配层限定 ES256 / RS256）、计数器规则由适配层自判、不依赖报错文本；调用集中在可注入的 `createWebAuthn({ rpId, origin, client })`；挑战存储镜像预登录凭据；不泄露账号是否存在（占位验签、统一 401）（D39~D41，全局 D309~D311） |
| v1.5 | 2026-12-25 | rule_added | §3.2、§3.4、§4.4 | 【R27】限流：四个匿名端点共用按 IP 60 次 / 15 分钟（`AUTH_PASSKEY_RATE_*`，挂处理器前，429 / 503 / 400 同样计数）；验证失败按账号 5 次 / 15 分钟（`PASSKEY_ATTEMPT_RATE_*`，独立于两步验证的计数）（D42，全局 D312；P-02 API v1.2 L7 / L8） |
| v1.5 | 2026-12-25 | event_added / rule_changed | §3.4、§4.5 | 【R27】审计：`passkey_login_succeeded`（`path`）、`passkey_login_failed`（`reason`）、`passkey_added` / `passkey_removed`（`remaining`）、`passkey_renamed`（`nameLength`）；`login_succeeded` 增 `method`（口令 / 通行密钥），R27 之前的存量事件没有这个键、读出时按口令登录解读（D43，全局 D313；P-04 API v1.7，enum-pool.md v1.9 EP-AUDIT-01 扩至 40） |
| v1.5 | 2026-12-25 | field_added | §4.1、§5.2、§5.3 | 【R27】users 新增可选数组 `passkeys`（id、publicKey、algorithm、counter、name、addedAt、lastUsedAt）与多键唯一索引 `{ 'passkeys.id': 1 }`；验签通过后计数器条件更新（D44，全局 D316） |
| v1.5 | 2026-12-25 | enum_added | §3.4 | 【R27】EP-IDENT-13（loginMethod）、EP-IDENT-14（passkeyLoginPath）、EP-AUDIT-04（passkeyFailureReason）、EP-PROTECT-06（通行密钥参数与配置）入池 enum-pool.md v1.9；EP-PROTECT-05 增 `passkeyAnonymous`、`passkeyAttempt` 两行 |
| v1.5 | 2026-12-25 | state_added | §4.2、§4.3 | 【R27】通行密钥凭据状态（无 → 已登记 → 改名 / 最近使用时间更新 → 已删除）；登录流程的两处通行密钥入口；「通行密钥登记」「免密登录 / 两步验证页通行密钥」两个子流程 |
| v1.5 | 2026-12-25 | rule_added | §3.6 | 【R27】隐私说明升版本的常量契约：`PRIVACY_NOTICE_VERSION` 预期 `2026.12.1`（按实际发版月份），`PRIVACY_EFFECTIVE_DATE` 发版前为运行时占位符 `{{PRIVACY_EFFECTIVE_DATE}}`；引用版本号的既有测试与模拟数据的调整清单（必改 4 处、应改 1 处、注释 2 处，其余不改——判断来自读代码，未运行）；设计阶段不改 `server/lib/privacyNotices.js`（D45，全局 D315） |
| v1.5 | 2026-12-25 | rule_changed | §4.1、§5.1 | 【R27】`removeTotp` 改名并扩展为 `resetTwoFactor`（移除口令验证器、清空通行密钥、销毁该账号全部会话）；D-01 A1 增 `passkeyCount`、A7 前置条件放宽、A10 `selfTotp.passkeyCount` 见 D-01 API v1.5（全局 D314） |
| v1.4 | 2026-12-20 | rule_changed | §1.3、§3.4、§4.4「STATUS」 | 【R25】STATUS `mailReady` 的语义修订（D33，全局 D205 的模块落点；修订 R23 D110 / D96 的判据表述）：自 v1.4 起表示「邮件功能已对用户开放」= 发信服务已配置（P-06 第一级：后台保存的配置优先、服务器环境变量兜底）**且**现行隐私说明已覆盖邮箱。本轮隐私说明不升版（仍为 2026.11.1），字段恒为 false——用户侧邮件界面继续隐藏，与现网一致。响应结构不变（一个布尔字段）、消费方不变、门控放行不变；`mailReady` 不再表示「发信服务是否已配置」，后者只在后台接口里给 |
| v1.4 | 2026-12-20 | rule_changed | §4.4「PASSWORD-RESET-REQUEST」「EMAIL-REQUEST-VERIFICATION」「REGISTER」 | 【R25】三处用户侧邮件入口的 503 判据改述为「邮件功能未对用户开放」（`await mailer.isMailReady(appSettings)`），message、code、处理顺序、限流不变；两条邮件通道的投递入口 `sendResetMail` / `sendVerificationMail`（含 REGISTER 后台投递）签名与调用点不变，内部改取生效配置——传输参数与 `from` 取自后台保存的发信服务配置、没有时取环境变量，链接基址在来源为后台配置时取其配置值（不认请求 Host 头的规则不变，P-06 D202） |
| v1.3 | 2026-12-19 | interface_changed | §4.4「REGISTER」 | 【R24】请求体增可选 `email`（邮件功能启用后接受）：带邮箱时地址校验（`EMAIL_FORMAT`）→ 占用预检仅查已验证地址（409 `EMAIL_TAKEN`，message `This email is already in use`；泄露面登记 S-01 PRD v1.3 §13 G-6）→ 建号随写 `emailPending`（来源 register）→ 响应后后台投递验证邮件（不回滚注册）；**不填邮箱时请求与响应和 v1.2 逐字节一致**；限流加 per-邮箱键 `registerEmail`（EP-PROTECT-05 扩行，无论占用与否都计数） |
| v1.3 | 2026-12-19 | interface_changed | §4.4「EMAIL-VERIFY」 | 【R24】改**令牌单因子**（D29/全局 D145——修订 R23 的「会话+令牌双因子」D109）：匿名持有效令牌、入 GATE_EXEMPT (b) 组（与 PASSWORD-RESET-COMPLETE 同型）；按 `emailPending.tokenHash` 定位账号（新增部分索引 D146，镜像 M-6 先例）；响应结构与错误码不变、401/403 GATE_REQUIRED 不再出现；`action` 扩 `register` |
| v1.3 | 2026-12-19 | rule_added | §1.3、§3.3、§3.5、§4.2、§4.3 | 【R24】设计决策 D26~D32（全局 D142~D147 落点）；§3.3 权限矩阵 EMAIL-VERIFY 列改匿名持令牌、REGISTER 列加按邮箱限流注；§3.5 放行清单 +1（EMAIL-VERIFY 入 (b) 组）；状态图加注册入口边、完成边改单因子；子流程触发条件扩注册 |
| v1.3 | 2026-12-19 | field_added | §5.3 | users 新增部分索引 `{ 'emailPending.tokenHash': 1 }`（partialFilterExpression 字段存在——EMAIL-VERIFY 改单因子后按令牌无 `_id` 前置查号，镜像 R23 M-6 先例） |
| v1.3 | 2026-12-19 | enum_value_added | §3.4、§4.5 | EP-IDENT-11（emailBindAction）扩第三值 `register`（enum-pool.md v1.5）；注册路径审计沿用 `email_bind_requested`/`email_bind_completed` 两事件（`action:'register'` 注明来源，consent `consented`），不新增事件类型 |
| v1.3 | 2026-12-19 | rule_changed | §1.5、§3.2、§4.4 | 两处投递调用点改经 `mailTemplates.renderMailMessage` 取主题与正文（P-06 API v1.0 §4.1.4，全局 D140；模板机制属 P-06、发送时机仍属本模块——D120 边界修订）；请求/响应契约与错误码零变更 |
| v1.2 | 2026-12-19 | interface_changed | §4.4「STATUS」 | 【R23 D4 就地修订（D110，v1.2 尚未实现）】响应新增 `mailReady`（boolean）：服务器是否已配置 SMTP（`SMTP_HOST` + `SMTP_FROM` 齐备）。消费方为忘记密码页（password-recovery PageSpec §5.1——据此收起邮件表单，只留管理员通道说明）与设置页「邮箱」卡（S-01-account PageSpec §5.4——据此整体显隐）。选 STATUS 而非 /me：忘记密码页是匿名页，AuthContext 启动拉取 /status 即得，一个字段服务两面。v1.2 其余行（接口、字段、规则）不变 |
| v1.2 | 2026-12-19 | interface_added | §4.4「PASSWORD-RESET-REQUEST」 | 新增邮件自助重置请求（三段式 `/api/auth/password/request-reset`，匿名、门控放行）：无论账号是否存在、投递成败一律统一成功响应（不泄露存在性）；per-IP 10 次/小时 + per-邮箱 5 次/小时双键限流；命中账号时写 `passwordReset` 子文档并经 P-06 投递重置邮件、审计 `password_reset_email_requested`（只记脱敏地址）；未配置 SMTP 时 503 `EMAIL_UNAVAILABLE` |
| v1.2 | 2026-12-19 | interface_added | §4.4「PASSWORD-RESET-COMPLETE」 | 新增完成重置（三段式 `/api/auth/password/reset`，匿名持令牌、门控放行、不限流）：条件更新一次完成口令更新 + 清除 `passwordReset` + 清除 `emailPending`（组合防护 I17），销毁该账号全部会话；失败统一 400 `LINK_INVALID`（D106 就地修订：两通道提示合一）；审计 `password_reset_completed`（consent 按所涉账号同意状态） |
| v1.2 | 2026-12-19 | interface_added | §4.4「EMAIL-REQUEST-VERIFICATION」「EMAIL-VERIFY」 | 新增邮箱绑定/换绑两接口（三段式 `/api/auth/email/*`，会话鉴权、受门控——不入豁免清单 D103）：发起需近期密码证明（沿 TOTP 先例）、唯一性预检 409、per-账号 5 次/小时；完成为候选转正（条件更新 + 部分唯一索引兜底 409）；验证令牌 24 小时单次只存哈希；审计 `email_bind_requested`/`email_bind_completed` |
| v1.2 | 2026-12-19 | interface_changed | §4.4「ME」 | 响应追加自见字段 `email`（完整地址或 null）与 `emailPending`（候选地址+发起时间或 null）；LOGIN/REGISTER/TOTP 会话响应不追加（D105）；`publicUser` 三字段不变 |
| v1.2 | 2026-12-19 | field_added | §4.1 | users 新增可选子文档 `email`（归一化地址+验证时间，部分唯一索引）、`emailPending`（候选+令牌哈希+24h）、`passwordReset`（令牌哈希+签发通道+24h）；不建新集合（D92） |
| v1.2 | 2026-12-19 | rule_added | §1.3、§3.3~§3.5、§4.1 | 设计决策 D17~D25（引用 R23 D92~D102 与 D3 决策 D103~D105）；不变量 I14~I19；门控放行清单 +2（`/api/auth/password/request-reset`、`/api/auth/password/reset` 入 (b) 组；邮箱两接口受门控）；错误码 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`EMAIL_UNAVAILABLE`/`PASSWORD_REQUIRED`(复用)/投递失败 500；SMTP 配置探测（HOST+FROM 齐备）与 `isMailReady()` 降级；限流三组 env |
| v1.2 | 2026-12-19 | state_added | §4.2、§4.3 | 重置令牌状态与邮箱绑定状态两组流转；「密码找回（两通道）」「邮箱绑定/换绑」两个子流程 |
| v1.2 | 2026-12-19 | enum_added | §3.4 | EP-IDENT-10（passwordResetChannel）、EP-IDENT-11（emailBindAction）入池 enum-pool.md v1.4；EP-AUDIT-01 扩值 23→28（P-04 API v1.2）；邮件语言复用 EP-I18N-01（回退 en，沿 resolveLang 先例） |
| v1.2 | 2026-12-19 | event_added | §4.5 | PASSWORD-RESET-REQUEST/COMPLETE、EMAIL-REQUEST-VERIFICATION/VERIFY 四个写入点接入 P-04（五事件中的四个；`password_reset_issued` 来自 D-01 A8） |
| v1.2 | 2026-12-19 | rule_changed | §3.4、§4.4「PASSWORD-RESET-COMPLETE」 | D3 就地修订（D106，PRD §5.11 同步）：完成接口的失效链接提示两通道合一为一句（`LINK_INVALID` 单 message）——令牌未命中时无从区分签发通道 |
| v1.2 | 2026-12-19 | field_changed | §5.3 | users 新增部分唯一索引 `'email.address'`（一邮箱最多一个账号由数据库兜底，I14）；备份恢复日期还原清单补两处 `expiresAt` 与 `verifiedAt` |
| v1.1 | 2026-11-24 | interface_added | §4.4「TOTP-VERIFY」「TOTP-RECOVER」 | 新增二次验证接口（三段式 `/api/auth/totp/*`）：口令通过后持预登录凭据提交 6 位动态口令或恢复码，成功才建立会话；每账号 15 分钟 5 次失败，两种方式共用计数；动态口令以 `lastUsedStep` 条件更新防重放，恢复码以 `$pull` 保证一次性 |
| v1.1 | 2026-11-24 | interface_added | §4.4「TOTP-VERIFY」「TOTP-RECOVER」 | 新增二次验证接口（三段式 `/api/auth/totp/*`）：口令通过后持预登录凭据提交 6 位动态口令或恢复码，成功才建立会话；每账号 15 分钟 5 次失败，两种方式共用计数；动态口令以 `lastUsedStep` 条件更新防重放，恢复码以 `$pull` 保证一次性 |
| v1.1 | 2026-11-24 | interface_added | §4.4「TOTP-STATUS」「TOTP-SETUP」「TOTP-CONFIRM」「TOTP-DISABLE」 | 新增两步验证管理接口：状态查询、开始绑定（返回 otpauth 链接与 Base32 密钥）、确认绑定（返回一次性恢复码，并让其他设备下线；与登录二次验证共用每账号 15 分钟 5 次的失败计数，口令不匹配返回带 `data.attemptsRemaining` 的 401，达到上限返回 429）、关闭（仅普通用户，需密码）；开启与关闭需「近期密码证明」 |
| v1.1 | 2026-11-24 | interface_added | §4.4「PRIVACY-NOTICE」「PRIVACY-CONSENT」 | 新增隐私说明读取（三段式 `/api/privacy/notices/current`，按语言下发纯文本）与同意提交（`/api/privacy/consent/accept`，版本不符返回 409 并带 code） |
| v1.1 | 2026-11-24 | interface_changed | §4.4「REGISTER」 | 请求体新增必填 `agree`、`privacyVersion`；新增 400（未同意）与 409（版本不是当前版本）；账号文档写入 `privacy`；写 `registered`、`privacy_consented` 两条审计事件 |
| v1.1 | 2026-11-24 | interface_changed | §4.4「LOGIN」 | 已启用两步验证的账号改为返回 `{status:'totp_required', ticket}` 且不签发会话；未配置主密钥时 503；登录失败与成功写审计事件 |
| v1.1 | 2026-11-24 | interface_changed | §4.4「REGISTER」「LOGIN」「ME」 | 会话响应统一为「会话用户」结构：在 `publicUser` 之上追加 `status` 与 `pending`（待办步骤数组） |
| v1.1 | 2026-11-24 | field_added | §4.1 | users 新增可选子文档 `totp`（AES-256-GCM 密文三件套、绑定时间、已用时间步、恢复码散列、待确认绑定）与 `privacy`（版本、时间） |
| v1.1 | 2026-11-24 | rule_added | §3.5（新节） | 登录后门控：待办步骤按请求实时派生，全局中间件强制，七条放行路径；存量会话不销毁 |
| v1.1 | 2026-11-24 | rule_added | §1.3、§3.4、§4.1 | 设计决策 D8–D16；不变量 I7–I13；失败包络的可选 `code` 字段；新增环境变量 `TOTP_SECRET_KEY` 与三个限流参数及其未配置时的行为 |
| v1.1 | 2026-11-24 | state_added | §4.2、§4.3 | 登录流程（口令 → 二次验证 → 会话）、两步验证绑定状态；新增「登录（含二次验证）」「两步验证绑定」两个子流程 |
| v1.1 | 2026-11-24 | enum_added | §3.4 | EP-IDENT-05~09、EP-AUDIT-03（已入 enum-pool.md v1.2） |
| v1.1 | 2026-11-24 | event_added | §4.5 | 注册、登录、两步验证、隐私同意五类审计事件接入 P-04 |
| v1.1 | 2026-11-24 | rule_changed | §1.3-D12、§3.2、§3.4、§4.4「TOTP-CONFIRM」、§4.5 | 代码阶段修订（v1.1 尚未发布，就地修订）：绑定确认 TOTP-CONFIRM 纳入按账号的二次验证尝试限流，与 TOTP-VERIFY、TOTP-RECOVER 共用同一账号的失败计数；其 401 响应新增 `data.attemptsRemaining`，新增 429（带 `Retry-After`）；口令不匹配时写审计事件 `totp_failed`（actor 与 subject 均为本人），确认成功时清零该账号的计数 |
| v1.0 | 2026-11-11 | initial | §4.4 | 接口清单初始登记：7 个接口（STATUS、REGISTER、LOGIN、LOGOUT、ME、REG-GET、REG-PUT） |
| v1.0 | 2026-11-11 | initial | §4.1 | 账号、会话、注册开关的领域模型与不变量 I1–I6 |
| v1.0 | 2026-11-11 | initial | §3.4 | 公共规范：3 组枚举、错误码语义表 |

## 逐章对比说明（相对 v1.4）

| 章节 | v1.4 | v1.5 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.4；上游依据至 R25 | 版本 v1.5；文档性质、状态加 v1.5【R27】设计稿；管理模式补「适用域取 P-08、WebAuthn 校验经可注入的适配层」；上游依据补 S-01 PRD v1.6 §5.15~§5.17 等与 D3 决策 D304~D316；新增【R27】规划落点行（四个新库文件、新路由文件与各处扩展） | 补充 |
| §1.1 | 至 R25 邮件就绪语义 | 追加【R27】一条：通行密钥登录、管理、判定修订、停用与隐私说明升版本 | 补充 |
| §1.2 | R25 边界 | 做什么补九个接口、解析与停用判定、常量契约；不做什么补无密码账号等六项、协议实现、P-08、D4；边界注记补三段式与 base64url 编码约定 | 补充 |
| §1.3 | D1–D33 | 追加 D34~D45（全局 D304~D313、D315、D316 的模块落点）；2026-12-25 就地注：D41 的依据列补「耗时口径的一处例外」（Gate 1 W-6） | 新增 |
| §1.4 | 至密码重置令牌 | 追加通行密钥凭据、通行密钥挑战、适用域与来源三个对象；子流程补两项 | 补充 |
| §1.5 | 至 R23 D-01 签发 | P-02 行补两个限流器；新增 P-08、WebAuthn 库、D-01（通行密钥事实与重置）三行 | 补充 |
| §3.1 | 挂载与包络 | 补通行密钥路由文件的挂载方式与 base64url 编码约定 | 补充 |
| §3.2 | 至 PUBLIC_ORIGIN | 增六行：库、两个覆盖键、两组限流 env、P-02 组件、P-08 解析 | 新增 |
| §3.3 | 权限矩阵 16 列 | 追加 4 列通行密钥接口；新增【R27】鉴权与门控逐接口一段 | 扩展 |
| §3.4 | 错误码至 R24 | 错误码增加【R27】16 行；枚举表增 3 行（另 1 行注明不入池）；配置项表增 6 行；新增校验规则与本地开发七条 | 扩展 |
| §3.5 | 放行清单 +2 条、`totp_enroll` 旧判定 | 判定行修订；清单 +6；补可异步说明与调用点 | 修订 |
| §3.6 | 无 | 新节：两个常量的改法、调整清单（必改 4 处、应改 1 处、注释 2 处、其余不改）、发版步骤；2026-12-25 就地注：应改一行的 `'2026.12.1'` 字面量由五处更正为七处，两个常量的说明对齐 S-01 PRD v1.6（占位符统一为运行时名 `{{PRIVACY_EFFECTIVE_DATE}}`）——Gate 1 W-2 与 I-2 | 新节 |
| §4.1 | 至 passwordReset、I19 | users 增 `passkeys` 行与元素表；挑战过程数据；不变量 I20~I28（D330 增 I28）；领域服务 +5 行（四新库 + totpStore 扩展；2026-12-26 W-6 回写：不设共用 `clearPasskeys` 方法）与适配模块规格；业务常量 +8 行 | 扩展 |
| §4.2 / §4.3 | 至邮箱绑定状态与四个子流程 | 新增两处入口的登录流程与凭据状态；子流程 +2 行；2026-12-26 负责人裁定修订 D330：§4.2 重置令牌状态与通行密钥凭据状态补「密码重置清空通行密钥」注与状态边 | 新增 |
| §4.4 | 19 个接口 | 28 个接口；新增「既有接口契约变化摘要」；STATUS、LOGIN、TOTP-STATUS、PRIVACY-NOTICE 各补 R27 注；九个接口详情；2026-12-25 就地注：PASSKEY-LOGIN 第 5 步补「耗时口径的一处例外」（Gate 1 W-6）；2026-12-26 负责人裁定修订：PASSWORD-RESET-COMPLETE 第 2~5 步清空通行密钥、PASSKEY-REMOVE 会话注补明、错误码表注（D330） | 扩展 |
| §4.5 | 至 R24 写入点 | 追加【R27】写入点、失败事件、备份与清理三条；2026-12-26 负责人裁定修订：追加 D330 口令重置清空通行密钥的审计写法一条（三条路径 `password_reset_completed`、D-01 A3 写 `password_reset`） | 补充 |
| §5.1 / §5.2 / §5.3 | 至 R25 | §5.1 `removeTotp` 行改述、`pendingGates` 行补注并 +2 行，另增「口令重置清空通行密钥（三处内联 `$unset`，无共用方法）」一行（D330）；§5.2 +10 行（原 +8 行 + D330 两行：PASSWORD-RESET-COMPLETE 条件更新补 `passkeys` 与 reset-password 脚本行）；§5.3 +1 个多键部分唯一索引（发版前主会话真实库核对修订加 `partialFilterExpression`） | 扩展 |
| §6 | v1.4 两行 | v1.5 十六行（十二行增量 + 一行 Gate 1 第 1 轮就地修订 + 一行负责人裁定 D330 修订 + 一行 Gate 1 第 3 / 4 轮 W-7 / W-8 / W-9 修订 + 一行主会话真实库核对修订）+ M 自检更新 | 扩展 |

## 逐章对比说明（相对 v1.3）

| 章节 | v1.3 | v1.4 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.3；上游依据至 R24 | 版本 v1.4；文档性质、状态加 v1.4【R25】设计稿；管理模式补「配置来源扩展、HTTP 契约不变」；上游依据补 S-01 PRD v1.4 与 P-06 PRD/API v1.2；新增【R25】规划落点行（四处 `isMailReady(` 调用点加 `await` 与 `appSettings`） | 补充 |
| §1.1 | 至 R24 注册可选邮箱 | 追加【R25】一条：`mailReady` 新语义、本轮恒 false、发信服务改在后台配置 | 补充 |
| §1.2 | 不做什么含「SMTP 投递实现与配置探测属 P-06」 | 追加【R25】发信服务配置界面与两级判定属 P-06，本模块只调用第二级结果 | 补充 |
| §1.3 | D1–D32 | 追加 D33（全局 D198 / D202 / D205 的模块落点） | 新增 |
| §3.2 | 至 `renderMailMessage` 与 `PUBLIC_ORIGIN` 两行 | nodemailer 行补 R25 修订；新增 `mailer.isMailReady` / `sendResetMail` / `sendVerificationMail` 组件行 | 补充 |
| §3.4 | 503 行「服务器未配置 SMTP」；配置项表 | 503 行触发条件改述；`SMTP_HOST` 与 `PUBLIC_ORIGIN` 两行补「退为兜底」修订 | 修订 |
| §3.3 / §3.5 | 权限矩阵与门控放行清单 | 不变（零新增路径；`/api/auth/status` 仍在 (b) 组） | 无 |
| §4.1 / §4.2 / §4.3 | 领域模型、状态图、子流程 | 不变（无新子文档字段；邮件通道判据的表述在 PRD §5.12 侧） | 无 |
| §4.4 | 19 个接口 | 仍 19 个（零新增路径）：STATUS 补 R25 修订一条并更正锚点行号；PASSWORD-RESET-REQUEST 第 1、5 步、EMAIL-REQUEST-VERIFICATION 第 1、7 步、REGISTER 请求体与邮箱处理各补 R25 注 | 修订 |
| §4.5 | 审计事件 | 不变（本模块零新增事件；发信服务配置两事件属 P-06） | 无 |
| §5.2 / §5.3 | 集合操作与索引 | 不变（`app_settings` 的发信服务配置文档由 P-06 读写，本模块不直接访问） | 无 |
| §6 | v1.3 六行 | v1.4 两行 + M 自检更新 | 扩展 |

## 逐章对比说明（相对 v1.2）

| 章节 | v1.2 | v1.3 | 变化性质 |
|------|------|------|---------|
| §1.1 | 忘记密码两通道与邮箱绑定 | 追加【R24】注册可选邮箱与验证（修订 R23 D86） | 补充 |
| §1.2 | R23 边界 | 做什么追加 REGISTER 可选 email 与 EMAIL-VERIFY 单因子 | 补充 |
| §1.3 | D17–D25 | 追加 D26–D32（全局 D142~D147 落点） | 新增 |
| §1.4 | email/emailPending/passwordReset 三值对象 | emailPending 行加来源三处注 | 补充 |
| §1.5 | P-06 邮件发送行 | 该行追加渲染接入（D140） | 补充 |
| §3.2 | nodemailer/mailer、SMTP 与限流 env | 追加 registerEmail env 与 renderMailMessage 组件两行 | 新增 |
| §3.3 | 权限矩阵 16 列 | EMAIL-VERIFY 列改「匿名持有效令牌」、REGISTER 列加按邮箱限流注；门控注修订（邮箱发起接口仍受门控、verify 移入 (b) 组） | 修订 |
| §3.4 | 错误码【R23】10 行 | 增加【R24】3 行（EMAIL_FORMAT/EMAIL_TAKEN/429 registerEmail）；emailBindAction 枚举行扩 `register`；配置项表增 1 行 | 扩展 |
| §3.5 | 放行清单 9+2 条 | +1（EMAIL-VERIFY 入 (b) 组）；邮箱发起接口仍受门控 | 修订 |
| §4.1 | 三个子文档表、I14–I19 | 不变（emailPending 来源注在 §1.4/§7 PRD 侧） | 无 |
| §4.2 | 重置令牌与邮箱绑定两组状态 | 邮箱绑定状态图 +1 注册入口边、完成边改单因子 | 修订 |
| §4.3 | 找回与绑定两个子流程 | 邮箱绑定子流程触发条件扩注册 | 修订 |
| §4.4 | 19 个接口 | 仍 19 个（零新增路径）；REGISTER 与 EMAIL-VERIFY 详情修订；EMAIL-REQUEST-VERIFICATION 第 7 步渲染注 | 修订 |
| §4.5 | 【R23】写入点 | 追加【R24】注册写入点与 action 扩值注 | 补充 |
| §5.2 | users 7 行 | +2（REGISTER 占用预检、EMAIL-VERIFY 令牌定位） | 扩展 |
| §5.3 | +2 索引 | +1（emailPending.tokenHash 部分索引） | 扩展 |
| §6 | v1.2 十五行 | v1.3 六行 + M 自检更新 | 扩展 |

## 逐章对比说明（相对 v1.1）

| 章节 | v1.1 | v1.2 | 变化性质 |
|------|------|------|---------|
| §1.1 | 追加两步验证、隐私告知、审计事件 | 追加忘记密码两通道与邮箱绑定 | 补充 |
| §1.2 | R20 边界 | 追加做什么 4 接口与 P-06/D-01 A8 边界、不做什么（解绑/单一服务商对接/SMTP 细节） | 补充 |
| §1.3 | D8–D16 | 追加 D17–D25 | 新增 |
| §1.4 | R20 对象与子流程 | 追加 email、emailPending、passwordReset 三个值对象；找回与绑定两个子流程 | 新增 |
| §1.5 | P-04、D-01 映射 | 追加 P-06 邮件发送、D-01 A8 两行 | 新增 |
| §3.2 | R20 依赖 | 追加 nodemailer/mailer、SMTP 与限流 env、PUBLIC_ORIGIN | 新增 |
| §3.3 | 权限矩阵 15 列 | 追加 4 列新接口与门控注 | 扩展 |
| §3.4 | R20 错误码与枚举 | 错误码增加【R23】10 行；枚举增加 EP-IDENT-10/11；配置项表增 9 行 | 扩展 |
| §3.5 | 放行清单 7+2 条 | +2（密码两接口入 (b) 组）；邮箱两接口明确受门控 | 修订 |
| §4.1 | R20 子文档与 I7–I13 | 追加三个子文档表、I14–I19、mailer/resetTokens 领域服务、3 个常量 | 扩展 |
| §4.2 | 登录与绑定状态 | 追加重置令牌与邮箱绑定两组状态 | 新增 |
| §4.3 | 两个子流程 | 追加找回与绑定两个子流程 | 修订 |
| §4.4 | 15 个接口 | 19 个接口；ME 响应变化；新增 4 个接口详情 | 扩展 |
| §4.5 | R20 审计清单 | 追加【R23】写入点与备份注记 | 补充 |
| §5.2 | R20 集合操作 | 追加 users 6 行、sessions 1 行 | 扩展 |
| §5.3 | 3 个索引 | +2（email.address 部分唯一；passwordReset.tokenHash 部分索引——【R23 复查修订 M-6】） | 扩展 |
| §6 | v1.1 九行（含代码阶段修订 2 行） | v1.2 十五行（含复查修订 W-2/W-3 与 M-2~M-4/M-6 各行）+ M 自检更新 | 扩展 |

## 逐章对比说明（相对 v1.0，v1.1 时生成）

| 章节 | v1.0 | v1.1 | 变化性质 |
|------|------|------|---------|
| §1.1 | 注册、登录、注册开关 | 追加两步验证、隐私告知、审计事件 | 补充 |
| §1.2 | 边界 | 追加做什么的三项与不做的新边界（管理员重置归 D-01、审计存储归 P-04） | 补充 |
| §1.3 | D1–D7 | 追加 D8–D16 | 新增 |
| §1.4 | 4 个对象、无子流程 | 追加两步验证凭据、同意记录、预登录凭据、待办步骤；两个子流程 | 新增 |
| §1.5 | 5 个外部上下文 | 追加 P-04 与 D-01（两步验证重置） | 新增 |
| §3.1 | 挂载与包络 | 追加 `/api/privacy` 前缀、失败包络的可选 `code`、`attachUser` 挂载的内部数据 | 补充 |
| §3.2 | 9 项依赖 | 追加 node:crypto、主密钥与限流环境变量、按键限流器、auditLog | 新增 |
| §3.3 | 权限矩阵 7 列 | 追加 5 列新接口 | 扩展 |
| §3.4 | 错误码 11 行、3 组枚举、既有配置项 | 错误码增加【R20】16 行；枚举增加 6 组；新增配置项表 | 扩展 |
| §3.5 | 无 | 登录后门控 | 新节 |
| §4.1 | users 6 字段、I1–I6、4 个领域服务 | users 追加 `totp`、`privacy`；不变量 I7–I13；领域服务追加 5 个；业务常量追加 10 项 | 扩展 |
| §4.2 | 账号禁用态、开关来源态 | 追加登录流程、绑定状态 | 新增 |
| §4.3 | 无子流程 | 两个子流程 | 修订 |
| §4.4 | 7 个接口 | 15 个接口；REGISTER、LOGIN、ME 三个接口详情变化 | 扩展 |
| §4.5 | 无领域事件 | 追加审计事件清单 | 新增 |
| §5.2 | 3 个集合的操作 | 追加 users 的 6 种条件更新、sessions 的 deleteMany、audit_logs 的 insertOne | 扩展 |
| §5.3 | 3 个索引 | 不变 | 无 |

## 与其他模块的衔接

| 对方模块 | 衔接内容 | 对方文档 |
|---------|---------|---------|
| D-01 权限与用户治理 | 管理员重置他人两步验证（A7），复用本模块导出的 `removeTotp`；【R23】A8 写入本模块的 `passwordReset` 子文档、A9 脚本复用令牌工具与 `destroyUserSessions`；【R24】A1 的 emailStatus/emailPendingMasked 投影读取本模块的 `email`/`emailPending` 子文档（脱敏候选地址进管理面，修订 R23 D99）；【R27】A1 与 A10 读取 `passkeys` 的条数（`passkeyCount`），A7 与服务器脚本改调 `resetTwoFactor`（同时清空通行密钥） | D-01 API v1.5 §4.4.2 A1/A7/A10 |
| P-04 审计日志 | 本模块各写入点调用 `recordAudit`；向其提供 `PRIVACY_NOTICE_VERSION` 供 `consentOf` 使用；【R23】找回与邮箱四写入点，`maskedAddress` 由本模块 `maskEmail` 生成；【R24】`email_bind_*` 两事件 `action` 扩 `register`（EP-IDENT-11 v1.5）；【R27】五个通行密钥写入点、`login_succeeded` 的 `method` 与三个新 detail 键（`path` / `reason` / `remaining`），写入器校验器随之扩展 | P-04 API v1.7 §4.4.2、§4.4.5 |
| P-02 接口防护 | 隐私说明接口的按 IP 限流；二次验证的按账号尝试限流；【R23】passwordResetRequest（per-IP）、passwordResetEmail（per-邮箱）、emailBind（per-账号）三组限流器；【R24】registerEmail（per-邮箱，挂 REGISTER）；【R27】passkeyAnonymous（per-IP，四个匿名通行密钥端点共用）与 passkeyAttempt（per-账号、只计失败，独立于 L6） | P-02 API v1.2（限流登记见 enum-pool v1.9 EP-PROTECT-05） |
| P-06 邮件发送 | 【R23】PASSWORD-RESET-REQUEST 与 EMAIL-REQUEST-VERIFICATION 调用投递；SMTP 探测驱动邮件面整体收起；【R24】两处投递的主题与正文改经 `renderMailMessage` 取值（模板机制属 P-06），注册验证邮件共用同一渲染路径；【R25】STATUS 与三处用户侧邮件入口经 `isMailReady(appSettings)` 取第二级判定「邮件功能已对用户开放」（本轮恒 false）；两条邮件通道的投递入口签名与调用点不变，内部取生效配置（后台保存的发信服务配置优先、环境变量兜底） | P-06 API v1.2 §4.1.8、§4.4.12；S-01 API v1.4 §1.5、AA v1.7 §2.4.6 |
| P-03 离线应用壳 | 登录页是 Lighthouse 预算的实际占用页面，二次验证步骤与隐私说明弹窗须按需加载 | R20 §9.6 |
| P-08 站点品牌【R27】 | 适用域与来源取 `resolveSiteBranding(appSettings)` 解析出的 `settings.publicBaseUrl` 派生；本模块不读后台品牌记录与环境变量链；P-08 的保存校验不因此收紧 | P-08 API v1.1 §1.5、§4.1.5 |
| 枚举池 / 通用枚举【R27】 | EP-IDENT-13（登录方式）、EP-IDENT-14（通行密钥登录路径）、EP-AUDIT-04（通行密钥登录失败原因）、EP-PROTECT-06（通行密钥参数与配置）新入池；EP-AUDIT-01 扩至 40、EP-PROTECT-05 增两行 | enum-pool.md v1.9、common-enums.md v1.8 |

## 变更类型词汇表

| 变更类型 | 含义 | 需要目标节号 |
|---------|------|------------|
| `initial` | 首次生成 | 否 |
| `structural` | 章节增删或重组 | 否 |
| `interface_added` / `interface_changed` / `interface_removed` | 接口增删改 | 是 |
| `field_added` / `field_changed` / `field_removed` | 字段增删改 | 是 |
| `enum_added` / `enum_value_added` / `enum_value_changed` | 枚举增删改 | 是 |
| `state_added` / `state_changed` / `flow_added` / `flow_changed` | 状态或流转增删改 | 是 |
| `rule_added` / `rule_changed` | 规则增删改 | 是 |
| `event_added` / `event_changed` | 领域事件增删改 | 是 |

## 版本号规则

次版本（+0.1）随接口契约变化递增；wire 结构出现语义不兼容的变化时升主版本。v1.1 中 REGISTER 新增必填字段对旧客户端不兼容，但旧客户端会收到明确的 400 提示且发布窗口很短，按次版本登记。v1.4 为判据语义修订（响应结构不变、字段取值本轮与现网相同），按次版本登记。v1.5 对既有接口只增加字段、不改路径、不动 `pending` 的形状；两处内部契约变化（`pendingGates` 可异步、`removeTotp` 改名）不上 wire——按次版本登记。
