# Gate 2 验证报告 — 代码→交付门控（增量轮 R27 通行密钥登录：Passkey 免密登录与两步验证）

| 属性 | 值 |
|------|-----|
| 模块 | S-01-08 通行密钥（登录 / 两步验证替代路径 / 账号设置与管理），横切 S-01 门控与隐私说明升版本、P-04 审计五事件、P-02 两个限流器、D-01 三处治理随动、P-08 生效站点对外地址复用；横切设计说明 R27 |
| 扫描路径 | 工作区全量 diff（后端 40、前端 60 个清单文件 + 2 个清单外文件 + 20 个新增文件），定向实读 `server/`、`src/`、`e2e/`、`deploy/`、`workspace/` |
| 检查时间 | 2026-12-26 |
| 规则编组 | 引擎规则（`payload/rules/engine-rules.md`：ER-01~05、GR-01~06、DR-01~04）⊕ 技术栈规则（`payload/profiles/react-vite-web/rules/frontend-rules.md` 与 `.claude/rules/frontend-rules.md` 同一份：R1~R6）⊕ 业务规则（`profiles/debate-timer/profile.yaml`：workspace 三规约池 + 本轮 ask 十项专项 + 设计说明 R27 审定的安全口径与隐私修订稿） |
| 确定性检查 | 按 ask 口径**未重跑全量**：单测、代码规范（前端全量 + 本轮后端文件定向）、构建、依赖公告扫描（0 条）、端到端、界面走查（276 张截图 + 交互 262/262 全过）均由脚本先行执行且全过（ask 给定）。本轮自查只做实读、定向脚本核对与截图复核（见 §6「本轮实跑的命令」） |
| 判定 | **WARN（无阻断项）**——ask ①②③④⑤⑥⑦⑧ 专项全过，⑨ 缺 1 个设计清单内 e2e 用例、⑩ 文档计数与回写待主会话；CRITICAL 违规 0 项；待确认 7 项（W-1~W-7，均为测试补充 / 发版步骤 / 文档计数 / 范围登记 / 回写 / 负责人确认级，不涉接口契约、数据边界、泄露面与流程次序）+ 注记 9 项（I-1~I-9） |

