# Gate 2 验证报告 — 代码→交付门控（增量轮 R23「忘记密码」）

| 属性 | 值 |
|------|-----|
| 模块 | S-01 密码找回两通道（管理员签发 + 已验证邮箱自助）与邮箱绑定/验证；D-01 A8 链接签发与 A1 脱敏投影；P-04 审计五新事件；P-06 SMTP 投递通道（`server/lib/mailer.js`） |
| 检查时间 | 2026-12-19 |
| 检查执行 | validation（引擎流水线门控检查员）；规则三层编组：引擎 `engine-rules.md`（GR-01~06 机制层，对照 `…/ai-project-engine/1.0.4/payload/rules/engine-rules.md`）⊕ 栈 `.claude/rules/frontend-rules.md` R1~R6 ⊕ 业务 `profiles/debate-timer/CLAUDE.md`。Profile 绑定已确认（`.claude/settings.json`：`ACTIVE_PROFILE=debate-timer`、`ACTIVE_STACKS=react-vite-web`）。validation 技能 Gate 2 的 BE-xx/FE-xx 清单面向 Java 后端与表单列表页，按 R22 同一口径执行对增量轮适用的子集（范围/契约/回归/红线/文案），另按 ask 指定的 11 项口令与邮箱专项逐条核对 |
| 检查口径 | **增量口径**（GR-01）：只查 ask 给出的后端 28 项 + 前端 23 项 + 设计文档清单；同工作树内并行流水线 R21（站内公告）与 R22（官网三语）的未提交改动不在本轮范围。确定性检查（单测、代码规范、构建、依赖公告扫描 0 条、端到端）已由脚本执行全过，按 ask 约定**未重跑**；本轮补命令判不了的部分：契约逐字段对读、令牌与限流语义、泄漏 grep、console 全查、邮件文案逐字比对、深链独立复测、脚本行为、规格逐态比对、文档同步 |
| 上游 Gate 1 | PASS（第 2 轮完整复查；报告 `workspace/05-reports/gate1-incremental-r23-password-reset.md`） |
| **判定** | **WARN（无阻断项；待确认 1 项 W-1 词条计数回写滞后；INFO 4 条不判级）** |

---

## 一、检查范围（实测确认）

`git status --porcelain` 全量 97 行逐项核对：ask 的后端 28 项、前端 23 项全部在册（新增 12 个未跟踪文件：mailer.js/.test、resetTokens.js/.test、resetPasswordAccount.js/.test、reset-password.js、authPasswordRoutes.test、adminPasswordRoutes.test、PasswordRecoveryPage、ResetPasswordPage、EmailVerifyPage、EmailCard、recovery.js/.test、password-recovery.e2e.js 等）；其余改动逐项归入并行流水线（announcements* / site/ 三文件 / AnnouncementBanner / AnnouncementCard / announcement* / P-05 文档 / interaction/global / site-home）或本轮设计产物（workspace 各册、三份 gate 报告、`.zcode/plans/`）。`.claude/.profile-mounts.json`、`.claude/rules/frontend-rules.md`、`profiles/debate-timer/doc-center.json`、R20 设计说明、S-02/S-04/timer-console 等共享册为既有未提交改动，未触碰。**`git diff --stat -- server/lib/privacyNotices.js` 与 `git status --porcelain -- server/lib/privacyNotices.js` 均零输出**（检查 6 证据）。

---

## 二、执行的检查与命令（全部本会话实际运行）

| # | 检查 | 命令 / 方法 | 结果摘要 |
|---|------|------------|---------|
| 1 | 设计文档重读 | Read 全文：api-S-01-auth.md v1.2（1012 行）、api-D-01-admin.md v1.2、api-P-04-audit.md v1.2、R23 设计说明 v1.0（707 行）、password-recovery.md v1.0、S-01-account §5.4/§5.6、admin-page §4.8/FX-025、login/枚举池 v1.4 关键节；Gate 1 报告全文 | 设计基线在手，D83~D112、A1~A12 逐条可对 |
| 2 | 契约逐字段对读 | 代码 `server/routes/auth.js:207-219/171-188/763-1061`、`server/routes/admin.js:32-45/435-491` 与 API §3.4/§4.4 逐字段对读；测试用例名逐一核对（authPasswordRoutes 33 例、adminPasswordRoutes 9 例） | 见 §三 检查 1 |
| 3 | 令牌机制 | `server/lib/resetTokens.js:19-40`（32 字节 hex/SHA-256/24h 常量）、`auth.js:876-894`（一次条件更新 `$unset` 双子文档+`destroyUserSessions`）、测试 `resetTokens.test.js:19-50`、`authPasswordRoutes.test.js:514-701`（重放/过期/再签发/格式不烧令牌/2FA 不动） | 见 §三 检查 2 |
| 4 | 防探测与限流 | `auth.js:765-831`（统一响应、`hit()` 先于查号 :790）、`rateLimit.js:60-78`（计数型按键限流器）、`rateLimits.js:77-107`（三工厂）、`server/index.js:104-112`（部分唯一索引）、测试 `:297-315`（字节级同体）、`:446-486`（11/6 次 429）、`:1066`（E11000→409） | 见 §三 检查 3 |
| 5 | 管理面泄漏 | `grep -n "email" server/routes/admin.js`（仅 :43 `maskEmail`）；`grep "console\..*(address|token|password|resetLink|body)"` 全 server 三文件仅命中投递失败 error 对象；adminPasswordRoutes.test `:132-171`（脱敏/候选不出现/全响应无完整地址）；authPasswordRoutes.test `:364-368`（审计 trail 无全文无令牌） | 见 §三 检查 4 |
| 6 | 邮件文案逐字比对 | 临时脚本 `/tmp/gate2-r23/mailcopy-check.mjs`（node，提取 R23 §8.2/§8.3 各语言 fenced 正文与主题，与 `mailer.js` 的 `resetMailMessage`/`verificationMailMessage` 输出逐字节比对，链接占位符归一） | 2 封 × 3 语 **全部 OK：主题与正文逐字节一致**（exit 0）；`mailer.test.js:118` 另锁纯文本无 HTML |
| 7 | console 全查 | `grep -n "console\." ` 对 R23 全部 12 个后端文件逐行通读（46 处） | 见 §三 检查 5 与发现 I-3 |
| 8 | SMTP 降级 | `mailer.js:31-55`（两键齐备判定+缓存、端口 465 隐式 TLS、鉴权可选）；`auth.js:777/920`（503 先于一切）；A8 无 mailer 依赖（admin.js:435-491）；e2e/password-recovery.e2e.js 第 1/5/10 例 | 未配置 SMTP：邮件面收起、503、签发照常，三路有测试 |
| 9 | 深链复测 | 临时脚本 `/tmp/gate2-r23/deeplink-check.mjs`（独立模拟 site/404.html:12-30 与应用入口 index.html:45-55 两段脚本；`/reset-password?token=<64-hex>` × 根路径与 /app 两种入口 × 3 个 token 样例） | 6/6 **TOKEN PRESERVED**：还原为 `/app/reset-password?token=<原值>` 逐字节一致；`vite.config.js:52 base=BASE`（Pages 注入 `/app/`）+ `App.jsx:31 basename` 使路由按 `/reset-password` 匹配。与 password-recovery.md:86 回填的实测结论一致 |
| 10 | 脚本行为 | Read `server/scripts/reset-password.js` 全文（146 行）+ `scripts/lib/resetPasswordAccount.js`（56 行）+ 测试 3 例 | 不回显（raw mode 只写 `*`，:42-84）、不进 argv（只读 `--username`）、审计 `password_reset_completed` channel=script consent=system（:41-49）、成功输出只有用户名与会话数（:134-137） |
| 11 | 隐私边界 | git diff/status privacyNotices.js（零输出）；个人数据面 grep：`users` 新子文档仅 email/emailPending/passwordReset（auth.js/admin.js 全查）；`recovery.js:13,156-176`（`email.promptDismissed` 只进 localStorage，读失败降级为未关闭） | 见 §三 检查 6 |
| 12 | 前端路由/词典/状态 | `src/App.jsx:37-41`（三新路由裸注册）；node 脚本比对三份 locale 键集（**605/605/605，差集空**）；node 脚本核对组件 `t()` 字面量键 166 个全部可解析、动态族（audit.event/login/detail、recovery.*、account.email.*）逐一在册；Read PasswordRecoveryPage/ResetPasswordPage/EmailVerifyPage/EmailCard/AdminPage §4.8 段/LoginPage:223-225 | 见 §三 检查 9 |
| 13 | 红线扫描 | `grep -rn "UOMDC"` 与 `grep -rn "已合规|确保合规|符合 PIPL/GDPR/PIPEDA|确保符合"` 对本轮代码与文档（含三份 locale、部署 README、password-recovery.md） | 两项均 **0 命中（exit=1）** |
| 14 | 文档同步 | S-01 PRD :242/:251/:262/:621（D106/D110 回写）、S-01 API §6 :982（W-2/W-3 复查修订行）、password-recovery.md:86/:139（深链实测结论回填）、S-01-account.md:210/:339（两处代码阶段注记）、deploy/baota/README.md:138-157 与 deploy/selfhost/README.md:71-72（SMTP 全键+验证步骤+脚本自救）；INDEX 文档清单版本与各册文档头逐一对照 | 见 §三 检查 10 与发现 W-1 |
| 15 | 依赖 | `server/package.json:19` `"nodemailer": "^10.6.8"`；`server/bun.lock` `nodemailer@10.6.8` 唯一版本记录 | 与 R23 D91（新增 nodemailer）一致；公告扫描 0 条为脚本已跑结论（ask 给定），本轮未重跑 |
| 16 | 测试存在性逐用例 | 5 个新测试文件 + 5 个既有测试增补的用例名逐一核对（本文 §三 各处引用） | 后端路由 42 例（password 33 + admin 9）、纯函数 4 文件（resetTokens 12、mailer 15、resetPasswordAccount 3、recovery/auditView 前端两册）、authGates :128-141 锁门控、auditLog :35-40/:399-409 锁事件面与 IP 例外、backup :115-161 锁日期还原 |

---

## 三、逐项结论（ask 指定 11 项）

### 检查 1 — 契约：五新接口与既有接口改动逐字段对文档 ✅ 过

