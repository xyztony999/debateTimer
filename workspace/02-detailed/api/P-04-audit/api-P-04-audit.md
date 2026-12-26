# API 设计 — 审计日志（P-04-audit）

| 属性 | 值 |
|------|-----|
| 版本 | v1.7 |
| 日期 | 2026-12-26 |
| 模块编码 | P-04（平台支撑域，无子模块；文件夹 `P-04-audit`） |
| 状态 | 已发布（R20，2026-11-24，PR #91）；v1.1【R21】枚举扩值已发布（2026-12-19，PR #93）；v1.2【R23】增量已发布（2026-12-19，PR #94；邮件通道待启用）；v1.3【R24】增量已发布（2026-12-20，PR #95）；v1.4【R24 追加】增量已发布（2026-12-20，PR #95）；v1.5【R25】增量已发布（2026-12-21，PR #96）；v1.6【R26】增量已发布（2026-12-22，PR #97）——站点品牌两事件；v1.7【R27】已发布（2026-12-26，PR #98）——通行密钥五事件与 `login_succeeded` 的登录方式 |
| 输入 | P-04-audit-log PRD v1.5 + AA v1.8 §2.4.4 + R20 安全与合规设计说明 + 【R23】S-01 PRD v1.2 / S-01 API v1.2 / D-01 API v1.2（决策 D92~D107）+【R24】P-06 PRD v1.1 / P-06 API v1.1（决策 D132/D138/D162）与 S-01 API v1.3（EP-IDENT-11 扩 register，D147）+【R25】P-06 PRD v1.2 §5.9.7 / P-06 API v1.2 §4.4.7（决策 D183/D200/D203）+【R26】P-08 PRD v1.0 §5.8 / P-08 API v1.0 §4.4.7（决策 D239/D251）+【R27】P-04 PRD v1.6 §3.3 #33~#37 与 S-01 API v1.5 §4.5（设计决策 D298；D3 决策 D313——本文 §1.3 PA-10~PA-12 为其模块落点） |
| 功能类型 | 台账类（只增写入加只读查询，无导出；承 PRD 第三部分） |
| 实现索引（规划落点） | `server/lib/auditLog.js`（写入器、IP 策略、脱敏、清洗）、`server/routes/audit.js`（查询接口）、`server/index.js`（挂载与索引）、`server/scripts/backup.js`（纳入备份与恢复清洗） |

> 章节裁剪依据 d3-api 分册裁剪矩阵（台账报表类）：第 1 章必填；第 2 章不适用（单聚合根）；第 3 章必填；第 4 章必填（4.2 简化、4.3 含两个系统子流程）；第 5 章选填（本档给出集合与索引清单）；第 6 章必填。

## 1. 模块设计概述

### 1.1 业务背景及目标

系统对「谁在什么时候登录、谁改了谁的权限」没有任何留痕。本模块提供一条只增的安全与账号事件记录，使管理员能按时间、账号、事件类型回溯安全相关操作，用户本人能在设置页查看自己账号的登录记录。

本模块按 PIPL、GDPR、PIPEDA 关于目的限定、数据最小化、存储限制、访问控制与个人查阅权的共同要求设计，逐条对照见 R20 §3。本文不作合规结论。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | 审计写入器 `recordAudit`（事件类型白名单、专属字段白名单、IP 记录策略、留存到期时间）；两个只读查询接口；账号删除时的日志清洗；备份恢复后的孤儿清洗 |
| 不做什么 | 不定义事件源（由 S-01、D-01、D-02、S-03 在各自的写入点调用写入器）；不提供修改、删除、清空、导出接口；不做防篡改加固；不记录管理员查阅审计日志的行为；不采集 User-Agent；不做 IP 地理解析 |
| 用户类型 | 写入侧为纯技术机制；读取侧：管理员（全量）、注册用户（本人登录记录） |
| 边界注记 | 管理后台的「审计日志」卡只是查阅入口，界面规格见 admin-page PageSpec v1.1；「我的登录记录」见 S-01-account PageSpec |

### 1.3 设计决策

| # | 决策 | 理由 |
|---|------|------|
| PA-1 | 事件类型白名单（EP-AUDIT-01），写入器对白名单外的类型抛错 | 从结构上限定记录范围（R20 D48） |
| PA-2 | 「操作者、所涉账号、专属字段」三元模型；用户名读出时解析，不冗余存储 | 存量最小；账号改名或删除后无需回写（R20 D49） |
| PA-3 | 专属字段按事件类型白名单，写入器无「透传任意对象」入口 | 请求体不可能落入日志 |
| PA-4 | IP 是否记录由调用方以 `consent` 参数显式声明，写入器据此决定 | 把「先告知后收集」的策略集中到一个可单测的函数里（R20 D50） |
| PA-5 | 写入只走 `insertOne`；仅有的两处批量处置封装在具名函数中 | 只增语义（R20 D48） |
| PA-6 | 审计写入失败则当前请求失败 | 留痕是被审计动作的一部分（R20 D64） |
| PA-7 | 留存 184 天（2026-11-24 用户裁决，由 180 天改定）由写入时的 `expireAt` 加 TTL 索引实现；留存期是单一常量 | 调整只改一处（R20 D45） |
| PA-8 | 删除账号时先清洗、后删除；备份恢复后对已不存在的账号重放清洗 | 隐私优先且可重试（R20 D59、D60） |
| PA-9 | 本人视图对失败事件做 IP 脱敏，脱敏读出时计算、不落库 | 失败请求的来源可能是第三方（R20 D58） |
| 【R27】PA-10 | EP-AUDIT-01 扩五个通行密钥事件并定稿字段：`passkey_login_succeeded`（`path`）、`passkey_login_failed`（`reason`）、`passkey_added` / `passkey_removed`（`remaining`）、`passkey_renamed`（`nameLength`）；`FIELD_VALIDATORS` 增 `method`、`path`、`remaining` 三个校验器，`reason` 校验器按事件类型收窄（全局 D313） | 不记凭据标识、公钥与名称全文——凭据只能用来登录，泄露面与口令同级；名称是用户自填内容（S-01 PRD v1.6 §5.15、P-04 PRD v1.6 §3.3 #33~#37） |
| 【R27】PA-11 | `login_succeeded` 的 detail 白名单由空扩为 `method`（EP-IDENT-13：`password` / `passkey`）；R27 之前写入的存量事件没有这个键，读出时不补值、界面按口令登录解读 | 一次登录是「哪一种方式进来的」是回溯时最先要看的事实；R27 之前只有口令一条路（S-01 API v1.5 §4.4「LOGIN」） |
| 【R27】PA-12 | `AUDIT_FAILURE_TYPES` 扩入 `passkey_login_failed`；INV-5 改述为「`failure` 当且仅当类型属于该集合」；`AUDIT_SELF_TYPES` 由 8 类扩为 12 类（通行密钥登录成功与失败、添加、删除），`passkey_renamed` 不进本人视图 | 计数器回退是验证器可能被克隆的信号，本人必须能看到；改名属噪声（P-04 PRD v1.6 §5.5） |

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 审计事件 | 聚合根（不可变事实） | `audit_logs` 集合；每个事件自成一个一致性边界 |
| 留存策略 | 值对象（常量） | `AUDIT_RETENTION_DAYS = 184` |
| 日志清洗 | 子流程（系统处置） | 账号删除清洗、孤儿清洗，见 §4.3 |
| 账号 | 关联领域对象 | 以 `actorUserId`、`subjectUserId` 引用（S-01） |
| 赛制模板 | 关联领域对象 | 以 `detail.templateId` 引用（S-02） |

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| S-01 账号与准入 | 注册、登录、两步验证、隐私同意四个写入点调用 `recordAudit`；【R23】找回与邮箱四个写入点（PASSWORD-RESET-REQUEST、PASSWORD-RESET-COMPLETE、EMAIL-REQUEST-VERIFICATION、EMAIL-VERIFY）；【R27】通行密钥五个写入点（PASSKEY-LOGIN、PASSKEY-VERIFY、PASSKEY-CONFIRM、PASSKEY-REMOVE、PASSKEY-RENAME），白名单扩五事件与三个新键的校验器由本模块承载（§4.4.2、§4.4.5） | 遵奉者（调用写入器） |
| D-01 权限与用户治理 | 治理动作调用 `recordAudit`；删除账号时调用 `scrubUserAuditLogs`；【R23】A8 签发调用；A9 脚本调用 | 遵奉者 |
| D-02 系统配置 | 注册开关 PUT 调用 `recordAudit` | 遵奉者 |
| S-03 模板广场 | 发布、撤回、下架三个写入点调用 `recordAudit` | 遵奉者 |
| 备份脚本 | 纳入 `COLLECTIONS`；恢复后调用 `scrubOrphanAuditLogs` | 遵奉者 |
| P-06 邮件发送 | 【R24】模板保存、恢复默认与测试发送三个写入点调用 `recordAudit`；【R25】发信服务配置的保存与清除两个写入点调用（保存仅在内容确有变化时、清除仅在删除了后台记录时）；两轮的白名单扩值与校验器扩展均由本模块承载（§4.4.2、§4.4.5） | 遵奉者 |
| P-08 站点品牌 | 【R26】品牌配置的保存与恢复默认两个写入点调用 `recordAudit`（保存仅在内容确有变化时、恢复仅在删除了后台记录时）；白名单扩两事件与五校验器由本模块承载（§4.4.2、§4.4.5） | 遵奉者 |
| P-02 接口防护 | 无直接集成；审计取到的 IP 与限流取到的 `req.ip` 同源，前置条件相同（R20 §9.3） | 引用 |

