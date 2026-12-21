# Gate 2 验证报告 — 代码→交付门控（增量轮 R25：管理后台重设计与网页后台配置发信服务（SMTP））

| 属性 | 值 |
|------|-----|
| 检查轮次 | R25 代码阶段 Gate 2（validation，第 1 轮完整复查） |
| 检查时间 | 2026-12-21 |
| 检查人 | 交付检查员（validation 技能，Gate 2 一节） |
| 规则分层 | 引擎机制（validation 技能 Gate 2 清单 + `engine-rules.md` ER-04 / GR-01~GR-06）⊕ 激活栈 react-vite-web（`.claude/rules/frontend-rules.md` R1~R6）⊕ 业务 debate-timer（`profiles/debate-timer/profile.yaml`） |
| 扫描范围 | ask 列名的后端 14 项（含新增 `server/lib/mailSettings.js` / `mailSettings.test.js` / `adminMailSettingsRoutes.test.js`）、前端 31 项（去重）+ 工作区另见 6 个未列于 ask 的前端改动（见 W-7）、设计文档 22 项（去重，实现前重读）；走查截图 `.zcode-site/r25-walk/shots`（抽看 30 张）与 `.zcode-site/r25-walk/review-r25-verify-log.json` / `review-r25-followup-log.json` |
| 确定性检查 | 按 ask 约定**未重跑全量**：单测、代码规范、构建、端到端、依赖安全公告扫描（0 条）、前端零新增依赖由脚本先行执行并全部通过。本轮亲自执行了定向 12 文件测试（246 通过 / 0 失败）与只读核对脚本、grep、逐文件实读（命令与输出见正文）；未重跑全量套件、lint、build、e2e |

## 判定：**WARN（无阻断项）**

- 十组专项检查的 CRITICAL 项全部通过：契约、密钥与隐私、判定语义、审计、模板机制、后台界面结构、端到端迁移、依赖、隐私边界均有可核对证据。
- 待确认 **8 项（W-1~W-8）**：界面与文案 3 项（走查疑点 1、2 与测试邮件原生校验）、焦点环裁切 1 项、env 跨规则边缘 1 项、文档同步 3 项（部署文档/README、未登记的附带前端改动、INDEX 计数与状态）。均非阻断项，无数据泄露面变化。
- 注记 **3 项（I-1~I-3）**。
- 走查所称「3 处问题」对应核对结果：疑点 1（弯撇号）成立（W-1）、疑点 2（Display link Link on/off）成立（W-2）、测试邮件无效地址走浏览器原生校验成立（W-3，followup 探针证实）；另核对出卡片焦点环裁切（W-4）。

---

## 1. 契约（检查 1）——PASS（1 项边缘偏离列 W-5）

逐字段对读 `workspace/02-detailed/api/P-06-mail/api-P-06-mail.md` v1.2（§4.1.7~§4.1.9、§4.4.6~§4.4.12）、`D-01-admin/api-D-01-admin.md` v1.4（A10）、`S-01-auth/api-S-01-auth.md` v1.4（STATUS）与实现。

| 接口 / 行为 | 结论 | 证据 |
|------|------|------|
| `GET /api/admin/mail-settings/current`（MAIL-SET-CURRENT） | PASS | 返回 `configured`、`source`、`userVisible`、`missing`、`hasPassword`、`settings`（host/port/security/user/fromName/fromAddress/linkBase）、`updatedAt`、`updatedBy`，逐字段与 P-06 API §4.4.9 一致——`server/routes/admin.js:755-761`、`server/lib/mailSettings.js:292-312`；无 `pass`/`passEnc`/`authTag`/`iv`/封套字段 |
| `POST /api/admin/mail-settings/save`（MAIL-SET-SAVE） | PASS（W-5 边缘） | 封闭八键与固定校验次序（键集→host→port→security→user→password→fromName→fromAddress→linkBase→交叉规则→主密钥）在 `server/lib/mailSettings.js:338-471`；路由器 `server/routes/admin.js:769-842`；整份 `replaceOne` + 缓存失效 + 条件写审计 + 返回新读取视图（`:803-829`）；`MailSettingsInputError` 400 带可选 `field`（`:831-837`）；错误 message 逐句与 P-06 API §3.4 一致（`:341-456`）；未知键 / 各字段非法 / 交叉规则 / 无主密钥均有测试（`adminMailSettingsRoutes.test.js:398-565`，定向测试通过） |
| `POST /api/admin/mail-settings/clear`（MAIL-SET-CLEAR） | PASS | 只 `deleteOne({_id:'mail_smtp'})`、`invalidateMailSettingsCache()`、此前有后台记录才写 `mail_settings_cleared`、返回重新解析视图——`server/routes/admin.js:847-868`；幂等与不动模板有测试（`adminMailSettingsRoutes.test.js:635-732`） |
| `GET /api/admin/mail-templates/current`（MAIL-TPL-CURRENT） | PASS | 六份模板字段未变；`mailReady` 已移除，改 `mail` 状态对象四字段——`server/routes/admin.js:609-636`；测试断言无 `mailReady`（`adminMailRoutes.test.js` 更新，定向通过） |
| `POST /api/admin/mail/test`（MAIL-TEST） | PASS | 第 1 步改 `isMailConfigured(appSettings)`，地址校验→per-账号限流→同步 `sendTestMail`（传 `{templates: appSettings}`）→审计 success/failure→响应，message 与限流未变——`server/routes/admin.js:879-920`；测试 `adminMailSettingsRoutes.test.js:736-767` 验证首级判定与传参 |
| `GET /api/admin/overview/summary`（D-01 A10） | PASS | 增 `templateCount = configurations.countDocuments({})`、`publicTemplateCount = configurations.countDocuments({isPublic:true})`；`mailReady` 换 `mail: await getMailStatus(appSettings)`；仍只读、不写审计——`server/routes/admin.js:180-237`；`isPublic:true` 与广场过滤同义（`server/routes/gallery.js:53-56`）；测试 `adminOverviewRoutes.test.js:190-280`（定向通过） |
| `GET /api/auth/status`（STATUS） | PASS | `mailReady: await mailer.isMailReady(appSettings)`，响应结构不变、值恒 false——`server/routes/auth.js:210-224`；`isMailReady` = `getMailStatus().userVisible`（`server/lib/mailer.js:146-148`） |
| 鉴权 / 门控 / 限流 | PASS | 三端点位于 `router.use(requireAuth, requireAdmin)` 之后（`server/routes/admin.js:90`）；门控中间件挂在 `/api`（`server/index.js:157`），`GATE_EXEMPT` 无 `/admin` 条目（`server/lib/authGates.js:39-67`）；三端点无限流、MAIL-TEST 的 mailTest 限流不变（`admin.js:890`）；401/403/`GATE_REQUIRED` 有测试（`adminMailSettingsRoutes.test.js:769-824`、`adminMailRoutes.test.js:156-180`） |
| MAIL-TEST 投递取当前生效配置 | PASS | `sendResetMail` / `sendVerificationMail` / `sendTestMail` 内部 `resolveEffectiveMailSettings(templates)`；admin 来源取配置的记录值，env 来源沿用调用方 origin / `SMTP_FROM`——`server/lib/mailer.js:335-354,417-425`；发信测试（`mailer.test.js` 新增 admin 覆盖 env 用例）定向通过 |
| 错误码 / 响应包络 | PASS | `{success:false,message}` 无 `code`，字段级 400 顶层 `field`；401/403/429/503 既有 message 与限流头不变；验证见 `admin.js:831-837,879-920` 与路由测试 |

**W-5（边缘）**：env 兜底的主机保留原大小写、账号保留原首尾空白（`server/lib/mailSettings.js:174,179`）；保存校验把主机转小写、账号 trim 后（`:353,375`）再与 `previous.settings` 比（`:439`）。因此当 `SMTP_HOST` 含大写（如 `SMTP.Example.COM`）或 `SMTP_USER` 带首尾空白、且 env 配置带密码时，管理员把表单原样保存（密码留空）会被判成「服务器或账号变了」：本轮实测 `validateMailSettingsInput` 返回 `ERROR 400 password Password is required because the server or the account changed`；前端 `src/utils/mailSettings.js:196,218,229` 同样先规范化再比较，会先在本地显示 `errPasswordRequired`。这与「原样保存一次即把服务器默认配置搬进后台」（R25 §1.4 ⑨ / §6.1）在边缘输入下不一致。详见 W-5。

---

## 2. 密钥与隐私（检查 2）——PASS

| 项 | 结果 | 证据 |
|----|------|------|
| 加密算法与密钥派生 | PASS | `TOTP_SECRET_KEY` → `totpKey()` / `parseTotpKey`（32 字节 base64/base64url）→ `hkdfSync('sha256', master, 空盐, 'debate-timer:mail-smtp-password:v1', 32)` → AES-256-GCM；随机 `randomBytes(12)` IV、16 字节 authTag、AAD=`mail_smtp`、封套 `{iv,passEnc,authTag}` 均 base64url——`server/lib/mailSettings.js:56,86-118,136-142`；与 R25 §4.2/§4.3 逐项一致；只用 `node:crypto`（`:34`） |
| 库中无明文 / 随机 IV / 篡改不可解 | PASS | 路由测试断言库内无明文、`iv` 16 字符、`authTag` 22 字符、可解密回原文（`adminMailSettingsRoutes.test.js:208-275`）；单元测试覆盖随机 IV、篡改/错密钥/错 AAD 失败与无主密钥抛错（`server/lib/mailSettings.test.js:78-150`）；定向执行 246 通过 |
| 响应 / 审计 / 日志无密码、密文、封套、可逆线索 | PASS | `getMailSettingsView` 只挑选非保密字段（`mailSettings.js:292-312`）；保存审计 detail 只传 `{host,port,security,fromMasked,hasPassword}`（`admin.js:814-826`），审计白名单/校验器（`auditLog.js:107-114,193-200`）；响应与审计 trail 不含明文、`stored.pass.iv/passEnc/authTag`、账号、显示名、链接基址（`adminMailSettingsRoutes.test.js:238-271`）；新路由错误统一 `sendError(...,{redact:true})` → `describeDeliveryError`（`admin.js:49,759,840,866,918`）；改动后端文件 console 清单见下，无请求体/口令输出 |
| 服务端日志改动文件逐条过目 | PASS | `rg -n "console\."` 结果：`server/routes/admin.js:49`（仅 `sendError`，新路由均 `redact:true`）、`server/routes/auth.js` 20 处（既有路由错误/投递失败均经 `describeDeliveryError`；迁移/登录计数不含邮件配置）、`server/scripts/backup.js` 9 处（仅集合名/文档数/备份目录/错误信息，无文档内容）、`server/lib/auditLog.js`/`mailSettings.js`/`mailer.js` 无 console；`rg` 对 `req.body` 与 console 组合仅命中注释 `admin.js:839`；`adminMailSettingsRoutes.test.js:606-631` 捕获 console 并断言不含密码/`passEnc` |
| 密码留空保持原值 / 主机或账号变更拒绝 | PASS | admin 来源复制现有封套不解密（`mailSettings.js:442-444`、`admin.js:778-780`），env 来源把 `SMTP_PASS` 加密入库（`mailSettings.js:446-449`）；主机/账号变更而密码留空返回 400 `Password is required because the server or the account changed`（`:439-440`）；测试 `adminMailSettingsRoutes.test.js:277-396`（定向通过）。注意 W-5 的规范化边缘 |
| 主密钥缺失 / 更换行为 | PASS | 缺主密钥：带新密码或沿用 env 密码整份 400 `Passwords cannot be saved on this server yet`，无密码配置可保存（`mailSettings.js:453-456`、测试 `:487-565`）；更换/缺失后解不开：读取 `configured:false`、`missing:['password']`、`hasPassword:false`、`source` 仍 `admin`（`mailSettings.js:208-241`、测试 `:567-604`）；重新输入密码恢复；永不降级明文（无其他写入路径） |
| `privacyNotices.js` 零改动 | PASS | `git diff -- server/lib/privacyNotices.js` 零输出；`git diff --numstat -- server/lib/privacyNotices.js` 零输出；版本仍为 `PRIVACY_NOTICE_VERSION = '2026.11.1'`（`server/lib/privacyNotices.js:15`） |
| 备份 | PASS | `app_settings` 已在 `COLLECTIONS`（`server/scripts/backup.js:24-38`）；备份测试用随机主密钥保存/还原，断言 ndjson 含 `passEnc`/`authTag`、不含明文与主密钥、同主密钥可解、换密钥不可解（`server/scripts/backup.test.js:217-263`，定向通过） |

---

## 3. 判定语义（检查 3）——PASS