| 接口 | 文档（api-S-01-auth.md v1.2） | 实现 | 证据 |
|------|------------------------------|------|------|
| PASSWORD-RESET-REQUEST | :817-839 匿名、(b) 组、双键限流、`{address,lng?}`、未命中/命中/投递异常统一 `{success:true}` 无 data、503/400/429 | `auth.js:775-836` 逐步一致（503→格式→lng→邮箱键→查号→`$set` passwordReset→投递→审计） | 测试 :297-315（命中与未命中响应体 `toEqual` 字节一致且 `={success:true}`）、:430-444（503 体）、:399-413（400 体） |
| PASSWORD-RESET-COMPLETE | :840-859 匿名持令牌、不限流、口令格式先于条件更新、一次条件更新改口令+清双子文档、失败统一 400 `LINK_INVALID` 单句、200 `{success:true,message}`、channel 取条件更新前子文档 | `auth.js:838-911` 逐步一致（:843 形状→:849 格式→:879-885 条件更新→:894 `destroyUserSessions`→:895-902 审计） | 测试 :602-657（无效/未命中/过期/重放四响应 `toEqual` 同一 `{success:false,message:RESET_LINK_INVALID,code:'LINK_INVALID'}`）、:543-547（200 体逐字）、:659-687（坏格式不烧令牌）、:689-701（20 连发无 429） |
| EMAIL-REQUEST-VERIFICATION | :861-881 会话、受门控、503→格式→lng→口令证明（先于限流，W-3 注）→预检 409（仅对他人**已验证**地址）→per-账号限流→`$set` 候选→投递失败如实 500→投递成功审计 | `auth.js:913-993` 逐步一致（:933 口令证明先于 :948 `emailBindLimiter.hit`） | 测试 :764-797（PASSWORD_REQUIRED→错误口令，且限额不消耗）、:798-829（新会话免口令）、:855-876（409 `EMAIL_TAKEN`）、:921-952（投递失败 500 且候选保留可重试） |
| EMAIL-VERIFY | :883-900 会话+令牌双因子、聚合管道条件转正、E11000→409 候选保留、过期惰性清扫、200 `{email,action}` | `auth.js:995-1061` 逐步一致（:1019-1025 管道 `$emailPending.address`/`$$NOW`；:1031-1034 `code===11000`→409） | 测试 :953-998（转正+审计 maskedAddress/action）、:999-1032（同句 LINK_INVALID+清扫）、:1033-1051（令牌归属本账号）、:1052-1065（单次重放） |
| D-01 A8 | api-D-01-admin.md :264-284 `{userId}`、自己 400（指定文案）、404、disabled/无邮箱照发、`$set` 覆盖、签发不销毁会话、审计 `password_reset_issued`、200 `{resetLink,expiresIn}`、响应无 code（DA-6） | `admin.js:435-491` 逐项一致（:445 自己 400、:461-470 `$set`、:471-477 审计、:481-487 响应） | 测试 adminPasswordRoutes.test :171-213（哈希落库/会话存活/事件）、:214-224（PUBLIC_ORIGIN 优先）、:225-236（自己 400、非法/未知目标不写任何东西）、:252-267（disabled 与无邮箱照发、再签发作废）、:290-322（两通道全链路：签发→完成→双事件） |
| STATUS 改动 | :536-548 响应增 `mailReady`（isMailReady，匿名页可得） | `auth.js:207-219` `data:{...state, mailReady: mailer.isMailReady()}` | 测试 :226-250（无 SMTP env →false，两键齐→true，真 mailer） |
| ME 改动 | :603-627 追加自见 `email`（完整或 null）与 `emailPending`（`{address,requestedAt}` epoch 或 null，令牌不在其中）；LOGIN/REGISTER/TOTP 会话响应不追加 | `auth.js:171-188 ownEmailFields` 仅用于 `/me`（:384）；`signIn()`（:193-205）走 `sessionUser()` 不含邮箱字段 | 测试 :251-296（ME 携带/无邮箱 null/null/LOGIN 响应不含） |
| A1 改动 | api-D-01-admin.md :170-181 AdminUser 追加 `emailMasked`（string 或 null，读出脱敏不落库；候选不进投影） | `admin.js:32-45` `emailMasked: user.email?.address ? maskEmail(...) : null` | 测试 :132-170（脱敏值/null/候选不出现/全响应无完整地址） |
| 错误码/限流/门控/审计 | §3.4 表 :187-195、§4.4 限流列、§3.5 放行清单、§4.5 写入点 | 五个 code（EMAIL_FORMAT/LINK_INVALID×2 句/EMAIL_TAKEN/EMAIL_UNAVAILABLE/PASSWORD_REQUIRED）+ 投递失败 500 逐一在代码中按文档 message 原文出现；完成类与 A8 无限流中间件；`authGates.js:59-60` +2（(b) 组）且邮箱两接口不在任何清单（:54-58 注释明示）；审计五写入点的 actor/subject/consent/detail 与 P-04 §4.4.5 表 :444-449 逐行一致（含投递成功才写 `email_bind_requested`、未命中不写 `password_reset_email_requested`） | authGates.test :120-146（两密码端点豁免、两邮箱端点 403 GATE_REQUIRED）；auditLog.test :30-40（28 值白名单含五新值）、:399-409（`password_reset_issued` 自见 IP 脱敏、其余 success 例外不脱敏） |

### 检查 2 — 令牌机制 ✅ 过

- **256 位随机**：`resetTokens.js:19,29-31` `RESET_TOKEN_BYTES=32`、`randomBytes(32).toString('hex')` → 64 hex；`resetTokens.test.js:19-28` 锁长度/唯一性。
- **库中只存 SHA-256**：`hashToken`（:33-35）；三个写点全部写 `hashToken(token)`（auth.js:807/961、admin.js:464、seed 同式）；`resetTokens.test.js:37-44` 锁「SHA-256 hex 是唯一存储形态」。
- **24 小时**：`PASSWORD_RESET_TTL_MS=EMAIL_VERIFY_TTL_MS=86400000`（:21-22）；测试断言 `expiresAt-requestedAt === DAY_MS`（authPasswordRoutes :355）。
- **只能用一次**：条件更新成功即 `$unset`（auth.js:879-885），修改数 0 → `LINK_INVALID`（:886-890）；重放测试 :643-650。
- **再签发即作废**：`$set` 覆盖（auth.js:801-813 注释与实现、admin.js:459-470）；双通道测试：邮件再请求使旧链接 400（authPasswordRoutes :374-397）、管理员再签发使旧链接失效（adminPasswordRoutes :268-289）。
- **无效/过期/已用响应体一致**：四情形 `toEqual` 同一响应体（:602-657）；邮箱验证同（:999-1032）。
- **重置成功全部会话失效**：`destroyUserSessions(sessions, target._id)`（auth.js:894），断言会话数 0（:557）且新口令可登录（:560-563）。
- **两步验证子文档不动**：更新只 `$set passwordHash` + `$unset passwordReset/emailPending`（:882-883），`totp` 断言原样（:553-556，含密文与恢复码哈希数组）。
- **在途邮箱验证一并清除**：同一次 `$unset` 含 `emailPending`（I17），断言 `stored.emailPending` undefined（:552）；脚本侧同构（resetPasswordAccount.js:35-38）。
- **过期惰性清扫**：无定时任务，过期分支 `$unset`（auth.js:865-874）+ 测试 :651-653 断言清扫后无残留。
- **备份恢复日期还原**：`backup.js:134` `DATE_KEYS` 补 `verifiedAt`（`expiresAt` 已含），`DATED_COLLECTIONS` 含 `users`（:135）；backup.test.js:115-161 逐字段断言 `passwordReset.expiresAt`/`emailPending.expiresAt`/`email.verifiedAt` 恢复为 Date 且毫秒值一致（S-01 API §4.1 备份注记的落点）。

### 检查 3 — 防探测与限流 ✅ 过

- **命中与未命中响应体一致**：`{success:true}` 无 data（auth.js:831）；测试以 `toEqual(known.json())` 断言字节级一致（:297-315）；投递异常仍统一成功（:415-428）。响应差异只来自格式/可用性/限流（:765-770 注释即 D19/D94 原文）。
- **per-IP 10/h**：`createPasswordResetRequestRateLimiter`（rateLimits.js:77-82，默认 3600000/10）以中间件挂载（auth.js:775），计数先于 handler，400/503 也计数（rateLimits.js:73-75 注释、rateLimit.js:40-41 计数后才 `next()`）；测试第 11 次 429 且 Retry-After 为正整数（authPasswordRoutes :452-467）。
- **per-邮箱 5/h 且未命中也计数**：`passwordResetEmailLimiter.hit(address)` 在 :790、账号查找在 :798——`hit()` 先于任何存在性分支，命中与否计数无差；测试同一地址 6 次（跨 6 个 IP）第 6 次 429（:471-482）；地址键为归一化小写（:781 `normalizeAddress`）。
- **per-账号 5/h**：`emailBindLimiter.hit(String(user._id))`（auth.js:948），第 6 封 429（测试 :893-920）；口令证明先于限流（:933 与 W-3 文档注一致），错误口令不烧限额（测试 :764-797 断言后续仍可用）。
- **只有验证过的邮箱能用于重置**：查号仅 `'email.address': address` 等值（auth.js:798），`emailPending` 候选不参与（:796-797 注释）；`email` 子文档存在 ⇔ 已验证（I15，EMAIL-VERIFY 才写 email）。
- **一邮箱一账号由部分唯一索引保证**：`server/index.js:109-112` `users.createIndex({'email.address':1},{unique:true,partialFilterExpression:{'email.address':{$exists:true}}})`，幂等并列于既有 createIndex；写时预检 409（auth.js:942-946）+ 完成时索引兜底——并发同地址 `error.code===11000` 映射 409 且候选保留（auth.js:1027-1035，测试 :1066-1090 以注入 E11000 的包装集合模拟）。

### 检查 4 — 管理面 ✅ 过

- **不能对自己签发**：`admin.js:445-451` `String(userId)===String(req.user.id)` → 400 `You cannot reset your own password; use the server script if you lost yours`（沿 A7 先例）；测试 :225-236。前端双保险：自己行不渲染按钮（AdminPage.jsx:371）。
- **任何管理接口、日志、审计无完整邮箱**：`grep -n "email" server/routes/admin.js` 仅 :43（`maskEmail` 投影）与 :434（注释）；全部 console 调用无一携带 address/token/password/resetLink 变量（§二-5）；审计 trail 断言 `JSON.stringify(events)` 不含 `own@example.com` 也不含明文令牌（authPasswordRoutes :364-368）；管理响应断言无完整地址（adminPasswordRoutes :132-171）。库侧由写入器校验器兜底：`auditLog.js:42,71` `MASKED_ADDRESS_RE` 格式校验（首字符+`***@`+含点域名），白名单外/值不符即 `AuditShapeError`。
- **后台只显示脱敏值**：A1 `emailMasked`（null=未绑定）；AdminPage.jsx:323 `{row.emailMasked || '—'}`，无任何取回完整地址的入口；「验证中」候选不进投影（DA-12，测试 :149-170）。e2e 第 17 例（password-recovery.e2e.js:399）断言表格无完整地址。

### 检查 5 — 邮件 ✅ 过（含 1 条 INFO 注记）

- **没配置 SMTP 的降级**：`isMailReady()`=`SMTP_HOST`+`SMTP_FROM` 齐备（mailer.js:34-43，缓存按 env 键）；两发送接口第一步 503 `EMAIL_UNAVAILABLE`（auth.js:777-780、:920-923，PASSWORD-RESET-COMPLETE 与 EMAIL-VERIFY 不调用 mailer，不受影响）；界面：忘记密码页 `mailReady!==true` 只渲染管理员通道说明（PasswordRecoveryPage.jsx:67/137-139，STATUS 未返回期间保守降级 FX-19），设置页邮箱整块不渲染（EmailCard.jsx:65-67、EmailSection :297-299），登录页入口恒显（LoginPage.jsx:223-225，login.md v1.2 口径）；管理员签发不依赖 mailer（admin.js A8 全路径无 mailer 引用）。e2e 第 1 例（无邮件只有管理员通道）、第 5 例（503 折叠表单）、第 10 例（设置页无邮箱块）锁定。
- **文案三语逐字一致**：本会话脚本比对——重置邮件与验证邮件 × zh-Hans/en/fr-CA 六组合，**主题与正文全部与 R23 设计说明 §8.2/§8.3 逐字节一致**（仅 `{{RESET_LINK}}`/`{{VERIFY_LINK}}` 换为实际链接值；fr 的弯撇号、«»、窄标点均原样）；`resolveMailLang` 缺失/非法回退 `en`（mailer.js:27-29，测试 :55-67）；纯文本无 HTML（mailer.test.js:118-135）。
- **服务端日志**：R23 后端 12 文件 console 调用 46 处逐行通读——无一打印邮件正文、链接、令牌、口令或邮箱全文；投递失败只记路由名+错误对象（auth.js:820/975），与 R23 §8.1「投递失败只记事件类型与错误对象」一致；脚本输出只有用户名与会话数（reset-password.js:134-137）。**注记（I-3）**：SMTP 服务商的错误文本（如 550 用户不存在回显收件地址）可能出现在错误对象里，属运行时事实，本地无法实测——设计明文选择了记录错误对象，非代码缺陷（见 §四 I-3）。

### 检查 6 — 隐私边界 ✅ 过