## 2. 跨聚合根设计（裁剪：不适用）

单一聚合根（审计事件），事件之间没有不变量或编排。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 前缀与挂载 | `/api/audit`，在 `server/index.js` 中挂载于 `attachUser` 与门控中间件之后 |
| 路径格式 | 三段式 `/api/audit/<资源>/<操作>`（api-path-rules.md §2 第 2 条） |
| HTTP 方法 | 只有 GET；写入不经过 HTTP，由进程内函数 `recordAudit` 完成 |
| 响应包络 | `{success:true, data}`；失败 `{success:false, message}`（无 `code` 字段，与 admin、gallery 路由一致） |
| 时间戳 | 响应中的 `at` 为 epoch 毫秒；查询参数 `from`、`to` 也为 epoch 毫秒（与既有 `createdAt`、`before` 游标同一口径） |
| 分页 | `page`（从 1 起）加 `pageSize`；响应带 `total` |
| 标识 | 账号 id 以字符串形式返回；已匿名化的事件对应字段为 `null` |

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| `auditLogs` 集合（MongoDB） | 存储 | 5 个索引在启动时创建（§5.3）；TTL 索引的生效条件见 PRD §5.3 |
| `users` 集合 | 只读 | 读出时批量解析用户名；`username` 筛选时查 id；孤儿清洗时比对存在性 |
| `requireAuth`、`requireAdmin` | 组件 | 由 `createAuthMiddleware` 提供，`server/index.js` 注入同一实例 |
| `req.ip` | 运行时 | `trust proxy = 1`；真实客户端 IP 的前置条件见 R20 §9.3 |
| 常量 `AUDIT_RETENTION_DAYS`、`AUDIT_EVENT_TYPES`、`AUDIT_DETAIL_KEYS` | 代码常量 | 不设环境变量 |

### 3.3 权限模型

| 角色 | `GET /api/audit/logs/list` | `GET /api/audit/logins/list` |
|------|---------------------------|----------------------------|
| 管理员 | ✓ 全量 | ✓（管理员自己的登录记录） |
| 注册用户 | ✗ 403 `Admin access required` | ✓ 只返回本人的登录类事件 |
| 访客 | ✗ 401 `Authentication required` | ✗ 401 |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（S-01 API §3.5；两个接口都不在放行清单内） | ✗ 403 `GATE_REQUIRED` |

数据权限：`AUDIT-LOGINS` 不接受任何指定账号的参数，所涉账号恒为 `req.user.id`。

### 3.4 公共规范

**错误码语义表**（本模块全量）：

| HTTP | 触发 | message |
|------|------|---------|
| 400 | `type` 不是 EP-AUDIT-01 的取值 | `Unknown audit event type` |
| 400 | `result` 不是 `success` 或 `failure` | `Unknown audit result` |
| 400 | `from` 不小于 `to`，或二者不是整数 | `Invalid time range` |
| 401 | 匿名调用 | `Authentication required` |
| 403 | 非管理员调用 `logs/list` | `Admin access required` |
| 500 | 数据库异常 | error.message |

**枚举定义**（已登记入池 enum-pool.md，编号如下）：

| 枚举 | 池编号 | 值 |
|------|-----|------|
| auditEventType | EP-AUDIT-01 | 40 个取值：20 个见 PRD §3.3，3 个公告事件见 P-05 API §4.4.8（【R21】），5 个找回与邮箱事件见 PRD §3.3 #21~#25（【R23】），2 个邮件模板事件见 PRD §3.3 #26~#27（【R24】），1 个测试发送事件见 PRD §3.3 #28（【R24 追加】），2 个发信服务配置事件见 PRD §3.3 #29~#30（【R25】），2 个站点品牌事件见 PRD v1.5 §3.3 #31~#32（【R26】），5 个通行密钥事件见 PRD v1.6 §3.3 #33~#37（【R27】） |
| auditResult | EP-AUDIT-02 | `success` / `failure` |
| loginFailureReason | EP-AUDIT-03 | `invalid_credentials` / `account_disabled` |
| totpMethod | EP-IDENT-05 | `code` / `recovery_code` |
| totpChannel | EP-IDENT-06 | `self` / `forced_enrollment` / `admin` / `cli` |
| consentChannel | EP-IDENT-09 | `register` / `login_gate` |
| userRole | EP-IDENT-01 | `admin` / `user`（`role_changed` 与 `registered`、`user_created` 的前后值） |
| 【R23】passwordResetChannel | EP-IDENT-10 | `admin` / `email` / `script`（`password_reset_completed.detail.channel`；`password_reset_issued.detail.channel` 恒 `admin`） |
| 【R23】【R24】emailBindAction | EP-IDENT-11 | `bind` / `change`；【R24】扩第三值 `register`（注册时填写邮箱——`email_bind_requested`、`email_bind_completed` 的 `detail.action`，来源注明，不新增事件类型；enum-pool.md v1.5） |
| 【R24】mailTemplateType | EP-MAIL-01 | `password_reset` / `email_verify`（`mail_template_updated`、`mail_template_reset` 的 `detail.type`；新入池 enum-pool.md v1.5 §3.9） |
| 【R24】mailTemplateLanguage（复用） | EP-I18N-01 | `zh-Hans` / `en` / `fr-CA`（`mail_template_*` 两事件的 `detail.language`，与界面语言同语义） |
| 【R25】mailSecurity | EP-MAIL-02 | `starttls` / `ssl`（`mail_settings_updated` 的 `detail.security`；两项、不含「不加密」——D190 已于 2026-12-21 确认；enum-pool.md v1.7 §3.9） |
| 【R26】siteMode | EP-BRAND-02 | `site` / `app`（`site_branding_updated` 的 `detail.mode`；新入池 enum-pool.md v1.8 §3.10——跨 P-08 / P-07，见 common-enums v1.7 §3） |
| 【R27】loginMethod | EP-IDENT-13 | `password` / `passkey`（`login_succeeded` 的 `detail.method`——建立会话的方式；新入池 enum-pool.md v1.9 §3.1。两步验证页用通行密钥代替口令的登录，第一因子是口令，记 `password`） |
| 【R27】passkeyLoginPath | EP-IDENT-14 | `passwordless` / `second_factor`（`passkey_login_succeeded` 的 `detail.path`——免密登录还是两步验证页；新入池 enum-pool.md v1.9 §3.1） |
| 【R27】passkeyFailureReason | EP-AUDIT-04 | `verification_failed` / `counter_regression` / `account_disabled`（`passkey_login_failed` 的 `detail.reason`；新入池 enum-pool.md v1.9 §3.7。与 `login_failed` 的 EP-AUDIT-03 是两套取值——`reason` 校验器按事件类型收窄，做法同 `channel`） |

**配置项**：无环境变量。留存天数、分页上限为常量（§4.1.6）。

