# P-04 审计日志 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-P-04-audit.md](api-P-04-audit.md) v1.6 |
| 对比基线 | v1.5（2026-12-20，R25 D203） |
| 生成日期 | 2026-12-21（v1.6 行）；2026-12-20（v1.5 行与 v1.4 行）；2026-12-19（v1.3 行）；2026-12-21 补登 v1.5 的 D190 就地注一行 |
| 变更主题 | v1.6【R26】（已实现（2026-12-22 交付，待发版））：事件类型白名单扩值（33→35，站点品牌保存与恢复默认两事件，均恒 success）与 `FIELD_VALIDATORS` +5（两个查询接口请求与响应结构零变更）；v1.5【R25】（已发布（2026-12-21，PR #96））：事件类型白名单扩值（31→33，发信服务配置保存与清除两事件，均恒 success）与 `FIELD_VALIDATORS` +5（两个查询接口请求与响应结构零变更）；v1.5 就地注（2026-12-21）：§3.4 `mailSecurity` 行注记改为已确认——加密方式两项 STARTTLS / SSL、不含「不加密」（D190）；v1.4【R24 追加 D162】：事件类型白名单扩值（30→31，测试发送事件，首个可 failure 的治理触发事件）；v1.3【R24】：事件类型白名单随邮件模板轮扩值（28→30）、EP-IDENT-11 扩 `register`（两个查询接口请求与响应结构零变更）；v1.2【R23】：事件类型白名单随忘记密码轮扩值（23→28）、本人可见类型扩围与脱敏例外（两个查询接口响应结构零变更） |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
| v1.6 | 2026-12-21 | enum_value_added / rule_changed | §3.4、§1.5、§4.1.6、§4.4.2、§4.4.5 | 【R26】（设计稿、未实现；决策 D239/D251，接续自 D242）EP-AUDIT-01 由 33 值扩至 **35** 值：P-08 站点品牌增 `site_branding_updated`（detail 白名单 `nameLength` / `hasLogo` / `color` / `publicBase` / `mode`——内容没有变化的保存不写事件，比较基准为保存前的后台记录，P-08 DA-9）与 `site_branding_cleared`（无 detail，没有后台记录时幂等不写事件）——两事件均恒 success 类，`AUDIT_FAILURE_TYPES` 不扩入。`FIELD_VALIDATORS` 增五校验器：`nameLength`（非负整数）、`hasLogo`（布尔）、`color`（严格 `#rrggbb` 小写）、`publicBase`（复用对外地址来源校验 `isValidPublicOrigin`，`auditLog.js` 新增 resetTokens 导入）、`mode`（EP-BRAND-02，新入池 enum-pool.md v1.8 §3.10）；不记 Logo 图片数据（base64 一律不进审计）与站点名称全文。AUDIT-LIST 的 `type` 筛选值域随之扩展（SP-12 v1.9 同步，增 `brand` 分组）；两个查询接口的请求与响应结构不变；`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null） |
| v1.5 | 2026-12-21 | copy_changed | §3.4 | 【D190 已确认（负责人补充裁定 2026-12-21，版本号不变）】§3.4 枚举表 `mailSecurity` 行注记改为「两项、不含『不加密』——D190 已于 2026-12-21 确认」：加密方式两项 STARTTLS / SSL、不含「不加密」；EP-MAIL-02 取值与 `detail.security` 校验器零变更（Gate 1 第 1 轮 W-3 补登） |
| v1.5 | 2026-12-20 | enum_value_added / rule_changed | §3.4、§1.5、§4.1.6、§4.4.2、§4.4.5 | 【R25】（已发布（2026-12-21，PR #96）；决策 D203）EP-AUDIT-01 由 31 值扩至 **33** 值：P-06 发信服务配置增 `mail_settings_updated`（detail 白名单 `host` / `port` / `security` / `fromMasked` / `hasPassword`，内容没有变化的保存不写事件）与 `mail_settings_cleared`（无 detail，没有后台记录时幂等不写事件）——两事件均恒 success 类，`AUDIT_FAILURE_TYPES` 不扩入。`FIELD_VALIDATORS` 增五校验器：`host`（与 P-06 保存校验同一函数 `isSmtpHost`）、`port`（1–65535 整数）、`security`（EP-MAIL-02）、`fromMasked`（复用脱敏格式正则）、`hasPassword`（布尔）；不记密码（明文、密文、封套）与登录账号。AUDIT-LIST 的 `type` 筛选值域随之扩展（SP-12 v1.7 同步）；两个查询接口的请求与响应结构不变；`AUDIT_SELF_TYPES` 八类不变。§1.5 补登 P-06 上下文行（R24 起即存在、此前漏登） |
| v1.4 | 2026-12-20 | enum_value_added / rule_changed | §3.4、§4.1.6、§4.4.5 | 【R24 追加 D162】EP-AUDIT-01 由 30 值扩至 **31** 值：P-06 MAIL-TEST 增 `mail_test_sent`（result 可为 success/**failure**——首个可 failure 的治理触发事件：投递失败是测试的预期输出而非接口异常，`AUDIT_FAILURE_TYPES` 扩入本事件；detail 只允许 `maskedAddress`，复用既有校验器；不记 reason 与邮件正文——失败摘要在服务端日志）。事件源清单 +1 行（P-06 MAIL-TEST 写入点）；`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null，不属账号安全事件本人视图）；两个查询接口的请求与响应结构零变更。决策 D162，接续自 D159 |

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
| v1.3 | 2026-12-19 | enum_value_added | §3.4、§4.1.6、§4.4.2 | 【R24】EP-AUDIT-01 由 28 值扩至 30 值：P-06 邮件模板管理增 `mail_template_updated`（detail `{type, language, subjectLength, bodyLength}`）、`mail_template_reset`（detail `{type, language}`）——均 success 类、失败侧不设事件（保存失败不落库、恢复默认幂等，P-06 API §9）。新枚举 EP-MAIL-01（mailTemplateType）入池 enum-pool.md v1.5 §3.9；模板语言复用 EP-I18N-01。`FIELD_VALIDATORS` 增 `type`（EP-MAIL-01 二值）/`language`（EP-I18N-01 三值）/`subjectLength`/`bodyLength`（非负整数）四校验器。`AUDIT_SELF_TYPES` 八类不变（模板事件仅管理员面可见）；两个查询接口的请求与响应结构零变更 |
| v1.3 | 2026-12-19 | enum_value_changed | §3.4、§4.4.5 | 【R24】EP-IDENT-11（emailBindAction）扩第三值 `register`：S-01 REGISTER 带 `email` 时在后台投递任务写 `email_bind_requested`（consent `consented`——同意发生在同一注册请求内）、EMAIL-VERIFY 完成注册来源候选时写 `email_bind_completed`（consent 改 `consentOf(候选所属账号)`——单因子化后事件归属账号本身）；沿用既有两事件、不新增类型（enum-pool.md v1.5） |
| v1.2 | 2026-12-19 | enum_value_added | §3.4、§4.1.4、§4.1.6、§4.4.2 | 【R23】EP-AUDIT-01 由 23 值扩至 28 值：新增 `password_reset_issued`（D-01 A8）、`password_reset_email_requested`（S-01，未命中账号不写）、`password_reset_completed`（S-01 完成 + A9 脚本）、`email_bind_requested`、`email_bind_completed`（均 success 类，失败侧不设事件——高熵令牌无暴力面，R23 D98）。`AUDIT_DETAIL_KEYS` 相应增加四行（`maskedAddress`、`action` 白名单见 PRD §3.3 #21~#25；`channel` 键扩值）；`FIELD_VALIDATORS` 相应增加 `maskedAddress`（脱敏格式）、`action`（EP-IDENT-11）校验器，`channel` 校验器取值域扩为 EP-IDENT-06 ∪ EP-IDENT-10。新增枚举 EP-IDENT-10/11 入池 enum-pool.md v1.4 |
| v1.2 | 2026-12-19 | enum_value_added | §3.4、§4.1.4、§4.1.6、§4.4.2 | EP-AUDIT-01 由 23 值扩至 28 值：新增 `password_reset_issued`（D-01 A8）、`password_reset_email_requested`（S-01，未命中账号不写）、`password_reset_completed`（S-01 完成 + A9 脚本）、`email_bind_requested`、`email_bind_completed`（均 success 类，失败侧不设事件——高熵令牌无暴力面，R23 D98）。`AUDIT_DETAIL_KEYS` 相应增加四行（`maskedAddress`、`action` 白名单见 PRD §3.3 #21~#25；`channel` 键扩值）；`FIELD_VALIDATORS` 相应增加 `maskedAddress`（脱敏格式）、`action`（EP-IDENT-11）校验器，`channel` 校验器取值域扩为 EP-IDENT-06 ∪ EP-IDENT-10。新增枚举 EP-IDENT-10/11 入池 enum-pool.md v1.4 |
| v1.2 | 2026-12-19 | rule_changed | §4.1.4、§4.1.6、§4.4.4 | `AUDIT_SELF_TYPES` 由 5 类扩至 8 类（+`password_reset_issued`、`password_reset_completed`、`email_bind_completed`；`password_reset_email_requested` 与 `email_bind_requested` 为请求类噪声不进本人视图）；AUDIT-LOGINS 的 IP 脱敏规则增例外——`password_reset_issued` 为 success 但 IP 属操作者（管理员），按 failure 规则脱敏；IP 记录策略增五个新情境（忘记密码页匿名请求按 `anonymous_attempt`——页面表单前有事前告知；邮件链接完成按所涉账号同意状态；脚本 `system`；签发取管理员同意状态）。两个查询接口的请求与响应结构零变更 |
| v1.1 | 2026-12-19 | enum_value_added | §3.4、§4.1.6 | EP-AUDIT-01 由 20 值扩至 23 值：新增 `announce_published`、`announce_updated`、`announce_withdrawn`（均 success 类）。`AUDIT_DETAIL_KEYS` 相应增加三行——前两类的 detail 白名单为 `level`、`hasLink`、`textLength`、`hasOfflineAt`，`announce_withdrawn` 无专属字段；`FIELD_VALIDATORS` 相应增加 `level`（EP-ANN-01）、`hasLink`/`hasOfflineAt`（布尔）、`textLength`（非负整数）四个校验器。扩展由 P-05 模块声明与调用（P-05 API §4.4.8），本模块的两个查询接口、写入器契约（§4.4.2）与清洗子流程不变 |
| v1.0 | 2026-11-24 | initial | §4.4、§4.3 | R20 新增：写入器契约、AUDIT-LIST / AUDIT-LOGINS 两个只读查询、账号删除清洗与备份恢复孤儿清洗、5 个索引 |