| 项 | 结果 | 证据 |
|----|------|------|
| 两级表达式与落点 | PASS | `MAIL_USER_VISIBLE = false`（`server/lib/mailSettings.js:46-50`）；`configured` 由 host/fromAddress/linkBase 非空 + 封套可解（env 来源无封套）派生（`mailSettings.js:173-241`）；`userVisible = configured && MAIL_USER_VISIBLE`（`:201,235`）；`getMailStatus` 四字段（`:315-323`）；`isMailReady` 返回 `userVisible`（`mailer.js:146-148`） |
| 本轮 `mailReady` 保持 false（用户侧邮件界面继续隐藏） | PASS | STATUS 用 `await mailer.isMailReady(appSettings)`（`server/routes/auth.js:219`）；三处用户侧入口均 `await` 并传 `appSettings`（`:237-239`、`:865-867`、`:1034-1036`）；测试 `authPasswordRoutes.test.js` 新增「STATUS 第二级恒 false」「admin 保存后 configured true 但 mailReady false、注册带 email 被忽略」等（定向通过）；前端用户侧文件 `EmailCard.jsx`、`LoginPage.jsx`、`PasswordRecoveryPage.jsx` `git diff` 零输出，仍仅看 `mailReady === true`；`MAIL_USER_VISIBLE` 常量只位于 `mailSettings.js`，未改隐私说明 |
| 后台「已配置 / 来源」一致 | PASS | 首页 A10 `mail` 来自 `getMailStatus(appSettings)`（`admin.js:207,227`），MAIL-TPL-CURRENT 同样（`:632`），邮件区域状态块与表单共用 `MAIL-SET-CURRENT` 的 `settings`（`MailArea.jsx:105-130,213-235`）；前端 `mailCardStatusKey`（`src/utils/overview.js`）、`mailSettingsHeadState`（`src/utils/mailSettings.js:66-91`）按同一 `source/configured/missing` 分支；路由与前端单测均覆盖；走查截图 `home-light-1280-zh-Hans.png` / `home-dark-1280-en.png` / `mail-server-default-1280-en.png` / `mail-saved-1280-zh-Hans.png` 显示一致 |
| 设置页邮箱卡、注册页选填邮箱、忘记密码页邮件表单显隐依据未被改坏 | PASS | 上述三个用户侧文件无 diff（`git diff ...` 空）；`LoginPage.jsx:252`、`PasswordRecoveryPage.jsx:59-68,137`、`EmailCard.jsx:65,303` 仍只看 `mailReady`；`server/routes/auth.js` 三入口 503 条件已改 `await isMailReady(appSettings)`，`email` 字段在 mailReady false 时被忽略（`:237-239`，测试 `authPasswordRoutes.test.js:265-298`） |
| 首页六卡摘要与 A10 字段 | PASS | `AdminHome.jsx:387-475` 逐卡消费 `userCount/newUsers7d/templateCount/publicTemplateCount/announcement/mail/recentAudit/registration`；`templateCount`/`publicTemplateCount` 对应 A10 字段；`missing` 映射与连接符见 `overview.js` 和 `AdminHome.jsx:422-441`；`admin-home.e2e.js` 9 例覆盖四态与空数据；定向单测通过 |

---

## 4. 审计（检查 4）——PASS

| 登记点 | 结果 | 证据 |
|--------|------|------|
| 写入器白名单与校验器 | PASS | `server/lib/auditLog.js:110-114` 新增 `host/port/security/fromMasked/hasPassword`；`:193-200` 新增 `mail_settings_updated`（五键）与 `mail_settings_cleared`（空）；`AUDIT_FAILURE_TYPES` 未扩入（`:204-209`）、`AUDIT_SELF_TYPES` 八类未变（`:212-224`）；`isSmtpHost` 与 `MAIL_SECURITY_VALUES` 在 `auditLog.js:58-90` 定义并导出，`mailSettings.js:35` 复用同源 |
| enum-pool | PASS | `workspace/01-solution/common-spec/enum-pool.md` EP-AUDIT-01 逐行点数 33 行、unique 33；EP-MAIL-02=`starttls/ssl`、EP-MAIL-03=`host/from/link_base/password`（v1.7 §3.7/§3.9）；`mail_settings_*` 两行在 §3.7 与 §3.9 登记 |
| common-enums | PASS | `common-enums.md` EP-AUDIT-01 33 值；EP-MAIL-02 / EP-MAIL-03 行与消费矩阵更新（v1.6） |
| select-pool | PASS | SP-12 33 选项、`mail` 分组含两新事件（`select-pool.md:128-135`）；SP-13 注记两事件恒成功；SP-14 两行三语标签与三语词典逐字相同（脚本比对，:`146-154`） |
| admin-page 词条与分组 | PASS | `admin-page.md:642-656` 审计 7 键（两条事件名 + 五详情键）；`AuditLogCard.jsx:53-56` security 显示 SP-14 标签、`auditView.js:133-135` 增 `security` 值类型；三语词典新 78 键与 PageSpec 逐字一致（脚本 78/78）；审计筛选 33 项由 `AUDIT_EVENT_GROUPS` 生成，测试 `auditView.test.js:14-36,140-156` 通过 |
| P-04 两册 | PASS | `P-04-audit-log.md:95-98` #29/#30 与 EP-AUDIT-01 33；负面清单含 SMTP 密码/账号/发件地址全文限制（`:106` 起）；`api-P-04-audit.md:249-253,457-458` 空白名单、事件源、恒 success；`changelog.md` v1.5 已登记 |
| detail 只记概要 / 测试 | PASS | 保存 detail `{host,port,security,fromMasked,hasPassword}`，清除 `{}`；`host`/`fromMasked` 校验器禁止明文地址；测试 `auditLog.test.js` 校验允许键并拒绝 `password/passEnc/iv/authTag/user/fromName/linkBase`；`adminMailSettingsRoutes.test.js:256-271` 检查 trail 无密码/封装/账号/显示名/链接基址；清除两次只写一条（`:635-676`） |

---

## 5. 模板机制回归（检查 5）——PASS

- `server/lib/mailTemplates.js` 与 HEAD 哈希相同：`git hash-object` 与 `git rev-parse HEAD:server/lib/mailTemplates.js` 均为 `ad490209f914d85dcb77a1a67876001a865986c0`；`git diff -- server/lib/mailTemplates.js server/lib/mailTemplates.test.js` 零输出。净化白名单、默认回退、六份默认模板均无改动。
- `MAIL-TEST` 仍走既有规则：固定内置三语测试文案 `testMailMessage`、纯文本、同步等待结果、`describeDeliveryError` 脱敏摘要、`mail_test_sent` 审计（`server/lib/mailer.js:356-425`、`server/routes/admin.js:879-920`）；新变化仅是 503 判据改首级、投递解析 `appSettings`（`sendTestMail(to,lng,{templates})`）；`adminMailSettingsRoutes.test.js:736-767` 验证 `options.templates === appSettings` 与配置变化后 503；`mailer.test.js` 验证 admin 配置覆盖 env 并用于三种发信。
- 模板编辑页回归：`e2e/mail-templates.e2e.js` 旧用例全部保留并仅把“导航回总览”改为 “Back to all settings”，另对两个表单的 Save 做卡片作用域限定（`editorCard`/`editorSave`）；`r25-verify-log` 与截图无模板页回归异常。

---

## 6. 后台界面（检查 6）——PASS（界面问题 W-1~W-4、W-7）

| 项 | 结果 | 证据 |
|----|------|------|
| `/admin` 卡片首页、六卡顺序、摘要、整卡链接、最近动态、账号行 | PASS | `AdminHome.jsx:111-149,202-384,387-475`；`homeCards.js` 六卡顺序/URL/图标；`e2e/admin-home.e2e.js` 9 例覆盖六卡读数、四态邮件卡、单复数、空公告/空审计、站点设置三态、账号行、只读 A10、加载失败重试、键盘/空格、焦点；`admin-areas.e2e.js` 补六卡 URL/标题/焦点返回；截图 `home-light-1280-zh-Hans.png`、`home-dark-1280-en.png`、`home-light-768-zh-Hans.png`、`home-light-375-en.png`、`home-dark-375-zh-Hans.png` 自查 |
| 点卡进入与返回入口/区域 h1/焦点 | PASS | `AdminLayout.jsx:90-176` 无 Drawer；`AreaHead.jsx:20-89` 返回链接在内容首位、h1 `tabIndex=-1`、点击卡后 `fromHomeCard` 聚焦标题、返回后 `fromArea` 聚焦原卡；六个区域均使用 `AreaHead`（`UsersArea:261`、`TemplatesArea:147`、`AnnouncementsArea:15`、`AuditArea:14`、`MailArea:190`、`SettingsArea:71`）；`admin-areas.e2e.js` 循环验证 |
| 六个区域网址不变 / 无左导航残留 | PASS | `src/App.jsx:105-124` 七条路由保持 `/admin` + 六子路径；`navItems.js` / `navItems.test.js` / `OverviewArea.jsx` 已删除；`rg` 无 Drawer/`role="navigation"`/`aria-current` 代码（仅 `unsavedGuard` 注释提旧词）；`e2e/admin-areas.e2e.js` 不再使用导航/汉堡 |
| 手机单列与表单响应式 | PASS | `AdminHome.jsx:209-215` `gridTemplateColumns {xs:'1fr', md:'1fr 1fr', lg:'1fr 1fr 1fr'}`；`MailArea.jsx:503-508,538-546,634-640` 600px 上下单/双列；`home-light-375-en.png`、`mail-unconfigured-375-en.png`、`interaction-mail-errors-375-en.png`、`home-dark-375-zh-Hans.png` 均为单列；`admin-areas.e2e.js` 手机用例量测六卡左缘/宽/顺序一致，`mail-settings.e2e.js:709-728` 量测表单堆叠与按钮位置 |
| 深浅主题与对比度 | PASS | `AdminLayout.jsx:37-49,92-103` 嵌套主题沿用外层 palette，卡片无阴影 1px divider；截图深浅主题正常；走查 `review-r25-verify-log` 仅 `interaction-mail-unsaved` 在弹窗动画过程中记录低对比，followup `dialogContrast` 动画后实测正文 5.89:1、错误按钮 5.62:1、标题 15.78:1；`home-dark-1280-zh-Hans.png`/`home-light-1280-zh-Hans.png` 目视通过 |
| 键盘操作与焦点 | PASS（W-4 例外） | 返回链接、账号行与卡片 `focus-visible` 样式在 `AreaHead.jsx:59-64`、`AdminHome.jsx:182-186,299-303`；E2E 验证 Tab 顺序、Enter/Space、标题与返回焦点；AppBar 控件走查 computed outline 为 0 但截图 `probe-focus-appbar-settled-1280-en-1..4.png` 可见背景高亮（注记 I-1）；**W-4**：卡片 2px 外框被 Card 的 `overflow:hidden` 裁掉（见发现清单） |
| 三语词典键集合一致、可解析 | PASS | 只读脚本：三文件各 **753** 键，键集差集 0，空值 0；相对 HEAD 各新增 78（`admin.home.*` 18、`admin.mail.settings.*` 45、`admin.mail.*` 其余 8、审计 7）、移除 9（与设计停用 9 键逐一吻合）；新 78 键与 `admin-page.md` 对应三语表逐字匹配 **78/78**；改动前端文件字面量 `t()`/`labelKey` 275 个键全部命中三语词典，动态 `audit.event.*` 33 个、`audit.eventGroup.*` 8 组、`audit.detail.*` 新五键可解析 |
| 文案直白、三语、无实现细节词、同名 | PASS（W-1/W-2 的英文文案问题见发现清单） | 新 78 键全三语，无空值，无感叹号/emoji，无 API/接口/字段/环境变量/JSON 等实现细节命中；状态词「已启用 / 未启用」「使用后台保存的配置 / 使用服务器默认配置」「邮件功能暂未对用户开放」在首页卡、状态块、表单使用同一键（`admin.mail.userNotVisible`、`channelOn/Off`、`sourceAdminShort/EnvShort`）；公开投影链接可见文案细节见 W-2 |

### 走查疑点与补充核对（对照截图）