## 4. 聚合根详细设计

### 4.1 领域模型

#### 4.1.1 表结构组合

**audit_logs**（聚合根存储）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | ObjectId | — | 事件 id |
| `type` | string | EP-AUDIT-01 | 事件类型 |
| `at` | Date | 服务端时钟，写入时取值 | 事件时间；排序键 |
| `expireAt` | Date | `at + 184 天` | TTL 字段；不对外返回 |
| `result` | string | EP-AUDIT-02 | 见不变量 INV-5 |
| `actorUserId` | ObjectId 或 null | — | 操作者 |
| `subjectUserId` | ObjectId 或 null | — | 事件所涉账号 |
| `ip` | string 或 null | 完整 IP | 是否记录按 §4.1.4 |
| `detail` | object | 只含白名单键 | 没有专属字段时为 `{}` |
| `anonymizedAt` | Date | 可选 | 仅匿名化后的文档存在 |

示例（一条登录失败事件）：

```json
{
  "_id": { "$oid": "6650f1a2b3c4d5e6f708192a" },
  "type": "login_failed",
  "at": { "$date": "2026-11-24T12:00:00.000Z" },
  "expireAt": { "$date": "2027-05-27T12:00:00.000Z" },
  "result": "failure",
  "actorUserId": null,
  "subjectUserId": { "$oid": "6650f0a1b2c3d4e5f6071829" },
  "ip": "203.0.113.7",
  "detail": { "reason": "invalid_credentials" }
}
```

两个账号 id 字段统一存 ObjectId，可被备份脚本的 `reviveDeep` 往返（键名以 `Id` 结尾）。字段名不得改成以 `Id` 结尾却存放非账号标识的值，否则恢复时会被误转为 ObjectId。

#### 4.1.2 领域对象及角色

审计事件为聚合根，没有域内对象。`detail` 是值对象，随事件不可变。

#### 4.1.3 不变量

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-1 | `type` 属于 EP-AUDIT-01 | `recordAudit` 校验，否则抛错 |
| INV-2 | `expireAt - at` 恒等于 `AUDIT_RETENTION_DAYS` 天 | 写入时计算 |
| INV-3 | `detail` 的键是该 `type` 白名单的子集 | `recordAudit` 校验，否则抛错 |
| INV-4 | 文档写入后不再修改，唯一例外是清洗写入的三个空值与 `anonymizedAt` | 代码库内没有其他针对 `audit_logs` 的更新路径 |
| INV-5 | `result` 为 `failure` 当且仅当 `type` 属于 `AUDIT_FAILURE_TYPES`（`login_failed`、`totp_failed`、`mail_test_sent`；【R27】增 `passkey_login_failed`） | `recordAudit` 校验 |
| INV-6 | 匿名化后的文档 `actorUserId` 与 `subjectUserId` 中指向被删账号的一个为 null，`anonymizedAt` 非空 | `scrubUserAuditLogs` |
| INV-7 | 含 IP 的事件，其 `consent` 实参为 `anonymous_attempt` 或 `consented` | `recordAudit` 按 `consent` 取值，不接受调用方直接传 IP |
| INV-8 | `audit_scrubbed` 事件不含任何账号 id | 调用点传 `subjectUserId: null` |

#### 4.1.4 IP 记录策略

策略集中在写入器内部，调用方只声明情境：

```js
// clientIp(req)：req.ip 去掉 IPv4 映射前缀（"::ffff:203.0.113.7" → "203.0.113.7"）；无值返回 null。

// consentOf(userDoc)：账号已同意当前版本隐私说明返回 'consented'，否则 'not_consented'。
function consentOf(userDoc) {
  return userDoc?.privacy?.version === PRIVACY_NOTICE_VERSION ? 'consented' : 'not_consented';
}

// ipFor(consent, req)：
//   'anonymous_attempt' → clientIp(req)   登录失败、二次验证失败：以登录页表单前的告知覆盖
//   'consented'          → clientIp(req)   操作者或所属账号已同意当前版本
//   'not_consented'      → null            存量用户确认之前
//   'system'             → null            无请求来源（脚本、系统路径）
```

`registered` 与 `privacy_consented` 两个事件在同意落库**之后**才调用写入器，并以 `consent: 'consented'` 声明，因此记 IP。管理员对他人操作时，`consent` 取**管理员**的状态，因为 IP 是请求发起方的数据。

【R23】新增情境的 `consent` 取值：

| 事件 | consent | 理由 |
|------|---------|------|
| `password_reset_email_requested`（PASSWORD-RESET-REQUEST 命中账号） | `anonymous_attempt` | 忘记密码页在表单之前展示隐私说明入口与「提交后会记录请求来源 IP」提示（沿登录页先例，事前告知覆盖）；未命中账号不产生事件 |
| `password_reset_completed`（channel `admin`/`email`，持链接者匿名完成） | `consentOf(目标账号)` | 操作者是匿名持链接者、无其同意记录；IP 归属按所涉账号的同意状态判定（IP 记录的是完成请求发起方的地址） |
| `password_reset_completed`（channel `script`） | `system` | 无请求来源（服务器脚本） |
| `email_bind_requested` / `email_bind_completed` | `consentOf(user)` | 已登录本人操作（受门控保证已同意当前版本，见 S-01 API §3.5） |
| `password_reset_issued`（D-01 A8） | `consentOf(管理员)` | IP 是请求发起方（管理员）的数据 |
| 【R27】`passkey_login_failed`（PASSKEY-LOGIN / PASSKEY-VERIFY，凭据能解析到账号） | `anonymous_attempt` | 登录页在表单之前就有隐私说明入口与「记录登录尝试来源 IP」的提示，通行密钥入口在同一个页面上——事前告知覆盖这一条路径（P-04 PRD v1.6 §5.1）；未命中账号的尝试不写事件，也就没有 IP 可记 |
| 【R27】`passkey_login_failed`（reason `account_disabled`） | `consentOf(账号)` | 验签已经通过，发起请求的就是凭据持有人——同口令登录的「账号已禁用」分支 |
| 【R27】`passkey_login_succeeded`（与随后的 `login_succeeded`） | `consentOf(账号)` | 同 TOTP-VERIFY 的 `totp_succeeded` 与 `login_succeeded`：登录者即账号本人。每把通行密钥都在本人确认现行说明之后登记（S-01 API v1.5 D35），但账号此后可能因说明升版本而欠确认——所以仍按账号当前的同意状态判定，不写死 |
| 【R27】`passkey_added` / `passkey_removed` / `passkey_renamed` | `consentOf(user)` | 已登录本人操作；三个接口或受门控、或只在不再欠 `privacy_consent` 时放行（S-01 API v1.5 §3.5），调用时账号必然已同意当前版本 |

若负责人选择更严格的口径（未确认说明的存量账号，其匿名失败尝试也不记 IP），只需在 `ipFor` 之前加一个判断，调用点不变（R20 §11.1 Q3）。

脱敏函数 `maskIp(ip)`：IPv4 保留前三段，第四段写 `*`；IPv6 保留前四组，后接 `::/64`；`null` 原样返回。只在 `AUDIT-LOGINS` 的读出路径使用。

#### 4.1.5 领域服务

| 服务 | 文件 | 职责 |
|------|------|------|
| `recordAudit(auditLogs, event)` | `server/lib/auditLog.js` | 校验类型与专属字段、取 IP、计算到期时间、`insertOne`；签名见 §4.4.2 |
| `consentOf(userDoc)` | 同上 | 判定账号是否已同意当前版本说明 |
| `clientIp(req)` / `maskIp(ip)` | 同上 | IP 归一与脱敏 |
| 【R23】`maskEmail(address)` | 同上（实现于 S-01 侧令牌工具，`resetTokens.maskEmail`） | 邮箱脱敏：本地部分首字符 + `***` + `@域名`（`alice@example.com` → `a***@example.com`）；供 S-01/D-01 的调用点在写入前生成 `detail.maskedAddress`——库中永无邮箱全文 |
| `scrubUserAuditLogs(auditLogs, userId)` | 同上 | 账号删除清洗，见 §4.3.1 |
| `scrubOrphanAuditLogs(db)` | 同上 | 备份恢复后的孤儿清洗，见 §4.3.2 |
| `toAuditItem(doc, usernames)` / `toLoginItem(doc)` | 同上 | 响应投影 |
| `listAuditLogs(...)` / `listOwnLogins(...)` | `server/routes/audit.js` | 查询组装 |