## 逐章对比说明（相对 v1.5）

| 章节 | v1.5 | v1.6 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.5；输入引 P-04 PRD v1.4 与 AA v1.7、P-06 PRD/API v1.2 | 版本 v1.6；状态加 v1.6【R26】设计稿；输入改引 P-04 PRD v1.5、AA v1.8 与 P-08 PRD v1.0 / P-08 API v1.0（D239/D251） | 补充 |
| §1.5 | 七个外部上下文（含 P-06） | 增 P-08 行：品牌配置保存与恢复默认两个写入点 | 补充 |
| §3.4 | 枚举表记 EP-AUDIT-01「33 个取值」 | 改记「**35 个取值**」并指向 PRD v1.5 §3.3 #31~#32；新增 EP-BRAND-02（siteMode）一行 | 补充 |
| §4.1.4 | IP 策略情境 | 不变（`site_branding_*` 沿「管理员操作按操作者同意状态判定」既有情境，无新情境） | 无 |
| §4.1.6 | `AUDIT_EVENT_TYPES` 记 33 值；`AUDIT_DETAIL_KEYS` 含发信服务两行 | 改记 35 值；`AUDIT_DETAIL_KEYS` 增 `site_branding_updated`→`{nameLength, hasLogo, color, publicBase, mode}` 与 `site_branding_cleared`→`{}` 两行；`AUDIT_FAILURE_TYPES` 注记站点品牌两事件恒 success、不扩入 | 补充 |
| §4.4.2 | detail 校验器含发信服务五键 | 增 `nameLength` / `hasLogo` / `color` / `publicBase` / `mode` 五校验器（`publicBase` 复用 `isValidPublicOrigin`） | 补充 |
| §4.4.4 | 本人视图 8 类 | 不变（管理员触发、subject=null；`AUDIT_SELF_TYPES` 不扩） | 无 |
| §4.4.5 | 事件源含 P-06 五行 | 增【R26】2 行（P-08 BRANDING-SAVE / BRANDING-CLEAR 写入点，恒 success） | 补充 |
| 其余各章 | — | 不变（接口路径、请求/响应结构、不变量、错误码、索引均未动） | 无 |