| # | 走查疑点 / 发现 | 核对结论（引用） |
|---|-----------------|-----------------|
| 1 | 英文弯撇号（`aren’t`、`server’s`、`provider’s`、`isn’t` 等）在本地预览回退字体下显示为 `aren’ t` 样空隙；正式字体环境是否仍存在 | **成立（W-1）**。词典源字符串本身正确：U+2019 后无空格（`src/locales/en.json:438,446,454` 等新增 12 键含 `’`；三语脚本逐值核对）。走查截图 `probe-mail-templates-error-1280-en.png`、`mail-clear-confirm-1280-en.png`、`home-dark-1280-en.png` 可见空隙。字体栈 `src/theme.js:3-9` 为 Roboto → Noto Sans SC → PingFang SC → Microsoft YaHei → sans-serif，`index.html:32-40` 从 Google Fonts 非阻塞加载 Roboto；本地预览拦截/无网络时落到已安装的 Noto Sans SC（`C:/Windows/Fonts/NotoSansSC-VF.ttf`），其 U+2019 为宽形。**结论**：无法在禁止访问线上站点的约束下实测「Roboto 成功加载」的正式环境；按代码在 Google Fonts 不可达、离线或首屏非阻塞加载完成前，回退字体仍会重现。建议新英文文案用 ASCII `'` 或调整回退字体/字形，必要时统一处理既有 33 处 `’`；法语新 24 处 `’` 未做走查截图（walkthrough 仅 zh-Hans/en） |
| 2 | `/admin/templates` 768/375 英文堆叠视图「Display link Link on / Link off」标签与值连读重复（沿用既有 `share.enabled` 词条），是否算文案问题 | **算文案问题（W-2）**。`TemplatesArea.jsx:214-216` 渲染 `t('share.status')` + `t('share.enabled')/disabled`；`en.json:709-710,719` 分别是 `Display link` / `Link on` / `Link off`，连读为 "Display link Link on"；法语 `fr-CA.json:709-710,719` 同样为 `Lien d’affichage` + `Lien activé/Lien désactivé`。截图 `templates-768-en.png`、`templates-375-en.png` 实证。该词条为 R24 既有、本轮未改，但属于本轮界面走查发现；中文「投影链接 已开启」无问题。建议表格/堆叠值用 On/Off（或独立词条），不影响设置页 Switch 语义 |
| 3 | （补充核对）发送测试邮件无效收件地址：走查 followup `testInvalid` 记录 `inputValid:false`、`formValid:false`、`formNoValidate:false`、`events:["invalid:email"]`、`alerts:[]`、`requests:0` | **成立（W-3）**。`MailArea.jsx:844` 测试表单未设 `noValidate`，输入框 `type="email"`（`:852`），浏览器的原生校验阻止 submit，`submit()` 内的 `auth.emailFormatError` 分支（`:765-771,881-884`）不可达；截图 `probe-mail-test-invalid-1280-en.png` / `-zh-Hans.png` 显示浏览器原生气泡（而非按设计 §4.10 FX-41a 显示三语词条）；`e2e/mail-settings.e2e.js` 无无效地址用例 |
| 4 | （补充核对）卡片焦点环 | **成立（W-4）**。`AdminHome.jsx:299-303` 把 2px 外框加在 `CardActionArea`，外层 `Card` 为 MUI 默认 `overflow:hidden`（`node_modules/@mui/material/Card/Card.js:33`），截图 `focus-home-card-1280-en.png`、`focus-return-card-1280-en.png` 只见 1px primary 边线 + 灰底，无设计 FX-18l 要求的 2px 外偏移焦点环（computed style 有 outline，但被裁切） |

---

## 7. 端到端测试（检查 7）——PASS（W-3 覆盖缺口）

- e2e 目录现有 18 文件 = 17 份规格 + `mocks.js`（设计时 16 文件清单 + 新增 `admin-home.e2e.js`、`mail-settings.e2e.js`）。
- 迁移清单落实（实读 diff/文件）：`e2e/admin-areas.e2e.js` 重写为六卡首页/六区域/手机单列/无左导航/新邮件状态 mock（`:1-256`）；`e2e/mocks.js` 更新 A10 `mail` + 两个模板计数，新增 `mailSettingsCurrent/Saved/Cleared`、字段级 400 与 503 样例（`:324-367,380-463,665-675`）；`mail-templates.e2e.js` 移除 STATUS mock、返回链接改 "Back to all settings"、编辑器 Save 按卡片限定（`:43-50,208-246`）；`account-admin.e2e.js` 只改注释并删 `overview` 分支（`:18-23,52-57,76-78`）；`announcements.e2e.js` 仅改注释；`security.e2e.js` 删三条首页不再需要的预置路由并改注释（`:605-613`）；其余规格无改动。
- 新用例覆盖：`admin-home.e2e.js` 9 例（六卡摘要、快捷入口消失、单复数/空态、邮件四态、站点默认三态、账号行、只请求 A10、加载失败重试、键盘/Enter/Space/焦点）；`mail-settings.e2e.js` 19 例（未配置/不完整服务器默认/后台已保存/服务器默认齐备、密码框、字段预校验、八键提交体、字段级 400、整份 400、交叉规则、保存联动、三种清除、未保存拦截、读取失败、保存可用条件、500、测试成功/503、手机堆叠）。
- 未发现按新结构削弱断言；旧 overview 读数用例迁入 `admin-home.e2e.js`，邮件横幅/部署说明断言按设计删除，改断言新的两项事实与状态源。
- **缺口（W-3）**：测试邮件无效地址没有 E2E 用例，且实现走原生校验而非规格的 `auth.emailFormatError`；见 W-3。

---

## 8. 文档同步（检查 8）——PASS（W-6~W-8 文档缺口）

| 项 | 结果 | 证据 |
|----|------|------|
| 设计文档版本与 INDEX 一致 | PASS | 只读脚本比对 INDEX 文档清单链接与文件头「版本」行：21 份关键文档版本全部吻合（BA v1.6 / AA v1.7 / FL v1.9 / P-06 PRD v1.2 / D-01 PRD v1.4 / D-02 PRD v1.3 / P-04 PRD v1.4 / S-01 PRD v1.4 / P-06 API v1.2 / D-01 API v1.4 / P-04 API v1.5 / S-01 API v1.4 / enum-pool v1.7 / common-enums v1.6 / select-pool v1.8 / admin-page v3.0 / R25 说明 v1.0）；4 份 changelog 的版本行另按文件表头/变更表核对 |
| 计数 | PASS（1 项漂移见 W-8） | enum-pool EP-AUDIT-01 33 行唯一；EP-MAIL-02 二值、EP-MAIL-03 四值；AA 模块 15 / 子模块 32（AA/FL/INDEX 一致）；FL 菜单 34；词典三语各 753、R25 新增 78 / 停用 9 / 净增 69 与设计及 Index 口径一致；`INDEX.md:59` 的「14 篇 PRD + 2 篇横切说明」与目录实际 19 文件（14 PRD + R20/R23/R24/R24-追加/R25 五份横切/追加说明）不符（W-8） |
| 决策编号连续 | PASS | 只读扫描（含未跟踪 R25 文档）：D164~D223 60 个编号全部出现、无缺号；R25 说明 §1.7 D206~D219 与 §2.1/§2.3 D164~D170、D220~D223 定义齐全；D221/D222 在 R25 说明 `:500-501`；D164 接续自 D163 |
| 实现偏离回写 | 部分（W-6/W-7/W-8） | 核心契约/加密/判定/审计/词条均与设计逐项吻合，未见主路径偏离；但部署文档/README、未登记附带前端改动、INDEX 计数/状态滞后未回写（详见 W-6~W-8） |

---

## 9. 依赖（检查 9）——PASS

- `git diff --name-only -- package.json package-lock.json yarn.lock pnpm-lock.yaml bun.lock server/package.json server/package-lock.json server/bun.lock server/yarn.lock` 输出为空（exit 0）：前后端依赖清单、锁文件均未变化，前端零新增依赖。
- `server/lib/mailSettings.js:34` 只引入 Node 内置 `node:crypto`；未引入新包。`admin.js` / `mailer.js` / `backup.js` 新增 import 均为本地模块。
- 后端依赖安全公告扫描 0 条、前端无新增依赖按 ask 告知的脚本检查结果（本轮未重跑扫描）。

---

## 10. 隐私边界（检查 10）——PASS（部署文档同步列 W-6）

- `server/lib/privacyNotices.js` 零 diff，`PRIVACY_NOTICE_VERSION` 仍为 `2026.11.1`（`:15`）；本轮未发布新版隐私说明，不新增隐私说明版本。
- 面向用户的「邮件功能已对用户开放」条件未放开：`MAIL_USER_VISIBLE = false`（`mailSettings.js:50`），`isMailReady` 恒 false，STATUS 与三入口行为有测试（见 §3）；前端用户侧三个文件无 diff。
- 新增持久化仅 `app_settings._id='mail_smtp'` 的设计字段（host/port/security/user/pass 封套/fromName/fromAddress/linkBase/updatedAt/updatedBy）与两条审计事件的概要 detail；无新集合、无新索引、无 users 子文档变化；备份沿用既有 `app_settings`（`backup.js:38`）；未新增 localStorage 键（`rg localStorage` 新前端文件零命中）；密码与封套不入响应/审计/日志（见 §2）。
- `server/.env.example` 未改（键名不变，符合设计 §13「不改键名」）；但注释与 `deploy/baota/README.md`、`deploy/selfhost/README.md`、`README.md` 仍停留在 R24 说明，未同步 R25 的网页配置、来源兜底与用户侧隐藏事实（W-6）。

---

## 发现清单

### 待确认（WARN，无阻断项）