- **privacyNotices.js 零改动**：`git diff --stat -- server/lib/privacyNotices.js` 与 `git status --porcelain -- server/lib/privacyNotices.js` 均零输出——R23 §12 第 6 项（新版说明等负责人选定服务商后再定稿）落实。
- **无设计清单外的新增个人数据**：本轮 users 新增子文档恰为 `email`/`emailPending`/`passwordReset`（R23 §4 清单三行）；审计新增 detail 键仅 `maskedAddress`/`action`（脱敏值与枚举，写入器校验器锁死格式）；令牌（明文或哈希）不入审计 detail 白名单（auditLog.js:128-132 五事件的键清单）；引导提示关闭标记只写 localStorage `email.promptDismissed`（recovery.js:13,156-176，读失败降级为未关闭、写失败静默——最坏多提示一次），服务端零记录。
- **审计负面清单**：`AUDIT_FAILURE_TYPES` 不变（仍仅 login_failed/totp_failed，auditLog.js:137）；五新事件全 success；本人视图 5→8（:140-152）；`password_reset_issued` 的 IP 按操作者规则脱敏（:394-408 `toLoginItem`，auditLog.test :399-409 锁死）。

### 检查 7 — 深链 ✅ 过

本会话独立复测（非复述实现者结论）：`/tmp/gate2-r23/deeplink-check.mjs` 按两段脚本源码逐步模拟——`/reset-password?token=<64-hex>` 经 site/404.html（`/app/?/reset-password&token=<hex>` 中转）与应用入口 index.html 解码（`~and~`→`&`、`split('&').join('?')`）还原为 `/app/reset-password?token=<原值>`，3 个 token × 根路径/`/app` 两种入口共 6 例**全部逐字节一致**；`vite.config.js:52 base`（Pages 注入 `/app/`）与 `App.jsx:31 basename` 使 Router 按 `/reset-password` 匹配、`useSearchParams` 取到原 token（ResetPasswordPage.jsx:32-33）。结论与 password-recovery.md:86/:139 回填的实测结论一致；同一机制对 `/verify-email?token=` 同构（路径无关，仅查询串编解码）。

### 检查 8 — 服务器脚本 reset-password.js ✅ 过

- **不回显**：TTY 下 raw mode 逐字符读、只回写 `*`，Enter/Ctrl+C/退格处理（reset-password.js:45-84）；非 TTY（管道）走 readline（终端本无回显）。
- **口令不进命令行参数**：argv 只解析 `--username`/`--yes`（:27-30），新口令仅经交互输入；两次输入一致性校验（:113-117）；Ctrl+C 不以半截口令 resolve（:68-73）。
- **写审计事件**：`resetPasswordByUsername` 成功路径 `recordAudit` `{type:'password_reset_completed', consent:'system', req:null, actorUserId:null, detail:{channel:'script'}}`（resetPasswordAccount.js:41-49），与 P-04 §4.4.5 channel=script 行、D-01 DA-13 一致；同次更新 `$unset passwordReset/emailPending` + `destroyUserSessions`（:35-39）；口令规则与注册同一套（:27-30，测试 :79-89）。
- **有测试**：resetPasswordAccount.test.js 3 例（成功全链路含审计与会被销毁数、口令规则复用、未知账号不写任何东西）。用法与部署文档一致（deploy/baota/README.md:156-157）。

### 检查 9 — 前端 ✅ 过

- **两个公开路由不包守卫**：`src/App.jsx:39-40` `/forgot-password`、`/reset-password` 裸 `React.lazy` 注册于 `/login` 同级，无 ProtectedRoute（/verify-email :41 同为裸路由，落地页自行处理会话问题——EmailVerifyPage.jsx:81-93 未登录带 `next` 去登录并保留 token，FX-186a）。
- **三份词典键集合一致且词条都能解析**：node 比对 `src/locales/{zh-Hans,en,fr-CA}.json` 键集——**各 605 键、两两差集为空**；新组件 `t()` 字面量键 166 个逐一生效；动态键族（`audit.event.*` 五新值、`audit.eventGroup.recovery`、`audit.login.*` 三新键、`audit.detail.maskedAddress/action`、`recovery.*` 24 键、`account.email.*` 25 键、`admin.resetLink*` 8 键+`admin.email`、`auth.forgotPassword`）逐一在册。
- **按交互规格逐状态核对**：忘记密码页（标题/副标题/管理员通道恒显/邮件表单条件渲染/客户端只 trim、格式交服务端 FX-14/`noValidate`/IP 告知行+复用登录页隐私弹窗 FX-15/恒定成功态 FX-16/429 `{{minutes}}`+重试 FX-17/降级保守缺省 FX-18,19/503 折叠表单加提示 FX-20）逐条与 password-recovery §5.1 对读成立；重置页（token 形状预检 FX-22、双口令一致性+长度预校验 FX-24、失效整卡替换且不区分原因 FX-25、成功卡+两步验证提示+去登录 FX-26、令牌只进请求体不写存储不进 console FX-29）逐条对读成立（ResetPasswordPage.jsx:44-119/135-189）；设置页邮箱卡三态+首投不带口令按 `PASSWORD_REQUIRED` 展开（D111，EmailCard.jsx:84-104,198-214）+引导卡关闭只记本机（:251-286）+`mailReady` 驱动整块显隐；验证落地页六态（自动执行一次、未登录引导、失效、成功含地址、409、失败）与 S-01-account §5.5 对读成立；管理页 §4.8（确认框→签发→结果弹窗链接只出现一次→复制带回退→关闭后不 refresh→他人行恒显）与 AdminPage.jsx:181-211/365-380/620-646 对读成立；无邮件形态由 e2e 第 1/10 例与代码降级分支双口径锁定。
- **三语文案直白**：三份 locale 全量感叹号扫描仅命中 1 处 `settings.savedSuccess`（「模板已保存！」）——经 `git diff` 确认非本轮改动（既有键，不在本轮 diff 内）；本轮全部新词条直白说清结果与下一步（如 recovery.emailSent「如果这个邮箱对应一个账号，我们已经发送了重置邮件。请到邮箱查收，链接 24 小时内有效。」、reset.invalidLink 给出两条出路），无系统腔、无空洞夸赞、无合规结论措辞（红线扫描零命中，§二-13）。

### 检查 10 — 文档同步 ✅ 过（含 1 项待确认 W-1）

- **实现偏离已回写**：深链实测结论回填 password-recovery.md:86/:139；D106（完成提示两通道合一）回写 S-01 PRD :242/:251/:621 与 API §3.4 :188；D110（STATUS `mailReady`）回写 API §4.4 :547/:983 与 S-01 PRD :262；W-2/W-3 复查修订回写 API §6 :982；**代码阶段两处词条偏离已注记**（S-01-account.md:210 已验证态不带时间的原因——ME 响应不含 verifiedAt；:339 词条表外补充四键 `account.email.invalid`、`recovery.reset.toggleVisibility`、`audit.detail.maskedAddress`、`audit.detail.action` 及原因）。
- **INDEX 版本与计数**：文档清单各 R23 行版本与 19 份文件文档头逐一吻合（S-01 API v1.2+changelog v1.2、D-01 API v1.2、P-04 API v1.2+changelog v1.2、S-01 PRD v1.2、D-01 PRD v1.2、P-04 PRD v1.1、R23 说明 v1.0、enum-pool v1.4、common-enums v1.3、select-pool v1.3、password-recovery v1.0、login v1.2、S-01-account v1.1、admin-page v1.4）。**词条计数滞后**：INDEX 顶注与 D4 行仍为设计期口径「66 条（recovery.* 23、account.email.* 24…）」，locale 实测为 recovery.* **24**、account.email.* **25**，另有 audit.detail 两键——合计 **70**；四键已在 S-01-account.md:339 注记，但 password-recovery 册自身 §5.3 表仍列 23 键（`recovery.reset.toggleVisibility` 行缺失，注记在邻册）——见 **W-1**。
- **部署文档 SMTP**：deploy/baota/README.md:138-157 专节（两键齐备判定、五键示例、SMTP_PASS 保管、PUBLIC_ORIGIN、三组限流 env、验证方法含 SPF/DKIM 排查指引、脚本自救与「不回显、不进命令行参数」）；deploy/selfhost/README.md:71-72 指向同节；server/.env.example:55-87 全键带注释（与 R23 §10.1 逐键对应）。

### 检查 11 — 依赖 ✅ 过

- `server/package.json:19` `"nodemailer": "^10.6.8"`；`server/bun.lock` 解析记录 `nodemailer@10.6.8`（单一版本、npmmirror 源、完整性哈希在案）——与 D91「新增依赖 nodemailer」一致，经 `server/lib/mailer.js:17` 唯一引用。
- 公告扫描 0 条：ask 给定的确定性脚本结论，本轮按约定未重跑（如实登记，非本检查员复测值）。

---

## 四、发现

### W-1（WARN，文档同步，待确认）：本轮新增词条的计数与词条表登记滞后于实现

- **证据**：locale 实测 `recovery.*` = **24** 键（设计表 23 + 代码阶段补 `recovery.reset.toggleVisibility`——FX-132 要求明文切换按钮带 aria-label，规格表漏配该键）、`account.email.*` = **25** 键（设计表 24 + `account.email.invalid`，:339 注记自述「原表漏配此键」）、另 `audit.detail.maskedAddress`/`audit.detail.action` 两键。四处合计 70，而 INDEX 顶注与 D4 行仍为「66 条（recovery.* 23、account.email.* 24…）」；password-recovery.md §5.3 表仍列 23 键、`toggleVisibility` 行缺失；admin-page.md §4.8 词条登记未含 audit.detail 两键。四处补充目前只集中注记在 **S-01-account.md:339**（含「均已在对应词条表外注记」的自述——其中 password-recovery 册的注记实际缺失，与自述不符）。
- **判断**：非阻断——偏离内容本身已登记（含理由与落点），键集三语一致、全部可解析、文案与规格同源；属计数与登记位置的文档卫生问题（与 Gate 1 W-1/W-2 同类）。建议：① password-recovery.md §5.3 补 `recovery.reset.toggleVisibility` 行并在 §9 就地登记；② INDEX 顶注/D4 行计数按 70（或按「设计 66+代码阶段 4」口径注记）更正；③ admin-page.md §4.8 顺手补 audit.detail 两键注记。均为文字级点验，不需要重跑复查。

### I-1（INFO，注释口径）：auth.js:768-770 注释高估了邮箱键的计数范围

- **证据**：注释称「Both limiters here count requests even when they end in 400/503」；实际 per-邮箱 `hit()`（auth.js:790）在 503 判定（:777）与格式 400（:782）之后，这两类请求不进邮箱键计数——行为**与 API 文档 §4.4 步骤顺序一致**（①503→②格式→④双键限流），仅注释表述过度。per-IP 中间件的对应注释（rateLimits.js:73-75）准确。无需改代码；顺手改注释即可。

### I-2（INFO，测试覆盖注记）：`maskedAddress` 格式校验器与 `password_reset_*` 通道收窄无专属负例单测

- **证据**：`auditLog.js:42,62-72` 的 `MASKED_ADDRESS_RE` 与 `PASSWORD_RESET_CHANNEL_VALUES` 收窄逻辑在案，但 auditLog.test.js 的负例清单（:210-220）未含「传完整邮箱给 `maskedAddress` 应抛 AuditShapeError」「`password_reset_completed` 传 `channel:'self'` 应抛」两个直接断言；现有保障为路由层断言存入的恰是脱敏值（authPasswordRoutes :364/:821/:970）+ 键白名单负例（:168-175）。R23 §3.1 A12 的「单测：detail 白名单外抛错」已由键级负例满足；上述两条值级负例为可选加固，不阻断。

### I-3（INFO，运行时边界）：SMTP 错误文本可能回显收件地址

- **证据**：投递失败按 R23 §8.1 明文记录「事件类型与错误对象」（auth.js:820/975）；部分服务商的 SMTP 拒信文本（如 `550 5.1.1 <address>: Recipient address rejected`）会在错误对象的 message 里带收件地址。设计选择了记录错误对象、且 §8.1 日志约束行只禁正文与链接；代码不主动打印地址。真实错误文本形态取决于所选服务商，本地无法实测——留作上线后观察点（如在意，可在该 catch 里只记 `error.code`/`error.command` 类字段，属后续可选收紧）。

### I-4（INFO，主会话事项）：INDEX 的 B/F 阶段行与 doc-center 仍为 R21 后状态