## 逐章对比说明（相对 v1.4）

| 章节 | v1.4 | v1.5 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.4；输入引 P-04 PRD v1.3 与 AA v1.6 | 版本 v1.5；状态加 v1.5【R25】设计稿；输入改引 P-04 PRD v1.4、AA v1.7 与 P-06 PRD/API v1.2（D183/D200/D203） | 补充 |
| §1.5 | 六个外部上下文（无 P-06） | 补登 P-06 行：R24 三个写入点 + R25 两个写入点，白名单与校验器扩展由本模块承载 | 补充（含 R24 漏登的补记） |
| §3.4 | 枚举表记 EP-AUDIT-01「31 个取值」 | 改记「**33 个取值**」并指向 PRD §3.3 #29~#30；新增 EP-MAIL-02（mailSecurity）一行；2026-12-21 就地注：该行注记确认为两项 STARTTLS / SSL、不含「不加密」（D190） | 补充 |
| §4.1.4 | IP 策略情境 | 不变（`mail_settings_*` 沿「管理员操作按操作者同意状态判定」既有情境，无新情境） | 无 |
| §4.1.6 | `AUDIT_EVENT_TYPES` 记 31 值；`AUDIT_FAILURE_TYPES` 含 `mail_test_sent` | 改记 33 值；`AUDIT_DETAIL_KEYS` 增两行；`AUDIT_FAILURE_TYPES` 注记发信服务配置两事件恒 success、不扩入 | 补充 |
| §4.4.2 | detail 校验器含模板四键 | 增 `host` / `port` / `security` / `fromMasked` / `hasPassword` 五校验器与事实源说明 | 补充 |
| §4.4.4 | 本人视图 8 类 | 不变（管理员触发、subject=null；`AUDIT_SELF_TYPES` 不扩） | 无 |
| §4.4.5 | 事件源含 P-06 三行 | 增【R25】2 行（P-06 MAIL-SET-SAVE / MAIL-SET-CLEAR 写入点，恒 success） | 补充 |
| 其余各章 | — | 不变（接口路径、请求/响应结构、不变量、错误码、索引均未动） | 无 |