| 编号 | 问题 | 证据 | 建议 |
|------|------|------|------|
| W-1 | 英文（及法语部分）用户可见文案使用 U+2019 弯撇号，在 Roboto 字体未加载的回退字体下呈现为 `aren’ t` 样空隙 | `src/locales/en.json:436,438,446-448,454,508`（新增 12 键含 `’`）；`src/locales/fr-CA.json:437-454,719`（新增 24 键含 `’`）；`src/theme.js:3-9` 字体栈、`index.html:32-40` Google Fonts 非阻塞加载；截图 `probe-mail-templates-error-1280-en.png`、`mail-clear-confirm-1280-en.png`、`home-dark-1280-en.png`；本机存在 `NotoSansSC-VF.ttf` | 新英文词条改用 ASCII `'`（或调整回退字体/字符），以不依赖 Roboto 网络加载为准；一并评估既有 33 处英文 `’` 与法语文案；正式 Roboto 环境因禁止访问线上未能实测 |
| W-2 | `/admin/templates` 768/375 英文/法文堆叠视图把「Display link」与「Link on/Link off」连读成重复短语；属既有词条、非本轮新增 | `TemplatesArea.jsx:214-216`；`en.json:709-710,719`（Display link / Link on / Link off）；`fr-CA.json:709-710,719`；截图 `templates-768-en.png`、`templates-375-en.png`；中文 `zh-Hans.json:709-710,719` 为「已开启/已关闭」无问题 | 为表格/堆叠状态另配短值（如 On/Off / Activé/Désactivé）或调整标签命名，保持设置页 Switch 语义；不作为 R25 新增回归阻断 |
| W-3 | 发信服务「发送测试邮件」对无效收件地址走浏览器原生 `type=email` 校验，不显示设计要求的 `auth.emailFormatError` 三语内联提示；E2E 未覆盖无效地址 | `MailArea.jsx:844` 表单无 `noValidate`、`:852` `type="email"`、`:765-771` 预检、`:881-884` 词条分支；`.zcode-site/r25-walk/review-r25-followup-log.json` `testInvalid`：`inputValid:false, formValid:false, formNoValidate:false, events:["invalid:email"], alerts:[], requests:0`；截图 `probe-mail-test-invalid-1280-en.png` / `zh-Hans.png`；`admin-page.md:537` FX-41a；`e2e/mail-settings.e2e.js` 无该用例 | 给测试表单加 `noValidate`，由 `submit()` 做 trim + 含 `@` 预检并显示 `auth.emailFormatError`；补一例 `not-an-email` E2E |
| W-4 | 首页整卡 2px primary 焦点外框被 MUI Card 默认 `overflow:hidden` 裁切，截图只看到 1px 边线变色 + 灰底，未达到 FX-18l「2px 外框、外偏移 2px」 | `AdminHome.jsx:291-304` 外层 Card 无 `overflow:visible`，`:306-312` `focusVisibleClassName` 加在内层 CardActionArea；`node_modules/@mui/material/Card/Card.js:33` `overflow:'hidden'`；截图 `focus-home-card-1280-en.png`、`focus-return-card-1280-en.png`（走查 computed outline 为 2px 但不可见） | 给首页 Card 设 `overflow:'visible'`，或把焦点环以 `outline/box-shadow` 画在 Card 上（`&:focus-within`），保证 2px 外框+2px 偏移可见；补视觉/计算断言 |
| W-5 | env 兜底的大写主机 / 带首尾空白账号在「原样保存、密码留空」时被交叉规则误判为服务器或账号变更，前后端均会拒绝 | `mailSettings.js:174,179` env 保留原值；`:353,375` 保存校验 lower/trim；`:439` 与 `previous.settings` 比较；`src/utils/mailSettings.js:196,218,229` 同逻辑；本轮 node 实测 env `SMTP_HOST='SMTP.Example.COM'`、`SMTP_USER=' env-user '` 原样保存返回 `ERROR 400 password Password is required because the server or the account changed` | 统一规范化策略：env 映射时对 host 去空白转小写、对 user 去空白（或比较前对 `previousSettings.host/user` 采用与保存校验相同的规范化），并补单测；避免「未改动却要求重输密码」 |
| W-6 | 部署说明、README 与 `.env.example` 注释未同步 R25：仍称「把 SMTP_* 写进 server/.env 重启即可启用」「三键齐备才算已配置、缺一界面收起」「SMTP_PASS 只存 .env、不进备份」，未说明网页后台配置优先、env 仅兜底、后台密码封套随备份、用户侧界面本轮仍隐藏 | `deploy/baota/README.md:138-153`（`:140` 三键/界面描述、`:150` 不进备份）；`deploy/selfhost/README.md:71`；`server/.env.example:54-68`；`README.md:133-139,148,177`；R25 设计说明 §12 行 13（`:852`）写明部署文档改写由主会话裁定，但 ask 第 10 项要求「如涉及变化已同步」 | 主会话确认并同步部署文档/README/.env 注释（至少说明：后台配置优先、env 兜底、用户侧未开放、密码封套随 app_settings 备份、TOTP_SECRET_KEY 为加密前置）；若本轮明确不改，需登记待办 |
| W-7 | 工作区另有 6 个未列于 ask 的前端改动，且与规格/范围相抵：375 设置页用 `compactAtXs` 压缩语言选择器为 EN/FR、TemplatesTab 收紧下拉内边距、三处区域操作按钮由 `warning` 改 `error` 未回写 | `git status` 显示 `src/settings/SettingsPage.jsx`、`src/settings/TemplatesTab.jsx`、`src/components/LanguageSwitcher.jsx`、`src/components/admin/AnnouncementCard.jsx`、`TemplatesArea.jsx`、`UsersArea.jsx` 修改（时间 02:22~03:02）；`SettingsPage.jsx:174-184`、`LanguageSwitcher.jsx:21-52`、`TemplatesTab.jsx:280-291`；`AnnouncementCard.jsx:361`、`TemplatesArea.jsx:95`、`UsersArea.jsx:144,175` 改 `color="error"`；对照 `S-01-account.md:160` FX-15g「保留现状不改代码……不为其压缩控件」、R25 说明 `:850` §12 #11「设置页三栏重做不做」、`admin-page.md:189,396` 仍写撤下/下架 `color="warning"`/outlined warning | 确认这 6 个文件是否属于 R25 交付：若属于，回写 S-01-account / admin-page / R25 说明的范围与视觉规格（并补测试）；若不属于，应从本轮改动中剥离或单独立项，避免实现与设计/验收范围不一致 |
| W-8 | `workspace/INDEX.md` 计数/状态滞后：D2 行写「14 篇 PRD + 2 篇横切说明」，实际 prd 目录 19 文件（14 PRD + 5 横切/追加说明）；阶段表 B/F 行、D1~D4 与文档清单 R25 行仍为 R24/「设计稿，未实现」 | `workspace/INDEX.md:59`（2 篇横切）vs `ls workspace/02-detailed/prd/*.md` 19 项（含 R20、R23、R24、R24-追加、R25）；`INDEX.md:58-61,63-64` 状态与本轮代码完成事实不符；R25 文档头状态仍「设计稿（未实现）」；本轮按 ask 只追加 Gate 2 行与更新 Gate 2 门控状态行 | 主会话/索引维护者将 D2 计数改为实测（14 PRD + 5 横切/追加说明或明确口径），并回填 R25 B/F 行与文档状态；本轮不代改历史/其他阶段行 |

### 注记（不判级）

| 编号 | 内容 |
|------|------|
| I-1 | AppBar 四个控件键盘 `focus-visible` 的计算样式 outline 为 0/none、无 box-shadow（`review-r25-verify-log.json` keyboard），但 `probe-focus-appbar-settled-1280-en-1..4.png` 可见 MUI 底色/波纹反馈；设计未要求 AppBar 2px outline，判为可接受，记录供后续统一焦点样式参考 |
| I-2 | 设计文档中的 `server/routes/auth.js:217,235,863,1032` 为 D3 时点行号，当前代码四个 `await mailer.isMailReady(appSettings)` 实际位于 `:219,237,865,1034`（代码阶段新增注释/空行后漂移）；行为一致，属引用行号级滞后 |
| I-3 | 走查 `review-r25-followup-log.json` 的 `nokey` 探针曾超时，但同一会话 `debug-nokey.mjs` 与截图 `interaction-mail-nokey-1280-zh-Hans.png` 证明整份无主密钥提示、焦点与输入保留正常；按探针偶发失败记录，不计产品问题。另走查仅覆盖 zh-Hans 与 en，法语界面未截图走查（词典字符串已脚本核对） |

---

## 没验证的内容

- **真实 SMTP 投递**：全部测试使用 nodemailer 传输桩 / `sendTestMail` 捕获 / fake transport，未连接任何真实 SMTP 服务器；`sendTestMail` 的认证、STARTTLS/SSL 实际握手与失败码未在真实服务商上验证。
- **各家邮件客户端对 HTML 邮件的实际显示**：模板机制文件未改动、六份默认模板与上一轮哈希一致，但本轮未在 Outlook/Gmail/Apple Mail 等客户端实际渲染检查；测试发送邮件为纯文本。
- **真实设备与屏幕阅读器**：仅 Chromium Playwright 视口模拟（375/768/1280）与截图走查，未在真实手机/平板、Safari/Firefox 或屏幕阅读器上测试。
- **线上部署**：未访问线上站点、未部署、未做线上只读探测，也未验证生产环境主密钥配置、备份还原后的真实数据库行为。
- **主密钥轮换或丢失后已存密码的解密**：仅在单测与 fake collection 上验证「更换/缺失后读取为不可用、重新输入密码恢复、备份同密钥可解/换密钥不可解」；未在真实 MongoDB 上执行主密钥轮换、离线备份还原与旧封套解密。
- **全量确定性检查**：按 ask 约定未重跑全量单测、代码规范、构建、端到端、依赖公告扫描（由脚本先行执行并已全过）；本轮只运行了 12 个相关测试文件（246 通过 / 0 失败）与只读脚本。
- **正式字体环境**：未访问 Google Fonts / 线上站点，无法实测 Roboto 成功加载时的渲染；仅在本地回退字体环境复现弯撇号空隙（W-1）；法语界面亦未截图走查。

---

## 本轮亲自执行的命令与输出

1. 定向单测（未重跑全量）：
   - 命令：`bun test server/lib/mailSettings.test.js server/lib/mailer.test.js server/routes/adminMailSettingsRoutes.test.js server/routes/adminOverviewRoutes.test.js server/routes/adminMailRoutes.test.js server/routes/authPasswordRoutes.test.js server/lib/auditLog.test.js server/scripts/backup.test.js src/utils/mailSettings.test.js src/utils/overview.test.js src/utils/auditView.test.js src/components/admin/homeCards.test.js`
   - 输出：`246 pass / 0 fail / 1597 expect() calls / Ran 246 tests across 12 files. [14.22s]`
2. 隐私说明与模板回归：
   - `git diff -- server/lib/privacyNotices.js` 及 `git diff --numstat -- server/lib/privacyNotices.js`：零输出（exit 0）
   - `git hash-object server/lib/mailTemplates.js` 与 `git rev-parse HEAD:server/lib/mailTemplates.js`：均 `ad490209f914d85dcb77a1a67876001a865986c0`；`git diff -- server/lib/mailTemplates.js server/lib/mailTemplates.test.js` 零输出
3. 依赖与环境文件：
   - `git diff --name-only -- package.json package-lock.json yarn.lock pnpm-lock.yaml bun.lock server/package.json server/package-lock.json server/bun.lock server/yarn.lock`：空输出（exit 0）
   - `git diff -- server/.env.example deploy`：空输出（exit 0）
4. 词条与文档只读脚本：
   - Python 展平三份 locale：`counts {'src/locales/zh-Hans.json': 753, 'src/locales/en.json': 753, 'src/locales/fr-CA.json': 753}`、`key parity True`、两两 `diff 0`、`empty []`、三份均 `added 78 removed 9`（前缀 18/45/其他 8/审计 7）；与 admin-page 表逐字比对 `checked keys 78 missing 0 mismatch 0`；`audit.event` 33 个、8 个分组、五个新 `audit.detail` 全部可解析。
   - 决策编号扫描（含未跟踪 R25 文档）：`D164-D223 present 60 missing []`；`R25 defined D numbers count 25 ... missing in 206-223? []`；INDEX 版本比对 21 份关键文档全部匹配。
   - `find workspace/02-detailed/prd -name '*.md' | wc -l` 得 19；`find workspace/02-detailed/api -name '*.md' | wc -l` 得 20；`find e2e -maxdepth 1 -type f | wc -l` 得 18；`enum-pool.md` EP-AUDIT-01 逐行 33 unique 33、EP-MAIL-02 两值、EP-MAIL-03 四值。
   - 禁用定位/合规结论类措辞扫描（改动非报告文件，排除既有 `gate1-*` 报告）：0 命中。
5. 边缘行为探针（只读 node，不写库）：
   - `SMTP_HOST='SMTP.Example.COM'` + `SMTP_USER='Mailer@Example.com'` + `SMTP_PASS='env-pass'` + `SMTP_FROM='Debate Match Timer <Noreply@Example.COM>'` + `PUBLIC_ORIGIN='https://debatetimer.example/'`：`getMailSettingsView` 返回 `host:"SMTP.Example.COM"`；原样保存调用 `validateMailSettingsInput` 输出 `ERROR 400 password Password is required because the server or the account changed`（W-5）。
   - 同探针将 `SMTP_USER=' env-user '`（带首尾空白）原样保存，同样输出 `ERROR 400 password ...`（W-5）。
   - `isSmtpHost` 探针：`localhost/smtp.example.com/127.0.0.1/[::1]/[2001:db8::1]` true；`-bad.com/bad-.com/a..b/example.com./空串` false。
6. 保护路径与工作区：
   - `git status --short .claude profiles/debate-timer/doc-center.json .zcode site server/lib/privacyNotices.js`：仅列出会话开始前已有的 `.claude/.profile-mounts.json`、`.claude/rules/frontend-rules.md`、`.zcode/plans/plan-...md`（非本轮改动）；`server/lib/privacyNotices.js`、`profiles/debate-timer/doc-center.json`、`site/`、`server/` 无额外变更；未运行 `engine-cli doccenter`，未访问线上站点；临时截图裁剪文件已清理。
7. 走查截图实读（共 30 张，含）：`home-light-1280-zh-Hans.png`、`home-dark-1280-en.png`、`home-light-768-zh-Hans.png`、`home-light-375-en.png`、`home-dark-375-zh-Hans.png`、`mail-unconfigured-1280-zh-Hans.png`、`mail-unconfigured-375-en.png`、`mail-saved-1280-zh-Hans.png`、`mail-server-default-1280-en.png`、`mail-clear-confirm-1280-en.png`、`interaction-mail-nokey-1280-zh-Hans.png`、`interaction-mail-errors-375-en.png`、`interaction-mail-test-failed-1280-zh-Hans.png`、`interaction-mail-unsaved-1280-zh-Hans.png`、`probe-mail-load-error-375-en.png`、`probe-mail-templates-error-1280-en.png`、`probe-mail-test-invalid-1280-en.png`、`probe-settings-free-debate-375-en.png`、`templates-768-en.png`、`templates-375-en.png`、`settings-375-en.png`、`focus-home-card-1280-en.png`、`focus-return-card-1280-en.png`、`focus-area-back-1280-en.png`、`focus-area-heading-1280-en.png`、`probe-focus-appbar-settled-1280-en-1..4.png`；并读 `review-r25-verify-log.json`、`review-r25-followup-log.json`。

---

## 约束复核

- 未提交、未推送 git；未改动 `.claude/` 目录、`profiles/debate-timer/doc-center.json`、`.zcode/` 目录、`.zcode-site/` 既有脚本、`site/` 目录；未运行 `engine-cli doccenter`。
- 未改 `server/lib/privacyNotices.js`（git diff 及 numstat 零输出，版本仍 `2026.11.1`）。
- 未访问线上站点做探测；未修改业务代码、测试或既有文档（除本报告与 `workspace/INDEX.md` 的门控/验证阶段行）。
- 文案与报告均未写入禁用定位类或合规结论类表述。