#### 4.1.6 业务常量

| 常量 | 值 | 说明 |
|------|-----|------|
| `AUDIT_RETENTION_DAYS` | 184 | 留存天数（用户裁决，覆盖任何起算点下的六个自然月） |
| `AUDIT_EVENT_TYPES` | EP-AUDIT-01 的 40 个取值（【R21】增 3 个公告事件；【R23】增 5 个找回与邮箱事件；【R24】增 2 个邮件模板事件；【R24 追加】增 1 个测试发送事件；【R25】增 2 个发信服务配置事件；【R26】增 2 个站点品牌事件；【R27】增 5 个通行密钥事件） | 类型白名单 |
| `AUDIT_DETAIL_KEYS` | 每个类型允许的 `detail` 键 | 见 PRD §3.3 的 `detail` 列；【R23】增 `maskedAddress`、`action`（找回与邮箱五行），`channel` 键的取值域扩 EP-IDENT-10；【R24】增 `mail_template_updated`→`{type, language, subjectLength, bodyLength}`、`mail_template_reset`→`{type, language}` 两行；【R25】增 `mail_settings_updated`→`{host, port, security, fromMasked, hasPassword}`、`mail_settings_cleared`→`{}` 两行；【R26】增 `site_branding_updated`→`{nameLength, hasLogo, color, publicBase, mode}`、`site_branding_cleared`→`{}` 两行；【R27】`login_succeeded` 由 `[]` 改为 `['method']`，增 `passkey_login_succeeded`→`{path}`、`passkey_login_failed`→`{reason}`、`passkey_added`→`{remaining}`、`passkey_removed`→`{remaining}`、`passkey_renamed`→`{nameLength}` 五行 |
| `AUDIT_ADMIN_MAX_PAGE_SIZE` | 100 | 管理员列表分页上限 |
| `AUDIT_SELF_MAX_PAGE_SIZE` | 50 | 本人登录记录分页上限 |
| `AUDIT_SELF_TYPES` | `login_succeeded`、`login_failed`、`totp_succeeded`、`totp_failed`、`recovery_code_used`；【R23】增 `password_reset_issued`、`password_reset_completed`、`email_bind_completed`；【R27】增 `passkey_login_succeeded`、`passkey_login_failed`、`passkey_added`、`passkey_removed` | 本人可见的事件类型（5 → 8，R23 D98；8 → 12，【R27】D298；`password_reset_email_requested` 与 `email_bind_requested` 为请求类噪声，不进本人视图；【R27】`passkey_renamed` 属噪声，同样不进本人视图） |
| `AUDIT_FAILURE_TYPES` | `login_failed`、`totp_failed`；【R24 追加】增 `mail_test_sent`；【R27】增 `passkey_login_failed` | 可取 `failure` 的类型（INV-5；【R23】找回与邮箱五事件恒为 success，无失败侧事件——高熵令牌无暴力面，D98；【R24】邮件模板两事件恒为 success——保存失败不落库、恢复默认幂等；【R24 追加】测试发送可 failure——投递失败是测试的预期输出而非接口异常，D162；【R25】发信服务配置两事件恒为 success——校验不过的保存不落库、清除没有后台记录是幂等重放，不扩入；【R26】站点品牌两事件恒为 success——校验不过的保存不落库、恢复默认没有后台记录是幂等重放，不扩入；【R27】通行密钥登录失败可取 failure——计数器回退是验证器可能被克隆的信号，本人要在登录记录里看到；添加、删除、改名的失败侧不设事件（校验不过不落库），不扩入） |

### 4.2 状态模型

审计事件不可变，只有一条生命周期（PRD §6）：写入 → 到期删除，或所属账号被删除时被删除或匿名化。没有状态字段，没有流转接口。

### 4.3 子流程设计

#### 4.3.1 账号删除清洗 `scrubUserAuditLogs(auditLogs, userId)`

由 D-01 的 `DELETE /api/admin/users/:id` 在删除账号文档之前调用。

```
输入：被删账号 id（ObjectId）
步骤 1  deleteMany({ subjectUserId: userId, type: { $ne: 'user_deleted' } })        → deleted
步骤 2  updateMany(
          { $or: [{ actorUserId: userId }, { subjectUserId: userId }] },
          [{ $set: {
               actorUserId: null,
               subjectUserId: null,
               ip: { $cond: [{ $eq: ['$actorUserId', userId] }, null, '$ip'] },
               anonymizedAt: new Date(),
             } }]
        )                                                                                → anonymized
输出：{ deleted, anonymized }，调用方据此写 audit_scrubbed 事件
```

- 步骤 1 执行后，仍以该账号为所涉账号的文档只剩 `user_deleted`；仍以它为操作者的文档是它对别人做过的事。
- 步骤 2 把两个 id 字段置空。`ip` 只在该账号是操作者时置空；`user_deleted` 的操作者是管理员，其 IP 保留。
- 步骤 2 使用聚合管道更新，为的是 `ip` 的条件判断。
- 幂等：对同一个 id 重复调用，第二次两步都匹配 0 条。

#### 4.3.2 孤儿清洗 `scrubOrphanAuditLogs(db)`

由 `server/scripts/backup.js` 的 `--restore` 在全部集合回放完成后调用。

```
步骤 1  从 audit_logs 收集所有非空的 actorUserId 与 subjectUserId，去重
步骤 2  在 users 中查这些 id 里仍然存在的
步骤 3  对每个已不存在的 id 执行 §4.3.1 的步骤 1、2（不写 audit_scrubbed 事件）
```

- 用途：用一份「账号删除之前」的备份恢复，会让已清洗的标识重新出现；本步骤把它们再清一次。
- 只清理账号 id，不处理 `detail.templateId`（模板不是个人标识）。

### 4.4 接口设计

#### 4.4.1 接口清单

| # | 编码 | 方法 | 路径 | 鉴权 | 用户类型 | 说明 |
|---|------|------|------|------|---------|------|
| 1 | AUDIT-LIST | GET | `/api/audit/logs/list` | requireAuth + requireAdmin | 管理员 | 管理员查阅（筛选、分页） |
| 2 | AUDIT-LOGINS | GET | `/api/audit/logins/list` | requireAuth | 注册用户、管理员 | 本人登录记录 |

没有写接口。写入只通过进程内的 `recordAudit` 完成，HTTP 面无法新增、修改或删除事件。

#### 4.4.2 写入器契约 `recordAudit`（进程内，非 HTTP）

```js
await recordAudit(auditLogs, {
  type,              // EP-AUDIT-01
  result,            // 'success' | 'failure'
  consent,           // 'anonymous_attempt' | 'consented' | 'not_consented' | 'system'
  req,               // Express 请求对象；consent 为 'system' 时可为 null
  actorUserId,       // ObjectId | null
  subjectUserId,     // ObjectId | null
  detail,            // 普通对象，键须在该类型的白名单内
});
```

处理顺序：