- **证据**：INDEX 阶段状态表「B 后端代码」「F 前端代码」行最新记录仍为 R21（含回填），R23 代码阶段的产物清单与自检计数尚未由主会话回填；doc-center 领域视图（+P-06）事项沿 Gate 1 I-5 仍开放。属主会话登记事项，本检查按「只追加本轮行」约束未代改。

---

## 五、没验证的内容

- **真实 SMTP 投递**：所有邮件断言基于 stub transport 与真 mailer 的信封/文案/降级逻辑；真实服务商投递（连接、STARTTLS/隐式 TLS、鉴权、退信）未验证——部署后按 deploy/baota/README.md「验证方法」（绑定测试邮箱收验证邮件）执行。
- **SPF/DKIM 等送达配置**：域名侧 DNS 配置未涉及（R23 §9 第 7 项既定范围外）；送达率与垃圾箱表现未测。
- **真实设备与浏览器**：无真机/多浏览器走查；重置页、忘记密码页与邮箱卡在移动端 Safari/Firefox、屏幕阅读器下的表现未测（组件为 MUI 常规件 + aria 属性经 DOM 核对）。
- **线上部署**：按 ask 约束未访问线上站点；`/forgot-password`、`/reset-password`、`/verify-email` 在 GitHub Pages 404 跳转链路中的真实浏览器行为以本报告 §二-9 的脚本模拟为准（实现者实测同口径，均非真实浏览器端到端）。
- **确定性检查未重跑**：单测（后端+前端）、代码规范、构建、端到端全量、依赖公告扫描（0 条）由脚本执行并通过，按 ask 约定本轮未重跑；测试**存在性与断言内容**逐用例核对（§二-16），覆盖率百分比未重测（沿 R21 W2 同一口径）。
- **并发竞态的真实数据库行为**：部分唯一索引兜底（E11000→409）以注入错误的包装集合模拟；真实 MongoDB 下的并发完成/再签发竞态未在真库复现。
- **console 运行时输出**：静态通读 46 处 console 调用（§三 检查 5）；真实运行日志的最终形态（含 I-3 的服务商错误文本）未实测。

---

## 六、总结

**判定：WARN（无阻断项；待确认 1 项 W-1，INFO 4 条不判级）**