> 约束复核：本轮只新增本报告并更新 `workspace/INDEX.md` 的门控记录与 Gate 2 阶段状态行；未提交、未推送；未改动 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`、`.zcode-site/`、`site/`、`public/CNAME`；未运行 engine-cli doccenter；未访问线上站点；未重跑全量确定性检查。

---

## 0. Gate 2 基础检查（按引擎 → 技术栈 → 业务三层编组）

### 1. 后端规则扫描（激活链组装）

`ACTIVE_STACKS=react-vite-web` 只含前端栈（`payload/profiles/react-vite-web/profile.yaml` 的 `stack.layers: [frontend]`），**未激活后端栈，后端栈规则扫描不适用**；debate-timer 业务 profile 无独立 rules 目录。引擎机制 GR-01~06 的核对并入下列证据：

| 编号 | 检查项 | 结果 | 证据 |
|------|--------|------|------|
| GR-01 | 提交前按激活层规则扫描 | PASS | 本报告 §1 十项专项 + §0.2 前端 R1~R6 逐条给出检查动作与证据；确定性扫描由脚本轮执行（ask 给定） |
| GR-02 | 编译/构建通过 | PASS | 构建由脚本轮执行通过（ask 给定），本轮未重跑 |
| GR-03 | 新增/修改接口补 E2E | WARN | 新增 9 个 `/api/auth/passkey/*` 接口，`e2e/passkey.e2e.js` 53 个用例覆盖全部界面分支；设计清单第 21 例（D330 密码重置后清空）缺 e2e → W-1 |
| GR-04 | 测试代码可编译、逻辑与路由一致 | PASS | 单测由脚本轮执行全过（ask 给定）；本轮实读 `server/routes/passkeyRoutes.test.js`（2159 行、用例名清单）与各新增单测，用例路径与请求体字段和实现一致 |
| GR-05 | 前后端契约逐一对齐 | PASS | 见 §0.4 AL-001~005 与 §1 ① |
| GR-06 | 前后端对齐在标记完成前执行并记录 | PASS | 见 §0.4 |

### 2. 前端规则扫描（react-vite-web，R1~R6）

| 规则 | 检查动作与证据 | 结果 |
|------|---------------|------|
| R1 类型检查 / lint / build | 无 TS；lint 与构建由脚本轮执行通过（ask 给定）。本轮实读新增/改动前端文件无语法或导出缺失（`grep -n "styled(\|style=" 新三组件` 0 命中） | PASS |
| R2 不写死接口地址/密钥 | 新增调用全部走 `apiClient` + 相对路径 `src/services/authService.js`（`/api/auth/passkey/request-login|login|request-verify|verify`）、`src/services/accountService.js`（`/api/auth/passkey/setup|confirm|list|rename|remove`）；无绝对 URL / 密钥；`src/utils/webauthn.js` 只做 base64url 与 `navigator.credentials` 调用 | PASS |
| R3 异步加载/错误两态可见、禁止静默失败 | 入口：`PasskeyEntry.jsx:38,295-326` waiting/signingIn 进度条 + 取消 + 失败 Alert；两步验证：`TotpStep.jsx:275-303` 等待整卡 + 取消 + `passkeyAlert`；添加：`PasskeyAddPanel.jsx:308-375` 等待面 / 失败面（重试或关闭）；卡片：`PasskeyCard.jsx:264-293` 状态/列表加载与错误重试；改名/删除：对话框内 Alert + 忙碌禁用、`keepOpenWhileBusy`；添加/改名/删除成功均有 `notify` 提示（会话级 `FeedbackContext`）。条件式自动填充失败静默是设计（按钮兜底，FX-090/094） | PASS |
| R4 暗色模式 | 新组件只使用主题变量（`text.secondary`/`divider`/`error.dark`/`common.white`），无硬编码色值（`grep` 新文件 0 命中 hex/rgb）；走查深色截图 138 张全覆盖、`contrastFailures=0`（§1 ⑧） | PASS |
| R5 依赖变更走锁文件 | 后端新增 `@passwordless-id/webauthn` 2.5.0 同时写入 `server/package.json:13` 与 `server/bun.lock:8,22`（精确版本、0 运行时依赖）；根 `package.json` / 根锁文件 `git diff --stat` 为空（前端零新增依赖） | PASS |
| R6 用户可见文案直白、结果与下一步、禁系统腔/实现细节词 | 新词条 74 键 ×3 语逐条通读：失败提示均为「发生了什么 + 出路」（如 `auth.passkey.rejected`「通行密钥验证没有通过。可以重试，或改用密码登录。」）；新词条实现细节词扫描 69 键仅 `account.passkey.unavailable` 含「域名 / HTTPS」（设计说明 §1.3 ④ 原定文案，向用户解释启用条件，属必要事实）；无 emoji / 感叹号堆叠 / 空洞夸赞；合规结论类表述与定位类表述 0 命中（§6） | PASS |

### 3. 测试覆盖率

**覆盖率未测（项目未声明门槛）**：`RELEASING.md`、`package.json`、`vite.config.js`、`playwright.config.js`、`.github/workflows/*.yml` 均未声明覆盖率阈值（本轮 grep 零命中），按 validation 技能不报数。

### 4. 前后端接口对齐

| 编号 | 检查项 | 结果 | 证据 |
|------|--------|------|------|
| AL-001 | 后端接口路径 vs API 文档 | PASS | 九个三段式路由 `server/routes/passkey.js:211,223,351,368,505,518,564,646,691`，挂载于 `server/routes/auth.js:1295`（`/api/auth/passkey/*`），与 `api-S-01-auth.md:766-774` #20~#28 逐条一致；既有 STATUS / LOGIN / TOTP-STATUS 只增字段（`server/routes/auth.js:243-266,475-487,556-589`） |
| AL-002 | 前端 Action 路径 vs 后端路径 | PASS | `authService.js` 四个匿名端点 + `accountService.js` 五个登录后端点，路径与请求体字段逐条对齐（见 §1 ①）；`login.md` §2 四个 Action、acct 册 §2.2 五个 Action 对读一致 |
| AL-003 | 入参/返回字段 vs 前端字段 | PASS | 逐字段表见 §1 ①；`prepareAssertionRequest` / `prepareCreationOptions` 只搬运服务端字段并解 base64url（`src/utils/webauthn.js:165-208`）；列表 `{limit, passkeys:[{id,name,addedAt,lastUsedAt}]}` 与 `PasskeyCard.jsx:72-78,254-337` 对读一致；`status.passkeyReady`、LOGIN `passkeyCount`、TOTP-STATUS `passkeyReady/passkeyCount`、后台 `passkeyCount/selfTotp.passkeyCount` 消费一致 |
| AL-004 | 枚举值前后端一致 | PASS | `src/utils/auditView.js:17-57,83-128` 40 值 / 9 组（auth 14 项）与 `select-pool.md:128-129,137`、`enum-pool.md:547-602,620-629` 一致；`LOGIN_METHODS`、`PASSKEY_LOGIN_PATHS`、`PASSKEY_FAILURE_REASONS` 与 EP-IDENT-13/14、EP-AUDIT-04 逐值一致；`src/utils/passkeyView.js:88-123` 四态与三态文案与 admin-page §4.12 一致 |
| AL-005 | 错误码前端可识别 | PASS | `src/utils/authFlow.js:189-303` 五个分类器覆盖 400 `CHALLENGE_INVALID`/`TICKET_INVALID`/`PASSWORD_REQUIRED`/`PASSKEY_LIMIT_REACHED`/`PASSKEY_TAKEN`/`PASSKEY_VERIFICATION_FAILED`/`PASSKEY_NAME_INVALID`、403 `GATE_REQUIRED`/`PASSKEY_LAST_METHOD`、404、401/403/429/503；`src/utils/passkeyView.js:52-82` 覆盖改名/删除分支；分支与 `api-S-01-auth.md:242-257` 错误码表逐条对应；新入口不直显服务器英文消息（`PasskeyEntry`/`TotpStep`/`PasskeyAddPanel` 全部按分类取词条） |

---

## 1. ask 十项专项核对结果（逐条证据）

### ① 契约：九个通行密钥接口 + 既有接口新增字段逐字段核对 —— PASS

- **接口清单与鉴权**：四个匿名端点 `server/routes/passkey.js:211`（POST `/request-login`）、`:223`（`/login`）、`:351`（`/request-verify`）、`:368`（`/verify`），各自挂同一 `rateLimit` 中间件且不挂 `requireAuth`；五个登录后端点 `:505`（GET `/list`）、`:518`（`/setup`）、`:564`（`/confirm`）、`:646`（`/rename`）、`:691`（`/remove`）均挂 `requireAuth`（`auth.js` 的 `authenticated`）。路径与鉴权与 `api-S-01-auth.md:766-774` #20~#28 一致。
- **匿名出题与验签**：
  - PASSKEY-LOGIN-OPTIONS：`issue(LOGIN, null)` → `authenticationOptions({challenge, allowIds: []})`（`:216-218`）→ 响应 `{ publicKey: { challenge, rpId, timeout, userVerification }, expiresIn: 300 }`，无 `allowCredentials`、`Cache-Control: no-store`（`:219-220`）；与 API `:1093-1110` 一致。
  - PASSKEY-LOGIN：形状校验 400 `CHALLENGE_INVALID`（`:229-232`）→ 从 `clientDataJSON` 解挑战并 `consume(LOGIN, null)`（`:233-237`）→ 按 `passkeys.id` 查号（`:243`）→ 未命中用占位凭据验签后统一 401（`:244-261`）→ 账号级限流命中 401（`:270-273`）→ 验签 + 账号句柄 + 计数器（`:275-306`）→ 禁用 403（`:308-320`）→ 条件更新（`:322-335`）→ 清零两套计数 + 审计 `path:'passwordless'` + `signIn({method:'passkey'})`（`:337-348`）。错误码/顺序/响应体与 API `:1112-1133` 一致。
  - PASSKEY-VERIFY-OPTIONS：`tickets.peek` 不消耗票据（`preloginTickets.js:47-61`）、`allowCredentials` 只列票据账号凭据（`:362-363`）、`{ticket}` 请求体（`:194`）→ 与 API `:1135-1154` 一致。
  - PASSKEY-VERIFY：票据校验（`:373-376`）→ 形状 400 `CHALLENGE_INVALID`（`:379-382`）→ `consume(SECOND, user._id)`（`:383-387`）→ 账号级限流命中 429 + `Retry-After` + 作废票据（`:390-397`）→ 凭据须属票据账号 + 验签/句柄/计数器（`:399-430`）→ 失败审计 + 计数 + 401 带 `data.attemptsRemaining` 或 429（`:432-450`）→ 禁用 403（`:455-467`）→ 条件更新（`:469-484`）→ 作废票据 + 清零两套计数 + 审计 `path:'second_factor'` + `signIn({method:'password'})`（`:486-500`）。与 API `:1156-1173` 一致（禁用检查次序见 I-7）。
- **登录后**：
  - PASSKEY-LIST：`listPasskeys` 按 `addedAt` 升序投影恰四键 `{id,name,addedAt,lastUsedAt}` + `limit:5`，无公钥/算法/计数器，`Cache-Control: no-store`（`passkeyStore.js:50-62`、`passkey.js:179-182`）→ 与 API `:1175-1189` 一致。
  - PASSKEY-SETUP：密码证明（`hasRecentPasswordProof` 10 分钟窗口，`:168-177,530-540`；缺 400 `PASSWORD_REQUIRED` + add 文案，错 400 `Password is incorrect`）→ 上限 400 `PASSKEY_LIMIT_REACHED`（`:541-544`）→ 可选名称预检 400 `PASSKEY_NAME_INVALID`（`:546-549`）→ 挑战用途 `register` 绑定账号 → 参数 `rp{id,name}`、`user{id:账号 id 字节 base64url, name:username, displayName:username}`、`pubKeyCredParams[-7,-257]`、`excludeCredentials` 本账号已有、`residentKey:required`、`userVerification:required`、`attestation:none`（`webauthn.js:121-136`、`passkey.js:551-561`）→ 与 API `:1191-1216` 一致。
  - PASSKEY-CONFIRM：名称 400 `PASSKEY_NAME_INVALID`（`:574-578`）→ 形状 400 `CHALLENGE_INVALID`（`:580-583`）→ 挑战 `consume(REGISTER, user._id)`（`:584-588`）→ `verifyRegistration` 失败 400 `PASSKEY_VERIFICATION_FAILED`（`:592-597`）→ 全库占用预检 400 `PASSKEY_TAKEN`（`:600-604`）→ 条件 `$push`（上限并发兜底 400 `PASSKEY_LIMIT_REACHED`；唯一索引 11000 兜底 `PASSKEY_TAKEN`）（`:606-630`）→ 审计 `passkey_added {remaining}`（`:632-642`）→ 返回新列表（`:643`）→ 与 API `:1218-1233` 一致。
  - PASSKEY-RENAME：名称校验（`:656-660`）→ `id` 不在本账号 404 `PASSKEY_NOT_FOUND`（`:661-668`）→ 同值重放不写事件直接返回（`:669-673`）→ 条件改名失败 404（`:674-678`）→ 审计 `{nameLength}`（`:679-687`）→ 新列表（`:688`）→ 与 API `:1235-1242` 一致；不需要密码、不动会话。
  - PASSKEY-REMOVE：`id` 不在本账号 404（`:701-708`）→ 必输密码（缺 400 `PASSWORD_REQUIRED` + remove 文案，错 400）（`:709-718`）→ 管理员保底 403 `PASSKEY_LAST_METHOD`（`:721-724`）→ `$pull`（`:725-729`）→ 审计 `{remaining}`（`:730-741`）→ 与 API `:1244-1257` 一致。
- **错误码文案逐条**：`passkey.js:60-76` 十四个常量与 `api-S-01-auth.md:242-257` 逐字一致（唯一例外是 `PASSKEY_UNAVAILABLE_MESSAGE` 在 `passkeyRp.js:38`，同为 `Passkey sign-in is not available on this server`；`PASSKEY_LAST_METHOD` 文案含空格断行拼接，实值一致）。
- **既有接口新增字段**：
  - STATUS：`server/routes/auth.js:243-266` 增 `passkeyReady: passkey?.ready === true`；`mailReady` 仍取 `mailer.isMailReady`（恒 false）；响应 `{hasUsers, registrationOpen, mailReady, passkeyReady}` 与 API `:797-811` 一致。
  - LOGIN 响应二：`auth.js:475-487` 增 `passkeyCount: passkeyCount(user)`；`status/ticket/expiresIn` 不变，响应一不带该字段；与 API `:840-868` 一致。
  - TOTP-STATUS：`auth.js:556-589` 增 `passkeyReady` 与 `passkeyCount`；原五字段与 `Cache-Control: no-store` 不变；与 API `:923-949` 一致。
- **门控放行清单**：`server/lib/authGates.js:101-108` 四匿名端点入 `GATE_EXEMPT`；`:117-122` `passkey/setup`、`passkey/confirm` 入 `GATE_EXEMPT_AFTER_CONSENT`；`list/rename/remove` 不在任何清单（受门控）。与 API `:333-360` 逐条一致；`pending` 形状与两个标识不变（见 ④）。
- **限流一致**：
  - 匿名四端点共用 `createPasskeyRateLimiter`（`rateLimits.js:138-153`：`AUTH_PASSKEY_RATE_*` 默认 900000 / 60），以中间件挂在处理器之前（`passkey.js:211,223,351,368`），503 与 400 同样计数 → 测试 `passkeyRoutes.test.js:891-943`（第 61 次 429 + `Retry-After`、共享一桶）。
  - 账号级失败计数 `createPasskeyAttemptLimiter`（`rateLimits.js:160-169`：`PASSKEY_ATTEMPT_RATE_*` 默认 900000 / 5），`/login` 与 `/verify` 共用同一实例、与 `totpAttemptLimiter` 各自独立（`auth.js:127,136-139`）；命中时 `/login` 401 统一响应（`passkey.js:270-273`）、`/verify` 429 + `Retry-After` + 作废票据（`:390-397`） → 测试 `:710-802,1151-1199`。
  - 已登录五端点不限流；全部与 API `:766-774` 限流列及 P-02 API v1.2 L7/L8 一致。

### ② WebAuthn 安全口径逐条核对 —— PASS

| 口径 | 实现证据 | 测试 / 实读证据 |
|------|---------|----------------|
| 挑战 32 字节、5 分钟、只存 SHA-256、用途 / 账号绑定、首次取出即作废、进程内 | `passkeyChallenges.js:18-20,30-32,65-84,91-109`（Map 只存 `hashChallenge`、`delete` 先于用途/账号比对、满额淘汰最早到期） | `passkeyChallenges.test.js:14-119`（重放拒绝、用途/账号不符仍作废、过期、满额淘汰）；路由测试 `passkeyRoutes.test.js:587-643,1651-1694`（未知/重放/过期/跨用途/跨账号 400 `CHALLENGE_INVALID`） |
| 来源只认配置、适用域哈希核对 | `webauthn.js:166-171,210-225` 显式传 `origin` 与 `domain: rpId`（不留默认值）；`passkeyRp.js:80-113` 来源规范化校验 | `webauthn.test.js:243-256,391-405`（来源不符、rpId 哈希不符、挑战不符、类型不符、跨来源拒绝）；`passkeyRp.test.js:42-105` |
| 用户验证必需 | 出题 `userVerification:'required'`（`webauthn.js:133,148`），验签 `userVerified: true`（`:170,221`） | `webauthn.test.js:263-269,406-420`（未做用户验证的登记与断言均拒）；`webauthn.test.js:148-179` 断言出题参数 |
| 可发现凭据 | 登记 `residentKey:'required'`（`webauthn.js:132`）；免密出题不指定凭据（`:143-155` 空列表省略 `allowCredentials`） | `webauthn.test.js:180-200`；路由测试 `:430-458`；e2e `passkey.e2e.js:201-213,214-261`（记录到 `mediation:'conditional'` 与无 `allowCredentials` 的调用参数） |
| 签名计数器回退被拒并记审计 | 适配层判定 `counter_regression`（`webauthn.js:242-244`）；路由归类 `reason: 'counter_regression'` 写 `passkey_login_failed`（`passkey.js:289-305,424-441`）；条件更新 `$elemMatch{id,counter}`（`passkeyStore.js:128-134`） | `webauthn.test.js:347-369`；路由 `:671-708,1200-1220`；条件更新未命中不计失败不写审计 `:832-859,1250-1281` |
| 未知凭据与验证失败同一响应 | 未知凭据用固定占位凭据（`webauthn.js:73-78`，RFC 7515 A.3.1 公开 P-256 测试向量）走同一验签后 401（`passkey.js:244-261`）；失败统一 `{success:false,message:'Passkey verification failed'}`，不带 code / 剩余次数 | `passkeyRoutes.test.js:644-708`（未知凭据与三类失败响应体逐字节相同、无 Cookie、无审计 / 不计失败；`new Set(bodies).size === 1`） |
| 验签成功前不建会话 | `signIn` 只在 `passkey.js:348`（免密）与 `:500`（两步验证）调用，位于验签、禁用检查、条件更新、审计之后；失败分支不写 Cookie | 路由测试 `:460-510,1023-1071`（成功才 Set-Cookie）；`:644-708` 断言 `res.cookie` 为 null、会话数不变 |
| 服务器不接收也不记录私钥 | 契约只收 `PublicKeyCredentialJSON`（公钥与签名，无任何私钥字段）；适配层验签结果只返回 `{id,publicKey,algorithm,counter}`（登记，`webauthn.js:189`）与 `{counter,userHandle}`（认证，`:245`），AAGUID / 图标 / 验证器名 / 同步标志 / transports 全部丢弃；写入七字段固定（`passkey.js:609-617`） | `webauthn.test.js:202-235`（返回键集断言）；`passkeyStore.test.js:110-130`；`passkeyRoutes.test.js:1555-1614`（写入文档键集恰七字段）；全仓无服务端私钥产生 / 存储（`grep 私钥` 仅命中隐私说明与测试本地生成密钥对） |
| 凭据标识与公钥不出现在日志与审计 detail | 审计 detail 白名单仅 `path`/`reason`/`remaining`/`nameLength`（`auditLog.js:249-259`）且校验器强制（`:111-163`）；`passkey.js` 全部 `audit.record` 的 detail 只此四键（`:301,316,346,440,463,496,641,686,739`）；日志只有 `console.error(route, error)`（`:137`，适配层错误已包装为固定消息 `webauthn.js:52-59,172-176,226-228`）与启动告警（`passkeyRp.js:227-236`，只写原因）；列表响应不含公钥 / 算法 / 计数器（`passkeyStore.js:55-60`）；管理面只给数量（`admin.js:70,242`） | `webauthn.test.js:284-308,485-493`（库错误文本不附着、不泄露）；`auditLog.test.js` 校验器用例（脚本轮全过）；本轮 grep `console.` 五个通行密钥文件仅 2 处（`passkey.js:137`、`passkeyRp.js:232`） |

### ③ 适用域与来源：R26 生效站点对外地址、覆盖键、本地开发、停用条件 —— PASS

- **解析次序**：`resolvePasskeyRp(appSettings, {env, notice})`（`passkeyRp.js:152-208`）：合法覆盖键对优先（`source:'override'`，`:176-179`）→ 否则取 `resolveSiteBranding(appSettings)` 的 `settings.publicBaseUrl`（R26 生效对外地址：后台记录优先、`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 兜底，复用 `siteBranding.js:133,143,265-278`）派生 rpId = 主机名、origin = 地址本身（`:181-194`）→ 两者都拿不到合法结果即不可用。测试 `passkeyRp.test.js:108-197` 覆盖覆盖键胜出、部分 / 非法 / 主机名不一致回落、后台记录优先、env 兜底链、`http://localhost`。
- **合法性**：`isValidPasskeyRpId`（`:50-72`）只收小写域名（≥2 段、每段 1–63、字母数字起止）或恰为 `localhost`，拒 IP（`isIP` 覆盖 IPv4 与 IPv6 字面量）、端口、大写、单标签；`parsePasskeyOrigin`（`:80-113`）只收 `https://host[:port]` 或 `http://localhost[:port]`，拒用户名口令、路径 / 查询 / 片段、非规范写法，且主机名须与 rpId 一致。测试 `:42-105`（点分 IP、`127.1`/十六进制经 URL 规范化后的 IP、纯 http 域名、带路径 / 凭据 / 首尾斜杠等负例）。
- **覆盖键不合法视同未设、不告警**：`resolveOverride`（`:115-134`）三情形全返回 null 回落派生；`reportPasskeyStatus` 只在整体不可用时输出一条 `console.error`。
- **三个停用条件**：地址拿不到（`no_site_address`）/ 派生结果不合法（`invalid_site_address`）/ 隐私说明版本或生效日期仍是占位符（`privacy_placeholder`，`isPlaceholder` 用 `PRIVACY_PLACEHOLDER_PATTERN`，`:136-142,196-198`）。当前工作区 `PRIVACY_EFFECTIVE_DATE='{{PRIVACY_EFFECTIVE_DATE}}'` → 通行密钥现在处于停用状态（符合发版前预期）。
- **停用表现**：九个接口首步 `requireReady` 均 503 `PASSKEY_UNAVAILABLE`（`passkey.js:148-154,212,224,352,369,511,524,570,652,697`；测试 `:372-427` 九接口 503 且不读写、匿名端点 503 先于 400）；STATUS `passkeyReady:false`（`auth.js:260`，测试 `:323-339`）；启动告警一次（`index.js:257-268` 监听回调内 `resolvePasskeyRp(appSettings).then(reportPasskeyStatus)`，不阻断启动，测试 `passkeyRp.test.js:280-307`）；入口不出现（`LoginPage.jsx:66-70` 三条件交集；`TotpStep.jsx:84-87` 需 `status.passkeyReady === true`；`GatePage.jsx:194` 需 `status.passkeyReady === true`；设置页恒显示说明句 `PasskeyCard.jsx:275-282`）；已添加凭据保留（停用路径不读写 `users`）。
- **运行中即时反映**：`index.js:167` 每次请求 `resolvePasskeyRp(appSettings)`；后台保存 / 清除站点对外地址后调 `invalidateSiteBrandingCache()`（`admin.js:948,995`）；测试 `passkeyRp.test.js:263-279`。
- **本地开发与 `.env.example`**：`server/.env.example:102-119` 六个键全部可选、注释含派生链、两键成对规则、本地开发值（`PASSKEY_RP_ID=localhost` / `PASSKEY_ORIGIN=http://localhost:3000`）、换域名后果、停用表现、两组限流默认值（900000/60、900000/5），与 `api-S-01-auth.md:300-305` 和 `passkeyRp.js` / `rateLimits.js` 默认值一致。
- **部署文档已改（单列给主会话，见 §4）**：`deploy/baota/README.md:176-182` 新增「通行密钥（可选，六个键全部可不配）」小节（启用条件、环境变量、换域名失效、停用表现、限流键）；`deploy/selfhost/README.md:74` 新增同口径一条。`ALLOWED_ORIGINS` 未被当作来源（全代码只读 `PASSKEY_RP_ID` / `PASSKEY_ORIGIN`，`grep ALLOWED_ORIGINS` 在通行密钥五文件 0 命中）。

### ④ 门控兼容：`totp_enroll` 标识与 `pending` 形状不变、只改判定、放行清单增补、清理联动 —— PASS

- **只改判定**：`pendingGates` 改为 async（`authGates.js:41-63`）：`privacy_consent` 判定不变（`:49-51`）；`totp_enroll` 条件变为「`role==='admin'` 且 `totp.enabled !== true` 且 `passkeys` 为空，且 `totpReady || await passkeyReady()`」（`:52-61`）。标识与 `pending` 数组形状、顺序不变（测试 `authGates.test.js` 全过，脚本轮；`passkeyRoutes.test.js:1816-1835` 管理员添加通行密钥后 `pending` 去掉 `totp_enroll`；`:511-529` 已开验证器的账号免密登录不进口令第二步；`:530-556` 未确认现行说明的账号进 `privacy_consent` 门控）。
- **调用点全部 `await`**：`auth.js:195-200`（`sessionUser`，供 `signIn` `:240`、REGISTER `:389`、`/me` `:518` 三处）、`privacy.js:73`（同意响应）、`authGates.js:138`（中间件）；`createEnforceGates` 改 async 并 `try/catch → next(error)`（`:126-157`）；`index.js:168-172,180-191,193-199` 注入 `passkeyReady` 到门控、auth 路由与 privacy 路由。隔离默认 `passkeyReady = () => false`（`authGates.js:30`、`privacy.js:20`、`auth.js:81-84`）保持旧调用形态行为。
- **门控放行清单增补**：见 ①（`authGates.js:101-108,117-122`）；测试 `passkeyRoutes.test.js:1311-1360`（持门控会话调匿名通行密钥端点不被拦；`list/rename/remove` 仍 403 `GATE_REQUIRED`；`setup/confirm` 已过隐私确认时可作为强制绑定第二条路）。
- **管理员重置两步验证**：`admin.js:524` 前置条件放宽为「`totp.enabled !== true && passkeyCount(user) === 0`」才 400（消息不变）；`:534` 调 `resetTwoFactor`（`totpStore.js:73-80`：一次 `$unset: { totp:'', passkeys:'' }` + 销毁全部会话）；审计仍 `totp_reset {channel:'admin'}`（`:535-543`）。测试 `adminGovernanceRoutes.test.js`（脚本轮全过）、`totpStore.test.js:155-190`。
- **删除账号**：`admin.js:437` `users.deleteOne({_id})` 整文档删除（凭据内嵌随文档删除），无额外步骤，与设计一致；既有删除清洗测试不回归（脚本轮）。
- **`reset-totp.js` 兜底脚本**：`resetTotpAccount.js:24-26` 前置条件同样放宽；`:30` 调 `resetTwoFactor`；审计仍 `totp_reset {channel:'cli'}`；测试 `resetTotpAccount.test.js`（脚本轮全过）。
- **D330 密码重置清空通行密钥（修订 D286）**：管理员签发与邮件两条路径共用 `PASSWORD-RESET-COMPLETE`（`auth.js:1052-1058` 同一次条件更新 `$unset: { passwordReset:'', emailPending:'', passkeys:'' }`，`totp` 不动，随后 `destroyUserSessions`，审计仍 `password_reset_completed {channel}`）；服务器脚本 `resetPasswordAccount.js:72-76` 同一次写入清空并销毁会话，审计 `password_reset_completed {channel:'script'}`；D-01 A3 直接改密 `admin.js:359-363` 同一次写入 `$unset passkeys`、销毁会话、审计仍 `password_reset {}`；测试 `passkeyRoutes.test.js:2148-2159`、`resetPasswordAccount.test.js`、`adminGovernanceRoutes.test.js`。审计沿用既有事件、不逐条写 `passkey_removed`、detail 不含凭据标识与公钥。

### ⑤ 审计：五类新事件的全部登记点与 detail 白名单 —— PASS（文档计数问题见 W-4）

| 登记处 | 证据 | 结果 |
|--------|------|------|
| 写入器白名单与校验器 | `auditLog.js:195-199`（`login_succeeded:['method']`；五行通行密钥事件 `:252-259`）、`:111-163`（`reason` 按事件类型收窄 EP-AUDIT-03 / EP-AUDIT-04；`method` 按事件类型收窄 EP-IDENT-05 / EP-IDENT-13；`path` 取 EP-IDENT-14；`remaining` 复用 `isCount` 并限于 0–5；`nameLength` 复用既有非负整数）、`:268` `AUDIT_FAILURE_TYPES` 扩 `passkey_login_failed`、`:283-293` `AUDIT_SELF_TYPES` 增四类（改名不入本人视图） | ✅ |
| enum-pool | v1.9：EP-AUDIT-01 40 值（`:547-602`，五事件 `:588-592` 与 40 值说明 `:602`）、EP-AUDIT-04（`:620-629`）、EP-IDENT-13/14（`:148-164`）、EP-PROTECT-05 `passkeyAnonymous`/`passkeyAttempt`（`:501-502,507`）、EP-PROTECT-06（`:509-525`）、EP-PROTECT-04 版本行（`:490`）、更新记录 v1.9 | ✅ |
| common-enums | v1.8：§3 `:42`（EP-AUDIT-01 40 值）、`:51-53`（EP-IDENT-13/14、EP-AUDIT-04）、消费矩阵 S-01 / D-01 / P-02 / P-04 行（`:61,65,68,69`）、更新记录 v1.8（`:85`） | ✅ |
| select-pool | v2.0：SP-12 40 选项（`:128`）、`auth` 组 14 项（`:129`）、五事件三语标签（`:137`，与 `src/locales` 三语逐字一致——本轮脚本核对）、SP-13 失败档说明（`:144`）、更新记录 v2.0（`:172-173`） | ✅ |
| 前端词条分组 | `src/locales/*.json` 三语各 5 个 `audit.event.passkey_*`、4 个 `audit.login.passkey_*`、`audit.loginReason.verification_failed/counter_regression`、`audit.loginPath.passwordless/second_factor`、`audit.loginMethod.passkey`、`audit.detail.path`/`nameLength`/`remainingPasskeys`、`audit.detailValue.method.*`/`path.*`；`src/utils/auditView.js:17-57,83-128` 分组 40 / 9 组（auth 14）；`src/utils/passkeyView.js:132-146` 登录记录附行 | ✅ |
| admin-page 词条与筛选 | §4.12 词条表 16 键与改写 1 键（`:685-714`）与三语逐字一致（`admin.confirmResetTotp` 本轮实读比对）；审计筛选 §4.12 FX-43e 写 35 → 40（`:675`）；**§4.6 事件类型行 `:269` 与 §4.8 路由表 `:136` 仍记「35 个选项」**（R26 口径，未随 R27 改 40）→ 与实现（40）及本文 §4.12 自相矛盾 → W-4 | ⚠ W-4 |
| P-04 两册 | PRD v1.6 事件目录 #33~#37（`:99-103`）、`:105` 40 值说明与 `login_succeeded` 扩 `method`、负面清单 `:117-119`、更新记录 `:336-339`；API v1.7 枚举 `:128,141-143`、INV-5 `:198`、常量 `:260-265`、校验器 `:338`、本人视图 `:428`、事件接入表 `:448-453,468-469`、changelog v1.7 两行 | ✅ |
| detail 只记概要 | 路由全部 detail 仅 `reason`/`path`/`remaining`/`nameLength`（见 ②）；无凭据标识、公钥、名称全文、签名、挑战、验证器型号 | ✅ |

### ⑥ 隐私说明：与设计说明 §5 修订稿逐条一致、只改审定条目、版本与占位、测试与模拟数据、mailReady、无合规结论 —— PASS

- **只改审定条目**：`git show HEAD:server/lib/privacyNotices.js` 与工作区逐行比对（本轮脚本，diff 28 增 / 13 删）：仅 2 个常量（`:15` 版本 `'2026.12.1'`、`:19` 生效日期 `'{{PRIVACY_EFFECTIVE_DATE}}'`）+ 三语各 8 处（改写「两步验证信息」括注、新增「通行密钥信息」、改写限流句、新增用途条、新增留存条、新增第三方条、改写「查阅」条、新增「通行密钥」权利条）+ 注释 `{{EFFECTIVE_DATE}}` → `{{PRIVACY_EFFECTIVE_DATE}}`（`:286-287`，设计 §5.1 要求改正）。引言、六、七、第五节其余条、第四条其余条、「不收集设备标识」条逐字未动。
- **与修订稿逐字一致**：按设计说明 §5.3 表解析全部「修订后」单元格（三语 24 / 24，含新增条目文本与改写条目文本），逐个 `includes` 比对 `server/lib/privacyNotices.js` → **24 / 24 命中、0 缺失**（本轮脚本）。七存储字段三语各 7 / 7（公钥 / 标识 / 名称 / 添加时间 / 最近使用时间 / 算法 / 计数）；留存条含「你的密码被重置」三语齐；法文弯引号与设计稿一致。
- **不涉及邮箱**：新增行逐行扫描 `email|邮箱|courriel` → 0 命中（本轮脚本）；`server/lib/privacyNotices.test.js:66-79` 断言说明无合规结论类表述（英文 `complia*` 与中文三词）；新增行合规结论类表述 0 命中。
- **版本常量与占位符**：`PRIVACY_NOTICE_VERSION='2026.12.1'`（`api-S-01-auth.md:374` 约定实现 PR 写该值，发版时由主会话最终定）、`PRIVACY_EFFECTIVE_DATE='{{PRIVACY_EFFECTIVE_DATE}}'`（运行时占位名，与 `index.js:267` 豁免名单、`src/utils/dateTime.js`、`e2e/mocks.js:169` 一致）。`findUnresolvedPlaceholders()` 当前恰为 `['{{PRIVACY_EFFECTIVE_DATE}}']`（`privacyNotices.test.js:94-97,199-205` 按占位符分支断言，填实后自动通过）。
- **测试与模拟数据同步**：`privacyNotices.test.js` 必改两处已改并新增 R27 逐条断言（`:104-212`）；`e2e/mocks.js:161` `NOTICE_VERSION='2026.12.1'`；`registration-email.e2e.js` 四处字面量改 `NOTICE_VERSION`（`:74,101,124,142`，import `:6`）；`security.e2e.js` 七处更新版本夹具改 `'2027.1.1'`（`:182,210,216,470,482,492,495`）；`src/i18n.security.test.js:81-82` 样例同步（「不改」清单偏差见 I-8）；`mailSettings.js:56-60` 注释已改、`MAIL_USER_VISIBLE = false` 未动；`server/index.js:265-268` 启动豁免名单未动；其余 `'2026.11.1'` 仅存在于历史样例与旧版本兼容用例（`auditLog.test.js:440`、`auditRoutes.test.js:48,120`、`backup.test.js:126`、`passkeyRoutes.test.js:534,1316`），符合 §3.6「不改」。
- **mailReady 仍为 false**：`server/lib/mailSettings.js:60` `MAIL_USER_VISIBLE = false`；`mailer.js:151-153` `isMailReady = getMailStatus().userVisible` = `configured && false`；`passkeyRoutes.test.js:323-339` 断言 STATUS 在 `passkeyReady:true` 时 `mailReady` 仍 false。用户侧邮件卡仍由 `EmailCard.jsx:69-71` 在 `status.mailReady !== true` 时返回 null（走查截图中出现邮箱卡是共享 mock `authStatus()` 默认 `mailReady: true`，见 I-5）。
- **无合规结论**：`privacyNotices.test.js:66-79` 守卫；新增行 0 命中。

### ⑦ 依赖：后端新增库版本、公告扫描、前端零新增、适配层集中、Bun 运行时实测 —— PASS（文档回写见 W-6）

- `server/package.json:13` `"@passwordless-id/webauthn": "2.5.0"`（精确版本，与设计 §2.2 及 S-01 PRD §5.17 D302 一致）；`server/bun.lock:8,22` 同版本、依赖表为空 `{}`（零运行时依赖）；根 `package.json` / 根锁文件 `git diff --stat` 为空 → 前端零新增依赖（本轮实跑）。
- 公告扫描 0 条由脚本轮给定（未重跑）。
- **库调用集中且可注入**：全仓唯一 `import ... from '@passwordless-id/webauthn'` 在 `server/lib/webauthn.js:34`（本轮 grep 仅此一处，测试文件只 import 本地适配模块）；`createWebAuthn({ rpId, origin, client = libraryServer })`（`:106`）可注入；路由工厂接收 `webAuthnFactory = createWebAuthn` 与 `resolvePasskey` / `passkeyChallenges` / 两个 limiter（`passkey.js:114-126`、`auth.js:129-141`），路由测试全部用替身。
- **Bun 运行时可用性实测记录**：`server/lib/webauthn.test.js:1` 用 `bun:test`，`:19-22` 说明以真实 `@passwordless-id/webauthn` 与真实签名夹具（每轮生成 P-256 / RSA 密钥对）在 Bun 下运行；`:201-307` `verifyRegistration with the real library (Bun runtime)`（ES256 / RS256 通过、EdDSA / 来源 / 适用域哈希 / 挑战 / UV / 类型 / 跨来源 / 畸形输入全部按预期拒绝）；`:309-492` `verifyAuthentication with the real library (Bun runtime)`（ES256 / RS256 通过、计数器推进与回退、签名失败、来源/适用域/挑战/类型不符、UV/UP 缺失、userHandle、占位凭据永不过验、库错误文本不泄露）。确定性检查「单测全部通过」由脚本轮给定 → Bun 下真实库可用性已被实跑覆盖。但设计文档中「Bun 运行时下的可用性由实现者实测并写明」一句尚无书面回写（W-6）。
- Node 运行时（线上形态）未在本轮另行实测（单测在 Bun 下跑）；列入「没验证的内容」。

### ⑧ 界面：入口两态、各失败态、通行密钥卡各态、三宽×双语×浅深、键盘焦点、词典、文案、命名 —— PASS

- **走查证据**：`.zcode-site/r27-walk/shots/` 276 张 = 23 个状态 × 3 宽（1280/768/375）× 2 语（zh/en）× 浅深两主题；`shots-log-r2.json`：`tasks 276 / shots 276 / failures []`，全量 `overflowEls>0` 0 张、`clipped>0` 0 张、`clippedLabels>0` 0 张、`contrastFailures>0` 0 张、横向滚动 0 张（本轮脚本聚合）。`interact-log-r2.json`：262 条交互检查 **262 / 262 ok、fail 0**（本轮脚本聚合），覆盖：
  - 入口显示/隐藏两态与三形态：`login-shown`（描边按钮+「或」分隔+说明句）、`login-hidden`（无分隔线/按钮/说明，`autocomplete` 仍 `username`、无凭据调用）、`login-waiting`、`login-failed`（401/400/403/429/500 各词条、Alert 在入口块内、375 无溢出）、503 收起并保留说明句、`SecurityError` 文案、自动填充 `autocomplete="username webauthn"` + 一次 `mediation:'conditional'` 调用且无 `allowCredentials`、提交密码/切注册中止条件式调用；
  - 两步验证入口（`totp-passkey` / `totp-recovery` / waiting / 取消 / 401 / 429 / 无通行密钥隐藏）与主按钮、恢复码切换的相对位置；
  - 引导页两条路（`gate-binding`、`gate-binding-passkey`、`gate-binding-authenticator`、`gate-privacy`）：两条都可用时两个等宽描边按钮（<480 上下叠）、只有验证器时与现网一致、只有通行密钥时说明句 + 面板直接出现、两条都不可用保留警告+继续、添加成功后重读 `/me` 出现隐私确认视图（e2e + 交互日志 `gate: privacy notice reappears…`）；
  - 通行密钥卡各态：`passkey-empty`（空态+实心添加+域名说明）、`passkey-list`（计数、名称、时间 caption、改名/删除文字按钮、行间分隔）、`passkey-full`（5 条、上限句、无添加按钮）、`passkey-unavailable`（仅说明句无按钮、不调列表）、`passkey-unsupported`（另一句说明、列表/改名/删除照常）、`passkey-add-form` / `passkey-add-password` / `passkey-add-waiting` / `passkey-add-failed`（已添加过只给「关闭」）/`passkey-add-success`（关闭对话框 + 提示 + 新行）、`passkey-rename`、`passkey-remove-confirm`（全局确认框）→`passkey-remove-password`（每次都输密码）。
- **本轮实读截图 20 张**（跨三宽/双语/深浅）：`login-shown-1280-zh-light/dark`、`login-hidden-1280-zh-light`、`login-waiting-1280-zh-light`、`login-failed-1280-zh-light`、`login-shown-375-en-dark`、`totp-passkey-1280-zh-light`、`totp-recovery-1280-zh-light`、`gate-binding-1280-zh-light`、`gate-binding-passkey-1280-zh-light`、`gate-binding-authenticator-1280-zh-light`、`gate-privacy-1280-zh-light`（版本行 2026.12.1、无日期行、通行密钥信息条可见）、`passkey-empty-1280-zh-light`、`passkey-list-1280-zh-dark`、`passkey-full-375-zh-light`、`passkey-unavailable-1280-zh-light`、`passkey-unsupported-1280-en-dark`、`passkey-add-form-1280-zh-light`、`passkey-add-failed-1280-en-light`、`passkey-rename-1280-zh-light`、`passkey-remove-password-1280-zh-dark`。呈现与 `R27-通行密钥登录设计说明.md` §1.3 五张线框与 §1.4 原则一致；卡顺序「两步验证 → 通行密钥 → 我的登录记录 → 邮箱」。
- **键盘与焦点**：交互日志实读：`login keyboard: passkey button reachable by Tab with visible focus`、`waiting face focuses Cancel with visible focus`、`after Cancel, passkey button regains focus with visible focus`、`totp: code input auto-focused`、`totp cancel: code field visible and focused again`、`gate: Tab order add -> authenticator -> sign out, focus visible`、`add dialog: name field auto-focused`、`add waiting: Cancel focused, close icon hidden`、`after Cancel, name field focused again`、`remove confirm: focus on Confirm`、`remove password dialog: password focused`、`settings list: Tab order rename1 -> remove1 -> rename2 -> remove2 -> Add`。走查员焦点疑点见 I-1~I-3。
- **三份词典键集合一致、词条可解析**：`zh-Hans` / `en` / `fr-CA` 各 **873 键**，互差 0，空值 / 非字符串 0（本轮脚本）；新增 74 键 = `auth.passkey.*` 15 + （`account.passkey.*` 31 + `account.totp.enrollChoose/enrollAuthenticator/enrollPasskeyOnly` 3 + 登录记录 9）= 43 + admin 16，与设计 C5 及三册词条合计一致；改动前端文件内的字面量 `t('…')` 与 `passkeyView`/`auditView` 返回的键全部解析（本轮脚本 missing=0）；动态键 `audit.login.*` / `audit.event.*` / `audit.detail.*` / `audit.loginReason.*` / `audit.loginPath.*` / `audit.detailValue.method.*` 均有对应词条（`passkey_renamed` 按设计不入本人视图，`audit.login.passkey_renamed` 无键属预期）。
- **文案直白、三语、无实现细节词**：新词条 69 键扫描实现细节词（接口/API/数据库/服务器/公钥/私钥/凭据标识/计数器/挑战/散列/摘要/token/HTTP/状态码/WebAuthn/localhost）仅 `account.passkey.unavailable` 含「域名 / HTTPS」（设计 §1.3 ④ 原定说明，非实现细节）；en/fr 另查 `API|server|database|public key|credential|challenge|token|HTTP|503` 亦仅 HTTPS 与 `authentification`（普通法语词）；合规结论类、定位类表述 0 命中（§6）。两语走查截图中文/英文均与词条一致；法文以三语键集与逐字比对脚本为证（走查未摄法文——ask 口径为双语）。
- **同一件东西前后叫法一致**：中文「通行密钥 / 验证器应用 / 动态口令 / 改名 / 删除 / 添加通行密钥」、英文「passkey / authenticator / one-time code / rename / remove / Add passkey」在登录页、两步验证页、引导页、设置卡、后台与审计词条中一致；产物名与设计 §1「统一用词」（通行密钥 / Passkey / Clé d’accès）一致。
- **新写 MUI 布局属性全部用 `sx`**：`PasskeyEntry.jsx`、`PasskeyAddPanel.jsx`、`PasskeyCard.jsx` 无 `styled()`、无裸 `style=`，共 49 处 `sx=`（本轮 grep）；`GatePage.jsx` / `TotpStep.jsx` / `SettingsPage.jsx` 新增布局同样走 `sx` / `useMediaQuery`。

### ⑨ 端到端测试：原用例未删弱、迁移清单落实、新增用例覆盖面 —— WARN（缺 D330 第 21 例，W-1）

- **原有用例未删弱**（本轮 `git diff --numstat -- e2e`）：`account-admin.e2e.js +88/−1`（唯一删除行是重置确认文案由旧句改为新句；新增四态 Chip + 仅通行密钥可重置 + 重置新确认文案 + 审计详情词条用例）、`admin-home.e2e.js +8/−0`（新增首页第三种状态用例）、`admin-site-branding.e2e.js +5/−0`（新增对外地址说明第二句断言）、`registration-email.e2e.js +5/−4`（四处 `'2026.11.1'` → `NOTICE_VERSION`）、`security.e2e.js +7/−7`（七处更新版本夹具 → `'2027.1.1'`）、`mocks.js +449/−6`（六处删除均为既有夹具扩字段：`AUTH_STATUS` / `authStatus` 增 `passkeyReady`、`NOTICE_VERSION`、`TOTP_REQUIRED` 增 `passkeyCount`、`totpStatus()` 增两字段、`overviewSummary().selfTotp` 增 `passkeyCount`）；`settings-tabs.e2e.js`、`password-recovery.e2e.js`、`announcements` / `admin-deeplink` / `registration-toggle` / `admin-areas` / `fonts` / `site-branding` / 其余六个文件未改（与 login 册 §5.14 清单一致）。
- **迁移清单落实**：见 ⑥（`NOTICE_VERSION`、`registration-email` 四处、`security` 七处、`mocks` 夹具缺省值、`mockBaseApi` 九个通行密钥端点缺省——`mocks.js:1254-1259` 列表返回空、其余 503）。`mocks.js` 新增 `mockPasskeyCredentials`（`:1012` 起）与全部夹具。
- **新增用例覆盖 ask 列出的全部场景**（`e2e/passkey.e2e.js` 53 个 `test()`）：入口显示与隐藏（`:183-274` server not ready / form B / form A / form C）、免密登录成功/等待取消/浏览器取消/各失败态（`:275-431`）、两步验证入口及取消/401/429/TICKET_INVALID/503（`:433-534`）、强制绑定两条路与仅一条路/两条都不可用/重新确认（`:536-736`）、已有账号重新确认新版说明（`:737-832`）、通行密钥卡未启用/不支持/空态/添加/等待取消/失败各态/需密码/上限/改名/删除/管理员保底/我的登录记录（`:833-1250`）；后台三处在既有文件（见上）。**缺设计清单 `login.md:364` 第 21 例（D330 密码重置成功后通行密钥清空 e2e）→ W-1**（服务端行为已有路由单测 `passkeyRoutes.test.js:2148-2159` 与脚本单测 `resetPasswordAccount.test.js` 覆盖）。

### ⑩ 文档同步、INDEX 版本与计数、决策编号、部署文档单列 —— WARN（W-2 / W-3 / W-4 / W-5 / W-6）

- **INDEX 版本与计数**：文档清单 69 行带版本表头逐行与文件头比对 **69 / 69 一致、0 失配**；另有 11 行无版本表头（5 个知识库索引 + 6 份 changelog），其中 6 份 changelog 首部版本与 INDEX 一致（S-01 v1.5、D-01 v1.5、P-04 v1.7、P-06 v1.3、C-01 v1.1、C-02 v1.1）；`prd/` 23 个文件（16 PRD + 7 横切）；`e2e/` 20 份 `*.e2e.js` + `mocks.js`；FL 菜单 37 项（含访客「通行密钥登录」与注册用户「通行密钥」）；AA 16 个模块；EP-AUDIT-01 40 值；SP-12 `auth` 组 14 项；三语词典各 873 键（新增 74）；上述计数本轮均以脚本核对。**失配 1 处：`workspace/INDEX.md:139`「S-01 账号与准入 API 变更摘要」行写「v1.5 十四行（十二行增量 + 一行 Gate 1 第 1 轮就地修订 + 一行负责人裁定 D330 修订）」，实读 `workspace/02-detailed/api/S-01-auth/changelog.md:14-28` 共 15 行 v1.5（另有第 3/4 轮 W-7 / W-8 / W-9 修订一行；同文件 `:87` 与 API §6 `:1473-1487` 均记「十五行」）→ W-3。**
- **决策编号**：`workspace/` 全部 md 扫描 D269~D330 **62 / 62 全部出现、无断号**；实际决策定义中无 D331 及以上（`D331` 仅出现在 gate1 报告「D331 及以上 0」一句中）；D330 两处定义（S-01 PRD `:540` 决策表 + R27 说明 `:402`）同一主题（密码重置后清空通行密钥）；INDEX 决策索引行（`:178`）含 D269~D286 / D287~D303 / D304~D316 / D317~D329 / D330 全段，D269 接续自 D268、D330 接续 D269~D329 无断号。
- **实现偏离设计的回写**：本轮工作区设计文档仍为设计阶段状态（「设计稿、未实现」；R27 说明 / S-01 API 更新记录最新行为 Gate 1 各轮），尚未按代码阶段回写：① S-01 API §4.1「Bun 运行时下的可用性由实现者实测并写明」与 R27 说明 §2.2「未核实、留给实现者」——实现侧实测以 `server/lib/webauthn.test.js`（真实库 Bun 测试，单测全过）为证，但正文无回写句；② API §4.1/§5.1 把 `clearPasskeys` 列为三处清空的共用逻辑，实现为三处各自在单次原子 update 内联 `$unset: { passkeys: '' }`（`auth.js:1058`、`resetPasswordAccount.js:75`、`admin.js:363`），`clearPasskeys`（`passkeyStore.js:140-143`）仅有单测、生产无调用；③ `userForTicket`（`passkey.js:200-205`）额外在 `user.totp?.enabled !== true` 时作废票据并回 400 `TICKET_INVALID`，API PASSKEY-VERIFY-OPTIONS/VERIFY 未记；④ PASSKEY-VERIFY 禁用检查在条件更新之前（`passkey.js:455-484`），API 步骤表编号为「7 条件更新 → 8 禁用检查」但第 8 步又写「不更新计数器」，实现选择不更新计数器（见 I-7）；⑤ `e2e/mocks.js` 多条错误文案与 API §3.4 不一致（见 I-8）；⑥ `src/i18n.security.test.js` 样例版本已改为 `'2026.12.1'`，而 API §3.6 表把它列为「不改」（见 I-8）；⑦ `README.md` 功能清单未含通行密钥（`git status README.md` 无改动；DR-03 要求功能调整同交付同步 README，R26 先例为主会话发版前补）；⑧ 文档清单 / 阶段表 B、F、D 行状态仍为 R26 或设计阶段（沿 R26 I-3 口径由主会话交付收尾回填）→ W-6。
- **INDEX 已按本门控更新**：gates 表新增本轮 gate2 行；阶段表「Gate 2 门控」行前插 R27 结果；更新记录新增一行（只追加本轮信息，未改写既往行）。
- **部署文档单列给主会话**：见 §4。

---

## 2. 待确认清单（W-1 ~ W-7）

| 编号 | 级别 | 内容与证据 | 建议处置 |
|------|------|-----------|---------|
| W-1 | 测试补充 | **D330 的 e2e 第 21 例未实现**：`login.md:364` 与 R27 说明 §8.2 要求 `e2e/passkey.e2e.js` 含「密码重置成功后通行密钥清空（D330）」用例（模拟 `PASSWORD-RESET-COMPLETE` 成功 → 新口令登录 → 设置页 `passkey/list` 空列表 → 通行密钥卡空态），实际文件 53 个用例中无此例（`grep -in "reset|password-recovery|new password" e2e/passkey.e2e.js` 0 命中；全 e2e 仅 `account-admin` / `admin-home` / `admin-site-branding` / `mocks` 含 passkey 字样）。服务端清空行为已有 `server/routes/passkeyRoutes.test.js:2148-2159` 与 `resetPasswordAccount.test.js` 覆盖。 | 补 1 个 e2e 用例（或由主会话登记本轮不补的理由）；不阻断接口契约。 |
| W-2 | 发版步骤 | **`server/lib/passkeyRp.test.js:249-254` 断言「当前发布常量仍是占位符 → 功能停用」**：主会话发版当天把 `PRIVACY_EFFECTIVE_DATE` 填成实际日期后，该用例将失败（`expect(result.ready).toBe(false)`）。`privacyNotices.test.js:94-97,199-205` 已用占位符分支写法，此文件没有。 | 发版填日期前改为按占位符分支断言（占位时 `privacy_placeholder`，填实且地址可用时 `ready:true`），与 `privacyNotices.test.js` 同式。 |
| W-3 | 文档计数 | **`workspace/INDEX.md:139`**：S-01 API 变更摘要行写「v1.5 十四行（十二行增量 + 一行 Gate 1 第 1 轮就地修订 + 一行负责人裁定 D330 修订）」，`workspace/02-detailed/api/S-01-auth/changelog.md:14-28` 实为 15 行 v1.5（漏计 Gate 1 第 3/4 轮 W-7/W-8/W-9 修订一行；changelog `:87` 与 API §6 `:1473-1487` 均写十五行）。 | 就地改「十四行」为「十五行」并补一行说明（版本号不变）。 |
| W-4 | 文档计数 | **`admin-page.md:269`（§4.6 事件类型行）与 `:136`（§4.8 路由表审计日志行）仍记「35 个选项 / 35 值【R26】」**，而同一册 §4.12 FX-43e（`:675`）写「选项 35 → 40」、`select-pool.md:128` 与实现（`auditView.js` 40 值 / 9 组、`auditView.test.js`）均为 40；与 R26 Gate 2 W-2 同族问题（那一轮修到 35 后 R27 未再跟）。 | 两处改为 40 并补 R27 扩值链（auth 组 +5），注明 R27 实现回写。 |
| W-5 | 范围 / 登记 | **两个工作区改动文件不在 ask 改动清单、也不在设计文档登记**：① `src/settings/SettingsPage.jsx`（+20/−7：窄屏 `<600px` 由 R26 的 `scrollable + scrollButtons` 改为 `fullWidth` + 标签 `whiteSpace:normal` 换行，注释称「走查 R27」，源于新增通行密钥卡后 375 英文/法文三栏溢出；走查实测 375 en Tab 行高 48→59px，无裁切/无滚动，走查员列为疑点 3）；② `src/context/FeedbackContext.jsx`（+9/−1：成功 Snackbar 文字强制 `common.white`；`confirmColor==='warning'` 浅色确认按钮文字改 `text.primary`——走查对比度修复，深色成功提示 4.61:1、浅色 5.13:1）。二者为共享组件 / 共享页面，影响面超出设置页卡本身（所有成功提示、warning 确认框、全部设置页窄屏 Tab）。 | 主会话确认归属本轮（写入交付清单与相应 R27 说明/PageSpec 登记：设置页窄屏 Tab 改全宽换行的现状注记、反馈条对比度口径），或还原后由走查复测。功能与对比度实测均无缺陷，仅登记缺口。 |
| W-6 | 文档回写 | **代码阶段回写未落**（见 §1 ⑩ 列表 ①~⑧）：S-01 API §4.1 / R27 说明 §2.2 的 Bun 运行时实测句；`clearPasskeys` 服务表与实现（三处内联 `$unset`）对齐；`userForTicket` 额外条件与 PASSKEY-VERIFY 步骤顺序；`e2e/mocks.js` 错误文案与 API §3.4 对齐（I-8）；`i18n.security.test.js` 与 §3.6「不改」清单对齐（I-8）；`README.md` 功能清单（DR-03）；INDEX 文档清单 / 阶段表 B、F、D 行状态与设计文档状态列由主会话交付收尾统一回填。 | 主会话交付收尾逐项回写；均属登记 / 表述级，不阻断接口与行为。 |
| W-7 | 负责人确认 | **两个设计默认已按默认实现但 PRD §13 仍标「待负责人确认」**：G-8「刚登录包括通行密钥登录（10 分钟内添加免输密码）」（`passkey.js:163-177,530-540`，`hasRecentPasswordProof` 以 `sessionCreatedAt` 判定，与 TOTP 同一窗口）；G-10 / D285「未开启口令验证器的管理员不能删除最后一个通行密钥」（`passkey.js:719-724` 403 `PASSKEY_LAST_METHOD`；`passkeyView.js:42-44` 前端不显示删除并原位说明；测试 `passkeyRoutes.test.js:2020-2094`、e2e `:1207-1219`）。 | 请负责人在发版前确认采纳默认（或在交付时记录裁定）；若改口径，改动面已列明在 R27 说明 §2.4。 |

**CRITICAL 违规：0 项；待确认 7 项（W-1~W-7）；注记 9 项（I-1~I-9）。**

---

## 3. 注记（I-1 ~ I-9）

- **I-1（走查疑点 1，复核成立、不计缺陷）**：深色主题成功提示（「通行密钥已添加 / 名称已更新 / 通行密钥已删除」）实测对比度 4.61:1（白字 on `rgb(71,130,74)`）、浅色 5.13:1（`shots-log-r2.json` `passkey-add-success-*` 12 张全一致），高于 AA 4.5:1 门槛但余量仅 0.14/0.11；`FeedbackContext.jsx:147-153` 本轮已显式给成功提示 `common.white`。可选改进：深色态底改用 `success.dark` 提升余量；当前达标。
- **I-2（走查疑点 2，复核成立、规格未要求）**：两步验证页在「动态口令」与「恢复码」切换时焦点停留在切换按钮，新输入框不自动聚焦（`interact-log-r2.json`: `totp recovery view: … focus stays on toggle (not body)`）；初次进入（`totp: code input auto-focused`）与取消回来后（`totp cancel: code field visible and focused again`）均符合 FX-074 / FX-102。原因：两分支 `TextField` 同位置复用未重挂载，`autoFocus` 只在初次挂载触发（`TotpStep.jsx:326-350`）。规格 FX-076 未要求切换自动聚焦；可选给 `TextField` 加 `key={method}` 或 `useEffect` 聚焦。
- **I-3（走查疑点 3，复核成立、已接受）**：375 英文设置页 Tab 换行后行高 59px（中文与 ≥768 均 48px；`interact-log-r2.json extra.tabsRecheck` 实测），文字完整、无横向滚动、无裁切；为本轮 `SettingsPage.jsx` 窄屏全宽换行方案的伴随结果（归属见 W-5），未计为问题。
- **I-4（走查 bannedHits / consoleErrors 复核）**：`gate-privacy` 12 张的 `bannedHits` 命中「接口 / 数据库 / API / 公钥」来自隐私说明正文既有条目与审定的「通行密钥信息」条（设计 §5.3 原文，须如实写「公钥」），不是本轮新增界面文案，不计；`passkey-add-failed` 12 张的 `consoleErrors` 为模拟 400 `PASSKEY_TAKEN` 请求产生的浏览器网络日志，用例预期。
- **I-5（走查 mock 痕迹）**：所有设置页截图中出现「绑定邮箱，找回密码更方便」提示与邮箱卡，是因为共享夹具 `e2e/mocks.js:19` `authStatus({ mailReady = true, … })` 默认 `mailReady:true`（R26 走查沿用）；服务端 `MAIL_USER_VISIBLE = false`（`mailSettings.js:60`）使 `mailReady` 恒 false，用户侧邮件界面在真实进程保持隐藏（见 ⑥），非本轮回归。英文截图里弯引号后的字距（`doesn’ t`）为走查环境字体回退，R26 走查已登记同现象。
- **I-6（注释与实现不一致，代码正确）**：`server/lib/passkeyRp.js:170-171` 注释写「branding read fails → passkeys stay off (override pair or not)」，实际 `:176-194` 在合法覆盖键对存在时仍 `ready:true`（仅 `siteName` 回落内置品牌），与 API §3.4 解析次序 ① 覆盖键优先一致；仅注释文字需顺带更正，不影响行为。
- **I-7（条件更新写法与步骤顺序）**：`touchPasskey` 用 `passkeys: { $elemMatch: { id, counter: expectedCounter } }`（`passkeyStore.js:130`）比 API §4.4 第 10 步写的双点号条件更严（同元素约束），语义等价；PASSKEY-VERIFY 把禁用检查放在条件更新前（`passkey.js:455-484`），与 API 步骤表 7→8 顺序字面不同，但落实了「禁用不更新计数器」，结果等价（禁用仍 403 + 审计 `account_disabled`）。请随 W-6 文档对齐。
- **I-8（夹具 / 样例偏差）**：`e2e/mocks.js` 中 `PASSKEY_UNAVAILABLE_503` 文案 `Passkeys are not available on this server`（API：`Passkey sign-in is not available on this server`）、`PASSKEY_TAKEN_400` `This passkey is already registered`（API：`This passkey is already added`）、`PASSKEY_LIMIT_REACHED_400` `Passkey limit reached`（API：`You can add at most 5 passkeys. Remove one to add another.`）、`PASSKEY_CHALLENGE_400` `Challenge is invalid or expired`（API：`The passkey request has expired, please try again`）、`PASSKEY_RATE_429` / `PASSKEY_VERIFY_429` `Too many attempts, please try again later`（API：`Too many verification attempts, please try again later`）；界面均按 `code` 取词条、不直显这些文案，用户不可见，建议夹具对齐契约以免后续 e2e 误判。另 `src/i18n.security.test.js:81-82` 样例版本被改为 `'2026.12.1'`（API §3.6 表记为不改，无害、建议随 W-6 在 §3.6 表补注）。
- **I-9（覆盖键规范化严于 API 字面）**：`parsePasskeyOrigin` 要求配置值已是规范 origin（拒 `https://example.com/` 尾斜杠与显式默认端口 `:443` 等，`passkeyRp.js:96-101`），而后台/环境变量路径的站点对外地址经 `normalizePublicBaseUrl`（`siteBranding.js:108-121`）已规范化，不会触发；仅手写 `PASSKEY_ORIGIN` 带尾斜杠或 `:443` 时视同未设回落派生（不告警）。与 API §3.4「不带路径」一致、略严于「`https://主机名[:端口]`」字面，属可选说明。

---

## 4. 部署文档改动与发版步骤（单列给主会话）

**已在工作区落实的部署 / 配置文档改动（请主会话复核并纳入交付清单）**：

| 文件 | 位置 | 内容 |
|------|------|------|
| `server/.env.example` | `:102-119` | 新增「通行密钥（R27；六个键全部可选）」块：源次序（生效站点对外地址：后台站点设置 → `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）、适用域 / 来源规则、覆盖键成对规则与线上不设说明、本地开发值（`PASSKEY_RP_ID=localhost` / `PASSKEY_ORIGIN=http://localhost:3000`）、换域名失效后果、停用条件与表现（启动告警、接口 503、入口不显示、密码与两步验证不受影响）、两个限流键及其默认值（`AUTH_PASSKEY_RATE_WINDOW_MS=900000` / `AUTH_PASSKEY_RATE_MAX=60`；`PASSKEY_ATTEMPT_RATE_WINDOW_MS=900000` / `PASSKEY_ATTEMPT_RATE_MAX=5`） |
| `deploy/baota/README.md` | `:176-182` | 新增「### 通行密钥（可选，六个键全部可不配）」：适用域与来源派生自生效站点对外地址（后台「站点设置」优先，否则 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）、地址须 `https://` 域名（本地 `http://localhost`）、IP / 纯 HTTP 停用、线上不必设两覆盖键、本地开发两键、成对规则、**换域名的后果**（旧域名凭据失效需重新添加、旧凭据保留可删、不自动清除、管理员立刻重绑定用后台重置或 `reset-totp.js`）、停用表现（占位符 / 地址不可用 → 启动告警、九接口 503、登录页无入口、已添加保留）、两个限流键 |
| `deploy/selfhost/README.md` | `:74` | 新增「**通行密钥（可选）**」一条：同上口径精简版（派生链、https / localhost、覆盖键、换域名后果、占位符或地址不可用停用表现、密码与两步验证照常） |

**发版步骤与给主会话的提醒（按设计 §5.1 / §10 与本届门控发现）**：

1. **发版当天填生效日期**：`server/lib/privacyNotices.js:19` 的 `{{PRIVACY_EFFECTIVE_DATE}}` 改为实际 ISO 日期；`PRIVACY_NOTICE_VERSION`（现 `'2026.12.1'`）按实际发版月份确认。填实前通行密钥保持停用（启动告警一条 `privacy_placeholder`、九接口 503、入口不出现、设置页显示说明句），填实且站点对外地址可用后自动开放，无需重启以外的操作。
2. **填日期前先改 W-2 的测试**（`server/lib/passkeyRp.test.js:249-254`），否则单测 / CI 会红。
3. **线上站点对外地址**：上线后确认后台「站点设置」已登记 `https://debatetimer.tonyxyz.com`（或 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN`）且为 `https` 域名；未登记时通行密钥保持停用（启动日志一条告警）。
4. **已有用户下次登录重新确认新版隐私说明**（沿既有门控，零新增）；邮箱相关界面仍不出现（`mailReady` 仍为 false）。
5. **管理员**：未配口令验证器且无通行密钥的管理员会再次进入强制绑定页；已有通行密钥的管理员不再欠 `totp_enroll`（换域名后旧域名通行密钥仍在账号下、服务器仍视为「有通行密钥」，见设计 §6.3 说明——运营上如需让其立刻重绑，用后台重置两步验证或 `reset-totp.js`）。
6. **备份 / 还原**：`passkeys` 随 `users` 文档原样出入（`backup.test.js` 新增用例），`DATE_KEYS` 与备份集合清单零改动；挑战只在内存不进备份。
7. **回滚**：按设计说明 §11；回退代码后已确认新版的账号会再次欠 `privacy_consent`（需再确认一次旧版），`passkeys` 字段与索引可保留或按 §11 清理。
8. **W-3 / W-4 / W-5 / W-6 / W-7** 的文档与登记处置见 §2。

---

## 5. 确定性检查（ask 给定，本轮未重跑）

单测、代码规范（前端全量 + 本轮改动的后端文件定向检查）、构建全部通过；依赖安全公告扫描 0 条；前端没有新增依赖；端到端测试全部通过；界面走查未发现可确认的问题（276 张截图、交互 262/262，疑点 3 条见 I-1~I-3）。本轮未重跑上述任何全量检查；§6 列出的为定向实读 / 脚本核对。

---

## 6. 本轮实跑的命令与输出（定向证据）

| 检查 | 命令 / 方法 | 输出 |
|------|------------|------|
| 改动面与清单比对 | `git status --porcelain` + node 脚本比对 ask 后端 40 + 前端 69 个清单文件 | 清单文件全部已改 / 新增；清单外修改 **2 个**：`src/context/FeedbackContext.jsx`、`src/settings/SettingsPage.jsx`（W-5）；新增未跟踪 20 个文件；未提交 |
| 隐私说明逐行 diff | `git show HEAD:server/lib/privacyNotices.js` 与工作区 LCS diff（node） | 28 增 / 13 删：仅 2 常量 + 三语各 8 处 + 注释 2 行（`{{EFFECTIVE_DATE}}`→`{{PRIVACY_EFFECTIVE_DATE}}`）；新增行含 `email|邮箱|courriel|合规|PIPL|GDPR|PIPEDA` 0 命中 |
| 隐私修订稿逐字比对 | node 解析设计说明 §5.3 表「修订后」单元格，对 `privacyNotices.js` 做 `includes` | 24 / 24 命中、0 缺失 |
| 词典 | node：三份 JSON 展平 Set 差集 + 空值检查 + 新词条扫描 | 873 / 873 / 873 键，两两差集 0，空值 0；新增 74 = 15 + 43 + 16；`auth.passkey.*` 15、`account.passkey.*` 31、`account.totp` 新 3、admin 新 4、`audit.event.passkey_*` 5、audit 详情/路径/原因等 16；实现细节词扫描仅 `HTTPS` 说明 |
| 前端键解析 | node：`t('…')` 字面量与 `passkeyView`/`auditView` 字符串键对 `zh-Hans.json` | missing = 0；动态键前缀均有对应词条 |
| 禁用语扫描 | node：`git diff --unified=0` 全部新增行 + 未跟踪文件扫描定位类 / 合规结论类表述（排除 reports） | 0 命中（仅 `gate1-incremental-r27-passkey.md` 引用扫描词自身） |
| INDEX 文档版本 | node：解析文档清单带版本行，读取文件头 `| 版本 |` 比对 | 69 行 0 失配；11 行无版本表头另查（6 份 changelog 首部版本与 INDEX 一致） |
| INDEX 计数 | node：`prd` 文件数、`e2e` 文件数、FL 菜单表行、AA 模块集、auditView 事件数 / 组数、S-01 changelog v1.5 行数 | prd 23、e2e 20 specs + mocks、FL 37、AA 16 模块、auditView 40 值 / 9 组（auth 14）、S-01 changelog **15 行 v1.5**（INDEX 记十四行 → W-3） |
| 决策编号 | node：`workspace/` 全部 md 扫描 D269~D330 | 62 / 62 存在、0 断号；定义中无 D331+ |
| 依赖 | `git diff --stat -- package.json bun.lock`；`git diff -- server/bun.lock`；`grep -rn "@passwordless-id/webauthn" server src e2e` | 根差异为空（前端零新增）；`server/package.json:13` 与锁文件 2.5.0 / 依赖 `{}`；库 import 仅 `server/lib/webauthn.js:34` 一处 |
| 走查截图日志聚合 | node 读 `.zcode-site/r27-walk/shots-log-r2.json` | tasks 276 / shots 276 / failures []；overflowEls / clipped / clippedLabels / contrastFailures / 横向滚动均 0；bannedHits 12（gate-privacy，见 I-4）；consoleErrors 12（passkey-add-failed 模拟 400，见 I-4）；深色成功提示 4.61、浅色 5.13（I-1） |
| 走查交互日志聚合 | node 读 `.zcode-site/r27-walk/interact-log-r2.json` | 262 条结果，fail 0；焦点 / 键盘 / 失败态 / 各态断言清单见 ⑧；`tabsRecheck` 375 en 59px、其余 48px（I-3） |
| 截图实读 | Read 工具打开 20 张关键截图（三宽 / 双语 / 浅深） | 与设计 §1.3 线框一致（列表见 ⑧） |
| 服务端实读 | 逐文件读 `passkey.js`、`webauthn.js`、`passkeyChallenges.js`、`passkeyRp.js`、`passkeyStore.js`、`authGates.js`、`totpStore.js`、`admin.js`、`auth.js`、`index.js`、`privacy.js`、`resetTotpAccount.js`、`resetPasswordAccount.js`、`auditLog.js`、`rateLimits.js`、`rateLimit.js`、`privacyNotices.js`、`mailSettings.js`、`siteBranding.js`、`.env.example`，并读 `passkeyRoutes.test.js` 用例名与关键断言 | 证据见 §1 |
| 文档实读 | 逐节读 `api-S-01-auth.md` §3.4~§3.6/§4.4/§5.1、`api-P-04-audit.md`、`api-D-01-admin.md`、`P-04-audit-log.md`、`enum-pool.md`、`common-enums.md`、`select-pool.md`、`admin-page.md` §4.6/§4.12、`login.md` §5.14、`R27` 设计说明全文、`INDEX.md` 门控 / 阶段 / 文档清单 / 更新记录 | 证据见 §1 |
| 迁移清单核对 | 逐条对 `api-S-01-auth.md:382-401` 清单与工作区 | 必改 4 / 应改 1 / 注释 2 全落实；其余（历史样例、常量引用型测试）未改；extra 偏差见 I-8 |
| 约束零改动 | `git diff --stat -- .claude profiles/debate-timer/doc-center.json .zcode .zcode-site site public/CNAME` | 除 `.claude/` 四文件为既有他会话改动（未触碰）外空输出；未运行 engine-cli doccenter；未访问线上 |

**未重跑**（按 ask 口径由脚本轮给定）：全量单测、代码规范、构建、依赖公告扫描、全量 e2e。

---

## 7. 没验证的内容

- **真实设备与多浏览器上的系统验证弹窗**：指纹 / 面容 / 设备 PIN 的系统弹窗、通行密钥的云同步（同一账号在另一设备上的可发现凭据）、安全密钥、安装为 PWA 后窗口里的自动填充列表——头壳截图与页面注入脚本（D329）不能替代；真实验证器的添加 / 登录 / 取消 / 超时未实测。
- **GitHub Pages 跨域部署下的真实登录链路**：页面在 `https://debatetimer.tonyxyz.com/app/`、接口在另一域名的组合下，`request-login` → 浏览器 `get` → `login` → 会话 Cookie（接口域）的真实往返、`ALLOWED_ORIGINS` 校验与跨域 Set-Cookie 未实测；`PASSKEY_RP_ID` / `PASSKEY_ORIGIN` 的线上实际取值与后台站点对外地址当前登记情况未核实（未访问线上站点）；规范层面「页面主机名是适用域本身或其下级」的实际行为未实测。
- **屏幕阅读器**：`role="status"` 等待态的播报、焦点移动后的读屏朗读、分隔线「或」的读法、表单标签关联——仅检查 DOM 属性与交互日志，未用读屏器验证。
- **线上部署后的行为**：启动告警在真实服务器日志的出现 / 消失、`GET /api/auth/status` 的 `passkeyReady` 取值、登录页入口在真实浏览器的出现、真实 MongoDB 上的索引创建与查询性能、§8.3 的 15 条真实库核对清单（出题 / 验签 / 计数 / 重置脚本 / 备份还原 / 耗时口径例外 / 密码重置清空）均未做。
- **Node 运行时（线上形态）下的库调用**：单测在 Bun 下跑（含真实库），Node 下未另行实测；路由单测用替身。
- **提示文本与真实浏览器行为的边角**：`SecurityError` 在「页面地址与已登记对外地址不一致」时的真实触发（走查以注入脚本模拟）、条件式自动填充在真实浏览器中的中止与列表行为。
- **备份 / 还原真库往返**：`passkeys` 往返以 fake 集合单测（`backup.test.js` 新增用例）覆盖，未跑真实数据库备份脚本。
- **全量确定性检查的数值**（用例数、覆盖率、公告条数明细）：按 ask 口径未重跑，只引用「全部通过 / 0 条」的结论。

---

## 8. 总结

**判定：WARN（无阻断项）**

- 通过：ask ①~⑧ 专项全过；AL-001~005 全过；三语词典、隐私修订稿 24/24 逐字、审计七处登记、门控六处增补、清理联动四路径（管理员重置 / 脚本 / 三个密码重置路径含 A3）均核验闭合。
- CRITICAL 违规：0 项。
- WARN：7 项（W-1 缺 D330 e2e 用例；W-2 发版填日期前需改 `passkeyRp.test.js:249-254`；W-3 INDEX:139 行数「十四行」应为十五行；W-4 admin-page §4.6/§4.8 仍记 35 选项；W-5 两个清单外改动文件 `SettingsPage.jsx` / `FeedbackContext.jsx` 需确认归属与登记；W-6 代码阶段文档回写清单；W-7 G-8 与 G-10/D285 默认已落地、待负责人确认）。
- 注记：9 项（走查三疑点复核结论、走查 mock 痕迹、注释与夹具偏差、条件更新与步骤顺序的文档对齐、覆盖键规范化严于字面）。
- 处置建议：W-1~W-6 均为一次性 / 一行级 / 登记级；W-7 只待负责人确认；建议主会话按 §2 与 §4 处置后交付，无需回退代码。

---

## 9. 复查（第 2 轮完整复查，换人复查，2026-12-26）

| 属性 | 值 |
|------|-----|
| 复查依据 | 本轮指令：上一轮 W-1~W-7 与注记 I-6 / I-7 / I-8 修复与回写后完整复查；确定性检查（单测、代码规范、构建、依赖公告 0 条、全量 e2e、走查）由脚本轮执行全过、本轮未重跑全量；只查不改代码（除报告与 INDEX 门控行） |
| 复查工作树 | 第 1 轮报告落盘（04:27）后变动的 13 个文件：`server/lib/passkeyRp.js`、`server/lib/passkeyRp.test.js`、`server/lib/passkeyStore.js`、`server/lib/passkeyStore.test.js`、`e2e/mocks.js`、`e2e/passkey.e2e.js`、`workspace/02-detailed/api/S-01-auth/api-S-01-auth.md`、`workspace/02-detailed/api/S-01-auth/changelog.md`、`workspace/02-detailed/interaction/admin/admin-page/admin-page.md`、`workspace/02-detailed/interaction/registered-user/S-01-account/S-01-account.md`、`workspace/02-detailed/prd/R27-通行密钥登录设计说明.md`、`workspace/02-detailed/prd/S-01-账号与准入.md`、`workspace/INDEX.md`（`find -newer` 实测）；其余代码与设计文档未再变动，按第 1 轮同口径重读核对关键点 |
| 规则编组 | 同第 1 轮：引擎规则（`payload/rules/engine-rules.md`：ER-01~05、GR-01~06、DR-01~04）⊕ 技术栈规则（`react-vite-web` R1~R6）⊕ 业务规则（`profiles/debate-timer/profile.yaml` 三规约池 + ask 十项专项 + R27 设计说明审定的安全口径与隐私修订稿） |
| 确定性检查 | 按 ask 口径未重跑全量；本轮实跑定向单测 2 文件 30 / 0（`passkeyRp.test.js`、`passkeyStore.test.js`）与 `node --check` 语法检查（见 §9.6） |
| 判定 | **WARN（无阻断项）**——上一轮待确认 7 项（W-1~W-7）全部核验闭合，注记 I-6 / I-7 后半 / I-8 已落实；ask 十项专项 ①~⑩ 均复核成立；**新增 1 项表述级待修 W-1**（第 1 轮 I-7 前半未回写：API §4.4 第 10 步仍写双点号条件，实现用 `$elemMatch`，语义等价、不涉行为 / 契约 / 泄露面）+ 注记 3 项（I-10~I-12）；CRITICAL 违规 0 项 |

> 约束复核：本轮只追加本报告节与 `workspace/INDEX.md` 的 gate2 行 / 阶段表 Gate 2 门控行 / 更新记录行；未提交、未推送；未改动 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`、`.zcode-site/`、`site/`、`public/CNAME`；未运行 engine-cli doccenter；未访问线上站点。

### 9.1 上一轮待确认与注记逐项核验

| 上轮编号 | 修复 / 回写内容 | 本轮实读证据 | 结论 |
|---------|----------------|-------------|------|
| W-1 | 补 D330 密码重置成功清空通行密钥的 e2e 第 21 例 | `e2e/passkey.e2e.js:1254-1337` 新增 `password reset (D330): the new password signs in and every passkey is gone; the authenticator stays bound`：走 `/reset-password?token=` 完成重置（断言请求体 `{token, password}` 与成功句）→ 新口令登录得 `passkeyCount: 0`（无「Use a passkey」按钮）→ 动态口令登录 → 设置页通行密钥卡空态（`No passkeys yet.`、旧名称 0 处、`Add passkey` 在、`list` 只读 1 次）且两步验证卡仍「On / 9 recovery codes left / Rebind authenticator」；与 `login.md:364` 第 21 例逐条对应；`grep -c "test(" e2e/passkey.e2e.js` = **54**（原 53 + 1）；导入的 45 个 `./mocks` 符号全部有导出（`PASSWORD_RESET_DONE` `e2e/mocks.js:680`、`RESET_TOKEN` `:674`）；`node --check e2e/passkey.e2e.js` 通过 | 闭合 |
| W-2 | `passkeyRp.test.js` 占位符断言改分支 | `server/lib/passkeyRp.test.js:250-266` 新用例「the shipped constants decide: a release placeholder keeps the feature off, a filled date readies it」：`PRIVACY_EFFECTIVE_DATE === '{{PRIVACY_EFFECTIVE_DATE}}'` 时断言 `ready:false` / `reason:'privacy_placeholder'`，否则断言 ISO 日期且 `ready:true` / `source:'site'` / `rpId` 与 `origin`；本轮实跑该文件（含此用例）通过（§9.6） | 闭合 |
| W-3 | INDEX:139 S-01 changelog 行数「十四行」→「十五行」 | `workspace/INDEX.md:139` 现为「v1.5 十五行（十二行增量 + 一行 Gate 1 第 1 轮就地修订 + 一行负责人裁定 D330 修订 + 一行 Gate 1 第 3/4 轮 W-7/W-8/W-9 修订）」；`workspace/02-detailed/api/S-01-auth/changelog.md` v1.5 行实数 **15**（`:14-28`） | 闭合 |
| W-4 | `admin-page.md` 两处审计选项数 35 → 40 | `workspace/02-detailed/interaction/admin/admin-page/admin-page.md:136` 路由表行「→ **40** 值【R27，`auth` 分组 +5 通行密钥事件；实现回写 2026-12-26】」；`:269` 事件类型行「九组……**40** 个选项……选项 35→**40**、九组不变」；同册 `:1122` 新增 v4.1 回写更新记录行（版本号不变） | 闭合 |
| W-5 | 两个清单外改动文件确认归属本轮、保留并登记 | `workspace/02-detailed/prd/R27-通行密钥登录设计说明.md:822-827` 新增 §9.1「走查修复登记（2026-12-26，主会话确认归属本轮；Gate 2 W-5）」，逐条登记 `src/settings/SettingsPage.jsx`（窄屏 Tab `fullWidth` + 可换行、375 英文 48→59px、无裁切无滚动）与 `src/context/FeedbackContext.jsx`（成功提示白字 5.13:1 / 4.61:1；warning 确认按钮浅色 3.11→5.07:1）；`S-01-account.md:180` FX-15a 补同口径现状注记、`:568` v1.3 更新记录行登记；两文件未再改动（`git diff --stat`：`SettingsPage.jsx` +20/−7、`FeedbackContext.jsx` +9/−1） | 闭合 |
| W-6 | 代码阶段文档回写 | ① Bun 实测句：`api-S-01-auth.md:593`「Bun 运行时实测（2026-12-26 代码阶段）……未验证：Node 运行时未另行实测」、R27 说明 `:345` 同口径；② `clearPasskeys` 对齐：`server/lib/passkeyStore.js:1-134` 已无 `clearPasskeys`（全仓 grep 仅文档「无共用服务方法」处出现），`api-S-01-auth.md:572` 服务表五项方法与之对应、`:1376` 改为「三处各自在同一次原子更新里内联 `$unset: { passkeys: '' }`，无共用服务方法」，`passkeyStore.test.js` 同步删除其用例（本轮实跑 30 / 0）；③ `userForTicket` 与顺序：`api-S-01-auth.md:253` 错误表、`:1141`、`:1162` 补 `totp.enabled !== true` 作废票据条件，`:1167-1168` 写明禁用检查在条件更新之前、不更新计数器；④ mocks 文案：`e2e/mocks.js:905-969` 的 `CHALLENGE_INVALID` / `UNAVAILABLE` / `TAKEN` / `LIMIT_REACHED` / `VERIFY_429` 与 `api-S-01-auth.md:242-246,256` 逐字一致（`PASSKEY_RATE_429` 的细微偏差见 I-10）；⑤ `i18n.security.test.js`：`api-S-01-auth.md:397` 补「已随实现同步为 `'2026.12.1'`」注记；⑥ `passkeyRp.js:170-172` 注释改为「a valid override pair still makes passkeys ready」；⑦ README 功能清单与文档状态列：按本轮 ask 明示由主会话发版前回填（不在代码阶段范围） | 闭合（除 I-7 前半 → 本轮 W-1） |
| W-7 | G-8 与 G-10/D285（及 G-9）标注主会话代裁采纳（可推翻） | R27 说明 `:397-408` §2.4 各行：D285/G-10、G-8、G-9 均标「已按默认落地（主会话代裁 2026-12-26；负责人可推翻）」，G-11 标「已裁定（D330）」，隐私修订稿「已审定通过」；`S-01-账号与准入.md:862-865` §13 G-8/G-9/G-10/G-11 同口径、`:1009` v1.6 更新记录行；`api-S-01-auth.md:251` 错误表 PASSKEY_LAST_METHOD 行与 §4.1/§4.4 同口径（全工作区不再有将 G-8 / G-10 / D285 写作待负责人确认的正文行，更新记录历史行除外） | 闭合 |
| I-6 | `passkeyRp.js` 注释与覆盖键优先级一致 | `server/lib/passkeyRp.js:170-172`「A failed read leaves siteName unavailable and drops the address fallback; a valid override pair still makes passkeys ready.」与 `:176-179` 逻辑一致 | 闭合 |
| I-7（后半） | PASSKEY-VERIFY 禁用检查顺序回写 | `api-S-01-auth.md:1167`「此步在条件更新之前，不更新计数器（`server/routes/passkey.js:455-484`）」、`:1168` 条件更新改第 8 步 | 闭合 |
| I-7（前半） | `touchPasskey` 的 `$elemMatch` 同元素约束回写 | `api-S-01-auth.md:1128` 第 10 步仍为 `updateOne({ _id, 'passkeys.id': id, 'passkeys.counter': <读到的值> }, …)`（`:1168` 引用「同第 10 步」）；实现 `server/lib/passkeyStore.js:128-134` 为 `{ _id: userId, passkeys: { $elemMatch: { id, counter: expectedCounter } } }` | **未闭合 → 本轮 W-1**（表述级） |
| I-8 | 夹具 / 样例偏差 | 上表 ④ 五项 mock 文案对齐；`src/i18n.security.test.js:81-82` 样例与 `api-S-01-auth.md:397` 注记一致；`PASSKEY_RATE_429` 的文案细节见 I-10 | 闭合（I-10 为附注） |

### 9.2 ask 十项专项复核（当前工作树）

| # | 复查结果 | 本轮证据 |
|---|---------|---------|
| ① 契约 | PASS | 重读 `server/routes/passkey.js` 九个处理器（`:211,223,351,368,505,518,564,646,691`）与 `server/routes/auth.js`：STATUS `:243-267`（`passkeyReady` `:260`、`mailReady` 仍 `:259`）、LOGIN `:470-489`（`passkeyCount` `:485`）、TOTP-STATUS `:559-587`（`passkeyReady` `:579`、`passkeyCount` `:580`）、挂载 `:1295-1305`；错误文案常量 `passkey.js:60-76` 与 `api-S-01-auth.md:242-257` 一致；门控放行清单 `authGates.js:101-108,117-122`；限流 `rateLimits.js:145-165`（60/15min、5/15min）与 `passkey.js:211,223,351,368`（中间件先于处理器）、`:270-273` / `:390-397` 两条路响应差异；相对第 1 轮实现文件除 `passkeyRp.js` 注释与 `passkeyStore.js` 移除 `clearPasskeys` 外未变；`passkeyStore.js` 现接口（`add/rename/remove/touch/list/findByCredentialId/passkeyCount`）与 API §4.1 `:572` 服务表一致，定向单测 30 / 0 |
| ② WebAuthn 安全口径 | PASS | 重读 `webauthn.js`：出题 `residentKey:'required'` / `userVerification:'required'` / `attestation:'none'`（`:130-134,143-155`），验签显式 `origin`、`domain: rpId`、`userVerified: true`（`:166-171,210-225`），登记结果仅四键 `:177-189`，认证结果仅两键 `:229-245`，计数器规则 `:242-244`，句柄比对 `:233-241`，错误固定消息 `:52-59`；`passkeyChallenges.js:18-20,30-32,65-84,91-109`（SHA-256 存表、取出即删、用途 / 账号不符也作废、TTL 300s、满 10000 淘汰）；`passkey.js:243-261` 占位凭据 + 统一 401、`:289-306` 失败审计 + 计数、`:308-320` 禁用 403、`:322-348` 条件更新后审计与 `signIn`、`:409-500` 两步验证路径；`passkeyStore.js:50-62` 列表四键投影、`:128-134` 同元素条件更新；`passkeyRoutes.test.js:644-708`（五类失败响应体逐字节相同、无会话、无审计 / 计数）、`:671-708`（失败与计数器回退）、`:832-859,1250-1281`（并发未命中不计失败）、`:1555-1614`（写入恰七字段）、`:2148-2186`（D330）；本轮重读未发现回归 |
| ③ 适用域与来源 | PASS | `passkeyRp.js:50-113`（rpId / origin 合法性，拒 IP、端口、纯 http 域名、尾斜杠）、`:115-134`（覆盖键成对且都合法才生效）、`:152-208`（覆盖键 → `resolveSiteBranding().settings.publicBaseUrl` → 不可用三种 reason）、`:136-142,196-198`（占位符停用）、`:210-237`（启动告警一条）；`index.js:137`（`passkeys.id` 唯一索引）、`:167-172`（每请求解析、注入门控）、`:174-183,189-194`（注入 auth / privacy 路由）、`:263-265`（启动告警不阻断）；`server/.env.example:102-119` 六个键与默认值（900000/60、900000/5）与设计一致；当前 `PRIVACY_EFFECTIVE_DATE='{{PRIVACY_EFFECTIVE_DATE}}'` → 停用态符合发版前预期；本轮实跑 `passkeyRp.test.js` 通过（含占位符分支） |
| ④ 门控兼容 | PASS | `authGates.js:26-29` 标识不变、`:41-63` 判定（admin 且无 totp 且无 passkeys 且 `totpReady || await passkeyReady()`）、`:114-122` 仅 `setup/confirm` 进隐私确认后放行、`:138` await；调用点 `auth.js:195-200`、`privacy.js:73`、`index.js:172`；`totpStore.js:73-80` `resetTwoFactor` 一次 `$unset: { totp:'', passkeys:'' }` + 销毁会话；`admin.js:524` 前置条件 `totp.enabled !== true && passkeyCount === 0`、`:534-541` 调 `resetTwoFactor` + 审计 `totp_reset {channel:'admin'}`；`resetTotpAccount.js:24-30`（同放宽 + `resetTwoFactor`）、`:36-38` `channel:'cli'`；`admin.js:437` `deleteOne` 整文档删；D330 三路径：`auth.js:1054-1069`、`resetPasswordAccount.js:73-77`、`admin.js:359-365` 均同一次写入 `passkeys:''` 并按需销毁会话，审计沿用既有事件；测试文件未变且脚本轮全过 |
| ⑤ 审计 | PASS | `auditLog.js:35,39,41`（EP-AUDIT-04 / EP-IDENT-13 / EP-IDENT-14 取值）、`:114-126`（按事件收窄校验器）、`:193-260`（`login_succeeded:['method']` 与五事件 detail 键 `:255-259`）、`:270` 失败类型、`:288-291` 本人视图四类；`enum-pool.md:547-602` EP-AUDIT-01 共 **40** 个取值行、`EP-IDENT-13 :148`、`EP-IDENT-14 :157`、`EP-AUDIT-04 :602`；`common-enums.md:5` v1.8、`:42` 40 值、`:51-53` 三组；`select-pool.md:124-129,137` SP-12 40 选项、`auth` 组 14 项、五事件三语；`src/utils/auditView.js:17-50` 九组 **40** 值（auth 14）；三语词典动态键（`audit.event.passkey_*` ×5、`audit.login.passkey_*` ×4、`audit.loginReason.*`、`audit.loginPath.*`、`audit.loginMethod.passkey`、`audit.detail.remainingPasskeys`、`audit.detailValue.method.passkey`、`audit.eventGroup.auth`）本轮脚本核验三语均存在；P-04 PRD / API 两册未再变动（第 1 轮已核 #33~#37 与 v1.7） |
| ⑥ 隐私说明 | PASS | `git diff` `server/lib/privacyNotices.js` 21 hunk / 28 增 13 删，仅版本 `:15` `'2026.12.1'`、生效日期 `:19` `'{{PRIVACY_EFFECTIVE_DATE}}'`、三语各 8 处修订 + 注释 `{{PRIVACY_EFFECTIVE_DATE}}`；本轮脚本重解析 R27 说明 §5.3「修订后」单元格 **24 / 24** `includes` 命中；新增行 `email / 邮箱 / courriel / 合规 / PIPL / GDPR / PIPEDA` 0 命中；`privacyNotices.test.js:66-79` 合规结论守卫、`:94-97,195-212` 占位符分支、`:199-205` 填实分支；`e2e/mocks.js:161` `NOTICE_VERSION='2026.12.1'`、`:169` 生效日期占位符、`e2e/registration-email.e2e.js:74,101,124,142` 用 `NOTICE_VERSION`、`e2e/security.e2e.js:182,210,216,470,482,492,495` 用 `'2027.1.1'`、`src/i18n.security.test.js:81-82` 同步；`mailSettings.js:60` `MAIL_USER_VISIBLE=false`、`:217,251` `userVisible = configured && false`、`mailer.js:151-152` `isMailReady` 取 `userVisible` → `mailReady` 恒 false |
| ⑦ 依赖 | PASS | `server/package.json:13` `"@passwordless-id/webauthn": "2.5.0"`；`server/bun.lock` 同版本、依赖 `{}`；根 `package.json` 无 webauthn 依赖、根锁文件 `git diff --stat` 为空；全仓唯一 import `server/lib/webauthn.js:34`；`webauthn.test.js:1` 用 `bun:test`、`:201` / `:309` 两个 `describe` 以真实库与真实签名夹具运行；`api-S-01-auth.md:593` 与 R27 说明 `:345` 写明 Bun 实测与 Node 未实测；公告扫描 0 条由脚本轮给定 |
| ⑧ 界面 | PASS | 本轮重聚合 `.zcode-site/r27-walk/shots-log-r2.json`：tasks 276 / shots 276 / failures []；overflowEls、clipped、clippedLabels、contrastFailures、横向滚动均 0（bannedHits 12 为 `gate-privacy` 隐私正文既有词、consoleErrors 12 为 `passkey-add-failed` 模拟 400，沿 I-4）；`interact-log-r2.json`：results **262 / 262 ok**、fail 0，44 条焦点相关检查（登录等待态取消聚焦、取消后焦点回按钮、两步验证口令自动聚焦、添加对话框名称自动聚焦、等待面取消聚焦、删除确认焦点、设置列表 Tab 顺序等）全过；`tabsRecheck`：375 en 59px、其余 48px（I-3）；`contrastRecheck`：成功提示深色 4.61 / 浅色 5.13、warning 确认按钮 5.07（I-1）。本轮实读 6 张截图：`login-shown-375-en-dark`、`passkey-list-1280-zh-dark`、`gate-binding-passkey-375-en-light`、`totp-passkey-375-zh-light`、`passkey-add-success-1280-zh-light`、`passkey-unavailable-375-en-light`——与 R27 说明 §1.3 五张线框一致（卡顺序「两步验证 → 通行密钥 → 我的登录记录 → 邮箱」、窄屏双描边按钮上下叠、空态 / 未启用说明句、成功提示与列表新行、两步验证页「使用通行密钥」入口），走查截图里的邮箱卡仍是共享 mock `mailReady:true` 痕迹（I-5，真实服务端恒 false）。三语词典各 **873** 键、两两差集 0、空值 0；62 个通行密钥相关键实现细节词扫描仅 `account.passkey.unavailable` 含 HTTPS（审定的说明句）；`PasskeyEntry.jsx` / `PasskeyAddPanel.jsx` / `PasskeyCard.jsx` 无 `styled(` / 裸 `style=`（`sx=` 12 / 11 / 26 处）；命名三语一致（通行密钥 / passkey / clé d’accès） |
| ⑨ 端到端测试 | PASS | 上轮 W-1 新用例落实（见 §9.1）；`git diff --numstat -- e2e`：`account-admin.e2e.js +88/−1`、`admin-home +8/−0`、`admin-site-branding +5/−0`、`mocks.js +449/−6`、`registration-email +5/−4`、`security +7/−7`；删除的 18 行逐行核对均为旧文案 / 旧版本号 / 缺省夹具替换（无断言删弱）；迁移清单逐条对上（`login.md:368-383`：mocks、registration-email、security、account-admin、admin-home、admin-site-branding 已改；settings-tabs / password-recovery / announcements / admin-deeplink / registration-toggle / admin-areas / fonts / site-branding / mail-settings / mail-templates / display / gallery / records / timer-control 未改）；新用例覆盖入口显隐、免密成功 / 取消 / 各失败态、两步验证入口、强制绑定两条路、重新确认、卡片各态、后台三处与 D330；`passkey.e2e.js` 54 个 `test()` |
| ⑩ 文档同步 | **PASS（留 1 项表述级 W-1）** | W-3 / W-4 / W-5 / W-6 / W-7 全部核验（§9.1）；INDEX 文档清单带版本行 58 条与文件头逐行一致、0 失配，11 条无版本表头（5 知识库索引 + 6 changelog）另查 6 份 changelog 首行版本与 INDEX 一致；计数：`prd/` 23 文件、`e2e/` 20 份 `*.e2e.js` + `mocks.js`、EP-AUDIT-01 40、SP-12 40（auth 14）、`auditView` 九组 40 值、三语词典 873 ×3；FL 37 / AA 16 等未变动文档沿用第 1 轮实核；决策编号扫描 D269~D330 无缺号（D331 仅出现在 INDEX gate2 行报告摘要的「D331 及以上 0」字样，无定义）；实现偏离回写见 W-6 与 W-1；**部署文档改动单列见 §9.5**（`deploy/baota/README.md:176-182`、`deploy/selfhost/README.md:74`、`server/.env.example:102-119` 未再变动） |

### 9.3 本轮发现（新编号，接续第 1 轮）

| 编号 | 级别 | 内容与证据 | 建议处置 |
|------|------|-----------|---------|
| W-1 | 表述级 / 文档回写 | **第 1 轮 I-7 前半未回写**：`workspace/02-detailed/api/S-01-auth/api-S-01-auth.md:1128` §4.4 PASSKEY-LOGIN 第 10 步仍写 `updateOne({ _id, 'passkeys.id': id, 'passkeys.counter': <读到的值> }, { $set: { 'passkeys.$.counter': …, 'passkeys.$.lastUsedAt': now } })`，`:1168` PASSKEY-VERIFY 第 8 步写「同 PASSKEY-LOGIN 第 10 步」；实现 `server/lib/passkeyStore.js:128-134` 用 `{ _id: userId, passkeys: { $elemMatch: { id, counter: expectedCounter } } }` 把 id 与 counter 约束在同一元素（测试 `passkeyStore.test.js:183-195` 固定该行为）。两者在凭据标识全库唯一的前提下语义等价、行为与审计口径不变；差异仅在步骤描述的字面查询形态。第 1 轮 I-7 已提请「随 W-6 文档对齐」，本轮回写只落实了后半（禁用检查顺序 `:1167-1168`） | 在 §4.4 第 10 步（与 PASSKEY-VERIFY 第 8 步）把条件写成 `passkeys: { $elemMatch: { id, counter: <读到的值> } }`（或补一句「实现以 `$elemMatch` 把两条件约束到同一元素，语义等价」），并在 `api-S-01-auth.md` v1.5 更新记录同一行补注（版本号不变）；一行级 |

**注记（不阻断）**：

- **I-10（`e2e/mocks.js` 夹具文案细节）**：`e2e/mocks.js:917-921` 的 `PASSKEY_RATE_429` body 为 `Too many verification attempts, please try again later`（按账号限流 PASSKEY-VERIFY 429 的文案，与 `api-S-01-auth.md:256` 一致），而匿名端点按 IP 限流器的实际 body 是 P-02 统一格式 `Too many requests, please retry later`（`api-S-01-auth.md:110`、`server/lib/rateLimit.js:36`）。前端按状态码分支取词条、不显示该文案，用户不可见；仅夹具精度问题（第 1 轮 I-8 的处置按当时备注统一为前者）。
- **I-11（R27 说明 §2.4 标题残留）**：`R27-通行密钥登录设计说明.md:397` 标题仍为「### 2.4 待负责人确认项」、`:721` 仍写「这一条列在 §2.4 待确认」，而表内 D285/G-10、G-8、G-9 已标「已按默认落地」、G-11 已裁定、隐私修订稿已审定（表内「换域名的后果」一行仍是开放问题）；属历史标题残留，可选顺文。
- **I-12（发版步骤更新）**：第 1 轮 W-2 的测试已改为占位符分支（`passkeyRp.test.js:250-266`）且本轮实跑通过，**发版当天填 `PRIVACY_EFFECTIVE_DATE` 前不再需要改测试**（第 1 轮报告 §4 第 2 步作废）；其余发版步骤（填日期、确认站点对外地址、用户重新确认、管理员、备份还原、回滚）维持第 1 轮 §4。

**走查员三疑点复核（维持第 1 轮 I-1~I-3，均未计为问题）**：① 深色成功提示 4.61:1（白字 on 合成 `rgb(71,130,74)`，本轮从 `interact-log-r2.json` `contrastRecheck` 重读为 4.61 / 浅色 5.13）高于 AA 4.5:1，余量小但达标；② 两步验证页动态口令 / 恢复码切换时焦点停留在切换按钮（`interact-log-r2.json` 对应条目 ok），`login.md:134-136` FX-074 只要求初次进入自动聚焦、FX-076 未要求切换自动聚焦，规格未要求；③ 375 英文设置页 Tab 行高 59px（`tabsRecheck` 实测 375 en 59、其余 48），无裁切、无横向滚动，为本轮走查修复（W-5 登记于 §9.1）的伴随结果。

### 9.4 CRITICAL / 汇总

- CRITICAL 违规：**0 项**。
- 待修复：**1 项**（W-1，表述级：API §4.4 第 10 步查询形态未回写 `$elemMatch`）。
- 注记：3 项（I-10~I-12）；走查三疑点维持 I-1~I-3。
- 上一轮 7 项待确认全部核验闭合；ask 十项专项 ①~⑨ 全过，⑩ 除 W-1 外全过。

### 9.5 部署文档与发版步骤（单列给主会话）

- **已在工作区的部署 / 配置文档**（未再变动，复核仍有效）：`server/.env.example:102-119`（六个可选键、来源次序、成对规则、本地开发值、换域名后果、停用表现、两个限流键与默认值）；`deploy/baota/README.md:176-182`（启用条件、不设覆盖键的说明、本机两键、成对规则、换域名失效后果、停用表现、限流键）；`deploy/selfhost/README.md:74`（同口径精简）。
- **发版提醒**：① 发版当天把 `server/lib/privacyNotices.js:19` 的 `{{PRIVACY_EFFECTIVE_DATE}}` 填成实际 ISO 日期，`PRIVACY_NOTICE_VERSION`（现 `'2026.12.1'`）按实际发版月确认；填实前通行密钥保持停用（启动告警一条 `privacy_placeholder`、九接口 503、入口不出现），填实且站点对外地址可用后自动开放；② **不再需要先改 `passkeyRp.test.js`**（W-2 已改为占位符分支，填实后自动走 `ready:true` 分支）；③ 上线后确认后台「站点设置」或 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN` 为 `https` 域名（否则启动日志一条告警、保持停用）；④ 已有用户下次登录先确认新版说明（沿既有门控）；`mailReady` 仍 false、邮箱界面不出现；⑤ 已有通行密钥的管理员不再欠 `totp_enroll`；换域名后需重新添加（旧凭据保留可删，管理员需立即重绑时用后台重置两步验证或 `reset-totp.js`）；⑥ 备份 / 还原随 `users` 文档原样出入；⑦ 回滚按 R27 说明 §11。
- **README 功能清单、INDEX 文档清单状态列、阶段表 B / F / D 行状态与文档头状态列**：按本轮 ask 由主会话发版前回填，不在本轮复查计为缺口。

### 9.6 本轮实跑的命令与输出（定向证据）

| 检查 | 命令 / 方法 | 输出 |
|------|------------|------|
| 修复后变动面 | `find server src e2e deploy workspace -newer workspace/05-reports/gate2-incremental-r27-passkey.md -type f`（报告落盘 04:27 之后） | 13 个文件（§9 头表逐列） |
| 定向单测（修复涉及的两个后端测试文件） | `cd server && bun test lib/passkeyRp.test.js lib/passkeyStore.test.js`（bun 1.3.14） | **30 pass / 0 fail**，227 expect，2 files（含 `the shipped constants decide` 占位符分支与 `$elemMatch` 同元素用例） |
| 语法检查 | `node --check e2e/passkey.e2e.js`；`node --check e2e/mocks.js`；`node --check server/lib/passkeyRp.js`；`node --check server/lib/passkeyStore.js` | 全部通过（passkey.e2e.js-syntax-ok / mocks-syntax-ok / server-ok） |
| e2e 新用例与导入 | `grep -c "test(" e2e/passkey.e2e.js`；node 核对 45 个 `./mocks` 导入符号均有 `export`；读 `:1254-1337` | 54 个 test；45 / 45 有导出；D330 用例与 `login.md:364` 一致 |
| 隐私说明修订稿逐字比对 | node 解析 R27 说明 §5.3 表「修订后」单元格 → `privacyNotices.js` `includes` | 24 单元格 / 24 命中 / 0 缺失 |
| 隐私说明 diff 范围 | `git diff -U0 -- server/lib/privacyNotices.js`（node 聚合） | 21 hunk，28 增 / 13 删；新增行邮箱与合规词 0 命中 |
| 词典与动态键 | node 展平三份 `src/locales/*.json` | 873 / 873 / 873，两两差集 0，空值 0；62 个通行密钥相关键；实现细节词仅 HTTPS 3 命中；14 个动态审计键三语齐全 |
| 禁用语扫描 | node 扫 `git diff` 新增行 + 新增未跟踪文件（排除 reports） | 定位表述 / 合规结论类 0 命中（5 条命中为 INDEX gate 行里「无合规结论」元描述） |
| 审计与枚举计数 | node 扫 `enum-pool.md` EP-AUDIT-01 行、`select-pool.md` SP-12、`auditView.js` 分组 | EP-AUDIT-01 40 行；SP-12 40 选项 / `auth` 14 项；`auditView` 9 组 40 值 |
| 文档版本与计数 | node 解析 INDEX 文档清单版本格 → 文件头 `| 版本 |` 比对；changelog 首行比对 | 58 条带表头 0 失配；11 条无表头（6 changelog 首行版本一致）；prd 23、e2e 20 specs + mocks |
| 决策编号 | node 扫 `workspace/` 全部 md（排除 reports） | D269~D330 无缺号；无 D331+ 定义（D331 仅见于 INDEX gate2 行摘要） |
| 依赖 | 读 `server/package.json`、`server/bun.lock`、根 `package.json`；grep `@passwordless-id/webauthn` | 2.5.0；根无依赖、根锁无 diff；唯一 import `webauthn.js:34`；`webauthn.test.js:1,201,309` |
| 走查日志聚合 | node 读 `.zcode-site/r27-walk/shots-log-r2.json`、`interact-log-r2.json` | 276 / 276 / failures 0；overflow / clipped / labels / contrast / hscroll 0；banned 12、console 12（I-4）；262 / 262 ok；焦点相关 44 条 ok；`tabsRecheck` 375 en 59、余 48；`contrastRecheck` 4.61 / 5.13 / 5.07 |
| 截图实读 | Read 6 张（登录 375 en 深色、设置列表 1280 zh 深色、引导页 375 en 浅色、两步验证 375 zh 浅色、添加成功 1280 zh 浅色、未启用 375 en 浅色） | 与设计线框一致；呈现与文案无新问题 |
| e2e 改动 | `git diff --numstat -- e2e` 与删除行逐行核对 | 见 §9.1 W-1 / §9.2 ⑨；删除 18 行均为替换，无断言删弱 |
| 约束零改动 | `git diff --stat -- .claude profiles/debate-timer/doc-center.json .zcode .zcode-site site public/CNAME` | 除 `.claude/` 既有他会话改动外为空；本轮未触碰；未运行 doccenter；未访问线上 |

**未重跑**（按 ask 口径由脚本轮给定）：全量单测、代码规范、构建、依赖公告扫描、全量 e2e、界面走查。

### 9.7 没验证的内容

- **真实设备与多浏览器上的系统验证弹窗**：指纹 / 面容 / 设备 PIN 的系统弹窗、通行密钥的云同步（同一账号在另一设备上的可发现凭据）、安全密钥、安装为 PWA 后窗口里的自动填充列表——走查截图与页面注入脚本（D329）不能替代；真实验证器的添加 / 登录 / 取消 / 超时未实测。
- **GitHub Pages 跨域部署下的真实登录链路**：页面在 `https://debatetimer.tonyxyz.com/app/`、接口在另一域名的组合下，`request-login` → 浏览器 `get` → `login` → 会话 Cookie（接口域）的真实往返、`ALLOWED_ORIGINS` 校验与跨域 Set-Cookie 未实测；`PASSKEY_RP_ID` / `PASSKEY_ORIGIN` 的线上实际取值与后台站点对外地址当前登记情况未核实（未访问线上站点）；「页面主机名是适用域本身或其下级域」的规范行为未实测。
- **屏幕阅读器**：`role="status"` 等待态播报、焦点移动后的读屏朗读、分隔线「或」的读法、表单标签关联——只核了 DOM 属性与交互日志，未用读屏器验证。
- **线上部署后的行为**：启动告警在真实服务器日志的出现 / 消失、`GET /api/auth/status` 的 `passkeyReady` 取值、登录页入口在真实浏览器的出现、真实 MongoDB 上的索引创建与查询性能、R27 说明 §8.3 的 15 条真实库核对清单（出题 / 验签 / 计数 / 重置脚本 / 备份还原 / 耗时口径例外 / 密码重置清空）均未做。
- **Node 运行时（线上形态）下的真实库调用**：单测在 Bun 下跑（含真实库），Node 下未另行实测；路由单测用替身。
- **提示文本与真实浏览器行为的边角**：`SecurityError` 在「页面地址与已登记对外地址不一致」时的真实触发（走查以注入脚本模拟）、条件式自动填充在真实浏览器中的中止与列表行为。
- **备份 / 还原真库往返**：`passkeys` 往返以 fake 集合单测（`backup.test.js`）覆盖，未跑真实数据库备份脚本。
- **全量确定性检查的数值**（用例数明细、覆盖率、公告条数明细）：按 ask 口径未重跑，只引用「全部通过 / 0 条」的结论；覆盖率项目未声明门槛，未测。

### 9.8 复查总结

**判定：WARN（无阻断项）**

- 上一轮待确认 7 项（W-1~W-7）逐项核验闭合；注记 I-6、I-7 后半、I-8 已落实。
- ask 十项专项 ①~⑨ 全过，⑩ 除「API §4.4 第 10 步查询形态未回写 `$elemMatch`」（W-1，表述级）外全过；AL-001~005 维持第 1 轮结论。
- CRITICAL 违规：0 项。
- WARN：1 项（本轮 W-1，表述级 / 文档回写，一行级；不涉接口契约、行为、数据边界与泄露面）。
- 注记：3 项（I-10 夹具文案细节、I-11 R27 §2.4 标题残留、I-12 发版步骤更新）；走查三疑点维持 I-1~I-3（达标 / 规格未要求 / 伴随结果）。
- 处置建议：W-1 在 `api-S-01-auth.md:1128`（及 `:1168`）补 `$elemMatch` 形态与更新记录同口径注记后即可闭合；其余无需回退代码；发版步骤按 §9.5。

---

## 10. 复查（第 3 轮完整复查，换人复查，2026-12-26）

| 属性 | 值 |
|------|-----|
| 复查依据 | 本轮指令：上一轮复查的表述级 W-1 与注记 I-10 / I-11 / I-12 修订后完整复查，新结果追加同一份报告并只追加 `workspace/INDEX.md` 本轮的行；只查不改代码；确定性检查（单测、代码规范、构建、依赖公告 0 条、全量 e2e、走查）由脚本轮执行全过、本轮未重跑全量 |
| 复查工作树 | 第 2 轮报告落盘（04:58:27）后变动的 **4 个文件**（`find … -newer workspace/05-reports/gate2-incremental-r27-passkey.md -type f` 实测）：`e2e/mocks.js`（05:00:06）、`workspace/02-detailed/api/S-01-auth/api-S-01-auth.md`（05:00:22）、`workspace/02-detailed/prd/R27-通行密钥登录设计说明.md`（05:00:24）、`workspace/INDEX.md`（04:58:50，第 2 轮门控行）；其余代码与设计文档未再变动（第 2 轮已全量复核，本轮按当前工作树重读重核全部关键点并定向实跑） |
| 规则编组 | 同第 1 / 2 轮：引擎规则（`payload/rules/engine-rules.md`：ER-01~05、GR-01~06、DR-01~04）⊕ 技术栈规则（`react-vite-web` R1~R6，`.claude/rules/frontend-rules.md`）⊕ 业务规则（`profiles/debate-timer/profile.yaml` 三规约池 + 本轮 ask 十项专项 + R27 设计说明审定的安全口径与隐私修订稿） |
| 确定性检查 | 按 ask 口径未重跑全量；本轮实跑定向单测 6 文件 **143 pass / 0 fail**（`bun test lib/passkeyRp.test.js lib/passkeyStore.test.js lib/passkeyChallenges.test.js lib/webauthn.test.js` 64 / 0；`bun test routes/passkeyRoutes.test.js lib/authGates.test.js` 79 / 0）与 `node --check` 7 个文件（见 §10.6） |
| 判定 | **PASS（无阻断项）**——上一轮 W-1 与注记 I-10 / I-11 / I-12 全部核验闭合；第 1 轮 W-1~W-7 与第 2 轮其余项维持闭合；ask 十项专项 ①~⑩ 全过；CRITICAL 违规 0 项；待修复 0 项；新增可选注记 2 项（I-13 / I-14，文档细化 / 摘要同步，均不阻断）+ 走查三疑点维持 I-1~I-3 |

> 约束复核：本轮只追加本报告节与 `workspace/INDEX.md` 的 gate2 行 / 阶段表 Gate 2 门控行 / 更新记录行；未提交、未推送；未改动 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`、`.zcode-site/`（只读日志与截图）、`site/`、`public/CNAME`；未运行 engine-cli doccenter；未访问线上站点；未重跑全量确定性检查。

### 10.1 上一轮待确认与注记逐项核验

| 上轮编号 | 修复 / 回写内容 | 本轮实读证据 | 结论 |
|---------|----------------|-------------|------|
| W-1 | `api-S-01-auth.md` §4.4 PASSKEY-LOGIN 第 10 步与 PASSKEY-VERIFY 第 8 步条件更新改 `$elemMatch` 同元素形态，§5.2 同步，§6 v1.5 更新记录同一行补注 | `workspace/02-detailed/api/S-01-auth/api-S-01-auth.md:1128`「实现以 `passkeys: { $elemMatch: { id, counter: <读到的值> } }` 把两个条件约束到同一数组元素，语义等价」+ `updateOne({ _id, passkeys: { $elemMatch: … } }, …)`（引 `server/lib/passkeyStore.js:128-134`、`passkeyStore.test.js:183-195`）；`:1168` 第 8 步同元素条件「同 PASSKEY-LOGIN 第 10 步」；`:1410` §5.2 集合操作行同步；`:1473` §6 v1.5 行注明「第 2 轮复查 W-1：§4.4 … 改为 `$elemMatch` 同元素形态（… §5.2 同步）；I-12 …」；全工作区（除 05-reports）`grep 'passkeys.counter'` **0 命中**（无残留双点号条件）；实现 `server/lib/passkeyStore.js:128-134` 条件 `{ _id: userId, passkeys: { $elemMatch: { id, counter: expectedCounter } } }`；单测 `server/lib/passkeyStore.test.js:183-198` 固定同元素约束，本轮实跑通过（§10.6） | 闭合 |
| I-10 | `e2e/mocks.js` `PASSKEY_RATE_429` 改用按 IP 限流器实际 body | `e2e/mocks.js:917-921` `json: { success: false, message: 'Too many requests, please retry later' }`，与 `server/lib/rateLimit.js:36` 及 `workspace/02-detailed/api/P-02-api-protection/api-P-02-api-protection.md:110` 逐字一致；`PASSKEY_VERIFY_429`（`e2e/mocks.js:948-952`）保持账号限流文案 `Too many verification attempts, please try again later`（与 `api-S-01-auth.md:256` 一致）；其余 11 个通行密钥夹具文案本轮脚本逐字命中 `api-S-01-auth.md` §3.4（`PASSKEY_RATE_429` 按 S-01 API `:255` 指向 P-02 统一格式） | 闭合 |
| I-11 | R27 说明 §2.4 标题与 §6.3 措辞顺文 | `workspace/02-detailed/prd/R27-通行密钥登录设计说明.md:397`「### 2.4 待负责人确认项（D285 / G-8 / G-9 已按默认落地；「换域名的后果」仍未决）」；`:721`「这一条列在 §2.4（仍未决）」；`:864` v1.0 更新记录并入本轮回写说明（版本号不变）；全文 `grep '列在 §2.4'` 仅 `:395` 与 `:721` 两处、均无「待确认」残留口径 | 闭合 |
| I-12 | 发版步骤说明：填 `PRIVACY_EFFECTIVE_DATE` 前不再需要改测试 | `server/lib/passkeyRp.test.js:250-266` 占位符 / 填实两分支本轮实跑通过（`the shipped constants decide: a release placeholder keeps the feature off, a filled date readies it`）；`api-S-01-auth.md:403` 写明「发版当天填 `PRIVACY_EFFECTIVE_DATE` 前不需要先改测试；其余发版步骤与部署文档见 Gate 2 复审报告 §9.5」 | 维持有效 |
| 第 1 轮 W-1~W-7 / I-1~I-9、第 2 轮其余项 | 上一轮已核验闭合 | 关联代码文件本轮 0 变动（`find -newer` 仅 4 个文档 / 夹具文件）；抽查 `totpStore.js:73-80`、`admin.js:524,534`、`auth.js:1054-1060`、`admin.js:363`、`resetTotpAccount.js:24-38`、`resetPasswordAccount.js:72-77`、`auditLog.js:193-260`、`privacyNotices.js` 修订稿 24 / 24 等均与第 2 轮一致；本轮定向重跑 6 个测试文件 143 / 0 | 维持闭合 |

### 10.2 ask 十项专项复核（当前工作树）

| # | 复查结果 | 本轮证据 |
|---|---------|---------|
| ① 契约 | PASS | 重读 `server/routes/passkey.js` 九个处理器（`:211` request-login、`:223` login、`:351` request-verify、`:368` verify、`:505` list、`:518` setup、`:564` confirm、`:646` rename、`:691` remove），挂载 `auth.js:1295-1307`；匿名四端点带 `rateLimit` 无 `requireAuth`，登录后五端点带 `requireAuth`（`passkey.js:505,518,564,646,691`）——与 `api-S-01-auth.md:766-774` #20~#28 及 `:1093-1257` 逐条一致；错误文案常量 `passkey.js:60-76` 与 API 错误表 `:242-257` 一致（`PASSKEY_UNAVAILABLE_MESSAGE` 在 `passkeyRp.js:38` 同文案）；既有接口只增字段：STATUS `passkeyReady`（`auth.js:254-261`，`mailReady` 仍 `:259`）、LOGIN 响应二 `passkeyCount`（`:475-487`）、TOTP-STATUS `passkeyReady/passkeyCount`（`:569-581`）与 API `:797-811` / `:840-868` / `:923-949` 一致；门控放行清单 `authGates.js:101-108`（四个匿名端点入 (b) 组）、`:117-122`（`setup/confirm` 入 AFTER_CONSENT）与 API `:345-358` 一致；限流：匿名四端点共用 `createPasskeyRateLimiter`（`rateLimits.js:145-153` 默认 900000 / 60）挂在处理器前（`passkey.js:211,223,351,368`），失败计数 `createPasskeyAttemptLimiter`（`rateLimits.js:160-169` 默认 900000 / 5）在 `auth.js:139` 与 `totpAttemptLimiter`（`:128`）各自独立；`/login` 超限 401 统一响应（`passkey.js:270-273`）、`/verify` 超限 429 + `Retry-After` 并作废票据（`:390-397`）；测试实跑 79 / 0 覆盖 503 先于 400、共享一桶 61 次 429 等 |
| ② WebAuthn 安全口径 | PASS | 挑战：32 字节 / 300 秒 / Map 只存 SHA-256 / `consume` 先 `delete` 再比对用途与账号（`passkeyChallenges.js:18-20,30-32,65-84,91-109`）；来源与适用域：`webauthn.js:166-171,210-225` 显式传 `origin` 与 `domain: rpId` 且 `userVerified: true`——无默认推断，`passkeyRp.js:80-113` 规范化校验来源；用户验证必需：出题 `userVerification:'required'`（`:133,148`）+ 验签 `userVerified:true`；可发现凭据：登记 `residentKey:'required'`（`:132`）、免密出题无 `allowCredentials`（`:143-155`）；计数器回退：适配层判定 `counter_regression`（`:242-244`）→ 路由归类 `reason:'counter_regression'` 写 `passkey_login_failed`（`passkey.js:289-305,424-441`）→ 条件更新 `$elemMatch{id,counter}`（`passkeyStore.js:128-134`）；未知凭据与失败同一响应：固定占位凭据（`webauthn.js:73-78`）走同一验签后统一 401 `{success:false,message:'Passkey verification failed'}`（`passkey.js:244-261`），不带 code / 剩余次数；验签成功前不建会话：`signIn` 仅 `passkey.js:348` 与 `:500` 两处（且在该文件无其它 `res.cookie` / 会话写）；服务器不收也不记私钥：契约仅收 `PublicKeyCredentialJSON`，适配层只返回 `{id,publicKey,algorithm,counter}` 与 `{counter,userHandle}`（`webauthn.js:177-189,229-245`），写入七字段固定（`passkey.js:609-617`）；凭据标识与公钥不进日志 / 审计：`passkey.js` 全部 `audit.record` 的 detail 仅 `reason/path/remaining/nameLength`（`:301,316,346,440,463,496,641,686,739`），`auditLog.js:193-260` 白名单 + `:393-405` 遇未知键抛错，`passkey.js:137` 仅 `console.error(route, error)`（适配层错误固定消息 `webauthn.js:52-59`），全通行密钥五文件 `console.` 仅此 1 处（另一处为注释）；列表投影恰四键（`passkeyStore.js:50-62`）。上述均有单测实跑（`webauthn.test.js` 真实库正反例：ES256/RS256 通过、EdDSA / 来源 / 适用域哈希 / 挑战 / UV / 类型 / 跨来源 / 计数器回退 / 占位凭据全拒；`passkeyRoutes.test.js` 统一 401 逐字节、计数器回退审计、并发未命中、写入七字段等） |
| ③ 适用域与来源 | PASS | `passkeyRp.js:152-208` 解析次序：合法覆盖键对优先（`:176-179`，成对规则 `:115-134`）→ 否则 `resolveSiteBranding(appSettings)` 的 `settings.publicBaseUrl`（`siteBranding.js:133,143,265-278`：后台记录优先、`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 兜底）派生 rpId = 主机名 / origin = 地址；合法性 `:50-72`（只收小写域名或 `localhost`，拒 IP / 端口 / 大写 / 单标签）与 `:80-113`（只收 `https://host[:port]` 或 `http://localhost[:port]`，拒用户名口令、路径、尾斜杠、非规范写法）；停用三条件 `no_site_address` / `invalid_site_address` / `privacy_placeholder`（`:136-142,196-198`），当前 `PRIVACY_EFFECTIVE_DATE='{{PRIVACY_EFFECTIVE_DATE}}'` → 停用符合发版前预期；停用表现：九接口 `requireReady` 503（`passkey.js:148-154` 及九个处理器首步）、STATUS `passkeyReady:false`（`auth.js:260`）、启动告警一次（`index.js:263-265` + `passkeyRp.js:227-237`）、入口不出现（`LoginPage.jsx:66-70,414-424`、`TotpStep.jsx:84-86`、`GatePage.jsx:194`）、已添加凭据保留；运行中保存 / 清除站点地址即失效缓存（`index.js:167`、`admin.js:948,995`）；`server/.env.example:102-119` 六个可选键、派生链、成对规则、本地开发值（`localhost` / `http://localhost:3000`）、换域名后果、停用表现、两个限流键默认值与设计 `api-S-01-auth.md:300-317` 一致；部署文档 `deploy/baota/README.md:176-182`、`deploy/selfhost/README.md:74` 已改 |
| ④ 门控兼容 | PASS | 标识 `privacy_consent` / `totp_enroll` 与 `pending` 数组形状、顺序不变（`authGates.js:26-29,41-63`）：`totp_enroll` 仅在「admin 且无口令验证器且无通行密钥且（`totpReady` 或 `await passkeyReady()`）」时出现；全部调用点 `await`（`auth.js:195-201`、`privacy.js:73`、`authGates.js:138`）；`createEnforceGates` 改 async + `try/catch → next(error)`（`:126-157`）；默认 `passkeyReady = () => false` 保持隔离测试形态（`authGates.js:31`、`privacy.js:22`、`auth.js:141`）；管理员重置两步验证前置条件放宽为 `totp.enabled !== true && passkeyCount(user) === 0` 才 400（`admin.js:524-530`），调 `resetTwoFactor`（`totpStore.js:73-80` 一次 `$unset: { totp:'', passkeys:'' }` + `sessions.deleteMany`），审计仍 `totp_reset {channel:'admin'}`（`admin.js:535-541`）；`reset-totp.js` 同口径（`resetTotpAccount.js:24-38`，`channel:'cli'`）；删除账号整文档删除（`admin.js:437`）；D330 三条密码重置路径同一次写入 `$unset passkeys`（`auth.js:1054-1060` 含重置令牌与邮箱候选同清；`resetPasswordAccount.js:72-77`；D-01 A3 `admin.js:359-365`），审计沿用既有事件；测试实跑 `authGates.test.js` 与 `passkeyRoutes.test.js` 79 / 0 通过 |
| ⑤ 审计 | PASS | `auditLog.js:193-260` `AUDIT_DETAIL_KEYS` 共 **40** 项，五事件 detail：`passkey_login_succeeded:['path']`、`passkey_login_failed:['reason']`、`passkey_added:['remaining']`、`passkey_removed:['remaining']`、`passkey_renamed:['nameLength']`，`login_succeeded:['method']`；校验器按事件收窄 `reason`（`:114-125`）、`method`（`:121-125`）、`path`（`:126`）、`remaining` 0–5（`:158-160`）、`nameLength`（`:185`）；失败类型 `:270`、本人视图四类 `:288-291`；`enum-pool.md` EP-AUDIT-01 表格 `:553-592` 共 **40** 行（通行密钥五事件 `:588-592`），EP-IDENT-13/14 `:148,157`、EP-AUDIT-04 `:602`、EP-PROTECT-05 增 `passkeyAnonymous` / `passkeyAttempt`、EP-PROTECT-06 `:509`；`common-enums.md` v1.8（`:5`、EP-AUDIT-01 40 `:42`、三组 `:51-53`、消费矩阵 `:61-69`、更新记录 `:85`）；`select-pool.md` SP-12 `:124-145` 覆盖全部 40 事件、`auth` 组 14 项 `:129`、五事件三语标签 `:137`；`auditView.js` 九组（auth / privacy / account / content / announce / recovery / mail / brand / audit）覆盖全部 40 事件；三语 `audit.event.*` 40 键齐全；P-04 PRD / API 两册均含五事件（`#33~#37`、v1.7、40 值） |
| ⑥ 隐私说明 | PASS | `server/lib/privacyNotices.js` diff 相对 HEAD 28 增 / 13 删：仅版本 `:15` `'2026.12.1'`、生效日期 `:19` `'{{PRIVACY_EFFECTIVE_DATE}}'`、三语各 8 处（改写两步验证括注、新增通行密钥信息、改写限流句、新增用途条、新增留存条、新增第三方条、改写查阅条、新增通行密钥权利条）+ 注释 `:286-287`；本轮脚本解析 R27 说明 §5.3 表「修订后」单元格 **24 / 24** `includes` 命中、0 缺失；新增行 `email|邮箱|courriel|合规|PIPL|GDPR|PIPEDA` **0 命中**；「通行密钥信息」条三语含七字段（公钥、标识、名称、添加时间、最近使用时间、算法、计数），留存条含「你的密码被重置」三语齐；测试与模拟数据同步：`privacyNotices.test.js:66-79` 合规结论守卫、`:94-97,199-215` 占位符分支；`e2e/mocks.js:161` `NOTICE_VERSION='2026.12.1'`、`:169` 占位符；`e2e/registration-email.e2e.js:5,74,101,124,142` 用 `NOTICE_VERSION`；`e2e/security.e2e.js:182,210,216,470,482,492,495` 用 `'2027.1.1'`；`src/i18n.security.test.js:81-82` 同步；`mailReady` 仍恒 false：`mailSettings.js:60` `MAIL_USER_VISIBLE=false`、`:217,251` `userVisible: configured && MAIL_USER_VISIBLE`、`mailer.js:151-153` `isMailReady` 取 `userVisible`；`passkeyRoutes.test.js:323-339` 断言 STATUS `passkeyReady:true` 时 `mailReady:false`；新增词条与文档无合规结论 / 定位表述（§10.6） |
| ⑦ 依赖 | PASS | `server/package.json:13` `"@passwordless-id/webauthn": "2.5.0"`（精确版本，与设计 §2.2 / D302 一致）；`server/bun.lock:8,23` 同版本、依赖表 `{}`（零运行时依赖）；`git diff --stat -- package.json bun.lock` 空输出（前端零新增依赖）；全仓唯一 import `server/lib/webauthn.js:34`（测试只 import 本地适配模块）；适配层可注入 `createWebAuthn({ rpId, origin, client = libraryServer })`（`:106`），路由工厂接收 `webAuthnFactory` 与 resolver / challenges / 两个 limiter（`passkey.js:114-126`、`auth.js:138-143`），路由测试全部替身；Bun 运行时实测：`server/lib/webauthn.test.js:1` `bun:test`、`:19-22` 说明真实库与真实签名夹具，本轮实跑该文件与另 3 个后端库单测共 **64 pass / 0 fail**（含 `verifyRegistration with the real library (Bun runtime)` `:201-307` 与 `verifyAuthentication with the real library (Bun runtime)` `:309-492` 全部通过）；`api-S-01-auth.md:593` 与 R27 说明 `:345` 写明 Bun 实测结论、Node 未另行实测；依赖安全公告扫描 0 条由脚本轮给定（本轮未重跑） |
| ⑧ 界面 | PASS | 走查日志本轮重聚合（`.zcode-site/r27-walk/shots-log-r2.json`）：tasks 276 / shots 276 / failures **0**；overflowEls、clipped、clippedLabels、contrastFailures、横向滚动均 **0**；`bannedHits` 36 条集中在 12 张 `gate-privacy-*`（zh 4 / en 2：接口、数据库、API、公钥 / database、API——均出自隐私说明正文既有条目与审定修订稿，沿 I-4）；`consoleErrors` 12 条集中在 `passkey-add-failed-*`（模拟 400 `PASSKEY_TAKEN` 的浏览器网络日志，沿 I-4）；`interact-log-r2.json`：results **262 / 262 ok**、fail 0，其中焦点 / 键盘相关 id **40 条全过**（Tab 可达与焦点环、等待态聚焦 Cancel、取消后焦点回按钮 / 输入框、口令输入自动聚焦、添加对话框名称自动聚焦、删除确认聚焦 Confirm、列表 Tab 顺序 rename1 → remove1 → rename2 → remove2 → Add 等）；`tabsRecheck` 375 en 59px、中文 / 其余 48px（I-3）；`contrastRecheck` 成功提示浅色 5.13 / 深色 4.61、warning 确认按钮浅色 5.07 / 深色 9.16、删除按钮 5.49 / 6.48（均 ≥ 4.5:1；I-1）；本轮实读 **6 张截图**：`login-shown-1280-zh-light`（「或」分隔 + 描边「使用通行密钥登录」+ 指纹 / 面容 / PIN 说明句）、`login-shown-375-en-dark`（窄屏英文深色同构、无溢出）、`passkey-add-success-1280-zh-light`（卡顺序 两步验证 → 通行密钥 → 我的登录记录 → 邮箱；成功提示「通行密钥已添加」+ 新行「通行密钥 1 / 添加于 2026年12月26日 · 还没用过 / 改名 / 删除」+ 域名说明句；邮箱卡为共享 mock `mailReady:true` 痕迹，沿 I-5）、`passkey-list-1280-zh-dark`（两行名称 / 时间 caption / 改名 / 删除、深色主题）、`totp-passkey-375-zh-light`（动态口令输入 +「验证并登录」+「使用通行密钥」+「无法使用验证器？改用恢复码」+「返回登录」）、`gate-binding-passkey-375-en-light`（「Add passkey」「Use an authenticator app」两等宽描边按钮上下叠 + 名称输入 + Cancel / Continue + Sign out）；呈现与 R27 说明 §1.3 线框一致；三语词典各 **873** 键、两两差集 0、空值 0，相对 HEAD 每语新增 74 键、改写 1 键（`admin.confirmResetTotp`）；改动文件的 `t('…')` 字面量 250 个全部可解析（missing 0）；新词条实现细节词扫描仅 `account.passkey.unavailable` 含「HTTPS」（设计 §1.3 ④ 原定说明句，必要事实；fr-CA `lastMethod` 命中为「conserver」含 `server` 的误报）；合规结论 / 定位词 0 命中；命名三语一致（通行密钥 / passkey / clé d’accès 等）；新三组件无 `styled(` / 裸 `style=`，`sx=` 12 / 11 / 26 处 |
| ⑨ 端到端测试 | PASS | `grep -c "test(" e2e/passkey.e2e.js` = **54**（含 `:1254` D330 第 21 例「password reset (D330): the new password signs in and every passkey is gone; the authenticator stays bound」）；`git diff --numstat -- e2e`：`account-admin.e2e.js +88/−1`、`admin-home +8/−0`、`admin-site-branding +5/−0`、`mocks.js +449/−6`、`registration-email +5/−4`、`security +7/−7`；删除的 18 行逐行核对均为旧确认文案 / 旧版本号 / 缺省夹具替换（无断言删弱：`account-admin` 唯一删除行为重置确认旧句改新句，`mocks` 六处为夹具扩字段）；迁移清单落实（`mocks.js:161` 新版本、`registration-email` 用 `NOTICE_VERSION`、`security` 七处改 `'2027.1.1'`、`account-admin` 新增四态 Chip / 仅通行密钥可重置 / 重置新确认文案 / 审计详情词条、`admin-home` 新增第三种状态 `Passkeys only (2); authenticator off`、`admin-site-branding` 新增换域名说明句）；新用例覆盖入口显隐（`:185-275`）、免密登录成功 / 等待取消 / 浏览器取消 / 401 / 400 / 403 / 429 / 503 / SecurityError / 500（`:277-431`）、两步验证入口与取消 / 401 / 429 / TICKET_INVALID / 503（`:435-532`）、强制绑定两条路 / 仅一条 / 两条都不可用 / 重新确认（`:538-736`）、已有账号登录后重新确认新版说明（`:739-832`）、通行密钥卡未启用 / 不支持 / 空态 / 添加 / 等待取消 / 各失败态 / 需要密码 / 上限 / 改名 / 删除 / 管理员保底 / 登录记录（`:835-1251`）、D330（`:1254-1337`）；`node --check e2e/passkey.e2e.js` 通过 |
| ⑩ 文档同步 | **PASS（留可选注记 I-13 / I-14）** | INDEX 文档清单带版本表头行 **58 / 58** 与文件头逐行一致、0 失配；11 行无版本表头（5 知识库索引 + 6 changelog）另查 6 份 changelog 首部版本一致；计数：`prd/` 23 文件、`e2e/` 20 份 `*.e2e.js` + `mocks.js`、`AUDIT_EVENT_TYPES` 40、EP-AUDIT-01 40、SP-12 40（auth 14）、`auditView` 九组 40 值、三语词典 873×3；API §6 v1.5 行数 15（`:1473-1487`）与 changelog 15 行、M5 `:1530`「共 15 行」一致；决策编号扫描 `workspace/`（排除 reports）D269~D330 **62 / 62** 全部出现、无断号，D331 及以上定义 0（`D331` 仅见于 05-reports）；实现偏离回写：API §4.4 `$elemMatch` / §5.2 / §6（W-1）、`e2e/mocks.js`（I-10）、R27 §2.4 / §6.3（I-11）、S-01 PRD / R27 / AA / BA / D-01 / P-04 等既有回写仍有效；API §3.6 `:397,403` 与 R27 `:345` 的 Bun / Node 口径、`clearPasskeys` 移除等维持；**部署文档改动单列见 §10.5**；可选注记：I-13（`resolvePasskeyRp` 服务表返回值未列 `siteName` + 两处行号锚点小漂移）、I-14（S-01 `changelog.md` v1.5 首行未同步 W-1 注记）；README 功能清单、INDEX 文档清单状态列与阶段表 B / F / D 行状态按第 1 / 2 轮 ask 约定由主会话发版前回填（不重复计为缺口） |

### 10.3 本轮发现（新编号，接续第 2 轮）

无待修复 / 待确认项（W 级 0 项）。以下为可选注记：

- **I-13（可选，文档细化，不阻断）**：`resolvePasskeyRp(appSettings)` 实现返回 `{ ready, rpId, origin, source, reason, siteName }`（`server/lib/passkeyRp.js:200-207`，`siteName` 供 PASSKEY-SETUP 的 `rp.name` 使用，`passkey.js:557`、`passkeyRp.test.js:122-169,218` 断言），而 `api-S-01-auth.md:569` §4.1 服务表写 `→ { ready, rpId, origin, source, reason }` 未列 `siteName`；行为与 `api-S-01-auth.md:1201`（`rp` 名称取生效站点名称，无站点名回落内置品牌，`passkey.js:557`、`passkeyRoutes.test.js:1453`）一致，属内部服务返回键的文档细化。同处两处小锚点漂移：`api-S-01-auth.md:573` 写 `server/lib/totpStore.js:68-72`，实际 `resetTwoFactor` 在 `server/lib/totpStore.js:73-80`；`:1128` 写 `passkeyStore.test.js:183-195`，该测试实际结束于 `:198`。均为一行级可选补注，不涉外部契约、行为与安全口径。
- **I-14（可选，摘要同步，不阻断）**：`workspace/02-detailed/api/S-01-auth/changelog.md:14`（v1.5 首行，W-7 / W-8 / W-9 修订行）未同步第 2 轮 W-1 的 `$elemMatch` 同元素注记；`api-S-01-auth.md:1473` §6 v1.5 行已含该注记并同步 §5.2。两册版本号与「十五行」计数不变；属变更摘要与主档更新记录的同步细化，可选在交付收尾时向 `changelog.md` 该行补一句（与第 1 轮 W-6 轮在 changelog D330 行补注同一性质）。
- **走查员三疑点复核（维持第 1 / 2 轮 I-1~I-3，均未计为问题）**：① 深色成功提示（通行密钥已添加 / 名称已更新 / 通行密钥已删除）实测对比度 **4.61:1**（白字 on 合成 `rgb(71,130,74)`）、浅色 **5.13:1**（本轮从 `interact-log-r2.json` `contrastRecheck` 重读，12 条 toast 全一致），高于 AA 4.5:1 门槛 0.11 / 0.63，余量小但达标；② 两步验证页在「动态口令」与「恢复码」切换时焦点停留在切换按钮、新输入框不自动聚焦（`interact-log-r2.json` 条目 `totp recovery view: … focus stays on toggle (not body)` ok），`login.md` FX-074 只要求初次进入自动聚焦、FX-076 未要求切换自动聚焦，规格未要求；③ 375 英文设置页 Tab 换行后行高 59px（`tabsRecheck`：375 en 59、中文与 ≥768 宽 48），无裁切、无横向滚动，为本轮已登记走查修复（R27 说明 §9.1 / S-01-account FX-15a）的伴随结果。

### 10.4 CRITICAL / 汇总

- CRITICAL 违规：**0 项**。
- 待修复：**0 项**。
- 待确认（W 级）：**0 项**。
- 可选注记：2 项（I-13、I-14）；走查三疑点维持 I-1~I-3（达标 / 规格未要求 / 伴随结果）。
- 上一轮 W-1 与注记 I-10 / I-11 / I-12 全部核验闭合；第 1 轮 W-1~W-7 与第 2 轮其余项维持闭合；ask 十项专项 ①~⑩ 全过。

### 10.5 部署文档与发版步骤（单列给主会话）

- **已在工作区的部署 / 配置文档（本轮复核未变动、仍有效）**：
  - `server/.env.example:102-119`：「通行密钥（R27；六个键全部可选）」——来源次序（后台站点设置 → `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）、适用域 / 来源规则、覆盖键成对规则、本地开发值（`PASSKEY_RP_ID=localhost` / `PASSKEY_ORIGIN=http://localhost:3000`）、换域名后果、停用条件与表现（启动告警、接口 503、入口不显示、密码与两步验证不受影响）、两个限流键默认值（`AUTH_PASSKEY_RATE_WINDOW_MS=900000` / `AUTH_PASSKEY_RATE_MAX=60`、`PASSKEY_ATTEMPT_RATE_WINDOW_MS=900000` / `PASSKEY_ATTEMPT_RATE_MAX=5`）。
  - `deploy/baota/README.md:176-182`：「通行密钥（可选，六个键全部可不配）」——启用条件、不设覆盖键的说明、本机两键、成对规则、**换域名失效后果**（旧域名凭据失效需重新添加、旧凭据保留可删、不自动清除、管理员立刻重绑用后台重置或 `reset-totp.js`）、停用表现、两个限流键。
  - `deploy/selfhost/README.md:74`：同口径精简一条（派生链、https / localhost、覆盖键、换域名后果、占位符或地址不可用停用表现、密码与两步验证照常）。
- **发版提醒（按设计 §5.1 / §10 与本届门控发现）**：
  1. 发版当天把 `server/lib/privacyNotices.js:19` 的 `{{PRIVACY_EFFECTIVE_DATE}}` 填成实际 ISO 日期；`PRIVACY_NOTICE_VERSION`（现 `'2026.12.1'`）按实际发版月确认。填实前通行密钥保持停用（启动告警一条 `privacy_placeholder`、九接口 503、入口不出现、设置页说明句），填实且站点对外地址可用后自动开放（无需重启以外的操作）。
  2. **填日期前不再需要改测试**：`server/lib/passkeyRp.test.js:250-266` 已按占位符 / 填实两分支（本轮实跑通过），第 1 轮 W-2 的「先改测试」步骤作废。
  3. 上线后确认后台「站点设置」的站点对外地址（或 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN`）为 `https` 域名；未登记或非法时保持停用（启动日志一条告警）。
  4. 已有用户下次登录先确认新版隐私说明（沿既有门控，零新增）；`mailReady` 仍 false，用户侧邮箱界面保持隐藏。
  5. 管理员：未配口令验证器且无通行密钥的管理员会再次进入强制绑定页；已有通行密钥的管理员不再欠 `totp_enroll`；换域名后旧凭据保留在账号下可删，需立刻重绑时用后台重置两步验证或 `reset-totp.js`。
  6. 备份 / 还原：`passkeys` 随 `users` 文档原样出入（`server/scripts/backup.test.js:267-305` 新增用例）；挑战只在内存不进备份。
  7. 回滚按 R27 说明 §11；回退代码后已确认新版的账号会再次欠 `privacy_consent`。
  8. README 功能清单、INDEX 文档清单状态列与阶段表 B / F / D 行状态/doc-center 子模块清单由主会话发版前统一收尾（按前两轮 ask 约定）。

### 10.6 本轮实跑的命令与输出（定向证据）

| 检查 | 命令 / 方法 | 输出 |
|------|------------|------|
| 修复后变动面 | `find server src e2e deploy workspace .github README.md package.json -newer workspace/05-reports/gate2-incremental-r27-passkey.md -type f` | 4 个文件：`e2e/mocks.js`（05:00:06）、`workspace/02-detailed/api/S-01-auth/api-S-01-auth.md`（05:00:22）、`workspace/02-detailed/prd/R27-通行密钥登录设计说明.md`（05:00:24）、`workspace/INDEX.md`（04:58:50） |
| 改动面 vs ask 清单 | node 读取 `git -c core.quotepath=false status --porcelain=v1` 与 ask 列表比对 | `git changed total: 106`；ask 后端 40 + 前端去重 33 个文件全部已改 / 新增（`ask files NOT changed: []`）；代码 / 部署 / e2e 清单外改动恰 2 个：`src/context/FeedbackContext.jsx`、`src/settings/SettingsPage.jsx`（已由 R27 说明 §9.1 / S-01-account FX-15a 登记，第 2 轮 W-5 闭合）；`.claude/` 4 文件为既有他会话改动 |
| 定向单测（后端通行密钥库） | `cd server && bun test lib/passkeyRp.test.js lib/passkeyStore.test.js lib/passkeyChallenges.test.js lib/webauthn.test.js`（bun 1.3.14） | **64 pass / 0 fail**，414 expect，4 files（含真实 `@passwordless-id/webauthn` 2.5.0 的登记 / 认证正反例、`$elemMatch` 同元素用例、占位符 / 填实分支） |
| 定向单测（路由 + 门控） | `cd server && bun test routes/passkeyRoutes.test.js lib/authGates.test.js`（bun 1.3.14） | **79 pass / 0 fail**，785 expect，2 files（九接口 503、统一 401、计数器回退、门控放行、D330 等） |
| 语法检查 | `node --check e2e/mocks.js`；`node --check e2e/passkey.e2e.js`；`node --check server/lib/passkeyStore.js`；`node --check server/lib/passkeyRp.js`；`node --check server/lib/webauthn.js`；`node --check server/lib/passkeyChallenges.js`；`node --check server/routes/passkey.js` | 7 个文件全部通过（`mocks syntax ok` / `passkey e2e syntax ok` / `server passkey files syntax ok`） |
| W-1 核验 | `grep -n 'elemMatch' workspace/02-detailed/api/S-01-auth/api-S-01-auth.md`；`grep -rn 'passkeys\.counter' workspace --include='*.md' \| grep -v 05-reports`；读 `server/lib/passkeyStore.js:128-134`、`passkeyStore.test.js:183-198` | `:1128` / `:1168` / `:1410` / `:1473` 四处；残留双点号 0 命中；实现 `$elemMatch` 同元素 + 单测通过 |
| 隐私说明修订稿逐字比对 | node 解析 R27 说明 §5.3 表「修订后」单元格 → `server/lib/privacyNotices.js` `includes` | revised cells total **24 / hits 24 / misses 0**；`PRIVACY_NOTICE_VERSION = '2026.12.1'`、`PRIVACY_EFFECTIVE_DATE = '{{PRIVACY_EFFECTIVE_DATE}}'` |
| 隐私说明 diff 范围 | `git diff -U0 -- server/lib/privacyNotices.js`（node 聚合） | added lines **28**；`email|邮箱|courriel|合规|PIPL|GDPR|PIPEDA` 0 命中 |
| 隐私 / mailReady | 读 `server/lib/mailSettings.js:60,217,251`、`server/lib/mailer.js:151-153`、`e2e/mocks.js:161`、`e2e/registration-email.e2e.js:74,101,124,142`、`e2e/security.e2e.js:182,210,216,470,482,492,495`、`src/i18n.security.test.js:81-82` | `MAIL_USER_VISIBLE = false`、`userVisible: configured && MAIL_USER_VISIBLE`；夹具与测试版本号已同步 |
| 词典与解析 | node 展平三份 `src/locales/*.json`；`t('…')` 字面量与 `passkeyView`/`auditView` 键对 `zh-Hans` | 键数 **873 / 873 / 873**，两两差集 0，空值 / 非字符串 0；每语新增 74 + 改写 1；`t()` 字面量 250 个 missing 0；62 个通行密钥键实现细节词仅 `account.passkey.unavailable` 的 HTTPS 说明 |
| 审计与枚举计数 | node 解析 `server/lib/auditLog.js` `AUDIT_DETAIL_KEYS`、`enum-pool.md` EP-AUDIT-01 表、`select-pool.md` SP-12 段、`auditView.js` 组、三语 `audit.event`、P-04 两册 | `AUDIT_DETAIL_KEYS` 40；五通行密钥事件 detail 键 `path/reason/remaining/nameLength`；EP-AUDIT-01 表 `:553-592` 40 行；SP-12 覆盖全部 40 事件；`auditView` 9 组覆盖 40 事件；三语 `audit.event` 40 键齐全；P-04 PRD / API 五事件齐全 |
| 禁用语扫描 | node 扫 `git diff -U0` 新增行 + 未跟踪代码文件 + 改动的 workspace 文档（排除 05-reports） | `遵循 UOMDC` / `按 UOMDC` 0；`已合规` / `确保合规` / `符合 PIPL/GDPR/PIPEDA` / `compliant` 0；「合规」12 处均为引用 R20 文档标题「安全与合规设计说明」或约束描述；`UOMDC` 仅预置赛制名「UOMDC 标准赛制」与历史索引元描述 |
| 文档版本与计数 | node 解析 INDEX 文档清单版本格 → 文件头 `| 版本 |` 比对；changelog 首版比对；计数 | 58 条带表头 **0 失配**；11 条无表头（5 知识库 + 6 changelog 首版一致）；`prd/` 23；`e2e/` 20 specs + `mocks.js`；API §6 v1.5 行 15 与 changelog v1.5 行 15、M5 `:1530` 一致 |
| 决策编号 | node 扫 `workspace/` 全部 md（排除 05-reports） | D269~D330 缺号 0（62 / 62）；>D330 定义 0（`D331` 仅见 05-reports） |
| 依赖 | 读 `server/package.json`、`server/bun.lock`、根 `package.json`；`git diff --stat -- package.json bun.lock`；grep `@passwordless-id/webauthn` | 2.5.0 精确版本、锁文件依赖 `{}`；根差异空；唯一 import `server/lib/webauthn.js:34`；`webauthn.test.js:1,19-22,201,309` |
| 审计 detail / 日志 | `grep -n 'detail:' server/routes/passkey.js`；`grep -n 'console\.' server/routes/passkey.js server/lib/passkeyRp.js server/lib/passkeyChallenges.js server/lib/passkeyStore.js server/lib/webauthn.js`；`grep -n 'res.cookie\|signIn(' server/routes/passkey.js` | detail 9 处仅 `reason` / `path` / `remaining` / `nameLength`；`console.` 仅 `passkey.js:137`（注释一处）；`signIn` 仅 `:348` / `:500` |
| 走查截图日志聚合 | node 读 `.zcode-site/r27-walk/shots-log-r2.json` | tasks 276 / shots 276 / failures 0；overflow / clipped / clippedLabels / contrast / hscroll 均 0；bannedHits 36（12 张 gate-privacy）；consoleErrors 12（passkey-add-failed） |
| 走查交互日志聚合 | node 读 `.zcode-site/r27-walk/interact-log-r2.json` | results 262 / ok 262 / fail 0；焦点 / 键盘相关 id 40 条全 ok；`tabsRecheck` 375 en 59、其余 48；`contrastRecheck` toast 4.61（深）/ 5.13（浅）、warning confirm 5.07 / 9.16、remove 5.49 / 6.48；`wording` 仅 privacy-notice 命中正文词；`cardOrder` 四卡顺序正确 |
| 截图实读 | Read 工具打开 6 张：`login-shown-1280-zh-light`、`login-shown-375-en-dark`、`passkey-add-success-1280-zh-light`、`passkey-list-1280-zh-dark`、`totp-passkey-375-zh-light`、`gate-binding-passkey-375-en-light` | 与 R27 说明 §1.3 五张线框及 §1.4 原则一致；三宽 / 双语 / 浅深覆盖；无裁切 / 溢出 / 文案问题 |
| 新前端文件卫生 | `grep -n 'styled(\|style='` + `grep -c 'sx='` + `grep -n 'fetch(\|localStorage\|http://\|https://\|XMLHttpRequest'` 三新组件与 `webauthn.js` / `passkeyView.js` | 无 `styled(` / 裸 `style=`；`sx=` 12 / 11 / 26；无直接网络 / 存储 / 绝对地址（调用全走 `authService` / `accountService` 相对路径） |
| e2e 改动 | `grep -c "test(" e2e/passkey.e2e.js`；`git diff --numstat -- e2e`；逐文件读删除行；读新增 admin 用例 | 54 个 test；`+88/−1`、`+8/−0`、`+5/−0`、`+449/−6`、`+5/−4`、`+7/−7`；删除 18 行均为文案 / 版本 / 夹具替换，无断言删弱 |
| 约束零改动 | `git status --porcelain -- profiles/debate-timer/doc-center.json site public/CNAME .zcode-site .zcode`；`git diff --stat -- profiles/debate-timer/doc-center.json site public/CNAME` | 仅 `.zcode/plans/plan-sess_…md` 未跟踪（他会话文件，未触碰）；`doc-center.json` / `site/` / `public/CNAME` 无差异；未运行 doccenter；未访问线上；未提交未推送 |

**未重跑**（按 ask 口径由脚本轮给定）：全量单测、代码规范、构建、依赖公告扫描、全量 e2e、界面走查。

### 10.7 没验证的内容

- **真实设备与多浏览器上的系统验证弹窗**：指纹 / 面容 / 设备 PIN 的系统弹窗、通行密钥的云同步（同一账号在另一设备上的可发现凭据）、安全密钥、安装为 PWA 后窗口里的自动填充列表——走查截图与页面注入脚本（D329）不能替代；真实验证器的添加 / 登录 / 取消 / 超时未实测。
- **GitHub Pages 跨域部署下的真实登录链路**：页面在 `https://debatetimer.tonyxyz.com/app/`、接口在另一域名的组合下，`request-login` → 浏览器 `get` → `login` → 会话 Cookie（接口域）的真实往返、`ALLOWED_ORIGINS` 校验与跨域 Set-Cookie 未实测；`PASSKEY_RP_ID` / `PASSKEY_ORIGIN` 的线上实际取值与后台站点对外地址当前登记情况未核实（未访问线上站点）；规范层面「页面主机名是适用域本身或其下级域」的实际行为未实测。
- **屏幕阅读器**：`role="status"` 等待态的播报、焦点移动后的读屏朗读、分隔线「或」的读法、表单标签关联——仅检查 DOM 属性与交互日志，未用读屏器验证。
- **线上部署后的行为**：启动告警在真实服务器日志的出现 / 消失、`GET /api/auth/status` 的 `passkeyReady` 取值、登录页入口在真实浏览器的出现、真实 MongoDB 上的索引创建与查询性能、R27 说明 §8.3 的 15 条真实库核对清单（出题 / 验签 / 计数 / 重置脚本 / 备份还原 / 耗时口径例外 / 密码重置清空）均未做。
- **Node 运行时（线上形态）下的真实库调用**：单测在 Bun 下跑（本轮定向重跑含真实库），Node 下未另行实测；路由单测用替身。
- **提示文本与真实浏览器行为的边角**：`SecurityError` 在「页面地址与已登记对外地址不一致」时的真实触发（走查以注入脚本模拟）、条件式自动填充在真实浏览器中的中止与列表行为。
- **备份 / 还原真库往返**：`passkeys` 往返以 fake 集合单测（`backup.test.js:267-305`）覆盖，未跑真实数据库备份脚本。
- **全量确定性检查的数值**（用例数明细、覆盖率、公告条数明细）：按 ask 口径未重跑，只引用「全部通过 / 0 条」的结论；覆盖率项目未声明门槛，未测。

### 10.8 复查总结

**判定：PASS（无阻断项）**

- 上一轮 W-1（API §4.4 第 10 步 / PASSKEY-VERIFY 第 8 步条件更新 `$elemMatch` 同元素形态回写，含 §5.2 与 §6 更新记录）与注记 I-10（mocks `PASSKEY_RATE_429` 对齐 P-02 统一 body）、I-11（R27 §2.4 标题与 §6.3 措辞）、I-12（发版步骤）全部核验闭合；第 1 轮 W-1~W-7、第 2 轮其余项维持闭合。
- ask 十项专项 ①~⑩ 全过；AL-001~005 维持第 1 / 2 轮结论（九个 `/api/auth/passkey/*` 接口与三个既有接口新增字段、错误码、门控放行、限流、审计五事件、隐私修订稿 24 / 24、依赖 2.5.0、界面三宽 / 双语 / 浅深、e2e 54 用例、文档计数与决策编号均本轮实读 / 定向实跑复核）。
- CRITICAL 违规：**0 项**；待修复 / 待确认：**0 项**。
- 可选注记：2 项（I-13 文档细化：服务表 `resolvePasskeyRp` 返回值未列 `siteName` 与两处行号锚点小漂移；I-14 S-01 `changelog.md` v1.5 首行未同步 W-1 注记——API §6 行已含）；走查三疑点维持 I-1~I-3（深色成功提示 4.61:1 达标余量小 / 动态口令与恢复码切换不自动聚焦规格未要求 / 375 英文 Tab 59px 伴随结果）。
- 处置建议：无需回退代码、无需再修订即可交付；I-13 / I-14 属可选文档细化，由主会话交付收尾时顺手处理或不处理均可；发版步骤按 §10.5（填 `PRIVACY_EFFECTIVE_DATE` 前不再需改测试）。