1. 校验 `type` 与 `result`（INV-1、INV-5），不满足即抛错。
2. 校验 `detail` 的键（INV-3），出现白名单外的键抛错。值不做转储，调用方传什么存什么，因此调用方只能传 §4.4.5 列出的字段。【R23】字段校验器扩展：`maskedAddress` 须匹配脱敏格式（本地部分首字符 + `***@` + 含点域名）；`action` 取 EP-IDENT-11；`channel` 校验器的取值域扩为 EP-IDENT-06 ∪ EP-IDENT-10（按 `type` 的 detail 白名单各自收窄——`totp_*` 事件走 EP-IDENT-06，`password_reset_*` 事件走 EP-IDENT-10）。【R24】校验器再扩：`type` 取 EP-MAIL-01（二值）、`language` 取 EP-I18N-01（三值）、`subjectLength`/`bodyLength` 为非负整数（P-06 API §4.4.6）。【R25】校验器再扩五键（P-06 API v1.2 §4.4.7，D203）：`host` 为 1–253 字符的点分主机名 / IPv4（各段 1–63 字符、以字母数字起止）或方括号 IPv6 字面量（`isSmtpHost`——与 P-06 保存校验是同一个函数）；`port` 为 1–65535 的整数；`security` 取 EP-MAIL-02；`fromMasked` 须匹配脱敏格式（与 `maskedAddress` 同一正则 `MASKED_ADDRESS_RE`）；`hasPassword` 为布尔。`MAIL_SECURITY_VALUES` 与 `isSmtpHost` 在本文件定义并导出、P-06 的 `mailSettings.js` 引用（沿 `ANNOUNCE_LEVEL_VALUES` 的一处定义先例）——审计能记的值与配置能存的值同源。【R27】校验器再扩三键并收窄一键：`method` 取 EP-IDENT-13（二值）、`path` 取 EP-IDENT-14（二值）、`remaining` 为 0–5 的整数（复用既有的计数校验 `isCount`，`server/lib/auditLog.js:97-99`）；`reason` 校验器按 `type` 收窄——`login_failed` 走 EP-AUDIT-03，`passkey_login_failed` 走 EP-AUDIT-04（做法同 `channel` 的按类型收窄）；`nameLength` 复用既有校验器（非负整数）。
3. 取 IP：`ipFor(consent, req)`。
4. 组装文档：`at = new Date()`，`expireAt = at + AUDIT_RETENTION_DAYS 天`。
5. `insertOne`。失败则异常上抛，由调用方的错误处理返回 500（PA-6）。
6. 不记录任何日志内容；出错时 `console.error` 只带路由名与事件类型。

#### 4.4.3 AUDIT-LIST — GET /api/audit/logs/list

- 鉴权：requireAuth + requireAdmin（401、403）。
- 查询参数：

| 参数 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `page` | 整数 | ≥1，缺省 1 | 页码 |
| `pageSize` | 整数 | 1–100，缺省 20；大于 100 按 100 | 每页条数 |
| `type` | string | EP-AUDIT-01 | 事件类型，单选；缺省为全部 |
| `username` | string | 经 `normalizeUsername` 归一 | 操作者或所涉账号的用户名（精确匹配）；账号不存在时返回空结果 |
| `from` | 整数 | epoch-ms | `at ≥ from` |
| `to` | 整数 | epoch-ms，且大于 `from` | `at < to` |
| `result` | string | EP-AUDIT-02 | 缺省为全部 |