- ask 指定 11 项专项检查：**10 项完整通过，1 项（检查 10 文档同步）存在计数级滞后 W-1**。五新接口契约、STATUS/ME/A1 三处改动、令牌机制全套语义、防探测与三键限流、管理面防泄漏、SMTP 降级与三语邮件文案逐字一致、隐私边界（privacyNotices.js 零改动）、深链 token 保真（独立复测 6/6）、脚本自救通道、前端路由/词典/逐状态——全部有本会话命令输出或代码行号证据。
- 确定性检查（单测/规范/构建/端到端/依赖公告 0 条）由脚本执行全过，按 ask 约定未重跑；本轮补的是命令判不了的部分，全部结论标注了证据来源。
- 约束复核：未提交、未推送；未改动 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`；未运行 engine-cli doccenter；未访问线上站点；对 INDEX 只追加本轮行。

## 待主会话登记（建议行）

- **R23 实现轮 Gate 2**：增量口径 11 项全查，判定 **WARN（W-1 词条计数回写滞后，非阻断）**；报告 `workspace/05-reports/gate2-incremental-r23-password-reset.md`
- **INDEX gates 表建议行**：`gate2（代码→交付，增量轮 R23：忘记密码） | WARN（无阻断项；W-1 词条计数回写滞后待确认） | 2026-12-19 | 05-reports/gate2-incremental-r23-password-reset.md | W-1：locale 实测本轮新增词条 70（recovery.* 24、account.email.* 25、audit.detail +2），INDEX 顶注/D4 行仍为设计期 66；password-recovery §5.3 缺 toggleVisibility 行（注记现集中在 S-01-account.md:339）——三处文字级更正`
- 遗留跟进（均不阻断发版）：① W-1 三处文字更正；② I-1 auth.js:768-770 注释顺手改为与文档步骤一致；③ I-2 两条值级负例单测可选加固；④ I-3 上线后观察 SMTP 错误文本是否回显收件地址；⑤ §五 未验证清单（真实 SMTP 投递、SPF/DKIM、真机/多浏览器、线上深链、真库并发竞态）留待部署后按部署文档验证步骤执行。

## 主会话处置记录（2026-12-19）

> 说明：用户为门控设定的策略是「WARN 时暂停」。下面是主会话按用户在 R21 Gate 1、R23 Gate 1 已定的口径（计数与表述级的问题全部修订后再继续）做的处置，已在消息里告知用户。其中第 4 项超出「表述级」范围，属于落实设计既有硬要求的加固，同样已向用户说明，用户可以要求改回。

| 项 | 处置 |
|----|------|
| W-1 词条计数与登记滞后 | 修订后复查：password-recovery.md §5.3 补 `recovery.reset.toggleVisibility` 行并就地登记；admin-page.md §4.8 补 `audit.detail` 两键注记；S-01-account.md:339 的自述改成与事实一致；INDEX 顶注与 D4 行按实测更正（原记 66） |
| I-1 注释口径 | 修订：`auth.js:768-770` 注释改成与接口文档 §4.4 步骤顺序一致 |
| I-2 值级负例单测 | 采纳加固：`auditLog.test.js` 补两条断言——完整邮箱传给 `maskedAddress` 应抛错；`password_reset_completed` 的 `channel` 传非法值应抛错 |
| I-3 SMTP 错误文本可能回显收件地址 | 现在就收紧，不等上线后观察。理由：设计说明对照表 B7 把「邮箱全文不入服务端日志」列为硬要求，而现实现能否守住取决于服务商的错误文本长什么样，这不算落实。做法：投递失败只记脱敏后的错误摘要（错误码、命令、响应码；文本里的邮箱地址、链接、令牌替换成占位符），四个新接口与 A8 签发的外层错误日志走同一处理；设计说明 §8.1 与相关文档同步 |
| I-4 INDEX 的 B/F 两行 | 由主会话在真实库验证之后回填 |

修订后的完整复查结果由复查员追加在下一节。

---

# 复查（第 2 轮完整复查，2026-12-19，validation）

| 属性 | 值 |
|------|-----|
| 触发 | 上轮 4 项处置（W-1 词条计数、I-1 注释口径、I-2 值级负例、I-3 SMTP 错误日志收紧）由实现方修订完毕，按 ask「请完整复查并把新结果追加到同一份报告里」执行 |
| 口径 | **完整复查**：上节（第 1 轮）内容未改写；本轮对修订后的工作树重读设计文档（R23 说明全文、S-01 API v1.2 全文 + changelog、D-01 API v1.2 全文、P-04 API §4.4 关键节 + changelog、password-recovery.md 全文、login §5.7/§5.8、S-01-account §5.3~§5.6、admin-page §4.8、INDEX 相关行）与全部改动代码（后端 12 文件、前端页面组件与词典、e2e 用例名、部署两册），重跑可执行检查（邮件文案逐字比对、深链模拟、词典键集、console/grep/红线/隐私 diff） |
| 确定性检查 | 单测、代码规范、构建、端到端（17 例 password-recovery 在册）、依赖公告扫描 0 条——由脚本执行全过（ask 给定），本轮未重跑 |
| **判定** | **WARN（无阻断项；上轮 W-1 闭合，处置 I-1/I-2/I-3 全部落实；新待确认 1 项 W-2——S-01 API §6 缺一处就地修订登记行，文字级）** |

## 一、上轮 4 项处置的落实核验（逐项，全部落实）

**1. W-1 词条计数与登记滞后 — 闭合。** 四处修订逐一核验：

| 落点 | 证据 |
|------|------|
| password-recovery.md §5.3 补行 | :120 `recovery.reset.toggleVisibility`（显示或隐藏密码 / Show or hide the password / Afficher ou masquer le mot de passe，三语逐字取自 locale 现值）；表计 24 行；§9 :182 就地登记行「词条 23 → 24」 |
| admin-page.md §4.8 补注记 | :184-188 两键 `audit.detail.maskedAddress`（邮箱（脱敏）/Email (masked)/Courriel (masqué)）与 `audit.detail.action`（动作/Action/Action）三语在册；§9 :494 更新记录行登记 |
| S-01-account.md:339 注记改写 | 自述改为与事实一致——「现均已回登记到对应册的词条表（password-recovery.md §5.3 补行、admin-page.md §4.8 补注记……），本注记只保留偏离原因，不再承担登记职责」 |
| INDEX 顶注与 D4 行计数 | 顶注 :14「三语词条共 70 条（recovery.\* 24、account.email.\* 25、audit.detail 新增两键……Gate 2 复查 W-1 按 locale 逐前缀实测更正，原记 66）」；D4 行 :31 password-recovery「24 词条——原记 22」、S-01-account「25 词条——原记 24」、admin-page「17 词条——原记 15」、「合计 70（原记 66）」 |
| 本轮实测复核 | `node locales-check.mjs`（本会话，exit 0）：三份 locale 键数 **605/605/605、差集空**；前缀计数 **recovery.\* 24/24/24、account.email.\* 25/25/25、audit.detail.\* 21（含两新键）**、`auth.forgotPassword` 1、`admin.email` 与 `admin.resetPassword` 组 8 键在册 |

**2. I-1 注释口径 — 闭合。** `server/routes/auth.js:766-774` 注释改为与 API §4.4 步骤顺序一致：per-IP 中间件计数一切请求（含被 400/503 应答的）；per-邮箱键位于 503 判定与格式检查之后，故这两类响应不进邮箱键——与 `rateLimits.js:88-91` 注释同口径。行为本身未改（第 1 轮已判行为与文档一致）。

**3. I-2 值级负例单测 — 闭合。** `server/lib/auditLog.test.js:219-223` 两条新增负例并入既有「rejects values outside the agreed vocabularies」用例：`password_reset_email_requested` 传完整邮箱给 `maskedAddress` 应抛 `AuditShapeError`；`password_reset_completed` 的 `channel` 传 `'self'` 应抛。正向校验器在 `auditLog.js:42`（`MASKED_ADDRESS_RE`）与 :62-66（channel 按 type 收窄）。

**4. I-3 SMTP 错误日志收紧 — 闭合，实现与文档同步到位。**

| 落点 | 证据 |
|------|------|
| 纯函数 | `server/lib/mailer.js:34-36` 三个日志脱敏正则（邮箱/URL/64-hex）、:38-61 `describeDeliveryError(error)`——只读 `code`/`command`/`responseCode` 与 `message`，message 中邮箱地址→`[address]`、URL→`[link]`、64 位十六进制→`[token]`（URL 先替换，链接内的令牌随整段 URL 归隐），无 message 记类型名，原始错误对象不外泄；头注 :14-18 写明约束与动因 |
| 调用点（四新接口 + A8） | `auth.js:826-827`（request-reset 投递失败）、:843/:920/:1007/:1077（四接口外层 catch）、:989-990（验证邮件投递失败）、`admin.js:25-31`（`sendError` 增 `redact` 分支）+ :493（A8 外层 `redact: true`）——全部经 `describeDeliveryError`；其余既有接口错误日志不变（与 R23 说明 §8.1 修订范围一致） |
| 测试 | `mailer.test.js:175-227` 新增 5 例：SMTP 拒信回显收件地址→`<[address]>`（且断言不读取原始 `response` 字段）、链接与令牌→`[link]` 整段、裸 64-hex→`[token]`、E11000 重复键文本中的地址→`[address]`、无 message 记类型名（`TypeError`/`Error`/`object`/`null`/`undefined`） |
| 文档同步 | R23 说明 §8.1 日志约束（:468，`describeDeliveryError` 全规则）、B7（:137）、§ 更新记录（:706，注明实现同步范围「两处投递失败日志与四个新接口、A8 签发的外层错误日志」）；S-01 PRD §9（:478「只记事件名与脱敏摘要，错误对象不进日志——服务商拒信文本常回显收件地址」）；S-01 API §4.4 PASSWORD-RESET-REQUEST「投递异常」行（:829）——**此处的修订未在 §6 登记，见新发现 W-2** |
| `privacyNotices.js` | 不在本次改动内：`git status --porcelain -- server/lib/privacyNotices.js` 零输出 |

**5. I-4（INDEX B/F 行与 doc-center）**：沿处置约定仍由主会话在真实库验证后回填，本轮未动（上轮约束「只追加本轮行」延续）。

## 二、11 项专项在修订后工作树上的完整复查（全部通过）

| # | 检查 | 本会话证据（重跑/重读） |
|---|------|------------------------|
| 1 | 契约 | 五接口逐字段对读维持一致：PASSWORD-RESET-REQUEST（auth.js:779-846 vs API §4.4 :817-839，503→格式→lng→邮箱键→查号→`$set`→投递→审计→统一成功，:829 投递异常行已按 I-3 改写且与实现一致）；PASSWORD-RESET-COMPLETE（:848-923 vs :840-859：形状→口令格式先于条件更新→过期惰性清扫→一次条件更新 `$set passwordHash`+`$unset` 双子文档→`destroyUserSessions`→审计 channel 取更新前子文档）；EMAIL-REQUEST-VERIFICATION（:925-1010 vs :861-881：503→格式→口令证明先于限流（:943-949，W-3 注）→预检 409→per-账号限流→`$set` 候选→投递失败如实 500→成功审计）；EMAIL-VERIFY（:1012-1080 vs :883-900：聚合管道转正 :1036-1042、E11000→409 :1044-1053、惰性清扫 :1054-1062）；D-01 A8（admin.js:436-495 vs D-01 §4.4.2 A8：自己 400 :446-452 原句、404 :453-457、disabled/无邮箱照发、`$set` 覆盖 :459-471、审计 :472-478、响应 `{resetLink, expiresIn}` 无 code :479-488）。STATUS `mailReady`（:215 vs :543-548）；ME 自见 `email`/`emailPending` 仅本人（:176-189/:384-386 vs :613-627；LOGIN 不带——测试 :260-263）；A1 `emailMasked`（admin.js:44 vs DA-12）。错误码五 code+投递 500 message 原文逐一在代码中按文档出现；门控：authGates.js:54-60 密码两接口入 (b) 组、邮箱两接口不入任何清单（:56-58 注释明示）；限流挂载点：per-IP 中间件 :779、per-邮箱 `hit()` :794、per-账号 :960；审计五写入点 actor/subject/consent/detail 与 P-04 §4.4.5 :444-449 逐行一致（auditLog.js:128-132 白名单） |
| 2 | 令牌 | resetTokens.js:19/:21-22/:29-35（32 字节 hex、双 TTL 86400000、SHA-256 hex）+ :38-40 形状校验；三写点全写 `hashToken(token)`（auth.js:811/:973、admin.js:465）；测试：长度/唯一（resetTokens.test.js）、24h 差值（authPasswordRoutes :355）、重放/过期/再签发（:602-657/:643-650、:374-397、adminPasswordRoutes :268-288）、完成销毁全部会话+totp 原样+emailPending 清除（:549-563）、坏格式不烧令牌（:659-687）、20 连发无 429（:689-701）、备份日期还原（backup.js:131-135 `DATE_KEYS` 含 `verifiedAt`、`users` 在 `DATED_COLLECTIONS`；backup.test 在册） |
| 3 | 防探测与限流 | 命中/未命中/投递异常统一 `{success:true}`：代码 :838 + 测试 :297-315（`toEqual` 字节一致）与 :415-428；per-IP 10/h 中间件计数先于 handler（rateLimit.js:40-42、测试 :446-467 第 11 次 429 + Retry-After 正整数）；per-邮箱 5/h `hit()` 先于查号未命中也计数（:794 vs :802、测试 :471-482 跨 6 IP 第 6 次 429）；per-账号 5/h（:960、测试 :893-919）且口令错误不烧限额（:764-796）；仅验证邮箱可查号（:800-802 注释与实现、`emailPending` 候选不参与；EMAIL-VERIFY 才写 `email`——I15）；部分唯一索引 server/index.js:109-112 + 写时预检 409（:951-958）+ 完成时 E11000→409 候选保留（:1044-1053；包装集合模拟测试 :1066-1105） |
| 4 | 管理面 | 不能对自己签发：admin.js:446-452 + 前端自己行不渲染按钮（AdminPage.jsx:371）；`grep -n "email" server/routes/admin.js` 仅 :44（`maskEmail` 投影）与 :435/:491 注释——任何管理接口无完整地址出口；审计 trail 断言无全文无令牌（authPasswordRoutes :364-368、adminPasswordRoutes :207-208）；A1 只出脱敏值/「验证中」候选不进投影（adminPasswordRoutes :132-168）；e2e 第 16 例（password-recovery.e2e.js:399）表格无完整地址 |
| 5 | 邮件 | 降级：`isMailReady()` 两键齐备+缓存（mailer.js:68-80、测试 :33-53）；两发送接口第一步 503（auth.js:781-784/:932-935，测试 :430-444/:748-762）；界面三处降级（PasswordRecoveryPage.jsx:67 保守缺省 :55-65、EmailCard.jsx:65-67 与 EmailSection :297-299、LoginPage 入口恒显 :214-227 与 login.md §5.8 FX-084/086 一致）；A8 无 mailer 依赖（admin.js A8 全路径）；e2e 第 1/5/10 例。**文案逐字比对重跑**：`node mailcopy-check.mjs`（本会话，解析 R23 §8.2/§8.3 主题与正文与 `resetMailMessage`/`verificationMailMessage` 输出比对）→ **2 封 × 3 语主题与正文全部逐字节一致（exit 0）**；纯文本无 HTML（mailer.test.js:119-124）。**console 全查重跑**：R23 后端 12 文件 48 处 console 调用逐行通读——无一打印正文/链接/令牌/口令/邮箱全文；投递失败与四接口外层、A8 外层全部经 `describeDeliveryError`（§一.4）；脚本输出只有用户名与会话数（reset-password.js:135-137）。I-3 闭合后，上轮「SMTP 错误文本可能回显地址」的运行时观察点已由设计修订+实现加固收口 |
| 6 | 隐私边界 | `git diff --stat` 与 `git status --porcelain` 对 privacyNotices.js 均零输出；users 新子文档恰为 `email`/`emailPending`/`passwordReset`（设计 §4 清单三行）；审计 detail 仅 `maskedAddress`/`action`（auditLog.js:128-132 + I-2 负例锁死格式）；`email.promptDismissed` 只进 localStorage（recovery.js:13/:156-176，读失败降级未关闭、写失败静默）；`AUDIT_FAILURE_TYPES` 不变（auditLog.js:137）、本人视图 5→8（:140-152）、`password_reset_issued` IP 按操作者脱敏（P-04 §4.4.4 :411，auditLog.test :399-409 在册） |
| 7 | 深链 | 自读两段脚本（site/404.html:12-30、根 index.html 解码块：`search[1]==='/'` → `~and~`→`&` → `split('&').join('?')`）后独立复测：`node deeplink-check.mjs`（本会话，3 个 64-hex 样例 × 根路径/`/app` 两入口）→ **6/6 TOKEN PRESERVED**，还原为 `/app/reset-password?token=<原值>` 逐字节一致；`vite.config.js:52 base` + `App.jsx:31 basename` 使 Router 按 `/reset-password` 匹配、`useSearchParams` 取原 token（ResetPasswordPage.jsx:32-33）；同构适用 `/verify-email?token=` |
| 8 | 脚本 | reset-password.js：argv 只解析 `--username`/`--yes`（:27-30）、TTY raw mode 只回写 `*` + Ctrl+C 不以半截口令 resolve（:45-84）、两次输入一致性（:109-117）、成功输出只有用户名与会话数（:135-137）、失败只记 error.message（:143-146，`resetPasswordByUsername` 的失败分支不含口令值）；resetPasswordAccount.js：口令规则与注册同套（:27-30）、一次更新 `$set passwordHash`+`$unset` 双子文档（:35-38）、销毁会话（:39）、审计 `password_reset_completed` consent=system channel=script（:41-49）；测试 3 例在册（resetPasswordAccount.test.js，含审计事件与销毁数断言——上轮 §二-10 已逐例核对，本轮复读签名与行为未变）；用法与 deploy/baota/README.md:154 一致 |
| 9 | 前端 | 三公开路由裸注册（App.jsx:39-41，无 ProtectedRoute）；`node locales-check.mjs`：三份词典 605/605/605 差集空、R23 页面组件 211 个字面量 `t()` 键全解析、动态族（audit 五事件、`audit.eventGroup.recovery`、`audit.detail` 两键）在册；逐状态对读维持成立（忘记密码页 FX-12~21、重置页 FX-22~29 含 `toggleVisibility` 的 aria-label/aria-pressed（ResetPasswordPage.jsx:121-126，即 W-1 补配的键的消费点）、验证落地页 FX-20a~d（EmailVerifyPage.jsx:75-151，未登录带 next 保留 token :84-90）、邮箱卡三态+D111 首投免口令（EmailCard.jsx:84-103）+引导只记本机（:251-286）、管理页 §4.8（AdminPage.jsx:181-211 确认→签发→链接只出现一次→关闭不 refresh、:323 脱敏列）；e2e 17 例覆盖无邮件形态（第 1/10 例）；**新词条感叹号扫描 0**（三语 recovery.\*/account.email.\*/admin.reset\*/audit.detail 两键，本会话 node 扫描） |
| 10 | 文档同步 | 上轮偏离回写全部在案（深链实测结论 password-recovery.md:86/:139、D106/D110/W-2/W-3、代码阶段词条注记）；本轮 I-3 修订同步四处（§一.4）+ W-1 修订四处（§一.1）；INDEX 顶注/D4 行计数与 locale 实测一致（:14/:31）；部署两册 SMTP 专节在案（deploy/baota/README.md:138-154 全键+验证方法+SPF/DKIM 排查指引+脚本自救、deploy/selfhost/README.md:71-72 指向同节）；`server/.env.example:55-76` 全键与 R23 §10.1 对应。**新发现 W-2（唯一残留）见 §三** |
| 11 | 依赖 | `server/package.json:19` `"nodemailer": "^10.6.8"`；`server/bun.lock:129` 解析记录 `nodemailer@10.6.8` 单一版本；经 `server/lib/mailer.js:20` 唯一引用。公告扫描 0 条为 ask 给定的脚本结论，本轮未重跑 |

## 三、发现

### W-2（WARN，文档登记，待确认）：S-01 API 的一处就地修订未在其 §6 更新记录登记

- **证据**：`workspace/02-detailed/api/S-01-auth/api-S-01-auth.md` §4.4 PASSWORD-RESET-REQUEST「投递异常」行（:829）在 I-3 修订中由「只记事件类型与错误对象」改为「只记事件名与脱敏摘要 `describeDeliveryError`，错误对象不进日志」——内容修订本身正确且与实现一致；但 §6 更新记录 v1.2 仍为 10 行（:982-:991），首行是 W-2/W-3 复查修订，没有本条登记；M5 自检（:1011）的行数也因此未含此修订。同类就地修订均有登记行可循（D106→:991、D110→:983、W-2/W-3→:982），R23 说明侧已登记（:706）而 API 文档侧漏记。
- **判断**：非阻断——属登记完整性问题（与上轮 W-1/历史 W-2 同类、文字级）。建议：§6 补一行就地修订登记（或在既有 W-2/W-3 复查修订行内带一句「另：§4.4 投递异常行的日志表述随 R23 说明 §8.1 修订同步」）；M5 行数注记随之微调。

### 闭合项（上轮 4 条处置全部落实，无新代码发现）

- **W-1 闭合**（四处修订逐一核验 + locale 实测复核，§一.1）；**I-1 闭合**（§一.2）；**I-2 闭合**（§一.3）；**I-3 闭合**（§一.4，含 5 例新单测与四处文档同步）。
- 上轮 INFO 4 条中：I-1/I-2/I-3 闭合；I-4 仍开放（主会话按处置约定回填 B/F 行与 doc-center）。
- 方法注记（非代码发现）：本轮邮件文案比对脚本首跑曾误报 §8.2 三语不匹配——原因是检查脚本自身的章节切片把 §8.3 内容吞入了 §8.2 的比对范围；修正切片后 6/6 逐字节一致。实现与文档无任何改动，谨此记录以保证证据链可复现。

## 四、没验证的内容（沿用上轮清单，全部仍适用）

- **真实 SMTP 投递**：所有邮件断言基于 stub transport 与真 mailer 的信封/文案/降级逻辑；真实服务商投递（连接、STARTTLS/隐式 TLS、鉴权、退信）未验证——部署后按 deploy/baota/README.md:153「验证方法」执行。
- **SPF/DKIM 等送达配置**：域名侧 DNS 未涉及（R23 §9 第 7 项既定范围外）。
- **`describeDeliveryError` 对真实错误文本的覆盖面**：单测 5 例为构造形态；真实服务商拒信与数据库错误文本以运行时为准——设计指名的三类形态（邮箱地址、URL、64-hex）已覆盖，极端格式（如无点域名地址）不在正则内，属上线后观察点。
- **真实设备与浏览器**：无真机/多浏览器走查（组件为 MUI 常规件 + aria 属性经 DOM 核对）。
- **线上部署**：按 ask 约束未访问线上站点；`/forgot-password`、`/reset-password`、`/verify-email` 的真实浏览器 404 跳转链路以 §二-7 的脚本模拟为准（与实现者实测同口径，均非真实浏览器端到端）。
- **确定性检查未重跑**：单测（后端+前端）、代码规范、构建、端到端全量、依赖公告扫描（0 条）由脚本执行并通过（ask 给定，修订后状态）；测试**存在性与断言内容**逐用例核对（§二），覆盖率百分比未重测（沿上轮口径）。
- **并发竞态的真实数据库行为**：E11000→409 以注入错误的包装集合模拟（authPasswordRoutes:1066-1105）；真实 MongoDB 并发竞态未在真库复现。
- **console 运行时输出**：静态通读 48 处 console 调用（§二-5）；真实运行日志的最终形态未实测。

## 五、总结

**判定：WARN（无阻断项；待确认 1 项 W-2——S-01 API §6 缺 :829 就地修订登记行，文字级）**

- 上轮 4 项处置**全部落实且质量到位**：W-1 四处文档更正与实测一致；I-1 注释与文档步骤对齐；I-2 两条值级负例并入既有用例；I-3 以 `describeDeliveryError` 纯函数 + 5 例单测收口「邮箱全文不入服务端日志」的硬要求，四处文档同步。
- ask 指定 11 项专项在修订后工作树上**完整复查全部通过**（§二），全部结论带本会话命令输出（mailcopy/deeplink/locales 三脚本 exit 0、grep 零命中）或代码行号证据。
- 约束复核：未提交、未推送；未改动 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（porcelain 零输出；受限路径上的既有改动均为并行流水线遗留，与会话开始快照一致）；未运行 engine-cli doccenter；未访问线上站点；检查脚本只写在仓库外临时目录。

## 门控记录建议行（供主会话登记）

- **R23 实现轮 Gate 2 第 2 轮复查**：4 项处置落实核验全过 + 11 项专项完整复查全过，判定 **WARN（无阻断项；新待确认 1 项 W-2：S-01 API §6 缺 :829 登记行）**；报告同文件「复查（第 2 轮）」节
- 遗留跟进（不阻断发版）：① W-2 一行登记（文字级）；② I-4 INDEX B/F 行与 doc-center 由主会话回填；③ §四 未验证清单（真实 SMTP 投递、SPF/DKIM、真机/多浏览器、线上深链、真库并发竞态、describeDeliveryError 对真实错误文本的覆盖面）留待部署后按部署文档验证步骤执行。

---

# 复查（第 3 轮完整复查，2026-12-19，validation）

| 属性 | 值 |
|------|-----|
| 触发 | 上轮遗留 W-2（S-01 API §6 缺 :829 登记行）之外，用户意见驱动了一批**安全加固型复查修订 M-1~M-6**（脚本退出码与管道输入、统一响应先行、限流先于预检、邮件链接不认 Host 头、no-referrer、令牌查号专用索引）。按 ask「请完整复查并把新结果追加到同一份报告里」执行；前两节（第 1、2 轮）内容未改写 |
| 口径 | **完整复查**：设计文档全文重读——S-01 API v1.2（1021 行，全文）+ changelog、D-01 API v1.2 全文、P-04 API v1.2 关键节（§4.3~§4.5、§6）+ changelog、S-01 PRD v1.2（§5.5~§9、§13、领域模型）、D-01 PRD v1.2（FR-2/FR-3/FR-6~FR-9、验收）、P-04 PRD v1.1（§3.4、§5.1~§5.6）、R23 设计说明全文（719 行，§8 文案为逐字比对基准）、password-recovery v1.0 全文、login §7~§9、S-01-account §5.4~§5.6/§7~§9、admin-page §4.4.1/§4.8/§8/§9、枚举三册 R23 条目、INDEX 全文；全部改动代码重读——后端 12 文件（resetTokens/mailer/auth/admin/index/authGates/rateLimit/rateLimits/auditLog/backup/两脚本）与测试（authPasswordRoutes 39 例、adminPasswordRoutes 9 例、mailer 5+ 组、resetTokens、resetPasswordAccount 9 例）、前端 7 文件（App/三新页/EmailCard/AdminPage §4.8 段/LoginPage/authService/recovery）、e2e 18 例与 mocks、部署两册与 .env.example |
| 重跑的可执行检查 | ① `mailcopy-check.mjs`（R23 §8.2/§8.3 解析 vs mailer 输出逐字节）→ **2 封×3 语全部一致，exit 0**；② `deeplink-check.mjs`（site/404.html:12-30 与 index.html:53-61 两段脚本逐步模拟，3 token×2 入口）→ **6/6 TOKEN PRESERVED，exit 0**；③ `locales-check.mjs` → **605/605/605 零差集、recovery.\* 24、account.email.\* 25、audit.detail.\* 21（含两新键）、7 文件字面量 t() 键 unresolved=0，exit 0**；④ console 全查 51 处、admin.js 泄漏 grep、UOMDC 与合规结论两扫、privacyNotices.js porcelain/diff、感叹号扫描（仅既有 `settings.savedSuccess` 一处）、nodemailer 版本（package.json:19 `^10.6.8`、bun.lock:129 单一记录）。三脚本写在仓库外临时目录 |
| 确定性检查 | 单测、代码规范、构建、端到端（password-recovery 现为 18 例——M-5 新增第 9 节 Referer 用例）、依赖公告扫描 0 条——由脚本执行全过（ask 给定），本轮未重跑 |
| **判定** | **WARN（无阻断项；上轮 W-2 闭合，M-1~M-6 全部落实且四落点同步；新待确认 1 项 W-3——deploy/baota/README.md:140 判定句残留 M-4 之前的两键口径，文字级）** |

## 一、W-2 闭合与 M-1~M-6 落实核验（逐项，四落点：设计 ↔ 实现 ↔ 测试 ↔ 文档）

**W-2 — 闭合。** api-S-01-auth.md §6 新增补记行（:991，copy_changed：补记上一轮 I-3 修订行、注明「当时未在本表登记（W-2）」）；M5 自检更新为「v1.2 共 15 行」（:1021，实测 §6 v1.2 行数 :987-:1001 恰为 15，吻合）；changelog.md 逐章对比 §6 行同步为「v1.2 十五行（含复查修订 W-2/W-3 与 M-2~M-4/M-6 各行）」（:64）。

**M-1（脚本退出码说真话 + 管道一次读取）— 落实。**
- 实现：`reset-password.js` 头注写明两套输入形态与退出码约定（:12-28）；管道输入整体读一次（:42-48）、`assignPipedAnswers(splitPipedLines(...), {skipConfirm})` 按提示顺序取行（:130-137）；行数不足 → 「Input incomplete — nothing was changed.」+ exit 1（:133-137）；确认未通过（TTY :120-124 / 管道 :139-143）、两次不一致（:151-155）、账号不存在或口令不合要求（:166-171）、空口令（:126-128/:145-147）、Ctrl+C（TTY reject → :182-185）**全部非零退出**；0 仅在 `resetPasswordByUsername` 返回 ok 时（:174-176 不设 exitCode）。
- 纯函数：`splitPipedLines`（resetPasswordAccount.js:21-27，CRLF/尾换行）、`assignPipedAnswers`（:37-51，缺行报第一个缺的提示名、不触碰任何数据）；`resetPasswordByUsername` 业务规则零变更（归一查号 :58-61、与注册同套口令规则 :64-67、一次更新 `$set passwordHash`+`$unset` 双子文档 :72-75、销毁会话 :76、审计 `password_reset_completed` consent=system channel=script :78-86）。
- 测试：resetPasswordAccount.test.js 专设「piped stdin — one read…（M-1）」组 6 例（:99-136：LF/CRLF 切分、无 --yes 三行顺序、有 --yes 两行、缺行报名、空白口令逐字保留）+ 业务 3 例；9 例全在册。
- 文档：D-01 API A9（:288-289 用法与退出码）+ §6 M-1 登记行（:369）；deploy/baota/README.md:154（交互与 `--yes` 管道两行用法、「退出码为 0 才表示口令已重置」与各非零分支）；R23 说明 § 更新记录（:714）。

**M-2（统一成功响应先行，账号处理挪后台）— 落实。**
- 实现：`auth.js` 注释块改写并声明耗时口径（:766-776）；`res.json({success:true})` 在双键限流之后、任何账号相关处理之前发出（:801-807）；其后 `deliverInBackground`（mailer.js:82-97，inFlightDeliveries 集合保证失败必达 onFailure、绝无未处理 rejection）内完成查号（仅 `'email.address'` 等值 :811）、未命中静默返回（:812-814）、命中签发+`$set` 覆盖（:815-828）、投递（:830）与投递成败都写的审计（:840-847）；后台整体失败只写脱敏日志（:848-853）；`settleDeliveries` 测试钩子（mailer.js:100-104）。
- 测试：authPasswordRoutes :444-487（挂起 findOne 时响应已完整返回 `{success:true}`、mailer 未发、审计为 0；释放后令牌落库、事件恰一条）；:489-509（永不 settle 的投递不扣住响应，命中与未命中一致）；:301（命中/未命中响应体 `toEqual` 字节一致）；:428（投递失败仍统一成功且审计照写）。
- 文档：S-01 API §4.4 步骤 4/5 改写（:825-829）+ 语义行「响应耗时同样与地址是否属于某个账号无关（M-2）」+「进程重启时在途邮件可能丢失」（:836）+ §6 M-2 行（:990）；R23 说明 §5.2 时间线与对照表 A5（:118、:171）+ §716 更新记录；S-01 PRD §5.11（:249）与 §9 异常表（:478）+ :623 更新记录；password-recovery FX-16（:77）+ :184 更新记录。范围注记一致：`/email/request-verification` 不在本次（登录后接口照旧等投递）——实现维持 await（auth.js:998-1010）。

**M-3（每账号限流先于唯一性预检，409 计入配额）— 落实。**
- 实现：`auth.js` 处理顺序——口令证明（:957-963）→ `emailBindLimiter.hit`（:968-972）→ 预检 409（:977-981），注释写明「409 不计数等于不限次探测」（:965-967）。
- 测试：authPasswordRoutes :1025-1048（五连 409 烧配额、第六次 429 且 Retry-After 正整数、mailer.sent 为 0）；口令错误不烧配额的 W-3 语义不变（:911-944）。
- 文档：S-01 API §4.4 第 4 步（:868）+ I14 行注记（:380）+ §6 M-3 行（:989）；R23 说明 §5.2 时间线（:183）与 §9 第 2 项（:605）+ :715；S-01 PRD §5.10（:221）+ :622。

**M-4（isMailReady 三键 + 邮件链接只认 PUBLIC_ORIGIN）— 落实。**
- 实现：`isValidPublicOrigin`（resetTokens.js:77-101——http(s)、主机名非空、除单个斜杠外无路径、无查询串与片段）与 `publicLinkBase(env)`（:112-115，仅读环境变量、非法即 null，头注写明不信任请求的原因）；`isMailReady()` 改三条件且缓存键含 PUBLIC_ORIGIN（mailer.js:109-125）；两封邮件经调用方传 `origin: publicLinkBase()`（auth.js:830、:999）；**A8 保留 Host 回退**——`buildLinkBase(req)`（resetTokens.js:122-133）仅 admin.js:489 使用，注释写明差异理由（:479-485）。
- 测试：mailer.test :33-70（三键齐备才 ready、畸形 PUBLIC_ORIGIN 视同未配置、任一键翻转触发重估）；resetTokens.test :129-158（publicLinkBase 无 Host 回退、合法/缺失/畸形三分支）；authPasswordRoutes :511-591（真 mailer 下 503 先于一切、缺 PUBLIC_ORIGIN 双接口 503、畸形同、**伪造 Host + 同值 Origin 不改变邮件链接基址**）；STATUS mailReady 三键口径（:228）；adminPasswordRoutes :214-224（A8 PUBLIC_ORIGIN 优先）。
- 文档：S-01 API §3.2 两行（:136/:139）、§3.4 配置表（:225-226、:231）、STATUS `mailReady`（:547）、I18（:384）、§4.4 两处投递句（:828、:871）、§6 M-4 行（:988）；R23 说明 D96/D110 行（:86、:100）、§8.2 链接基址（:533）、§10.1 生效判定与样例（:621-633、:647）+ :713；S-01 PRD §5.12（:262）+ :621；password-recovery FX-13（:74）+ :183；`.env.example`（:55-73 全键三键口径 + M-4 注）；deploy/selfhost/README.md:71（三者齐备才算启用）；deploy/baota/README.md:151（启用邮件通道必填 + 伪造 Host 理由 + A8 回退）。
- **新发现 W-3（本节唯一残留，见 §三）**：deploy/baota/README.md:140 的加粗判定句仍是两键口径。

**M-5（重置/验证落地页 no-referrer）— 落实。**
- 实现：根 `index.html:4-8` —— `<meta name="referrer" content="no-referrer" />`，位置先于第三方字体 preconnect/preload（:25-31），注释写明令牌经 Referer 外泄的动因与应用不读 `document.referrer`。
- 测试：e2e 新增用例（password-recovery.e2e.js:213-224）断言 meta content 恒为 `no-referrer`（并注明该 Chromium 构建不暴露 referrerPolicy IDL、以 meta 元素为准）。
- 文档：R23 说明 §5.3「暴露面」行（:199）+ :712；password-recovery FX-29（:97）+ :182。
- 复核：应用侧检索确认无 `document.referrer` 读取（本轮 grep 前端文件零命中）。

**M-6（passwordReset.tokenHash 专用部分索引）— 落实。**
- 实现：`server/index.js:113-120` —— `{ 'passwordReset.tokenHash': 1 }` + `partialFilterExpression`（字段存在），注释写明「匿名不限流接口的每次尝试必须是索引 seek」；与既有 createIndex 并列幂等。
- 实现侧配合：PASSWORD-RESET-COMPLETE 查号改为仅哈希等值、无 `_id` 前置（auth.js:881-884，projection 只取 _id/channel/expiresAt）；带 `_id` 前置的写（:903-904）与惰性清扫（:892-895）不依赖该索引。
- 文档：S-01 API §5.3 索引清单（:969-972）+ M-6 注（:977）+ §5.2 查号行（:945）+ §6 M-6 行（:987，「索引计数由一个改两个」）；changelog §5.3 行（:63）；R23 说明 §1.3（:56）+ :711。**开放事项沿文档自述**：本仓库无启动建索引单测，R23 说明 :711 注明「索引由主会话在真实 MongoDB 上核对启动建索引行为」——仍待主会话执行（列入 §四）。

## 二、11 项专项在修订后工作树上的完整复查（全部通过）

| # | 检查 | 本会话证据（重读/重跑） |
|---|------|------------------------|
| 1 | 契约 | 五接口逐字段对读在 M-2/M-3/M-4 修订后**仍然逐字一致**：PASSWORD-RESET-REQUEST（auth.js:781-860 vs S-01 API :817-837——503(:783)→格式(:788)→邮箱键(:795)→**统一响应先行(:807, M-2)**→后台查号/签发/投递/审计(:808-853)，链接基址 `origin: publicLinkBase()`(:830, M-4)；错误码 `EMAIL_FORMAT`/`EMAIL_UNAVAILABLE`/429 文案与 :187/:190/:194 逐字一致）；PASSWORD-RESET-COMPLETE（:862-937 vs :839-858——形状 400→口令格式先于条件更新(:871-877)→仅哈希查号(:881-884, M-6)→过期惰性清扫(:889-898)→一次条件更新 `$set passwordHash`+`$unset` 双子文档(:900-909)→`destroyUserSessions`(:918)→审计 channel 取更新前子文档(:919-926)→200 文案逐字(:929=文档 :853)）；EMAIL-REQUEST-VERIFICATION（:939-1027 vs :860-880——503(:946)→格式(:951)→口令证明先于限流(:957-963, W-3)→**限流先于预检(:968, M-3)**→409(:977-981)→`$set` 候选(:986-995)→投递失败如实 500+脱敏日志(:1000-1010)→投递成功才审计(:1011-1019)→响应 `{action, expiresIn:86400}`(:1020)）；EMAIL-VERIFY（:1029-1097 vs :882-899——管道转正(:1053-1059)、E11000→409 候选保留(:1061-1070)、惰性清扫(:1071-1078)、审计 action/maskedAddress(:1081-1089)、响应 `{email, action}`(:1090)）；D-01 A8（admin.js:436-499 vs D-01 §4.4.2——自己 400 原句(:446-452=文档 :269)、404、disabled/无邮箱照发、`$set` 覆盖(:462-471)、审计(:472-478)、响应 `{resetLink, expiresIn}` 无 code(:486-492)，基座 `buildLinkBase(req)` 保留 Host 回退与文档 :282 一致）。**既有接口改动**：STATUS `mailReady`（:215=文档 :543-547，三键口径）；ME 自见 `email`/`emailPending`（ownEmailFields :176-189 仅用于 /me（:385），LOGIN/REGISTER/TOTP 会话响应不带——signIn :194-205 走 sessionUser）；A1 `emailMasked`（admin.js:44=DA-12，测试 :132-168 全响应无完整地址）。错误码/限流/门控/审计写入点：`authGates.js` 密码两接口入 (b) 组、邮箱两接口不在任何清单（注释明示 D103）；三组限流工厂默认值与 EP-PROTECT-01/05 一致（rateLimits.js:77-110）；审计五写入点 actor/subject/consent/detail 与 P-04 §4.4.5 :444-449 逐行一致（auditLog.js:128-132 白名单、:42 maskedAddress 校验、:66 channel 按 type 收窄） |
| 2 | 令牌 | 32 字节 hex（resetTokens.js:19/:29-31）、SHA-256 唯一存储形态（:33-35）、24h（:21-22）、形状校验（:38-40）；三个写点全写 `hashToken(token)`（auth.js:822/:990、admin.js:465）；测试：长度/唯一/形状/哈希（resetTokens.test :20-51）、24h（authPasswordRoutes :334 组）、四情形同体 LINK_INVALID（:749-805）、重放/过期/再签发（:749、:385、adminPasswordRoutes :268-288）、坏格式不烧令牌（:806-835）、20 连发无 429（:836-853）、完成销毁全部会话+totp 原样+emailPending 清除（:661-722）、备份日期还原 `verifiedAt` 在 DATE_KEYS、users 在 DATED_COLLECTIONS（backup.js:134-135） |
| 3 | 防探测与限流 | 命中/未命中/投递异常统一 `{success:true}` **且耗时一致**（M-2：:807 先行 + 测试 :444/:489/:301）；per-IP 10/h 中间件计数先于 handler、400/503 也计数（rateLimit.js:40-42、测试 :593-634 第 11 次 429+Retry-After 正整数）；per-邮箱 5/h `hit()` 先于查号、未命中也计数（auth.js:793-799、rateLimits.js:84-98 注释、测试 :593-633 同一用例后半——同址跨 6 个 IP 第 6 次 429）；per-账号 5/h（:968、测试 :1065-1092）且 **409 预检计入同一配额（M-3，测试 :1025-1048）**、口令错误不烧配额（:911-944）；仅 `email.address` 等值可查号、候选不参与（:811 + :809-810 注释）；部分唯一索引 server/index.js:109-112 + 预检 409 + E11000→409 候选保留（:1061-1070，注入测试 :1238-1278） |
| 4 | 管理面 | 不能对自己签发：admin.js:446-452 + 前端自己行不渲染按钮（AdminPage.jsx:371-380）；`grep -n "email\|token\|resetLink" admin.js`——`email` 仅 :44（maskEmail 投影）与注释（:435/:481/:495），`token/resetLink` 仅签发路径与响应字段（:459-489），无任何日志出口；审计 trail 断言无全文无令牌（authPasswordRoutes :364-368、adminPasswordRoutes :207-208 组）；A1 只出脱敏值/候选不进投影（:132-170）；e2e :412 表格无完整地址。审计侧由写入器锁死：`MASKED_ADDRESS_RE`（auditLog.js:42）+ 值级负例（auditLog.test:221-223——完整邮箱应抛、channel:'self' 应抛，I-2 闭合项维持） |
| 5 | 邮件 | 降级：`isMailReady()` 三键（M-4）+ 缓存（mailer.js:114-125）；两发送接口第一步 503（auth.js:783-786/:946-949，测试 :511-571 真_mailer 四分支）；界面三处降级（PasswordRecoveryPage :67 保守缺省 :55-65、EmailCard :65-67 整卡不渲染、LoginPage :223-225 入口恒显）；A8 无 mailer 依赖（admin.js 仅 import resetTokens 工具）；e2e 第 1/5/10 例（无邮件形态）。**文案逐字比对重跑**：`node mailcopy-check.mjs` → 2 封×3 语主题与正文**全部逐字节一致（exit 0）**；纯文本无 HTML（mailer.test:136-142 组）。**console 全查重跑**：R23 后端 12 文件 51 处 console 逐一过目——R23 四接口外层与两处投递失败、A8 外层全部经 `describeDeliveryError`（auth.js:837/:852/:857/:934/:1006/:1024/:1094、admin.js:28+redact:true:497）；既有接口日志不变（范围外，且不涉邮箱数据）；脚本输出只有用户名与会话数（reset-password.js:174-176）、失败只记 error.message（:183）；mailer/resetTokens/rateLimit*/authGates 零 console。M-5 落地后令牌亦不入 Referer（§一.M-5） |
| 6 | 隐私边界 | `git status --porcelain -- server/lib/privacyNotices.js` 与 `git diff --stat` 均**零输出**（本轮与上两轮一致，R23 §12 第 6 项维持）；users 新增子文档恰为 `email`/`emailPending`/`passwordReset`（设计 §4 清单三行，代码全查无第四者）；审计 detail 仅 `maskedAddress`/`action`/`channel`（白名单 :128-132 + 值级负例锁死）；`email.promptDismissed` 只进 localStorage（recovery.js:13/:156-176，读失败降级未关闭、写失败静默）；`AUDIT_FAILURE_TYPES` 不变、本人视图 8 类（auditLog.js:140-151）、`password_reset_issued` IP 按操作者脱敏（:396-399，auditLog.test 在册）；M-5 关闭了令牌经 Referer 的暴露面（§一.M-5） |
| 7 | 深链 | **ask 注记**：ask 原文该条的「实现者的结论：${frontend.summary}」为未填占位符（模板变量未代入），不构成结论依据；本检查员按 ask 要求**自己读两段脚本核对**：site/404.html:12-30（剥前缀→`/app/?/<路由>&<查询串 ~and~ 编码>`）与根 index.html:53-61（`search[1]==='/'` → `~and~`→`&` → `split('&').join('?')` → replaceState）逐行读完，独立复测 `node deeplink-check.mjs` → **3 个 64-hex 样例 × 根路径/`/app` 两入口 = 6/6 TOKEN PRESERVED**，还原为 `/app/reset-password?token=<原值>` 逐字节一致；`vite.config.js` base + `App.jsx:31 basename` 使 Router 按 `/reset-password` 匹配（App.jsx:39-40 裸注册）、`ResetPasswordPage.jsx:32-33` 取原 token；同一机制对 `/verify-email?token=` 同构（EmailVerifyPage.jsx:32）。与 password-recovery.md:86/:140 回填的实测结论一致 |
| 8 | 脚本 | reset-password.js：argv 只解析 `--username`/`--yes`（:36-39）、TTY raw mode 只回写 `*` + Ctrl+C 不以半截口令 resolve（:63-102）、管道一次读取按序取行（:42-48/:130-149, M-1）、**全部失败路径非零退出**（§一.M-1 逐分支）、成功输出只有用户名与会话数（:173-176）、口令不落任何输出；resetPasswordAccount.js：口令规则与注册同套（:64-67）、一次更新双子文档（:72-75）、销毁会话（:76）、审计 consent=system channel=script（:78-86）；测试 9 例（业务 3 + M-1 管道 6）；用法与 deploy/baota/README.md:154 一致（含管道两行示例与退出码说明） |
| 9 | 前端 | 三公开路由裸注册（App.jsx:39-41，无 ProtectedRoute；/verify-email 落地页自带会话分支 :81-93 带 next 保留 token，axios skipRedirect :126）；`node locales-check.mjs`：三份词典 **605/605/605 差集空**、R23 组件字面量 `t()` 键 **unresolved=0**、动态族（audit 五事件 28 键、eventGroup 7 组、audit.login 8、audit.detail 21 含两新键、recovery.* 24、account.email.* 25、admin.resetLink*/resetPassword 组、auth.forgotPassword）逐一在册且三语一致；逐状态对读维持成立——忘记密码页（FX-12~21：管理员通道恒显 :133-135、表单条件渲染 :67/:141、noValidate :145、IP 告知+复用弹窗 :170-181、恒定成功 :190、429 `{{minutes}}`+重试 :92-94/:182-186、503 折叠 :101-104/:137-139）；重置页（FX-22~29：形状预检 :95、双口令一致性+长度预校验 :42/:155/:170-177/:182、失效整卡 :95-119、成功卡+两步验证提示 :74-93、toggleVisibility aria :121-126——W-1 补配键的消费点）；验证落地页六态（FX-20a~f：自动执行一次 :46-73 StrictMode 防抖、未登录带 next :81-93、失效/成功/409/失败 :103-151）；邮箱卡三态+D111 首投免口令（EmailCard :84-104）+409/429 分支（:112-125）+`mailReady` 整卡显隐（:65-67）；管理页 §4.8（AdminPage :184-211 确认→签发→链接只出现一次→关闭不 refresh 只 notify、:628-639 只读全选输入框、:641-646 复制/完成）；e2e 18 例覆盖无邮件形态（第 1/10 例）。**新词条感叹号扫描**：三份 locale 仅命中既有 `settings.savedSuccess`（:168，「模板已保存！」——非本轮键）；本轮全部词条直白无感叹号。M-2 之后忘记密码页文案不变（响应结构与文案零变更），FX-16 的耗时补注与实现一致 |
| 10 | 文档同步 | 上轮 W-2 闭合（§一）；M-1~M-6 六处修订在设计侧逐册登记（R23 说明 :711-717、S-01 API §6 :987-:991、S-01 PRD :621-623、D-01 API §6 :369、password-recovery :182-185、changelog :63-64）；INDEX 顶注与 D4/D3 行的词条与行数计数沿用上轮更正值（:14/:30/:31），与 locale 实测（70）和 §6 实测（15 行）吻合；部署两册：selfhost :71 三键口径正确、baota :151-154 M-4/M-1 口径正确——**baota :140 判定句残留两键口径，见 W-3**；`.env.example` :55-73 三键口径与 R23 §10.1 一致；P-04 changelog v1.2 头与文档头一致。文档头版本盘点：S-01 API v1.2、D-01 v1.2、P-04 v1.2+changelog v1.2、S-01 PRD v1.2、D-01 PRD v1.2、P-04 PRD v1.1、R23 说明 v1.0、password-recovery v1.0、login v1.2、S-01-account v1.1、admin-page v1.4、enum-pool v1.4、common-enums v1.3、select-pool v1.3——与 INDEX 文档清单逐一吻合 |
| 11 | 依赖 | `server/package.json:19` `"nodemailer": "^10.6.8"`；`server/bun.lock:129` 解析记录 `nodemailer@10.6.8`（单一版本）；经 `server/lib/mailer.js:20` 唯一引用。公告扫描 0 条为 ask 给定的脚本结论，本轮未重跑 |

## 三、发现

### W-3（WARN，文档同步，待确认）：deploy/baota/README.md 的生效判定句残留 M-4 之前的「两键」口径

- **证据**：`deploy/baota/README.md:140` 加粗句「**`SMTP_HOST` 与 `SMTP_FROM` 两个键都有值才算已配置**，缺一按未配置处理……」。M-4 之后生效判定是三键（`SMTP_HOST`+`SMTP_FROM`+**合法 `PUBLIC_ORIGIN`**，mailer.js:114-125）；同一节的 :151 与 deploy/selfhost/README.md:71、`server/.env.example`（:55-57）、R23 说明 §10.1（:647）、S-01 API §3.4（:231）均已改为三键口径。M-4 的文档同步（R23 说明 :713 自述「`.env.example`、deploy 两册 README 同步为『启用邮件通道必填』」）改到了 :151 与 selfhost 册，:140 这句加粗判定漏改。
- **影响**：运维只读 :140 会以为配好 HOST+FROM 即启用，实际 `mailReady` 仍为 false、邮件面整体收起；同节 :151 可纠偏，故为文字级不一致而非功能缺陷。
- **建议**：:140 判定句改为三键口径（或去掉加粗两键句、指向 :151 的完整判定），属一行文字修订，不需要重跑复查。

### 闭合与延续

- **上轮 W-2 闭合**（§一）；第 1 轮 I-1/I-2/I-3 的闭合态在本轮工作树复核维持（I-1 注释 :766-776 与 §4.4 步骤一致；I-2 负例 auditLog.test:221-223 在册；I-3 的 describeDeliveryError 及其调用点不变）。
- **方法注记（非代码发现）**：本轮三脚本一次通过；上轮记录过的「mailcopy 脚本首跑误报」教训已在本轮脚本里用章节切片（`section()`）规避。
- **INFO（登记级，不判级）**：S-01 changelog.md 的结构化行 :14（STATUS 行「SMTP_HOST + SMTP_FROM 齐备」）与 :20（「SMTP 配置探测（HOST+FROM 齐备）」）仍是 M-4 之前的表述——这两行是 v1.2 增量当时的变更摘要（历史行性质，沿 R21/R23 对 INDEX 历史行的同一惯例未改写），且 changelog 自身 :63-64 已带 M-6 与「十五行（含 M-2~M-4/M-6）」指向主册 §6；如追求零歧义可在 :14/:20 尾部各加一句「判定口径经 M-4 修订见主册 §6」。
- **INFO（主会话事项）**：R23 说明 :711 自述的「索引由主会话在真实 MongoDB 上核对启动建索引行为」（M-6 的真实库核对）仍待执行；上轮 I-4（INDEX B/F 阶段行回填、doc-center）亦仍开放。
- **事实登记（非发现）**：e2e password-recovery 现为 **18 例**（上轮 17 + M-5 的 Referer 用例 :213）；authPasswordRoutes 现为 **39 例**（上轮 33 + M-2 两例、M-3 一例、M-4 三例）。

## 四、没验证的内容

- **真实 SMTP 投递**：所有邮件断言基于 stub transport 与真 mailer 的信封/文案/降级/后台化逻辑；真实服务商投递（连接、STARTTLS/隐式 TLS、鉴权、退信）未验证——部署后按 deploy/baota/README.md:153「验证方法」执行。
- **SPF/DKIM 等送达配置**：域名侧 DNS 未涉及（R23 §9 第 7 项既定范围外）。
- **`describeDeliveryError` 对真实错误文本的覆盖面**：单测为构造形态（拒信回显地址、整段 URL、裸 64-hex、E11000 重复键、无 message）；真实服务商与数据库错误文本以运行时为准。
- **真实设备与浏览器**：无真机/多浏览器走查（组件为 MUI 常规件 + aria 属性经 DOM/e2e 核对）。
- **线上部署**：按 ask 约束未访问线上站点；`/forgot-password`、`/reset-password`、`/verify-email` 在 GitHub Pages 404 跳转链路中的真实浏览器行为以 §二-7 的脚本模拟为准（均非真实浏览器端到端）。
- **确定性检查未重跑**：单测（后端+前端）、代码规范、构建、端到端全量、依赖公告扫描（0 条）由脚本执行并通过（ask 给定，M-1~M-6 修订后状态）；测试**存在性与断言内容**逐用例核对（§二），覆盖率百分比未重测（沿前两轮口径）。
- **M-6 索引的真实库行为**：启动建索引在真实 MongoDB 上的生效核对由主会话执行（R23 说明 :711 既定分工；本仓库无该单测），本轮只核对了代码与文档。
- **M-2 后台任务的进程级行为**：`deliverInBackground` 的失败必达与未处理 rejection 防护以单测与代码通读为准；真实进程崩溃/重启时在途邮件丢失已被设计接受（文档明示），未做故障注入。
- **console 运行时输出**：静态通读 51 处 console 调用（§二-5）；真实运行日志的最终形态未实测。

## 五、总结

**判定：WARN（无阻断项；待确认 1 项 W-3——deploy/baota/README.md:140 判定句残留两键口径，一行文字修订）**

- 用户意见驱动的六项安全加固 **M-1~M-6 全部落实且四落点同步**：M-1 脚本退出码与管道输入（实现+6 例新测试+两处文档）、M-2 统一响应先行+后台投递（2 例时序测试+五册文档）、M-3 限流先于预检（1 例配额测试+四处文档）、M-4 三键就绪判定+邮件链接不认 Host（实现+8 例测试+七处文档，唯 deploy/baota:140 一句漏改=**W-3**）、M-5 no-referrer（meta+e2e+两册文档）、M-6 令牌查号专用部分索引（index.js+文档，真实库核对留主会话）。上轮 W-2 闭合（§6 :991+M5 :1021+changelog :64）。
- ask 指定 11 项专项在修订后工作树上**完整复查全部通过**（§二），全部结论带本会话命令输出（mailcopy/deeplink/locales 三脚本 exit 0、泄漏 grep 与红线两扫零命中、console 51 处过目）或代码行号证据。
- 约束复核：未提交、未推送；未改动 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（porcelain 与 diff 均零输出）；未运行 engine-cli doccenter；未访问线上站点；检查脚本只写在仓库外临时目录；对 INDEX 只追加本轮行。

## 门控记录建议行（供主会话登记）

- **R23 实现轮 Gate 2 第 3 轮复查**：W-2 闭合 + 用户意见修订 M-1~M-6 落实核验全过 + 11 项专项完整复查全过，判定 **WARN（无阻断项；新待确认 1 项 W-3：deploy/baota/README.md:140 判定句残留 M-4 前两键口径）**；报告同文件「复查（第 3 轮）」节
- 遗留跟进（不阻断发版）：① W-3 一句文字修订（baota README:140 改三键口径或指向 :151）；② INFO 两则按需处理（changelog :14/:20 历史行加 M-4 指引句——可选；M-6 真实库建索引核对 + INDEX B/F 行与 doc-center——主会话）；③ §四 未验证清单（真实 SMTP 投递、SPF/DKIM、真实错误文本覆盖面、真机/多浏览器、线上深链、真库并发竞态与建索引、覆盖率）留待部署后按部署文档验证步骤执行。