## 逐章对比说明（相对 v1.3）

| 章节 | v1.3 | v1.4 | 变化性质 |
|------|------|------|---------|
| §3.4 | 枚举表记 EP-AUDIT-01「30 个取值」 | 改记「**31 个取值**」并指向 PRD §3.3 #28；auditEventType 行补 `mail_test_sent`（result 可 success/failure） | 补充 |
| §4.1.4 | IP 策略七行情境 | 不变（mail_test_sent 沿「管理员操作按操作者同意状态判定」既有情境，无新情境） | 无 |
| §4.1.6 | `AUDIT_EVENT_TYPES` 记 30 值；`AUDIT_FAILURE_TYPES` 仅 `login_failed`/`totp_failed` | 改记 31 值；`AUDIT_FAILURE_TYPES` 扩入 `mail_test_sent`（首个由管理员主动触发、可能失败的治理触发事件——投递失败是测试的预期输出）；`AUDIT_DETAIL_KEYS` 增 `mail_test_sent` → `maskedAddress` 行 | 补充 |
| §4.4.2 | detail 校验器含 `maskedAddress` | 不变（`maskedAddress` 校验器 R23 已注册，mail_test_sent 复用，不新增校验器） | 无 |
| §4.4.4 | 本人视图 8 类 | 不变（管理员触发、subject=null，不属账号安全事件本人视图；`AUDIT_SELF_TYPES` 不扩） | 无 |
| §4.4.5 | 事件源含 P-06 两行（SAVE/RESET 写入点） | 增【R24 追加】1 行（P-06 MAIL-TEST 写入点，result 可 failure）；`email_bind_*` 两行的 register 来源注记不变 | 补充 |
| 其余各章 | — | 不变（接口路径、请求/响应结构、不变量、错误码、索引均未动） | 无 |

## 逐章对比说明（相对 v1.2）

| 章节 | v1.2 | v1.3 | 变化性质 |
|------|------|------|---------|
| §3.4 | 枚举表记 EP-AUDIT-01「28 个取值」 | 改记「30 个取值」并指向 PRD §3.3 #26~#27；emailBindAction 行扩 `register`；新增 EP-MAIL-01 与 mailTemplateLanguage（复用 EP-I18N-01）两行 | 补充 |
| §4.1.6 | `AUDIT_EVENT_TYPES` 记 28 值 | 改记 30 值；`AUDIT_DETAIL_KEYS` 注记邮件模板两行；`AUDIT_FAILURE_TYPES` 注记模板两事件恒 success | 补充 |
| §4.4.2 | detail 校验器含 `maskedAddress`/`action` | 增 `type`/`language`/`subjectLength`/`bodyLength` 四校验器 | 补充 |
| §4.4.4 | 本人视图 8 类 | 不变（模板事件不属于账号安全事件，不进本人视图） | 无 |
| §4.4.5 | 事件源 30 行 | `email_bind_*` 两行扩注（register 来源、consent 修订）；增【R24】2 行（P-06 SAVE/RESET 写入点） | 补充 |
| 其余各章 | — | 不变（接口路径、请求/响应结构、不变量、错误码、索引均未动） | 无 |

## 逐章对比说明（相对 v1.1）