- 处理：组装筛选条件 → `countDocuments` 取 `total` → `find().sort({ at: -1, _id: -1 }).skip().limit()` → 批量解析两个 id 字段的用户名（各一次 `$in` 查询）→ 投影。
- 响应 200：

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "6650f1a2b3c4d5e6f708192a",
        "type": "login_succeeded",
        "result": "success",
        "at": 1763985600000,
        "actor": { "id": "6650f0a1b2c3d4e5f6071829", "username": "alice" },
        "subject": { "id": "6650f0a1b2c3d4e5f6071829", "username": "alice" },
        "ip": "203.0.113.7",
        "detail": {},
        "anonymized": false
      },
      {
        "id": "6650f1a2b3c4d5e6f708192b",
        "type": "user_deleted",
        "result": "success",
        "at": 1763985600000,
        "actor": { "id": "6650f0a1b2c3d4e5f6071828", "username": "boss" },
        "subject": null,
        "ip": "198.51.100.4",
        "detail": {},
        "anonymized": true
      }
    ],
    "total": 128,
    "page": 1,
    "pageSize": 20
  }
}
```

- `actor` 与 `subject`：账号存在时为 `{id, username}`；字段本身为空或账号已不存在时为 `null`。
- `ip`：完整值；未记录时为 `null`。不做脱敏。
- `anonymized`：文档是否带有 `anonymizedAt`。
- `expireAt` 不返回。
- 错误：400（`type`、`result`、时间范围非法）；401；403；500。

#### 4.4.4 AUDIT-LOGINS — GET /api/audit/logins/list

- 鉴权：requireAuth（401）。非管理员也可调用，只见本人的。
- 查询参数：`page`（≥1，缺省 1）、`pageSize`（1–50，缺省 20；大于 50 按 50）。不接受指定账号的参数，传了也忽略。
- 处理：筛选条件恒为 `{ subjectUserId: req.user.id, type: { $in: AUDIT_SELF_TYPES } }`；排序与计数同 AUDIT-LIST。
- 响应 200：

```json
{
  "success": true,
  "data": {
    "items": [
      { "id": "6650f1a2b3c4d5e6f708192c", "type": "login_failed", "result": "failure",
        "at": 1763985540000, "ip": "203.0.113.*", "detail": { "reason": "invalid_credentials" } },
      { "id": "6650f1a2b3c4d5e6f708192a", "type": "login_succeeded", "result": "success",
        "at": 1763985600000, "ip": "2001:db8:1234:5678::/64", "detail": {} }
    ],
    "total": 25,
    "page": 1,
    "pageSize": 20
  }
}
```

- `ip`：`result` 为 `success` 时为完整值；为 `failure` 时为 `maskIp()` 的结果；未记录时为 `null`。【R23】例外：`type === 'password_reset_issued'` 虽为 success，但 IP 是操作者（管理员）的数据而非本人发起，按 `failure` 的规则脱敏显示（D107）。
- `detail.reason` 与 `detail.method` 取 EP-AUDIT-03 与 EP-IDENT-05。本人视图不返回 `attemptedUsername`（该键只在被尝试的账号不存在时出现，本人视图中不会命中）。【R23】本人视图的 `detail.maskedAddress`（找回与邮箱三事件）原样返回——已是脱敏值；`detail.channel` 取 EP-IDENT-10、`detail.action` 取 EP-IDENT-11。【R27】新增四类本人可见事件：`detail.path` 取 EP-IDENT-14、`detail.reason` 取 EP-AUDIT-04、`detail.remaining` 为操作后的通行密钥条数；`login_succeeded` 的 `detail.method` 取 EP-IDENT-13——R27 之前写入的事件没有这个键，界面按口令登录解读。`passkey_login_failed` 为 failure，IP 按既有规则脱敏显示。
- 错误：401；500。参数越界按上限处理，不报 400。

#### 4.4.5 事件源接入清单

各事件源在业务写入成功之后、发送响应之前调用 `recordAudit`。「consent」列的取值方式见 §4.1.4。

| 事件 | 调用点 | actor | subject | consent | detail |
|------|--------|-------|---------|---------|--------|
| `registered` | S-01 REGISTER，建号并写入同意记录之后 | 新账号 | 新账号 | `consented` | `{role}` |
| `privacy_consented` | S-01 REGISTER（紧随 `registered`）或 PRIVACY-CONSENT | 账号 | 账号 | `consented` | `{version, channel}` |
| `login_failed` | S-01 LOGIN 返回 401 的分支 | null | 被尝试的账号（存在时），否则 null | `anonymous_attempt` | `{reason:'invalid_credentials', attemptedUsername?}` |
| `login_failed` | S-01 LOGIN 返回 403（账号禁用）的分支 | 账号 | 账号 | `consentOf(user)` | `{reason:'account_disabled'}` |
| `login_succeeded` | S-01 LOGIN、TOTP-VERIFY、TOTP-RECOVER 建立会话之后；【R27】另有 PASSKEY-LOGIN、PASSKEY-VERIFY | 账号 | 账号 | `consentOf(user)` | `{}`；【R27】起为 `{ method }`——口令登录（含两步验证页的通行密钥路径）为 `password`，免密通行密钥登录为 `passkey` |
| `totp_failed` | TOTP-VERIFY、TOTP-RECOVER 校验失败的分支 | null | 凭据所属账号 | `anonymous_attempt` | `{method}` |
| `totp_failed` | S-01 TOTP-CONFIRM 口令不匹配的分支（绑定确认） | 账号 | 账号 | `consentOf(user)` | `{method:'code'}` |
| `totp_succeeded` | TOTP-VERIFY 校验成功（先于 `login_succeeded`） | 账号 | 账号 | `consentOf(user)` | `{}` |
| `recovery_code_used` | TOTP-RECOVER 校验成功（先于 `login_succeeded`） | 账号 | 账号 | `consentOf(user)` | `{remaining}` |
| `totp_bound` | TOTP-CONFIRM 激活之后 | 账号 | 账号 | `consentOf(user)` | `{channel, rebind, recoveryCodeCount: 10}` |
| `totp_unbound` | TOTP-DISABLE 成功之后 | 账号 | 账号 | `consentOf(user)` | `{channel:'self'}` |
| 【R27】`passkey_login_succeeded` | S-01 PASSKEY-LOGIN 验签通过之后、PASSKEY-VERIFY 验签通过之后（都先于随后的 `login_succeeded`） | 账号 | 账号 | `consentOf(user)` | `{ path }`——免密登录为 `passwordless`，两步验证页为 `second_factor`；不含凭据标识与公钥 |
| 【R27】`passkey_login_failed` | S-01 PASSKEY-LOGIN / PASSKEY-VERIFY 的验签失败、计数器回退分支——凭据能解析到账号时才写（未知凭据、并发未命中、挑战无效、被限流都不写） | null | 凭据所属账号 | `anonymous_attempt` | `{ reason }`——`verification_failed` 或 `counter_regression` |
| 【R27】`passkey_login_failed` | S-01 PASSKEY-LOGIN / PASSKEY-VERIFY 验签通过但账号已禁用的分支 | 账号 | 账号 | `consentOf(user)` | `{ reason: 'account_disabled' }` |
| 【R27】`passkey_added` | S-01 PASSKEY-CONFIRM 写入成功之后 | 账号 | 账号 | `consentOf(user)` | `{ remaining }`——写入后的条数；不含凭据标识、公钥与名称全文 |
| 【R27】`passkey_removed` | S-01 PASSKEY-REMOVE 移除成功之后 | 账号 | 账号 | `consentOf(user)` | `{ remaining }`——移除后的条数；不含凭据标识 |
| 【R27】`passkey_renamed` | S-01 PASSKEY-RENAME 且名称确实变化时（同值重放不写） | 账号 | 账号 | `consentOf(user)` | `{ nameLength }`——新名称去首尾空白后的长度 |
| `totp_reset` | D-01 A7 成功之后；`scripts/reset-totp.js`；【R27】重置自 S-01 API v1.5 起同时清空通行密钥（经 `resetTwoFactor`）——事件不变，不另设事件；【D330】口令重置完成清空通行密钥采用同一写法（见 `password_reset_completed` 两行） | 管理员，脚本时为 null | 目标账号 | `consentOf(admin)`，脚本为 `system` | `{channel}` |
| `user_created` | D-01 A2 | 管理员 | 新账号 | `consentOf(admin)` | `{role}` |
| `role_changed` | D-01 A3，`role` 实际变化时 | 管理员 | 目标账号 | `consentOf(admin)` | `{from, to}` |
| `status_changed` | D-01 A3，`disabled` 实际变化时 | 管理员 | 目标账号 | `consentOf(admin)` | `{from, to}` |
| `password_reset` | D-01 A3，提供了 `password` 时 | 管理员 | 目标账号 | `consentOf(admin)` | `{}` |
| `user_deleted` | D-01 A4，清洗之前写入（随清洗被匿名化） | 管理员 | 目标账号 | `consentOf(admin)` | `{}` |
| `audit_scrubbed` | D-01 A4，清洗之后写入 | 管理员 | null | `consentOf(admin)` | `{deleted, anonymized}` |
| `registration_setting_changed` | D-02 S2，存储值实际变化时 | 管理员 | null | `consentOf(admin)` | `{from, to}` |
| `gallery_published` | S-03 VISIBILITY，`isPublic` 由 false 变 true | 属主 | 模板属主 | `consentOf(属主)` | `{templateId}` |
| `gallery_unpublished` | S-03 VISIBILITY，`isPublic` 由 true 变 false | 属主 | 模板属主 | `consentOf(属主)` | `{templateId, by:'owner'}` |
| `gallery_unpublished` | S-03 GAL-UNPUBLISH，`unpublished` 为 true 时 | 管理员 | 模板属主 | `consentOf(admin)` | `{templateId, by:'admin'}` |
| `template_deleted_by_admin` | D-01 A6 | 管理员 | 模板属主 | `consentOf(admin)` | `{templateId}` |
| 【R23】`password_reset_issued` | D-01 A8（签发成功后） | 管理员 | 目标账号 | `consentOf(admin)` | `{channel:'admin'}` |
| 【R23】`password_reset_email_requested` | S-01 PASSWORD-RESET-REQUEST（命中账号且投递成功/异常后；未命中不写） | null | 命中的账号 | `anonymous_attempt` | `{maskedAddress}` |
| 【R23】`password_reset_completed` | S-01 PASSWORD-RESET-COMPLETE（channel 取令牌子文档的签发通道）；【D330】重置成功同时清空该账号的全部通行密钥（口令验证器绑定不动）——事件类型与 detail 字段不变，不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥 | null（持链接者匿名） | 目标账号 | `consentOf(目标账号)` | `{channel:'admin'\|'email'}` |
| 【R23】`password_reset_completed` | `scripts/reset-password.js`（A9）；【D330】重置成功同时清空该账号的全部通行密钥（口令验证器绑定不动）——事件类型与 detail 字段不变，不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥 | null | 目标账号 | `system` | `{channel:'script'}` |
| 【R23】`email_bind_requested` | S-01 EMAIL-REQUEST-VERIFICATION（投递成功后；投递失败不写）；【R24】S-01 REGISTER 带 `email` 时在后台投递任务中（投递失败不写） | 账号 | 账号 | `consentOf(user)`；【R24】注册路径为 `consented`（同意发生在同一注册请求内） | `{action, maskedAddress}`；【R24】`action` 扩第三值 `register`（EP-IDENT-11 v1.5） |
| 【R23】`email_bind_completed` | S-01 EMAIL-VERIFY（候选转正成功后） | 账号 | 账号 | `consentOf(候选所属账号)`（【R24】单因子化后操作者即控制候选邮箱的人，事件归属账号本身） | `{action, maskedAddress}`；【R24】`action` 同扩 `register` |
| 【R24】`mail_template_updated` | P-06 MAIL-TPL-SAVE（写入成功后） | 管理员 | null | `consentOf(admin)` | `{type, language, subjectLength, bodyLength}`（type 取 EP-MAIL-01、language 取 EP-I18N-01；不记主题与 HTML 正文全文——负面清单「用户内容」，P-06 DA-12） |
| 【R24】`mail_template_reset` | P-06 MAIL-TPL-RESET 且本次调用删除了存储记录（幂等重放不写） | 管理员 | null | `consentOf(admin)` | `{type, language}` |
| 【R24 追加】`mail_test_sent` | P-06 MAIL-TEST（SMTP 调用返回后） | 管理员 | null | `consentOf(admin)` | `{ maskedAddress }`（收件地址按既有脱敏口径；result 随投递结果 success/failure——`AUDIT_FAILURE_TYPES` 扩入，D162；不记 reason 与邮件正文） |
| 【R25】`mail_settings_updated` | P-06 MAIL-SET-SAVE（写入成功后，且内容相对保存前的后台记录确有变化——P-06 DA-19） | 管理员 | null | `consentOf(admin)` | `{ host, port, security, fromMasked, hasPassword }`（保存后的值；`fromMasked` 为发件地址的脱敏形式；**不记密码（明文、密文、封套）与登录账号**——PRD §3.4 负面清单；恒 success） |
| 【R25】`mail_settings_cleared` | P-06 MAIL-SET-CLEAR 且本次调用删除了后台记录（没有后台记录的幂等重放不写） | 管理员 | null | `consentOf(admin)` | `{}`（恒 success） |
| 【R26】`site_branding_updated` | P-08 BRANDING-SAVE（写入成功后，且内容相对保存前的后台记录确有变化——P-08 DA-9） | 管理员 | null | `consentOf(admin)` | `{ nameLength, hasLogo, color, publicBase, mode }`（保存后的值：名称 trim 后长度、是否设置 Logo、生效主色 `#rrggbb`、生效对外地址 origin、形态取值 EP-BRAND-02；**不记 Logo 图片数据与站点名称全文**——PRD v1.5 §3.4 负面清单；恒 success） |
| 【R26】`site_branding_cleared` | P-08 BRANDING-CLEAR 且本次调用删除了后台记录（没有后台记录的幂等重放不写） | 管理员 | null | `consentOf(admin)` | `{}`（恒 success） |