---

# 第 2 轮完整复查（2026-12-21，W-3/W-4/W-5/W-6/W-7 修订后）

| 属性 | 值 |
|------|-----|
| 检查轮次 | R25 代码阶段 Gate 2（validation，第 2 轮完整复查；上文第 1 轮内容未改写） |
| 检查时间 | 2026-12-21 |
| 检查人 | 交付复查员（validation 技能，Gate 2 一节） |
| 规则分层 | 同第 1 轮：引擎机制（validation 技能 Gate 2 清单 + `engine-rules.md` ER-04 / GR-01~GR-06）⊕ 激活栈 react-vite-web（`.claude/rules/frontend-rules.md` R1~R6）⊕ 业务 debate-timer（`profiles/debate-timer/profile.yaml`） |
| 复查范围 | 同第 1 轮（后端 14 项、前端 31 项、设计文档 22 项）；重点复核第 1 轮报告（03:47）之后工作树发生变化的文件：恢复 HEAD 的 5 个超范围文件（03:51:53）、`README.md` / `deploy/baota/README.md` / `deploy/selfhost/README.md` / `server/.env.example`（03:51:02~03:51:11）、`src/components/admin/MailArea.jsx` / `server/lib/mailSettings.js` / `src/utils/mailSettings.js` / `src/components/admin/AdminHome.jsx`（03:53:36~03:53:45）、对应测试与 e2e（03:54:10~03:54:13）、`src/settings/SettingsPage.jsx`（04:15:49）；走查 `.zcode-site/r25-walk/shots/recheck/`（48 张）与 `recheck-r25-log.json` / `recheck-r25-final-log.json` |
| 确定性检查 | 按 ask 约定**未重跑全量**：单测、代码规范、构建、端到端、依赖安全公告扫描（0 条）、前端零新增依赖由脚本先行执行并全部通过。本轮亲自执行定向 12 文件测试（249 通过 / 0 失败 / 1623 expect）与只读脚本、grep、逐文件实读（命令与输出见下） |

## 第 2 轮判定：**WARN（无阻断项）**

- 第 1 轮处置点核验：**W-3、W-4、W-5（实现）、W-6 闭合**；**W-7 部分闭合**（6 个越界文件中 5 个已恢复 HEAD，`src/settings/SettingsPage.jsx` 仍有 `+21/-2` 未登记改动，见 W-9）；**W-1 / W-2** 按主会话裁定为既往现象、本轮不改并登记（代码未动，重新核查的截图仍可见同一现象）；**W-8** 按 ask 约定不属代码阶段修复，留待主会话交付后回填（当前 `workspace/INDEX.md:59` 仍写「14 篇 PRD + 2 篇横切说明」，实际 `workspace/02-detailed/prd/` 为 19 个文件 = 14 PRD + 5 横切/追加说明；阶段表 D2/D3/D4 与文档清单 R25 行仍标「设计稿，未实现」）。
- 新增待确认 **2 项**：**W-9**（`SettingsPage.jsx` 残余改动不在 ask 清单、未写入设计文档，且与 S-01-account FX-15g「保留现状不改代码」/ R25 §12 #11「设置页三栏重做不做」的范围表述相抵）；**W-10**（W-5 的 env 兜底规范化实现与 P-06 API §4.1.8 / R25 §5.1 / §6.1 所记表达式不一致，文档未回写）。
- 注记 **4 项（I-4~I-7）**（见发现清单第 2 轮新发现）。
- 十组专项检查的 CRITICAL 项复跑仍全部通过：契约、密钥与隐私、判定语义、审计、模板机制、后台界面结构、端到端迁移、依赖、隐私边界均有可核对证据；三语词典 753×3 键集一致、`privacyNotices.js` 零改动、`mailTemplates.js` 哈希与 HEAD 一致。

---

## §0 第 1 轮处置点核验（W-3~W-7）

| 编号 | 处置声明 | 核验结果 | 证据 |
|------|---------|---------|------|
| W-3 | 发送测试邮件表单加 `noValidate`、显示 `auth.emailFormatError` 内联提示、补 e2e 无效地址用例 | **闭合** | `src/components/admin/MailArea.jsx:844` `<Box component="form" noValidate onSubmit={submit} …>`；`:765-771` submit 先 trim 再「含 @」预检，置 `invalid`；`:881-885` 内联 `Alert severity="error"` 显示 `t('auth.emailFormatError')`；`:852` 仍 `type="email"`（设计 §8 要求 `type=email` + 最小预检）。`e2e/mail-settings.e2e.js:654-674`：断言表单 `novalidate=""`、填 `not-an-email`、断言 `role=alert` 文本、请求体数组为空。走查 `recheck-r25-final-log.json` 四个 `mailTestForm-*`（1280/375 × zh-Hans/en）：`formNoValidate:true`、`invalidEvents:[]`、`requests:0`、中文/英文提示 `textMatches:true`；截图 `mail-test-invalid-1280-en.png`、`mail-test-invalid-375-zh-Hans.png` 可见内联红条；有效地址 `mail-test-valid-1280-zh-Hans.png` 显示成功条 |
| W-4 | 首页卡片焦点环不再被裁 | **闭合** | `src/components/admin/AdminHome.jsx:291-307` 外层 `Card` 设 `overflow:'visible'`，`.admin-home-card-focus` 画 `outline:'2px solid' / outlineColor:'primary.main' / outlineOffset:'2px'`；`:315` `focusVisibleClassName`；对比 MUI 默认 `node_modules/@mui/material/Card/Card.js:33` `overflow:'hidden'`。`e2e/admin-home.e2e.js:289-320` 断言 `outlineWidth 2px`、`outlineOffset 2px`、`outlineColor rgb(30, 58, 95)`、`cardOverflow 'visible visible'`。走查 `recheck-r25-final-log.json` 三个 `focusWalk-*`（1280 en/zh-Hans、375 en）：`ringOnTab` / `ringAfterReturn` / `ringNextCard` 均 `outlineWidth 2px`、`outlineOffset 2px`、`cardOverflowX/Y visible`；截图 `focus-home-card-clip-1280-en.png`、`focus-return-card-clip-1280-zh-Hans.png`、`focus-next-card-clip-375-en.png` 可见完整外框（与卡片 1px 边线间有 2px 间隙） |
| W-5 | env 兜底 host 转小写去空白 / user 去空白，与保存校验同口径，补单测 | **代码与测试闭合；文档未回写 → W-10** | `server/lib/mailSettings.js:174-182`：`host = String(env.SMTP_HOST ?? '').trim().toLowerCase()`、`user = String(env.SMTP_USER ?? '').trim()`；`:442-443` 交叉规则对 `previousSettings.host/user` 同样规范化后比较；前端 `src/utils/mailSettings.js:196,218,229-230` 同步。单测 `server/lib/mailSettings.test.js:212-241`（大写主机 + 带空白账号：视图已规范化、原样保存 `passMode:'reuse-env'`、改主机/改账号被拒 400 `password`）；路由测试 `server/routes/adminMailSettingsRoutes.test.js:348-391`（原样保存成功、落库 `smtp.env.example` / `Env-User@Example.com`、密文可解回 `env-pass`、写 1 条审计）；前端单测 `src/utils/mailSettings.test.js:303`。定向 12 文件测试通过（249/0）。与设计文档表达式不一致见 W-10 |
| W-6 | 部署文档/README/.env.example 注释由主会话同步 | **闭合** | `git diff` 实读：`server/.env.example:54-69`（后台保存的发信服务配置优先、整份覆盖、服务器默认配置兜底；后台保存密码需 `TOTP_SECRET_KEY`、封套随 `app_settings` 备份；用户侧邮件功能待新版隐私说明发布后开放、`mailReady` 为 false）；`README.md:133-139,148,177`（卡片首页六卡、后台第一块配置发信服务、env 兜底、用户侧功能待隐私说明更新后出现）；`deploy/baota/README.md:137-161`（后台网页配置、`TOTP_SECRET_KEY` 为加密前置、环境变量兜底、用户侧界面尚未开放、验证方法改「发送测试邮件」）；`deploy/selfhost/README.md:71` 同步。残留一句旧措辞见 I-4 |
| W-7 | 6 个越界前端改动已 `git checkout` 恢复 HEAD | **部分闭合（5/6）** | `git status --short -- src/settings/TemplatesTab.jsx src/components/LanguageSwitcher.jsx src/components/admin/AnnouncementCard.jsx src/components/admin/TemplatesArea.jsx src/components/admin/UsersArea.jsx src/settings/SettingsPage.jsx` 只列出 `M src/settings/SettingsPage.jsx`；前 5 个文件 mtime 03:51:53 且无 diff。走查 `warningButtons` 实测 Users「Reset password / Reset two-step」、Templates「Unpublish」、Announcements「Withdraw」按钮为 warning 色 `rgb(237, 108, 2)`（截图 `warning-confirm-users-1280-en.png` 等 3 张）。`SettingsPage.jsx` mtime 04:15:49，`git diff` 为 `+21/-2`：`useMediaQuery`/`useTheme`、`isNarrow`、`<sm` 时「管理」按钮由工具条移到标题行、工具条加 `flexWrap:'wrap', maxWidth:'100%'`（`src/settings/SettingsPage.jsx:14-15,49-54,179-198`）；走查 `recheck-r25-final-log.json` `settings375-{admin,user}-{zh-Hans,en}`：`doc sw/cw 375/375`、`header h 105`、`bar right 306/313.4`、`rows [30,80]`、`compactTokens []`（无溢出、语言选择器未压缩）；截图 `settings-header-375-admin-en.png`、`settings-375-admin-zh-Hans.png`。该改动不在 ask 清单、未回写文档 → W-9 |
| W-1 / W-2 | 主会话裁定：既往现象，本轮不改并登记 | **按裁定登记、未改** | 重新核查截图仍可见：`mail-test-invalid-1280-en.png`、`mail-saved-1280-en.png`、`home-1280-en.png` 英文弯撇号（U+2019）在回退字体下有间隙；`templates` 堆叠视图词条未动（`src/locales/en.json:709-710,719`、`fr-CA.json:709-710,719` 相对 HEAD 无 diff）。登记位置：第 1 轮报告 W-1/W-2 与 INDEX gate2 行；非本轮新增发现 |
| W-8 | INDEX 计数与状态由主会话在交付后回填 | **未变（留待主会话）** | `workspace/INDEX.md:59` 仍「14 篇 PRD + 2 篇横切说明」vs `ls workspace/02-detailed/prd/*.md` 19 项；`:63-65` 状态仍「增量轮 R24，已发版」；R25 说明文档头 `:6` 仍「设计稿（未实现）」；本轮只追加门控记录与验证阶段行 |

---

## §1 契约（检查 1）——PASS

自第 1 轮后后端契约文件未变动（`server/routes/admin.js` mtime 01:33、`server/routes/auth.js` 01:34、`server/lib/mailer.js` 01:34），本轮逐项复核如下：

