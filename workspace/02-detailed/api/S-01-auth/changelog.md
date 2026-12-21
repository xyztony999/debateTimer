# S-01 账号与准入 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-S-01-auth.md](api-S-01-auth.md) v1.4 |
| 对比基线 | v1.3（2026-12-19，R24） |
| 生成日期 | 2026-12-20（v1.4 行）；2026-12-19（v1.3 行与 v1.2 行）；2026-11-24（v1.1 行） |
| 变更主题 | v1.4【R25】（已实现（2026-12-21 交付，待发版））：STATUS `mailReady` 语义改为「邮件功能已对用户开放」（= 发信服务已配置且现行隐私说明已覆盖邮箱；本轮恒 false），三处用户侧邮件入口的 503 判据随之改述；两条邮件通道的投递入口签名与 HTTP 契约零变更、内部改取生效配置（后台配置优先、环境变量兜底）；v1.3【R24】：REGISTER 可选邮箱（占用预检 + 按邮箱限流 + 后台投递）、EMAIL-VERIFY 改令牌单因子（修订 R23 会话因子）、审计 action 扩 register、渲染接入 P-06；v1.2【R23】：忘记密码两接口与邮箱绑定两接口（新增 4 接口）、ME 自见字段、令牌/邮箱子文档、门控放行 +2、限流三组；v1.1【R20】：两步验证（TOTP）、隐私告知与同意、登录后门控、登录类审计事件 |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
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
| D-01 权限与用户治理 | 管理员重置他人两步验证（A7），复用本模块导出的 `removeTotp`；【R23】A8 写入本模块的 `passwordReset` 子文档、A9 脚本复用令牌工具与 `destroyUserSessions`；【R24】A1 的 emailStatus/emailPendingMasked 投影读取本模块的 `email`/`emailPending` 子文档（脱敏候选地址进管理面，修订 R23 D99） | D-01 API v1.3 §4.4.2 A1/A10 |
| P-04 审计日志 | 本模块各写入点调用 `recordAudit`；向其提供 `PRIVACY_NOTICE_VERSION` 供 `consentOf` 使用；【R23】找回与邮箱四写入点，`maskedAddress` 由本模块 `maskEmail` 生成；【R24】`email_bind_*` 两事件 `action` 扩 `register`（EP-IDENT-11 v1.5） | P-04 API v1.3 §4.4.5 |
| P-02 接口防护 | 隐私说明接口的按 IP 限流；二次验证的按账号尝试限流；【R23】passwordResetRequest（per-IP）、passwordResetEmail（per-邮箱）、emailBind（per-账号）三组限流器；【R24】registerEmail（per-邮箱，挂 REGISTER） | P-02 API（限流登记见 enum-pool v1.5 EP-PROTECT-01/05） |
| P-06 邮件发送 | 【R23】PASSWORD-RESET-REQUEST 与 EMAIL-REQUEST-VERIFICATION 调用投递；SMTP 探测驱动邮件面整体收起；【R24】两处投递的主题与正文改经 `renderMailMessage` 取值（模板机制属 P-06），注册验证邮件共用同一渲染路径；【R25】STATUS 与三处用户侧邮件入口经 `isMailReady(appSettings)` 取第二级判定「邮件功能已对用户开放」（本轮恒 false）；两条邮件通道的投递入口签名与调用点不变，内部取生效配置（后台保存的发信服务配置优先、环境变量兜底） | P-06 API v1.2 §4.1.8、§4.4.12；S-01 API v1.4 §1.5、AA v1.7 §2.4.6 |
| P-03 离线应用壳 | 登录页是 Lighthouse 预算的实际占用页面，二次验证步骤与隐私说明弹窗须按需加载 | R20 §9.6 |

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

次版本（+0.1）随接口契约变化递增；wire 结构出现语义不兼容的变化时升主版本。v1.1 中 REGISTER 新增必填字段对旧客户端不兼容，但旧客户端会收到明确的 400 提示且发布窗口很短，按次版本登记。v1.4 为判据语义修订（响应结构不变、字段取值本轮与现网相同），按次版本登记。