各事件源只调用写入器，不直接操作 `audit_logs` 集合。

#### 4.4.6 校验规则汇总

| 规则 | 位置 | 结果 |
|------|------|------|
| 事件类型在白名单内 | `recordAudit` | 抛错，请求 500 |
| `result` 与 `type` 匹配 | `recordAudit` | 抛错 |
| `detail` 只含白名单键 | `recordAudit` | 抛错 |
| IP 只由 `consent` 决定 | `recordAudit` | 调用方不能直接传 IP |
| `type`、`result` 取值合法 | AUDIT-LIST | 400 |
| `from` 小于 `to` | AUDIT-LIST | 400 |
| `pageSize` 上限 | 两个接口 | 超出按上限 |
| 本人视图不可指定账号 | AUDIT-LOGINS | 参数被忽略 |
| 【R27】`reason` 的取值域按事件类型收窄；`method` / `path` 取 EP-IDENT-13 / EP-IDENT-14；`remaining` 为 0–5 的整数 | `recordAudit` | 抛错，请求 500 |
| 【R27】detail 不含凭据标识、公钥与通行密钥名称全文 | `recordAudit`（白名单之外没有可传的键） | 抛错 |

### 4.5 领域事件与集成

- 无 MQ、无 SSE。审计写入不广播。
- 仓储：`auditLogs` 集合直访（与既有模块一致，无仓储抽象层）。
- 关联域调用：`users` 集合只读（解析用户名、按用户名查 id、孤儿清洗比对）。
- 备份：`COLLECTIONS` 增加 `audit_logs`；`--restore` 末尾调用 `scrubOrphanAuditLogs`。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| `recordAudit` | 进程内函数 | S-01、D-01、D-02、S-03 的写入点 |
| `scrubUserAuditLogs` | 进程内函数 | D-01 A4、`scrubOrphanAuditLogs` |
| `scrubOrphanAuditLogs` | 进程内函数 | `server/scripts/backup.js` |
| `consentOf` | 进程内函数 | 各事件源（S-01 的 `authPolicy` 同步导出 `pendingGates`，二者共用同一版本常量） |
| AUDIT-LIST | HTTP | admin-page PageSpec v1.1 §4.6 |
| AUDIT-LOGINS | HTTP | S-01-account PageSpec §5 |

### 5.2 集合操作清单

| 集合 | 操作 | 位置 |
|------|------|------|
| `audit_logs` | `insertOne` | `recordAudit` |
| `audit_logs` | `countDocuments`、`find` + `sort` + `skip` + `limit` | AUDIT-LIST、AUDIT-LOGINS |
| `audit_logs` | `deleteMany`（条件：所涉账号为被删账号且类型不是 `user_deleted`） | `scrubUserAuditLogs` 步骤 1 |
| `audit_logs` | `updateMany`（聚合管道；条件：操作者或所涉账号为被删账号） | `scrubUserAuditLogs` 步骤 2 |
| `audit_logs` | `aggregate`（取不重复的账号 id） | `scrubOrphanAuditLogs` |
| `users` | `find`（`$in` 批量取用户名或存在性）、`findOne`（按用户名取 id） | 查询接口、孤儿清洗 |

### 5.3 索引

在 `server/index.js` 启动时创建（幂等，与既有 `createIndex` 并列）：

```js
await auditLogs.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 });
await auditLogs.createIndex({ at: -1 });
await auditLogs.createIndex({ type: 1, at: -1 });
await auditLogs.createIndex({ subjectUserId: 1, at: -1 });
await auditLogs.createIndex({ actorUserId: 1, at: -1 });
```

- TTL 索引的生效条件：`expireAt` 为 BSON Date；集合不是固定大小集合；MongoDB 未以 `ttlMonitorEnabled=false` 启动；监视线程约每 60 秒运行一次。
- 查询与索引的对应：无筛选或只有时间范围时用 `{ at: -1 }`；按类型用 `{ type: 1, at: -1 }`；按用户名用 `{ actorUserId: 1, at: -1 }` 或 `{ subjectUserId: 1, at: -1 }`；本人视图用 `{ subjectUserId: 1, at: -1 }`。多条件组合时选其中一个索引，其余条件在扫描中过滤。

## 6. 更新记录