| 接口 / 行为 | 结论 | 证据 |
|------|------|------|
| `GET /api/admin/mail-settings/current`（MAIL-SET-CURRENT） | PASS | `server/routes/admin.js:755-761`；`server/lib/mailSettings.js:295-315` 返回 `configured` / `source` / `userVisible` / `missing` / `hasPassword` / `settings`（host/port/security/user/fromName/fromAddress/linkBase）/ `updatedAt` / `updatedBy`，无 `pass` / `passEnc` / `authTag` / `iv`，与 P-06 API v1.2 §4.4.9（`api-P-06-mail.md:661-674`）逐字段一致 |
| `POST /api/admin/mail-settings/save`（MAIL-SET-SAVE） | PASS（文档偏差列 W-10） | `server/lib/mailSettings.js:341-476` 封闭八键与校验次序；`server/routes/admin.js:769-842` 整份 `replaceOne`（`:803`）→ 失效缓存（`:804`）→ 相对保存前后台记录比较后写审计（`:806-827`）→ 返回新视图（`:829`）；`MailSettingsInputError` 400 带可选 `field`（`:831-837`）；错误 message 与 P-06 API §3.4 / §4.4.10 一致；未知键/逐字段/交叉规则/无主密钥有测试（`adminMailSettingsRoutes.test.js:443-561`） |
| `POST /api/admin/mail-settings/clear`（MAIL-SET-CLEAR） | PASS | `server/routes/admin.js:847-868` 只 `deleteOne({_id:'mail_smtp'})`、失效缓存、此前 `source==='admin'` 才写 `mail_settings_cleared`、返回重新解析视图；幂等与不动模板有测试（`adminMailSettingsRoutes.test.js:680-779`） |
| `GET /api/admin/mail-templates/current`（MAIL-TPL-CURRENT） | PASS | `server/routes/admin.js:609-636` 六份模板 + `mail: await getMailStatus(appSettings)`（无 `mailReady`）；`adminMailRoutes.test.js:187-247` 断言字段 |
| `POST /api/admin/mail/test`（MAIL-TEST） | PASS | `server/routes/admin.js:879-920`：首级 `isMailConfigured` → 503 → 地址 400 → `mailTestLimiter` 429（`:890-895`）→ 同步 `sendTestMail(address, lng, { templates: appSettings ?? null })`（`:900`）→ 审计 success/failure（`:907-913`）→ 响应 `{sent}` / `{sent:false, reason}`；message 与限流头不变；测试 `adminMailSettingsRoutes.test.js:781-812`、`adminMailRoutes.test.js:159-180,463-545` |
| `GET /api/admin/overview/summary`（D-01 A10） | PASS | `server/routes/admin.js:180-239`：增 `templateCount`（`:191`）与 `publicTemplateCount`（`:192`，`isPublic:true`；与 `server/routes/gallery.js:55` 同义）、`mail: await getMailStatus(appSettings)`（`:207,227`）；只读、不写审计；测试 `adminOverviewRoutes.test.js:244-280` |
| `GET /api/auth/status`（STATUS） | PASS | `server/routes/auth.js:210-224`：`mailReady: await mailer.isMailReady(appSettings)`（`:219`）；`server/lib/mailer.js:146-148` 返回 `getMailStatus().userVisible`；响应结构不变 |
| 鉴权 / 门控 / 限流 | PASS | 三端点位于 `router.use(requireAuth, requireAdmin)` 之后（`server/routes/admin.js:90`）；门控挂在 `/api`（`server/index.js:157`），`server/lib/authGates.js:39-67` 的 `GATE_EXEMPT` 无 `/admin` 条目；三端点不限流；MAIL-TEST 仍走 mailTest 限流（`:890`）。测试：七端点 401/403（`adminMailRoutes.test.js:159-180`，含三个 mail-settings 端点）、门控 403 `GATE_REQUIRED`（`adminMailSettingsRoutes.test.js:814-860`）、429（`adminMailRoutes.test.js:493-538`） |
| 错误码 / 响应包络 | PASS | `{success:false,message}` 无 `code`，字段级 400 顶层 `field`（`admin.js:831-837`）；401/403/429/503 既有 message 不变；`server/lib/mailer.js` 新增 `transportOptionsForEffective` / `senderForEffective`（`:160-189`）与设计 §4.1.8「发信时才解密」一致（`secure`/`requireTLS`/`auth` 仅两键都非空才带） |

---

## §2 密钥与隐私（检查 2）——PASS

| 项 | 结果 | 证据 |
|----|------|------|
| 加密算法与密钥派生 | PASS | `server/lib/mailSettings.js:56` `MAIL_KEY_INFO='debate-timer:mail-smtp-password:v1'`；`:86-98` `TOTP_SECRET_KEY` → `totpKey()` → `hkdfSync('sha256', master, Buffer.alloc(0), info, 32)`；`:101-118` AES-256-GCM、`randomBytes(12)` IV、16 字节 tag、AAD=`mail_smtp`、base64url 封套；只用 `node:crypto`（`:34`） |
| 库中无明文 / 随机 IV / 篡改不可解 | PASS | `adminMailSettingsRoutes.test.js:208-275`（库内无登录密码明文、`Object.keys(stored.pass)` 仅 `authTag/iv/passEnc`、响应/审计无密文与 `pass`）；`mailSettings.test.js:84-150`（往返保留空白与 Unicode、同明文两次 IV 不同、篡改/错 AAD 失败、无主密钥抛错）；定向 249 通过 |
| 响应 / 审计 / 日志无可逆线索 | PASS | `getMailSettingsView` 只挑选 9 个非保密键（`mailSettings.js:295-315`）；保存审计 detail 只 `{host,port,security,fromMasked,hasPassword}`（`admin.js:819-825`，`fromMasked = maskEmail(fromAddress)`）；`auditLog.js:107-114` 五校验器 + `:193-200` 两事件白名单；路由测试 `adminMailSettingsRoutes.test.js:238-271` 断言响应与审计 trail 不含明文、`passEnc`、`authTag`、`"iv"`、`"pass"`、账号、显示名、链接基址；新路由错误均 `sendError(..., {redact:true})`（`admin.js:759,840,866,918`） |
| 服务端日志逐条过目 | PASS | `grep -n "console\."` 改动后端文件：`server/routes/admin.js:49`（仅 `sendError`，新路由均 `redact:true`）；`server/routes/auth.js` 20 处（均为既有路由错误 / 投递失败，经 `describeDeliveryError` 或路由名，无邮件配置与请求体）；`server/scripts/backup.js` 9 处（集合名/文档数/目录/错误摘要，无文档内容）；`server/lib/auditLog.js`、`mailSettings.js`、`mailer.js` 无 `console`；`req.body` 仅出现在 `admin.js:775` 传给校验器与 `:839` 注释「No request body in the log」；`adminMailSettingsRoutes.test.js:651-674` 捕获 `console.error` 并断言不含密码与 `passEnc` |
| 密码留空保持原值 / 改主机或账号拒绝 | PASS | `admin.js:778-783`（`reuse-admin` 原样搬 `existingRecord.pass` 不解密；新密码或 `reuse-env` 再加密）；`mailSettings.js:435-456`（改主机/账号而密码留空 400 `password`；env 来源沿用则加密 `SMTP_PASS`）；测试 `adminMailSettingsRoutes.test.js:277-441`（含 W-5 大写主机/带空白账号用例 `:348-391`） |
| 主密钥缺失 / 更换 | PASS | `mailSettings.js:453-461`（需要加密且 `totpKey()===null` → 400 无 `field`；无密码可保存）；`:208-241`（封套解不开 `hasPassword:false`、`configured:false`、`missing` 含 `password`、来源仍 `admin`）；测试 `adminMailSettingsRoutes.test.js:532-649`（无主密钥带密码拒、沿用 env 密码拒、无密码易主成功、更换主密钥后 `missing:['password']`、重输密码恢复） |
| `privacyNotices.js` 零改动 | PASS | `git diff -- server/lib/privacyNotices.js \| wc -c` 输出 `0`；`git diff --numstat` 零输出；文件 mtime 2026-11-24；版本仍 `PRIVACY_NOTICE_VERSION = '2026.11.1'`（`server/lib/privacyNotices.js:15`） |
| 备份 | PASS | `server/scripts/backup.js:24-38` 注释与 `COLLECTIONS` 含 `app_settings`；`backup.test.js:218-263` 断言 ndjson 含 `passEnc`/`authTag`、不含明文与主密钥、同密钥还原可解、换密钥抛错 |

---

## §3 判定语义（检查 3）——PASS

| 项 | 结果 | 证据 |
|----|------|------|
| 两级表达式与落点 | PASS | `server/lib/mailSettings.js:50` `MAIL_USER_VISIBLE = false`；`:173-209` env 生效配置（`configured` 由 host/fromAddress/linkBase 非空派生，`userVisible: configured && MAIL_USER_VISIBLE`）；`:211-245` admin 生效配置（封套可解探测 `:216`，`configured = host && fromAddress && linkBase && (!hasEnvelope \|\| decryptable)`，`missing` 顺序 host→from→link_base→password）；`:318-326` `getMailStatus` 四字段；`server/lib/mailer.js:140-148` `isMailConfigured` / `isMailReady` 异步（`isMailReady` 返回 `userVisible`） |
| 本轮 `mailReady` 仍为 false、用户侧继续隐藏 | PASS | `server/routes/auth.js:219`（STATUS）、`:237`（REGISTER 带 email 分支）、`:865`（PASSWORD-RESET-REQUEST）、`:1034`（EMAIL-REQUEST-VERIFICATION）四处均 `await mailer.isMailReady(appSettings)`；测试 `authPasswordRoutes.test.js:229-298`（env 齐备与 admin 保存后 `mailReady` 恒 false、带 email 被忽略）；前端用户侧 `src/LoginPage.jsx:252`、`src/PasswordRecoveryPage.jsx:59,67-68,137`、`src/components/account/EmailCard.jsx:65,303` 无 diff 且仍只认 `mailReady === true`；本轮无新隐私说明版本 |
| 后台「已配置 / 来源」一致 | PASS | 首页 A10 `mail` 来自 `getMailStatus`（`admin.js:207,227`）；MAIL-TPL-CURRENT 同（`:632`）；邮件区域状态块与表单共用 `MAIL-SET-CURRENT` 的读取视图（`MailArea.jsx:105-130,213-235,748-844`）；前端 `mailCardStatusKey`（`src/utils/overview.js:77-95`）、`mailSettingsHeadState`（`src/utils/mailSettings.js:66-91`）；重拍截图 `home-1280-zh-Hans.png` / `home-1280-en.png`（未配置 + 缺项）、`mail-unconfigured-1280-en.png`、`mail-saved-1280-zh-Hans.png`（已启用 · 使用后台保存的配置）、`mail-server-default-1280-en.png`（已启用 · 使用服务器默认配置）一致 |
| 设置页邮箱卡 / 注册选填邮箱 / 忘记密码表单显隐未被改坏 | PASS | 三个用户侧文件（`EmailCard.jsx`、`LoginPage.jsx`、`PasswordRecoveryPage.jsx`）`git diff` 零输出；后端三入口 503 判据改 `await isMailReady(appSettings)`，`mailReady` 恒 false（测试 `authPasswordRoutes.test.js:559-600,943`） |
| 首页六卡摘要与 A10 字段 | PASS | `src/components/admin/AdminHome.jsx:387-475` 消费 `userCount/newUsers7d/templateCount/publicTemplateCount/announcement/mail/recentAudit/registration`；重拍截图 `home-1280-zh-Hans.png`、`home-375-zh-Hans.png`、`home-1280-en.png` 六卡读数与账号行、最近动态正常 |

---

## §4 审计（检查 4）——PASS

| 登记点 | 结果 | 证据 |
|--------|------|------|
| 写入器白名单与校验器 | PASS | `server/lib/auditLog.js:58-90` 导出 `MAIL_SECURITY_VALUES` 与 `isSmtpHost`（`mailSettings.js:35` 复用同源）；`:107-114` `FIELD_VALIDATORS` 增 `host/port/security/fromMasked/hasPassword`；`:193-200` `AUDIT_DETAIL_KEYS` 增 `mail_settings_updated` 五键与 `mail_settings_cleared` 空表；`AUDIT_FAILURE_TYPES`（`:204-209`）与 `AUDIT_SELF_TYPES`（`:212-224`）未扩；测试 `auditLog.test.js:110-202` |
| enum-pool | PASS | `workspace/01-solution/common-spec/enum-pool.md:506-544` EP-AUDIT-01 表 33 行、去重 33（末 4 行为 `mail_template_reset`、`mail_test_sent`、`mail_settings_updated`、`mail_settings_cleared`）；`:552` 两事件 detail 白名单与「33 值」；EP-MAIL-02（`starttls`/`ssl`）、EP-MAIL-03（`host/from/link_base/password`）定义齐 |
| common-enums | PASS | `common-enums.md:48` EP-MAIL-02 行（两项、不含「不加密」）；EP-MAIL-03 与消费矩阵含两事件（脚本检索命中） |
| select-pool | PASS | `select-pool.md:128-135` SP-12 33 选项、`mail` 分组含两新事件且三语标签与 `audit.event.mail_settings_*` 一致；SP-13（`:142`）注记两事件恒成功；SP-14（`:146-156`）两行标签与 `admin.mail.settings.securityStarttls` / `securitySsl` 三语逐字相同（脚本比对 zh/en/fr 全 True） |
| admin-page 词条与分组 | PASS | `admin-page.md:642-656` 审计 7 键（两事件名 + 五详情键）；`:85` EP-AUDIT-01 33 值；`:264` 八组不变、选项 31→33；`AuditLogCard.jsx:53-56` security 走 SP-14 标签、`src/utils/auditView.js:133-135` 新增 `security` 值类型；三语词典新 78 键与 admin-page 表逐字比对 78/78（脚本 `missing 0 mismatch 0`） |
| P-04 两册 | PASS | `P-04-audit-log.md:95-98` #29/#30 与 33 值、`api-P-04-audit.md:135,249,457-458`；changelog 两册版本行在（`P-04/changelog.md` v1.5、`P-06/changelog.md` v1.2） |
| detail 只记概要 / 测试 | PASS | 保存 detail `{host,port,security,fromMasked,hasPassword}`（`admin.js:819-825`）、清除 `{}`（`:861`）；`host`/`fromMasked` 校验器拒绝非脱敏地址；`adminMailSettingsRoutes.test.js:238-271` 检查 trail 无密码/封套/账号/显示名/链接基址；清除两次只写一条（`:680-722`）；内容没变不写（`:277-315`）；首次保存必写（`:317-346`） |