| 章节 | v1.1 | v1.2 | 变化性质 |
|------|------|------|---------|
| §3.4 | 枚举表记 EP-AUDIT-01「23 个取值」 | 改记「28 个取值」并指向 PRD §3.3 #21~#25；新增 EP-IDENT-10/11 两行 | 补充 |
| §4.1.4 | IP 策略六行情境 | 增【R23】五情境表（匿名请求/邮件链接完成/脚本/绑定本人/签发） | 补充 |
| §4.1.5 | 服务表六行 | 增 `maskEmail(address)` 一行（实现在 S-01 侧 `resetTokens.maskEmail`，调用点写入前脱敏） | 补充 |
| §4.1.6 | `AUDIT_EVENT_TYPES` 记 23 值、`AUDIT_SELF_TYPES` 5 类 | 改记 28 值、8 类；`AUDIT_DETAIL_KEYS` 注记 `maskedAddress`/`action` | 补充 |
| §4.4.2 | detail 校验器无 `maskedAddress`/`action` | 校验器扩展与 `channel` 取值域并集说明 | 补充 |
| §4.4.4 | 本人视图 5 类、成功事件 IP 完整 | 8 类 + `password_reset_issued` 脱敏例外 + `detail.maskedAddress`/`channel`/`action` 说明 | 修订 |
| §4.4.5 | 事件源 24 行 | 增【R23】6 行（S-01 四写入点 + D-01 A8 + A9 脚本） | 补充 |
| 其余各章 | — | 不变（接口路径、请求/响应结构、不变量、错误码、索引均未动） | 无 |

## 与其他模块的衔接

| 对方模块 | 衔接内容 | 对方文档 |
|---------|---------|---------|
| P-05 站内公告 | 三个写接口在业务写入成功后调用 `recordAudit`；写入器白名单与校验器的扩值由本模块文件承载 | P-05 API v1.0 §4.4.8 |
| S-01 账号与准入 | 【R23】四个写入点（PASSWORD-RESET-REQUEST/COMPLETE、EMAIL-REQUEST-VERIFICATION/VERIFY）调用 `recordAudit`；`maskedAddress` 由其 `maskEmail` 生成；【R24】REGISTER 后台写入点与 EMAIL-VERIFY 单因子化的 consent 修订、`action` 扩 `register` | S-01 API v1.3 §4.4、§4.5 |
| D-01 权限与用户治理 | 【R23】A8 签发与 A9 脚本两个写入点调用 `recordAudit`；【R24】A10 总览的 `recentAudit` 经 AUDIT-LIST 语义只读（pageSize=5） | D-01 API v1.3 §4.4.2 |
| P-06 邮件发送 | 【R24】MAIL-TPL-SAVE/RESET 两个写入点 + 【R24 追加】MAIL-TEST（SMTP 返回后、成败均写）共三个写入点调用 `recordAudit`；【R25】MAIL-SET-SAVE（内容有变化时）与 MAIL-SET-CLEAR（删除了后台记录时）再两个写入点，共**五个写入点**；各轮写入器白名单与校验器的扩值由本模块文件承载（【R25】`MAIL_SECURITY_VALUES` 与 `isSmtpHost` 在本模块定义并导出、P-06 引用） | P-06 API v1.2 §4.4.7 |
| SP-12（选择池） | 管理端「事件类型」筛选下拉的选项随 EP-AUDIT-01 扩至 **33** 值（【R25】`mail` 分组增 `mail_settings_updated`、`mail_settings_cleared`，三语标签设计稿随 D4 词条表定稿；【R23】`recovery` 分组、【R24】`mail` 分组与【R24 追加】`mail_test_sent` 照旧） | select-pool.md v1.7 SP-12（【Gate 1 第 2 轮 I-4】版本引用由 v1.4 更正——v1.5 含 W-1 的三语标签回填；带日期的历史行内 v1.4 引用按追加式惯例保留） |

## 变更类型词汇表

| 变更类型 | 含义 | 需要目标节号 |
|---------|------|------------|
| `initial` | 首次生成 | 否 |
| `interface_added` / `interface_changed` / `interface_removed` | 接口增删改 | 是 |
| `enum_added` / `enum_value_added` / `enum_value_changed` | 枚举增删改 | 是 |
| 其余 | 同引擎 d3-api 分册词汇表 | 是 |

## 版本号规则

次版本（+0.1）随接口契约变化递增；wire 结构出现语义不兼容的变化时升主版本。v1.1 与 v1.2 都是查询值域扩展（新增枚举值）与读取规则补注，响应结构不变，按次版本登记。v1.3、v1.4 与 v1.5 同为查询值域扩展（v1.5 为设计稿），按次版本登记。