**变更类型词汇表**：`initial` 为首次生成；`interface_added`、`field_added`、`enum_added`、`rule_added`、`event_added` 等按引擎分册。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.7 | 2026-12-26 | rule_changed | 【D330 修订（就地，版本号不变；2026-12-26 负责人裁定，修订 D286）】口令重置完成清空该账号的全部通行密钥（管理员签发、邮件、服务器脚本三条路径沿用 `password_reset_completed`，`channel` 不变；D-01 A3 直接改密沿用 D-01 的 `password_reset`）——事件类型与 detail 字段不变，不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥（沿 `totp_reset` 清空通行密钥的既有写法）。§4.4.5 的 `totp_reset` 与 `password_reset_completed` 两行同步注记；事件类型、detail 白名单与校验器零变更 | §4.4.5 |
| v1.7 | 2026-12-25 | enum_value_added / rule_changed | 【R27】（设计稿、未实现；设计决策 D298 与 D3 决策 D313——PA-10~PA-12 为其模块落点）EP-AUDIT-01 由 35 值扩至 **40** 值：S-01 通行密钥增 `passkey_login_succeeded`（detail 白名单 `path`——免密登录 / 两步验证页）、`passkey_login_failed`（`reason`——验证失败 / 计数器回退 / 账号已禁用；凭据能解析到账号时才写）、`passkey_added` 与 `passkey_removed`（`remaining`——操作后的条数；不记凭据标识、公钥与名称全文）、`passkey_renamed`（`nameLength`）。`login_succeeded` 的 detail 白名单由空扩为 `method`（EP-IDENT-13：口令 / 通行密钥；R27 之前的存量事件没有这个键、读出时不补值）。`FIELD_VALIDATORS` 增 `method`、`path`、`remaining` 三校验器，`reason` 校验器按事件类型收窄（EP-AUDIT-03 / EP-AUDIT-04）。`AUDIT_FAILURE_TYPES` 扩入 `passkey_login_failed`、INV-5 改述为按集合判定；`AUDIT_SELF_TYPES` 8 → 12（通行密钥登录成功、失败、添加、删除；改名不进本人视图）。IP 记录策略增四个情境。AUDIT-LIST 的 `type` 筛选值域随之扩展（选择池 SP-12 v2.0 同步）；两个查询接口的请求与响应结构不变。新枚举 EP-IDENT-13、EP-IDENT-14、EP-AUDIT-04 入池 enum-pool.md v1.9 | §1.3、§1.5、§3.4、§4.1.3、§4.1.4、§4.1.6、§4.4.2、§4.4.4、§4.4.5、§4.4.6 |
| v1.6 | 2026-12-21 | enum_value_added / rule_changed | 【R26】（设计稿、未实现；决策 D239/D251，接续自 D242）EP-AUDIT-01 由 33 值扩至 **35** 值：P-08 站点品牌增 `site_branding_updated`（detail 白名单 `nameLength` / `hasLogo` / `color` / `publicBase` / `mode`——内容没有变化的保存不写事件，比较基准为保存前的后台记录）与 `site_branding_cleared`（无 detail——没有后台记录时幂等不写事件）；两事件均恒 success 类（`AUDIT_FAILURE_TYPES` 不扩入）。`FIELD_VALIDATORS` 增五校验器（`nameLength` 非负整数、`hasLogo` 布尔、`color` 严格 `#rrggbb` 小写、`publicBase` 复用对外地址来源校验 `isValidPublicOrigin`（`server/lib/resetTokens.js:105`，`auditLog.js` 新增该导入）、`mode` 取 EP-BRAND-02）；不记 Logo 图片数据（base64 一律不进审计）与站点名称全文。AUDIT-LIST 的 `type` 筛选值域随之扩展（选择池 SP-12 v1.9 同步，`brand` 分组）；两个查询接口的请求与响应结构不变；`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null）。新枚举 EP-BRAND-02 入池 enum-pool.md v1.8 §3.10（跨 P-08 / P-07，common-enums v1.7 §3） | §3.4、§1.5、§4.1.6、§4.4.2、§4.4.5 |
| v1.5 | 2026-12-21 | copy_changed | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】§3.4 枚举表的 `mailSecurity` 行注记改为「两项、不含『不加密』——D190 已于 2026-12-21 确认」；EP-MAIL-02 取值与 `detail.security` 校验器零变更；M5 自检行按 §6 v1.5 两行（2026-12-20 一行 + 2026-12-21 一行）同步（Gate 1 第 1 轮 W-2） | §3.4、M5 |
| v1.5 | 2026-12-20 | enum_value_added / rule_changed | 【R25】（设计稿、未实现；决策 D203，接续自 D190）EP-AUDIT-01 由 31 值扩至 **33** 值：P-06 发信服务配置增 `mail_settings_updated`（detail 白名单 `host` / `port` / `security` / `fromMasked` / `hasPassword`——内容没有变化的保存不写事件）与 `mail_settings_cleared`（无 detail——没有后台记录时幂等不写事件）；两事件均恒 success 类（`AUDIT_FAILURE_TYPES` 不扩入）。`FIELD_VALIDATORS` 增五校验器（`host` 与 P-06 保存校验同一函数 `isSmtpHost`、`port` 整数、`security` 取 EP-MAIL-02、`fromMasked` 复用脱敏格式正则、`hasPassword` 布尔）；不记密码与登录账号。AUDIT-LIST 的 `type` 筛选值域随之扩展（选择池 SP-12 v1.7 同步）；两个查询接口的请求与响应结构不变；`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null）。§1.5 补 P-06 上下文行（R24 起即存在、此前漏登） | §3.4、§1.5、§4.1.6、§4.4.2、§4.4.5 |
| v1.4 | 2026-12-20 | enum_value_added / rule_changed | 【R24 追加 D162】EP-AUDIT-01 由 30 值扩至 **31** 值：P-06 MAIL-TEST 增 `mail_test_sent`（result 可为 success/**failure**——首个可 failure 的治理触发事件：投递失败是测试的预期输出而非接口异常，`AUDIT_FAILURE_TYPES` 扩入本事件；detail 只允许 `maskedAddress`，复用既有校验器；不记 reason 与邮件正文）。`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null，不属账号安全事件本人视图）。事件源清单 +1 行（P-06 MAIL-TEST 写入点）；两个查询接口的请求与响应结构不变。决策 D162，接续自 D159 |
| v1.3 | 2026-12-19 | enum_value_added | 【R24】EP-AUDIT-01 由 28 值扩至 30 值：P-06 邮件模板管理增 `mail_template_updated`、`mail_template_reset`（detail 白名单 `{type, language, subjectLength, bodyLength}` / `{type, language}` 见 PRD §3.3 #26~#27，P-06 API §4.4.6）。新枚举 EP-MAIL-01（mailTemplateType）入池 enum-pool.md v1.5 §3.9、模板语言复用 EP-I18N-01；EP-IDENT-11（emailBindAction）扩第三值 `register`（注册来源注明——S-01 REGISTER/EMAIL-VERIFY 沿用既有两事件，不新增类型）；`FIELD_VALIDATORS` 增 `type`/`language`/`subjectLength`/`bodyLength` 四校验器。AUDIT-LIST 的 `type` 筛选值域随之扩展（选择池 SP-12 v1.4 同步）；两个查询接口的请求与响应结构不变；本人视图 `AUDIT_SELF_TYPES` 八类不变（模板事件仅管理员面可见） | §3.4、§4.1.6、§4.4.2、§4.4.5 |
| v1.2 | 2026-12-19 | enum_value_added | 【R23】EP-AUDIT-01 由 23 值扩至 28 值：S-01 忘记密码与邮箱绑定增 `password_reset_email_requested`、`password_reset_completed`、`email_bind_requested`、`email_bind_completed`，D-01 增 `password_reset_issued`（detail 白名单见 PRD §3.3 #21~#25）。新增枚举 EP-IDENT-10（passwordResetChannel）、EP-IDENT-11（emailBindAction）入池 enum-pool.md v1.4；`channel` 字段校验器取值域扩为 EP-IDENT-06 ∪ EP-IDENT-10、新增 `maskedAddress` 与 `action` 校验器。AUDIT-LIST 的 `type` 筛选值域随之扩展；两个查询接口的响应结构不变（变更摘要见 changelog.md v1.2） | §3.4、§4.1.4、§4.1.6、§4.4.2 |
| v1.2 | 2026-12-19 | rule_changed | 【R23】本人可见类型 `AUDIT_SELF_TYPES` 5 → 8（+签发/完成/换绑完成；请求类两事件不进本人视图）；本人视图 IP 脱敏规则增例外——`password_reset_issued` 虽为 success 但 IP 属操作者，按 failure 规则脱敏；IP 记录策略增五个新情境（忘记密码页匿名请求 `anonymous_attempt`、邮件链接完成按所涉账号同意状态、脚本 `system`、签发取管理员）；失败侧不设事件（`AUDIT_FAILURE_TYPES` 不变，D98） | §4.1.4、§4.1.6、§4.4.4 |
| v1.1 | 2026-12-19 | enum_value_added | EP-AUDIT-01 由 20 值扩至 23 值：P-05 站内公告新增 `announce_published`、`announce_updated`、`announce_withdrawn` 三个事件（detail 白名单 `level`/`hasLink`/`textLength`/`hasOfflineAt`，由 P-05 的写入点声明）。本模块接口契约不变；AUDIT-LIST 的 `type` 筛选值域随之扩展（选择池 SP-12 同步） | §3.4、§4.1.6 |
| v1.0 | 2026-11-24 | initial | R20 新增模块：审计写入器契约（类型与专属字段白名单、`consent` 决定 IP、184 天到期时间）、两个只读查询接口（管理员全量筛选分页、本人登录记录并脱敏）、账号删除清洗与备份恢复孤儿清洗、5 个索引 | — |

### 模板符合性自检记录（M1~M5）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构完整 | ✅ 1.x、2.x、3.x、4.x、5.x、6.x 齐全；第 2 章裁剪并标注 |
| M2 | 接口路径三段式 | ✅ `/api/audit/logs/list`、`/api/audit/logins/list`（v1.2/v1.3 零新增接口，写入仍走进程内 `recordAudit`；v1.7 同样零新增接口） |
| M3 | 枚举引用有定义 | ✅ EP-AUDIT-01~03、EP-IDENT-01/05/06/09 均已在 enum-pool.md 定义；【R23】EP-IDENT-10/11 与 EP-AUDIT-01 扩值在 enum-pool.md v1.4 定义；【R24】EP-MAIL-01 新入池（v1.5 §3.9）、EP-IDENT-11 扩值与 EP-AUDIT-01 扩至 30 在 v1.5 定义；【R24 追加】EP-AUDIT-01 扩至 **31** 值（mail_test_sent）在 enum-pool.md v1.6 §3.7 定义；【R25】EP-AUDIT-01 扩至 **33** 值（mail_settings_updated / mail_settings_cleared）与 EP-MAIL-02 在 enum-pool.md v1.7 §3.7 / §3.9 定义；【R26】EP-AUDIT-01 扩至 **35** 值（site_branding_updated / site_branding_cleared）与 EP-BRAND-02 在 enum-pool.md v1.8 §3.7 / §3.10 定义；【R27】EP-AUDIT-01 扩至 **40** 值（通行密钥五事件）与 EP-IDENT-13（loginMethod）、EP-IDENT-14（passkeyLoginPath）、EP-AUDIT-04（passkeyFailureReason）在 enum-pool.md v1.9 定义 |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录含本次更新行 | ✅ §6 v1.7 两行（2026-12-25【R27】设计稿 + 2026-12-26 负责人裁定 D330 修订）+ §6 v1.6 一行（2026-12-21【R26】设计稿）+ v1.5 两行 + v1.4 一行 + v1.3 两行；结构化变更摘要见 changelog.md v1.7（含 v1.7 逐章对比说明） |