---

## §5 模板机制回归（检查 5）——PASS

- `git hash-object server/lib/mailTemplates.js` 与 `git rev-parse HEAD:server/lib/mailTemplates.js` 均为 `ad490209f914d85dcb77a1a67876001a865986c0`；`git diff -- server/lib/mailTemplates.js server/lib/mailTemplates.test.js` 零输出，净化白名单、渲染回退与六份默认模板未动。
- `MAIL-TEST`：`server/routes/admin.js:879-920` 仍固定三语测试文案（`server/lib/mailer.js:353-414` `testMailMessage` 纯文本）、同步等结果、失败经 `describeDeliveryError` 脱敏、审计 `{maskedAddress}`；新变化仅为 503 判据改首级与投递解析 `{templates: appSettings}`（`mailer.js:417-425`）；测试 `adminMailSettingsRoutes.test.js:781-812` 断言真实 `isMailConfigured` 与传参；`mailer.test.js` 覆盖 admin 配置覆盖 env 并用于三种发信（定向测试通过）。
- 模板编辑页：`e2e/mail-templates.e2e.js` 第 1 轮迁移保持（返回链接改 `Back to all settings`、编辑器控件按 Subject 所在卡片限定、删除 STATUS mock），本轮无改动（mtime 01:54），脚本报告全部通过。

---

## §6 后台界面（检查 6）——PASS（W-9 范围未登记）

| 项 | 结果 | 证据 |
|----|------|------|
| `/admin` 卡片首页、六卡、摘要、点卡进入、返回入口 | PASS | `src/components/admin/AdminHome.jsx:111-149,202-384,387-475`；`homeCards.js` 六卡顺序/网址/图标；`AreaHead.jsx:20-89`（返回链接为内容区首个可聚焦元素、`h1 tabIndex=-1`、`fromHomeCard` 聚焦标题）；`AdminLayout.jsx:32-58,88-176` 无 Drawer；`src/App.jsx:107-122` 七条路由（`/admin` + 六子路径）不变；`e2e/admin-home.e2e.js` 10 例、`e2e/admin-areas.e2e.js` 5 例；重拍截图 `home-1280-zh-Hans.png`、`home-1280-en.png`、`home-375-zh-Hans.png`（六卡单列、账号行在标题下） |
| 六个区域网址不变 / 无左导航残留 | PASS | `git status` 显示 `OverviewArea.jsx`、`navItems.js`、`navItems.test.js` 已删除；`grep Drawer\|role="navigation"\|aria-current\|navItems\|OverviewArea src/`（排除 `.test.`）零命中；六个区域均使用 `AreaHead`（`UsersArea:261`、`TemplatesArea:147`、`AnnouncementsArea:15`、`AuditArea:14`、`MailArea:190`、`SettingsArea:71`） |
| 手机宽度单列 / 响应式 | PASS | `AdminHome.jsx:209-215` 网格 `xs 1fr / md 1fr 1fr / lg 1fr 1fr 1fr`；重拍截图 `home-375-zh-Hans.png`、`mail-saved-375-en.png`（表单单列）、`mail-test-invalid-375-zh-Hans.png`（按钮通栏）、`mail-server-default-375-zh-Hans.png`；走查 `recheck-r25-log.json` shots 记录 `horizontalOverflow:false`（26 张） |
| 深浅主题与对比度 | PASS | 本轮改动仅 `overflow:visible` 与焦点类（`outlineColor:'primary.main'`，随主题令牌），不涉固定色值；重拍截图均为浅色（`recheck-r25-final-log.json` 未重拍深色）；第 1 轮深色走查截图 `home-dark-1280-en.png` 实看对比正常；第 1 轮走查记录 `review-r25-verify-log.json` 的对比度探针未变 |
| 键盘操作与焦点 | PASS | 第 1 轮 W-4 闭合；重拍 `focusWalk-*` 三个视口的 Tab 顺序、Enter 进入、区域标题聚焦、返回链接 `2px solid` 焦点框、回首页焦点回原卡且环完整；截图 `focus-home-card-clip-1280-en.png`、`focus-return-card-clip-1280-zh-Hans.png`、`focus-next-card-clip-375-en.png` |
| 三语词典键集合一致、可解析 | PASS | 只读脚本：三文件各 **753** 键、键集差 0、空值 0；相对 HEAD 各新增 78（`admin.home.*` 18、`admin.mail.settings.*` 45、`admin.mail.*` 其余 8、审计 7）、移除 9（逐一与设计停用 9 键吻合）；新 78 键与 `admin-page.md` 表逐字匹配 78/78；`audit.event.*` 新两键与 SP-12 三语标签一致 |
| 文案直白、三语、无实现细节词、同名 | PASS | 新 78 键三语齐全；扫描无 API/接口/字段/环境变量/JSON 等实现细节词（仅 `https://` 地址示例与字符数上限的误命中，非实现词）、无感叹号/emoji；状态词「已启用/未启用」「使用后台保存的配置 / 使用服务器默认配置」「邮件功能暂未对用户开放」在首页卡、状态块、表单共用同键（`admin.mail.channelOn/Off`、`sourceAdminShort/EnvShort`、`userNotVisible`；截图 `home-1280-zh-Hans.png`、`mail-saved-1280-zh-Hans.png`、`mail-unconfigured-1280-en.png`）。英文弯撇号间隙为 W-1 既往现象 |
| 走查重拍疑点 | PASS（无新疑点） | `recheck-r25-final-log.json` `errors: []`；走查员疑点 `[]`；第 1 轮重拍日志 `recheck-r25-log.json` 24 条错误均为 `console: Failed to load resource: net::ERR_FAILED`（离线预览下字体等外部资源，非页面脚本错误，见 I-5）。本轮实看重拍截图 17 张：`focus-home-card-clip-1280-en.png`、`focus-return-card-clip-1280-zh-Hans.png`、`focus-next-card-clip-375-en.png`、`focus-home-card-1280-en.png`、`home-1280-zh-Hans.png`、`home-1280-en.png`、`home-375-zh-Hans.png`、`mail-saved-1280-zh-Hans.png`、`mail-server-default-1280-en.png`、`mail-unconfigured-1280-en.png`、`mail-saved-375-en.png`、`mail-test-invalid-1280-en.png`、`mail-test-invalid-375-zh-Hans.png`、`mail-test-valid-1280-zh-Hans.png`、`settings-header-375-admin-en.png`、`settings-375-admin-zh-Hans.png`、`warning-confirm-users-1280-en.png`（另实看第 1 轮深色截图 `home-dark-1280-en.png`） |

---

## §7 端到端测试（检查 7）——PASS（W-3 用例已补）

- `e2e/` 现有 18 个文件 = 17 份规格 + `mocks.js`（设计时 16 文件 + 新增 `admin-home.e2e.js`、`mail-settings.e2e.js`）。
- 迁移清单落实（`git diff --stat -- e2e/`：6 个既有文件改动）：`admin-areas.e2e.js` 重写为六卡首页/六区域带返回与焦点/只拉自身数据/普通用户被送走/邮件状态由 `mail-settings/current` 驱动（5 例）；`mocks.js` `overviewSummary` 换 `mail` 对象并补 `templateCount/publicTemplateCount`、`mailTemplatesCurrent` 换 `mail` 对象、新增 `MAIL_TEST_NOT_CONFIGURED`、`mailSettingsCurrent/Saved/Cleared`、`MAIL_SETTINGS_FIELD_ERROR`、`MAIL_SETTINGS_NO_KEY` 与默认路由（diff 实读）；`mail-templates.e2e.js` 删除 STATUS 路由、返回改 `Back to all settings`、编辑器 Save 按 Subject 所在卡片限定（`:44-50`，8 例不变）；`account-admin.e2e.js` 只改注释并删 `overview` 分支；`announcements.e2e.js` 只改注释；`security.e2e.js` 删三条不再需要的首页预置路由并改注释。
- 新增用例覆盖：`admin-home.e2e.js` **10 例**（六卡读数、快捷入口消失、单复数/空态、邮件四态、站点默认三态、账号行、只请求 A10、加载失败重试、键盘顺序与 Enter/Space、**焦点环 2px 外框 + 卡片 overflow visible**）；`mail-settings.e2e.js` **19 例**（三态与预填、密码框、预校验逐格、八键提交体与 `port` 为数字、字段级 400、整份被拒、保存成功联动与焦点、交叉规则、三种清除、未保存拦截、读取失败、**无效收件地址内联提示且不发请求**、测试成功与 503、500、保存可用条件、手机堆叠）。
- 原有用例按新结构断言，未发现删弱；第 1 轮 W-3 的 E2E 缺口已补（`:654-674`），W-4 视觉缺口已补计算样式断言（`admin-home.e2e.js:289-320`）；脚本报告端到端全部通过（本轮未重跑）。

---

## §8 文档同步（检查 8）——PASS（W-6 闭合；W-9/W-10 未回写；W-8 待主会话）

| 项 | 结果 | 证据 |
|----|------|------|
| 设计文档版本与 INDEX 一致 | PASS | 只读脚本提取 INDEX 文档表 63 行与文件头「版本」比对：57 份吻合；6 个 changelog 文件表头用「文档 … vX」行而非「版本」行，逐一实读 `S-01/changelog.md`（v1.4）、`D-01/changelog.md`（v1.4）、`P-04/changelog.md`（v1.5）、`P-06/changelog.md`（v1.2）、C-01/C-02（v1.1）均与 INDEX 行一致 |
| 计数 | PASS（W-8 留待主会话） | EP-AUDIT-01 33 值/去重 33；EP-MAIL-02 二值、EP-MAIL-03 四值；词典 753×3、新增 78 / 停用 9 / 净增 69；e2e 18 文件；prd 目录 19 文件（`INDEX.md:59` 的「14 篇 PRD + 2 篇横切说明」仍不符，见 W-8） |
| 决策编号连续 | PASS | 全工作区扫描（排除 05-reports）D164~D223 共 60 个全部出现、无缺号；R25 说明 §1.7 D206~D219 与 §2.3 D220~D223 定义齐全；D164 接续自 D163 |
| 实现偏离回写 | 部分（W-9 / W-10） | 主路径契约/加密/判定/审计/词条与设计一致且已在设计文档中成文；两处实现与文档不一致未回写：(a) env 兜底 host 小写化/user 去空白（W-5 修复）→ W-10；(b) `SettingsPage.jsx` 窄屏标题行「管理」按钮与工具条换行 → W-9。另 W-8 的 INDEX 计数/状态与 R25 文档头「设计稿（未实现）」由主会话交付后回填 |

---

## §9 依赖（检查 9）——PASS

- `git diff --name-only -- package.json package-lock.json yarn.lock pnpm-lock.yaml bun.lock server/package.json server/package-lock.json server/bun.lock server/yarn.lock` 输出为空：前后端依赖与锁文件未动，前端零新增依赖。
- `server/lib/mailSettings.js:34` 只引入 `node:crypto`；`admin.js` / `mailer.js` / `backup.js` 新增 import 均为本地模块；`server/lib/auditLog.js` 新增 `node:net`（内置）。
- 后端依赖安全公告扫描 0 条按 ask 告知的脚本检查结果（本轮未重跑扫描）。

---

## §10 隐私边界（检查 10）——PASS

- 面向用户的邮件界面条件未放开：`MAIL_USER_VISIBLE = false`（`mailSettings.js:50`），`isMailReady` 恒 false，STATUS/三入口与前端用户侧三文件行为不变（§3）。
- 新增持久化仅 `app_settings._id='mail_smtp'` 的设计字段与两条审计事件概要 detail；无新集合、无新索引、无 users 子文档变化；`server/index.js`、`server/lib/authGates.js`、`server/package.json`、`server/bun.lock` 无 diff；备份沿用 `app_settings`（`backup.js:38`）；新前端文件 `grep localStorage` 0 命中。
- `server/lib/privacyNotices.js` 零改动（mtime 2026-11-24、版本 `2026.11.1`）；W-6 已同步 `server/.env.example` 与 `README.md` / `deploy/baota/README.md` / `deploy/selfhost/README.md`（说明后台配置优先、env 兜底、用户侧尚未开放、封套随备份、`TOTP_SECRET_KEY` 前置）。

---

## 发现清单（第 2 轮新发现）

### 待确认（WARN，无阻断项）

| 编号 | 问题 | 证据 | 建议 |
|------|------|------|------|
| W-9 | **`src/settings/SettingsPage.jsx` 仍有未登记的 21 行改动**（W-7 处置声明为 6 个文件已恢复 HEAD，实际 5/6）：`<sm` 时把「管理」按钮由工具条移到标题行、工具条加 `flexWrap:'wrap', maxWidth:'100%'`。该文件不在 ask 前端清单内，设计文档未写；与 `S-01-account.md:160` FX-15g（「保留现状不改代码……不为其压缩控件」）及 R25 说明 `:850` §12 #11（「设置页三栏重做不做」）的范围表述相抵。改动来源于第 1 轮重拍发现设置页 375 顶部 `header sw 382 > cw 375` 的既有溢出（`recheck-r25-log.json` `settings375-*`），修复后 `recheck-r25-final-log.json` `settings375-{admin,user}-{zh-Hans,en}` 均 `doc sw/cw 375/375`、`rows [30,80]`、未压缩语言选择器；截图 `settings-header-375-admin-en.png` | `src/settings/SettingsPage.jsx:14-15,49-54,179-198`（`git diff` `+21/-2`，mtime 04:15:49）；`git status --short` 上述 6 文件仅它仍为 `M`；`S-01-account.md:160`；R25 说明 `:850`；`recheck-r25-log.json` / `recheck-r25-final-log.json` | 二选一：① 确认属本轮交付并在 S-01-account §5.0 FX-15g 与 R25 §12 #11 就地注记（说明窄屏「管理」按钮移到标题行、工具条可换行、控件不压缩，普通用户布局不变）并把 `SettingsPage.jsx` 补进本轮改动清单；② 若不属于本轮，恢复 HEAD（但会回到 375 顶部 7px 溢出）并登记为后续事项。不涉接口/数据边界 |
| W-10 | **W-5 修复后的 env 兜底规范化与设计文档所记表达式不一致，文档未回写**：实现把 `SMTP_HOST` 去空白并转小写、`SMTP_USER` 去空白（`mailSettings.js:177,182`），交叉规则对 `previous.settings.host/user` 同样规范化回退比较（`:442-443`）；而 `api-P-06-mail.md:392,395`（§4.1.8 映射表）仍写 host「去首尾空白」、user `SMTP_USER ?? ''`；R25 说明 `:612,615`（§5.1 精确表达式）与 `:695`（§6.1 第 9 步）同；P-06 PRD `:216` 为概括表述未提规范化。行为更稳（避免原样保存被误判为服务器/账号变更），仅是文档滞后 | `server/lib/mailSettings.js:174-182,442-443`；`src/utils/mailSettings.js:229-230`；`workspace/02-detailed/api/P-06-mail/api-P-06-mail.md:392,395`；`workspace/02-detailed/prd/R25-后台重设计与发信服务设计说明.md:612,615,695`；测试 `mailSettings.test.js:212-241`、`adminMailSettingsRoutes.test.js:348-391` | 在 P-06 API §4.1.8 映射表两行与 R25 §5.1 / §6.1 第 9 步补「host 去首尾空白并转小写、user 去首尾空白；交叉规则比较前按同一规范化」（版本号不变、changelog 补一行），或在实现改回文档口径（不推荐，会重现 W-5） |

### 注记（不判级）

| 编号 | 内容 |
|------|------|
| I-4 | `deploy/baota/README.md:159`（`PUBLIC_ORIGIN` 条目）仍写「格式非法……按未配置处理，邮件通道与没配 SMTP 时一样整体收起」——R24 措辞残留；同文件 `:146` 已说明用户侧界面本轮恒不出现，功能无矛盾，建议顺手改为「按未配置处理，发信服务显示未启用」 |
| I-5 | 第 1 轮重拍日志 `recheck-r25-log.json` 的 24 条错误全部是 `console: Failed to load resource: net::ERR_FAILED`（预览环境拦截外部字体等资源），无脚本异常；最终重拍 `recheck-r25-final-log.json` `errors: []`、`shots: []`。重拍只覆盖浅色（无 dark 截图），本轮改动不涉色值（焦点类用 `primary.main`），深色以第 1 轮 `home-dark-1280-en.png` 实看为准 |
| I-6 | `profiles/debate-timer/doc-center.json` 的 mtime 为 2026-12-21 03:53:42（第 1 轮报告 03:47 之后），`git diff` `+12/-6`：P-06 描述改为两级可用性、新增 `P-06-03 发信服务配置` 等，与 AA v1.7 / FL v1.9 / R25 设计一致。本轮复查未改动该文件；但约束要求代码阶段不改动 `doc-center.json`、不运行 `engine-cli doccenter`，请主会话确认该改动为有意同步（并纳入交付提交） |
| I-7 | 第 1 轮 I-2 的行号漂移仍在（设计文档记 `server/routes/auth.js:217,235,863,1032`，实际 `await` 在 `:219,237,865,1034`）；`R25` 说明 `:861` 引 `mailer.js:123` 等为 D3 时点行号。行为一致，属引用级滞后 |

---

## 没验证的内容（第 2 轮）

- **真实 SMTP 投递**：全部测试使用传输桩 / `sendTestMail` 捕获 / fake transport，未连接任何真实 SMTP 服务器；`sendTestMail` 的认证、STARTTLS/SSL 实际握手与失败码未在真实服务商上验证。
- **各家邮件客户端对 HTML 邮件的实际显示**：`mailTemplates.js` 未改、六份默认模板哈希与 HEAD 一致，但未在 Outlook/Gmail/Apple Mail 等客户端实际渲染检查；测试发送邮件为纯文本。
- **真实设备与屏幕阅读器**：仅 Chromium Playwright 视口（375/768/1280）与截图走查，未在真实手机/平板、Safari/Firefox 或屏幕阅读器上测试；重拍截图未含深色主题与法语界面。
- **线上部署**：未访问线上站点、未部署、未做线上只读探测，也未验证生产环境主密钥配置、备份还原后的真实数据库行为。
- **主密钥轮换或丢失后已存密码的解密**：仅在单测与 fake collection 上验证「更换/缺失后读取不可用、重输密码恢复、备份同密钥可解/换密钥不可解」；未在真实 MongoDB 上执行主密钥轮换、备份还原与旧封套解密。
- **全量确定性检查**：按 ask 约定未重跑全量单测、代码规范、构建、端到端、依赖公告扫描（由脚本先行执行并全过）；本轮只运行 12 个相关测试文件（249 通过 / 0 失败）与只读脚本、grep、逐文件实读。
- **正式字体环境**：未访问 Google Fonts / 线上站点，无法实测 Roboto 加载时的渲染；本地回退字体仍见弯撇号空隙（W-1，既往现象不改）。

---

## 本轮亲自执行的命令与输出（第 2 轮）

1. 定向单测（未重跑全量）：
   - 命令：`bun test server/lib/mailSettings.test.js server/lib/mailer.test.js server/routes/adminMailSettingsRoutes.test.js server/routes/adminOverviewRoutes.test.js server/routes/adminMailRoutes.test.js server/routes/authPasswordRoutes.test.js server/lib/auditLog.test.js server/scripts/backup.test.js src/utils/mailSettings.test.js src/utils/overview.test.js src/utils/auditView.test.js src/components/admin/homeCards.test.js`
   - 输出：`249 pass / 0 fail / 1623 expect() calls / Ran 249 tests across 12 files. [14.58s]`
2. 隐私说明与模板回归：
   - `git diff -- server/lib/privacyNotices.js | wc -c` → `0`；`git diff --numstat -- server/lib/privacyNotices.js` → 空；`grep PRIVACY_NOTICE_VERSION server/lib/privacyNotices.js` → `15:export const PRIVACY_NOTICE_VERSION = '2026.11.1';`
   - `git hash-object server/lib/mailTemplates.js` 与 `git rev-parse HEAD:server/lib/mailTemplates.js` → 均 `ad490209f914d85dcb77a1a67876001a865986c0`；`git diff -- server/lib/mailTemplates.js server/lib/mailTemplates.test.js` → 空
3. 依赖与环境：
   - `git diff --name-only -- package.json package-lock.json yarn.lock pnpm-lock.yaml bun.lock server/package.json server/package-lock.json server/bun.lock server/yarn.lock` → 空；`git diff --name-only -- server/index.js server/lib/authGates.js server/package.json server/bun.lock` → 空
   - `git diff` 实读 `server/.env.example`、`README.md`、`deploy/baota/README.md`、`deploy/selfhost/README.md`（W-6 同步核对）
4. 词条与文档只读脚本：
   - 三份 locale 展平：`zh-Hans 753 / en 753 / fr-CA 753`、`parity True`、差集 `0 0`、空值 `[]`、三份均 `added 78 removed 9`；移除 9 键逐一为 `admin.nav.overview/openMenu`、`admin.overview.registration/currentAnnouncement/selfNote/quickLinks`、`admin.mail.channel/channelOffBanner/channelOffHint`；新 78 键与 admin-page 表比对 `missing 0 mismatch 0`；新 78 键实现细节词/感叹号/emoji 扫描仅 `https://` 地址示例与上限数字误命中
   - `enum-pool.md` EP-AUDIT-01 表 `rows 33 unique 33`（`:506-544`）；SP-14 两行与 `admin.mail.settings.securityStarttls/securitySsl` 三语比对 zh/en/fr 全 True；`audit.event.mail_settings_updated/cleared` 三语与 SP-12 一致
   - 决策编号：`D164-D223 present 60 missing []`；R25 文档 D206~D219 全部出现、D220~D223 表格行全部存在
   - INDEX 文档版本：63 行与文件头比对，6 个 changelog 文件表头格式不同已逐一实读确认；`ls workspace/02-detailed/prd/*.md` 19、`find workspace/02-detailed/api -name '*.md'` 20、`ls e2e` 18
   - 改动文件（排除报告）禁用定位类与结论类措辞扫描（正则口径同第 1 轮报告第 5 条）：0 命中
5. 代码扫描与文件状态：
   - `grep -n "console\." server/routes/admin.js server/routes/auth.js server/scripts/backup.js server/lib/auditLog.js server/lib/mailSettings.js server/lib/mailer.js` → admin.js `:49`、auth.js 20 行、backup.js 9 行，`auditLog.js`/`mailSettings.js`/`mailer.js` 零命中
   - `grep -rn "Drawer\|role=\"navigation\"\|aria-current\|navItems\|OverviewArea" src/`（排除 `.test.`）→ 零命中；`grep -rn localStorage` 新前端文件 → 0
   - `find server src e2e -newermt "2026-12-21 03:47:30"` → 5 个恢复文件（03:51:53）、MailArea/mailSettings/utils/AdminHome（03:53:36~45）、测试与 e2e（03:54:10~13）、`SettingsPage.jsx`（04:15:49）；`git status --short <6 个 W-7 文件>` → 仅 `M src/settings/SettingsPage.jsx`；`git diff --stat -- src/settings/SettingsPage.jsx` → `23 ++--`（`+21/-2`）
   - `ls -la .claude/.profile-mounts.json .claude/rules/frontend-rules.md profiles/debate-timer/doc-center.json server/lib/privacyNotices.js` → 前两件 2026-12-19 16:00、doc-center 2026-12-21 03:53:42、privacyNotices 2026-11-24
6. 走查记录实读：`recheck-r25-log.json`（26 shots、24 条 failed-resource console）、`recheck-r25-final-log.json`（`errors: []`、`shots: []`；`mailTestForm-*` 4 项、`focusWalk-*` 3 项、`settings375-*` 4 项、`warningButtons`、`reg-*` 12 项、`localeKeys`）与 `shots/recheck/` 48 张中的 17 张（含第 1 轮深色 1 张）
7. 约束：未提交、未推送 git；未改动 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`、`.zcode-site/`、`site/`、`server/lib/privacyNotices.js`；未运行 `engine-cli doccenter`；未访问线上站点；只追加本报告与 `workspace/INDEX.md` 的门控/验证阶段行

---

## 约束复核（第 2 轮）

- 未提交、未推送 git；未改动 `.claude/` 目录、`profiles/debate-timer/doc-center.json`、`.zcode/` 目录、`.zcode-site/` 既有脚本、`site/` 目录（`git status --short -- site .zcode-site` 零输出）；未运行 `engine-cli doccenter`。
- 未改 `server/lib/privacyNotices.js`（diff 0 字节，版本 `2026.11.1`）。
- 未访问线上站点做探测；未修改业务代码、测试或设计文档（仅追加本报告与 `workspace/INDEX.md` 的门控/验证阶段行）。
- 本报告与新增文案未写入禁用定位类或合规结论类表述（改动文件与报告扫描 0 命中）。
