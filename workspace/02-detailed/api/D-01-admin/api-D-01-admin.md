# API 设计 — 权限与用户治理（D-01-admin）

| 属性 | 值 |
|------|-----|
| 版本 | v1.5 |
| 日期 | 2026-12-26 |
| 模块编码 | D-01（基础数据域，无子模块；文件夹 `D-01-admin`） |
| 状态 | v1.0 为逆向归档（系统已上线，如实反映现有实现）；v1.1【R20】增量已发布（2026-11-24，PR #91）；v1.2【R23】增量已发布（2026-12-19，PR #94；邮件通道待启用）；v1.3【R24】增量已发布（2026-12-20，PR #95）；v1.4【R25】增量已发布（2026-12-21，PR #96）；v1.5【R27】已发布（2026-12-26，PR #98） |
| 输入 | D-01-user-governance PRD v1.4 + AA v1.7 / FL v1.9 + 现有代码 + R20 安全与合规设计说明 + R23 决策 D83~D91（AA v1.4 更新记录）与 D92~D107（S-01 PRD v1.2 / S-01 API v1.2 更新记录）+【R24】R24 决策 D114~D124（AA v1.6 更新记录）与 D148/D149（本文 DA-14/DA-15 为其模块落点）+【R25】R25 用户裁定 D164 / D165 与设计决策 D185（D-01 PRD v1.4 FR-12）、D204（本文 DA-16 为其模块落点）；P-06 API v1.2 §4.1.8（`getMailStatus`）；【R27】D-01 PRD v1.5（FR-2 / FR-6 / FR-12）与 S-01 API v1.5（D3 决策 D314——本文 DA-17~DA-19 为其模块落点） |
| 功能类型 | 台账（治理台账）+ 主数据治理（承 PRD §7） |
| 实现索引 | server/routes/admin.js、server/lib/authMiddleware.js、server/lib/authPolicy.js、server/lib/session.js、server/lib/configDocs.js:254-266、server/index.js:119-139、src/services/adminService.js；【R20】规划落点 `server/lib/auditLog.js`（`recordAudit`、`scrubUserAuditLogs`）、`src/components/admin/AuditLogCard.jsx`；【R23】规划落点 `server/routes/admin.js` 扩展（A8 签发、A1 脱敏投影）、`server/scripts/reset-password.js` 与 `scripts/lib/resetPasswordAccount.js`（沿 reset-totp.js 先例）；【R25】规划落点 `server/routes/admin.js` 扩展（A10 增 `templateCount` / `publicTemplateCount` 与 `mail` 状态对象——经 P-06 `getMailStatus(appSettings)`，`mailReady` 移除）、`src/services/adminService.js` 与卡片首页组件（D4 细化）；【R27】规划落点 `server/routes/admin.js` 扩展（A1 投影加 `passkeyCount`、A7 改调 S-01 的 `resetTwoFactor`、A10 `selfTotp` 加字段）、`src/services/adminService.js` 与用户表「两步验证」列及首页卡片（D4 细化） |

> 章节裁剪依据 d3-api 分册裁剪矩阵：第 2 章不适用（本域无聚合根、无跨聚合根编排，PRD §6.1）；第 3/4/5/6 章按主数据类保留。系统已上线，v1.0 部分为逆向归档而非新设计；v1.1 的【R20】增量部分为前瞻设计。

## 1. 模块设计概述

### 1.1 业务背景及目标

系统采用轻量 IAM：首个注册用户自动成为管理员，之后管理员在后台治理账号与全部用户的赛制模板（FL 2.3.2.1「用户治理 / 配置治理」）。本模块为治理操作提供 HTTP 接口面：**管理员鉴权链**（谁能调用）+ **用户台账与治理**（清单/创建/禁用/角色/改密/删除）+ **配置治理**（全部用户模板台账/强制删除）。【R20】v1.1 起三件事进入本模块的接口面：治理动作写入审计日志；管理员重置他人两步验证；删除账号时同步清洗审计日志。管理后台另新增「审计日志」卡的查阅入口，其数据与查询接口属 P-04。【R23】v1.2 起增加：管理员为**其他**账号签发一次性密码重置链接（A8，用户裁定 D83——把「设置新口令」的一步交回账号持有人本人）；用户清单返回脱敏邮箱（D87）；服务器脚本 `reset-password.js` 为独管理员的自救通道（不能对自己签发链接，PRD FR-9）。【R24】v1.3 起增加两件：**A10 后台总览聚合**（`GET /api/admin/overview/summary`，只读聚合七项状态——用户数与近 7 天新增、注册开关、当前公告、邮件通道状态、本人两步验证状态、最近 5 条审计事件；用户裁定 D116 的「dashboard 区域」接口面）；**A1 用户清单增邮箱状态**（`emailStatus` 三态 + 待验证地址的脱敏值；修订 R23 D99 的「候选不进管理面」为脱敏形式进入，D133）。【R25】v1.4 起后台改为「卡片首页 + 区域页」（PRD v1.4 FR-12）：`/admin` 是首页，「总览」不再独立成页，但聚合端点 A10 **路径不变**——在它上面为六张卡片补两类字段：赛制模板的总数与公开份数（`templateCount` / `publicTemplateCount`），以及邮件一项由 `mailReady` 布尔换成 P-06 的 `mail` 状态对象（发信服务是否已配置、配置来源、是否对用户开放、未配置原因）。接口面仍是九个 HTTP 端点，不新增治理规则、不写审计（D204）。【R27】v1.5 起三处随通行密钥调整，接口面仍是九个端点：A1 用户清单增 `passkeyCount`，用户表「两步验证」列据此区分「未开启 / 口令验证器 / 通行密钥 / 两者都有」；A7 重置两步验证的前置条件放宽为「口令验证器或通行密钥至少有一样」，重置时一并清空通行密钥；A10 的 `selfTotp` 增 `passkeyCount`。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | `/api/admin/*` 六个既有治理端点【R20：加两步验证重置共七个】【R23：加密码重置链接签发共八个】【R24：加后台总览聚合共九个】；`/api/configurations` 的 admin `ownerId` 代管放行；治理动作后的会话销毁与 SSE 广播；【R20】每个治理动作写一条审计事件；【R20】删除账号时先清洗审计日志；【R23】A1 响应含脱敏邮箱 `emailMasked`；【R23】服务器脚本 `reset-password.js`（非 HTTP，命令行自救通道）；【R24】A10 总览聚合（只读，数据全部来自各域既有读取语义）与 A1 的 `emailStatus`/`emailPendingMasked`；【R25】A10 扩展为后台首页聚合——增 `templateCount` / `publicTemplateCount` 与 `mail` 状态对象（取代 `mailReady`），端点数不变；【R27】A1 响应增 `passkeyCount`、A7 的前置条件与清除范围随通行密钥调整、A10 的 `selfTotp` 增 `passkeyCount`——端点数仍不变 |
| 不做什么 | 注册/登录/登出端点（S-01）；注册开关的存储语义（D-02-settings，端点挂在同一 admin 路由）；模板的常规 CRUD 读写（S-02，本域只有台账与强制删除）；广场下架（S-03，管理页复用 `POST /api/gallery/:id/unpublish`）；【R20 修订】审计日志的存储与查询接口（P-04；本域只调用写入器与清洗函数）；【R20】两步验证的绑定与登录校验（S-01）；管理员代管编辑他人模板的审计（S-02 保存路径，本轮不改）；【R23】不能对自己签发重置链接（自己忘记口令走服务器脚本）；【R23】【R24 修订】不返回任何完整邮箱地址（清单只有脱敏值；「验证中」候选自 v1.3 起以**脱敏形式**出现在 A1 的 `emailPendingMasked`，完整地址仍然任何接口都不返回——修订 R23 D99）；【R24】邮件模板的管理端点（P-06 API，三端点挂同一 admin 路由但契约归 P-06-mail 文档）；总览不做任何写操作、不落任何聚合快照（只读实时聚合）；【R25】首页聚合同样只读、不写审计；发信服务的配置、两级判定与审计事件属 P-06，本域只在 A10 里读取其状态对象，不直接读 `_id='mail_smtp'`、不自行判定；【R27】通行密钥的登记、认证与本人管理（S-01）——本域只读账号文档里 `passkeys` 的条数，不返回他人通行密钥的名称、凭据标识与公钥，也不提供管理员查看或管理他人通行密钥的清单 |
| 用户类型 | 管理员（唯一调用方）；注册用户为被治理对象 |

### 1.3 设计决策

| # | 决策 | 依据（代码） |
|---|------|-------------|
| DA-1 | 鉴权 = 会话有效 + `role==='admin'`，两层中间件在路由工厂内 `router.use(requireAuth, requireAdmin)` 整体挂载，非逐端点装饰 | server/routes/admin.js:82、server/lib/authMiddleware.js:36-57 |
| DA-2 | 禁用用户的会话双保险失效：加载时检查 `user.disabled`（挂载即失效）+ 治理动作主动 `destroyUserSessions`（即时清库） | server/lib/authMiddleware.js:20、server/routes/admin.js:202-204,233 |
| DA-3 | 「最后一名可用管理员」保护统一以 `countAdmins(excludeId)` 实现（排除目标后可用管理员仍 ≥1），覆盖禁用/降级/删除三处 | server/routes/admin.js:104-110,172-174,180-182,228-230 |
| DA-4 | 管理员代管 = `ownerId` 查询参数放行（`resolveOwnerId`），模板不复制给管理员、不产生归属变更 | server/lib/authPolicy.js:25-30、server/routes/configurations.js:47-49,66-68,90-92,133-135,163-165 |
| DA-5 | 删除用户级联物理删除其全部 configurations，并 `sse.broadcast({ownerId})` 通知各端台账刷新 | server/routes/admin.js:233-236 |
| DA-6 | 错误响应统一 `{success:false, message}`，不含 `code` 字段（与 configurations 路由的错误体不同，后者可含 code） | server/routes/admin.js:13-19 |
| 【R20】DA-7 | 治理动作在业务写入成功后调用 `recordAudit`；同值重写不产生事件；写入失败则请求 500 | R20 D64；P-04 API §4.4.2、§4.4.5 |
| 【R20】DA-8 | 删除账号的执行顺序改为：写 `user_deleted` → 清洗审计日志 → 写 `audit_scrubbed` → 销毁会话 → 级联删除模板 → 删除账号 → 广播 | R20 D59；P-04 PRD §5.4 |
| 【R20】DA-9 | 两步验证重置复用 S-01 导出的 `removeTotp`（移除 `totp` 子文档并销毁目标全部会话），不能对自己执行 | R20 D57；S-01 API v1.1 §5.1 |
| 【R20】DA-10 | A1 响应追加布尔字段 `totpEnabled`，不暴露两步验证的其他字段 | 管理页据此显示状态列与「重置两步验证」按钮 |
| 【R23】DA-11 | A8 只写目标账号的 `passwordReset` 子文档（tokenHash/channel/expiresAt），响应一次性返回明文链接；签发不改口令、不销毁会话——完成侧语义属 S-01（S-01 API v1.2 PASSWORD-RESET-COMPLETE） | R23 D83/D90/D93；沿 R20 两步验证重置先例（DA-9）：不能对自己签发 |
| 【R23】DA-12 | A1 响应追加 `emailMasked`（string 或 null），读出时经 `maskEmail()` 脱敏、不落库；任何管理接口不返回完整地址 | R23 D87/D99/D105 |
| 【R23】DA-13 | 服务器脚本 `reset-password.js` 与 A8 共用令牌/哈希工具与审计事件（channel `script`、consent `system`），交互输入新口令（不回显、不进 argv） | R23 D92/D98；沿 `reset-totp.js` 先例 |
| 【R24】DA-14 | A1 响应追加 `emailStatus`（EP-IDENT-12：`unbound`/`pending`/`verified`——email 子文档不存在为 unbound、emailPending 存在为 pending、email 存在为 verified）与 `emailPendingMasked`（候选地址的脱敏值或 null）；**待验证候选以脱敏形式进管理面**（修订 R23 D99） | R24 D133/D148；用户表「邮箱状态」列（未绑定/待验证/已验证）数据源；完整地址仍任何接口不返回 |
| 【R24】DA-15 | A10 总览为**单端点实时聚合**（`GET /api/admin/overview/summary`）：七项数据全部经各域既有读取语义现查（users 计数×2、app_settings 开关单例、P-05 ANN 读取语义、`isMailReady`、本人 totp、P-04 AUDIT-LIST 语义 pageSize=5），**不落任何聚合快照、不写审计**（只读） | R24 D122/D149；单端点避免客户端五端点拼装；量级（社团规模）下并行查询毫秒级 |
| 【R25】DA-16 | A10 在既有端点上为卡片首页扩展（路径与端点编码不变）：① 新增 `templateCount`（全部赛制模板）与 `publicTemplateCount`（其中广场可见的份数）——`configurations` 两次 `countDocuments`，公开与否沿 `isPublic` 布尔的既有语义；② `mailReady` 布尔由 `mail` 状态对象取代——`{configured, source, userVisible, missing}` 经 P-06 进程内 `getMailStatus(appSettings)` 取得（第一级：发信服务已配置；来源；第二级：对用户开放；未配置原因类别），本域不判定、不直接读发信服务配置文档。仍然只读、不写审计、任一来源失败整体 500 | R25 D185/D204；D-01 PRD v1.4 FR-12「卡片摘要的数据」；P-06 API v1.2 §4.1.8 / §4.4.12；P-06 PRD v1.2 §7（`mailReady` 只表示对用户开放，不能再用它表示通道状态） |
| 【R27】DA-17 | A1 响应追加 `passkeyCount`（0–5 的整数）：账号文档里 `passkeys` 数组的长度，不存在为 0；不返回通行密钥的名称、凭据标识与公钥 | D-01 PRD v1.5 FR-2；S-01 API v1.5 §4.1（`passkeys` 七字段）。用户表「两步验证」列与「重置两步验证」入口的可用性据此判定。全局 D314 |
| 【R27】DA-18 | A7 的前置条件由「目标已开启两步验证」放宽为「口令验证器已开启，或通行密钥至少有一条」，两者都没有才 400（message 不变）；执行改调 S-01 导出的 `resetTwoFactor`——移除口令验证器、整体移除通行密钥、销毁该账号全部会话；审计事件仍是 `totp_reset` | D-01 PRD v1.5 FR-6；S-01 PRD v1.6 D299（现判定 `server/routes/admin.js:507-513`，现函数 `server/lib/totpStore.js:68-72`） |
| 【R27】DA-19 | A10 的 `selfTotp` 由 `{ enabled }` 扩为 `{ enabled, passkeyCount }`（加字段，不删字段） | D-01 PRD v1.5 FR-12；首页「本人两步验证状态」要同时说明口令验证器是否开启与通行密钥有几条 |

### 1.4 领域对象总览

本域**无聚合根**（PRD §6.1）：治理操作直接作用于两个关联领域对象——

| 对象 | 归属域 | 本域读写面 |
|------|--------|-----------|
| User（账号实体） | S-01 账号与准入 | 治理字段 `role`/`disabled`、`passwordHash`、清单投影、删除 |
| Configuration（赛制模板） | S-02 赛制模板管理 | 全量只读台账（`toAdminListItem` 投影）、强制删除 |

无子流程。治理台账视图（用户清单/模板清单）为过程数据（P2 展示投影），不持久化（PRD §6.2/§6.5）。

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| S-01 账号与准入 | 遵奉 users 集合与用户名/密码校验函数（normalizeUsername/validateUsername/validatePassword）；本域写治理字段 | OHS（消费方） |
| S-02 赛制模板管理 | 台账投影 + 按 id 强制删除；常规 CRUD 留在 S-02 上下文 | OHS（消费方） |
| D-02 系统配置 | 同一 admin 路由挂载 settings 端点（见 api-D-02-settings.md），本文档不重复 | 遵奉者 |
| C-02/P-01（SSE 通道） | 治理动作经 `sse.broadcast` 发 `change` 事件 | PL（发布方） |
| 【R20】P-04 审计日志 | 本域各治理动作调用 `recordAudit`；删除账号时调用 `scrubUserAuditLogs`；管理页的审计日志卡调用 P-04 的查询接口 | 遵奉者 |
| 【R20】S-01 账号与准入（两步验证） | 两步验证重置调用 S-01 导出的 `removeTotp`；【R27】自 v1.5 起改调 `resetTwoFactor`（同时清空通行密钥），A1 与 A10 另读取账号文档里 `passkeys` 的条数 | 遵奉者 |
| 【R25】P-06 邮件发送 | A10 经进程内 `getMailStatus(appSettings)` 读取发信服务的两级状态与来源（`mail` 状态对象）；本域不直接读 `_id='mail_smtp'`、不判定通道状态 | 遵奉者 |

## 2. 跨聚合根设计

不适用——本域无聚合根（见 1.4），无跨聚合根编排。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 路径格式 | `/api/admin/<resource>`（两段式：挂载前缀 `/api/admin` + 资源段；id 类操作 `/api/admin/<resource>/:id`）。【R20】新增端点一律三段式 `/api/admin/<资源>/<操作>`（api-path-rules.md §2 第 2 条） |
| HTTP 方法 | GET（台账）/ POST（创建）/ PATCH（部分更新，三组字段可选）/ DELETE（删除）；【R20】POST（两步验证重置） |
| 响应包络 | 成功 `{success:true, data?, message?}`；失败 `{success:false, message}`（无 `code` 字段，DA-6） |
| 时间戳 | epoch 毫秒（`Date.now()`），如 `createdAt`/`updatedAt` |
| 认证 | 会话 cookie `dt_session`（env `SESSION_COOKIE_NAME`），sha256 哈希后在 sessions 集合匹配未过期会话并加载未禁用用户（server/lib/authMiddleware.js:5-25） |
| 权限守卫 | 路由级 `router.use(requireAuth, requireAdmin)`：未认证 401 `Authentication required`；已认证非 admin 403 `Admin access required`（server/routes/admin.js:82、authMiddleware.js:41-43,52-54） |
| 会话参数 | TTL 默认 30 天（env `SESSION_TTL_MS`）；httpOnly + sameSite 默认 lax（env `COOKIE_SAMESITE`）+ 生产或 `COOKIE_SECURE=true` 时 secure（server/lib/session.js:3-28） |
| 前端协同 | axios 401 拦截器跳 `/login?next=`（公共路径 /login、/display、/gallery 除外，src/services/apiClient.js:21-30）；`/admin` 路由 `ProtectedRoute adminOnly` 非 admin 重定向首页（src/components/ProtectedRoute.jsx:18-20） |

### 3.2 依赖与约束

| 依赖 | 说明 |
|------|------|
| 集合 | `users`（S-01 上下文）、`configurations`（S-02 上下文）、`sessions`（平台托管） |
| 校验函数 | server/lib/password.js:6-22（用户名 `^[a-z0-9_]{3,32}$`、密码 8–200 字符），与 S-01 注册端点同一套 |
| SSE Hub | `sse.broadcast`（P-01，server/lib/sseHub.js:17-34） |
| 量级约束 | 社团规模（十至百级），全量清单无分页（PRD N1） |
| 【R20】P-04 auditLog | `recordAudit`（写入事件）、`scrubUserAuditLogs`（删除账号时清洗）、`consentOf`（管理员的同意状态，决定事件是否记 IP） |
| 【R20】S-01 `removeTotp` | 两步验证重置：移除 `totp` 子文档并销毁目标全部会话；【R27】自 v1.5 起改名并扩展为 `resetTwoFactor`——同一次 `$unset` 连 `passkeys` 一起整体移除 |

### 3.3 权限模型

| 角色 | 可调用端点 | 数据权限 |
|------|-----------|---------|
| admin | 本模块全部端点（A1~A7） | 全量（全部用户、全部用户模板） |
| 注册用户 | 无（403） | — |
| 访客 | 无（401） | — |

代管放行（在 S-02 的 configurations 路由内，非本模块端点）：admin 携带 `ownerId` 查询参数时代管读写；非 admin 携带 `ownerId` 一律 403（configurations.js:47-49,66-68,90-92,133-135,163-165）。会话级操作（session/command/signal）不允许代管——admin 亦须为归属人本人（configurations.js:238-256 `findOwnConfig`）。

### 3.4 公共规范

- 错误消息为英文机器串（如 `Cannot disable the last admin`），前端直显或经 toServiceError 包装（src/services/adminService.js:32-40）。
- `toAdminUser` 投影 = `publicUser`（{id, username, role}，authPolicy.js:42-51）+ `disabled` + `createdAt`（admin.js:21-27）。【R20】v1.1 追加布尔字段 `totpEnabled`（取 `Boolean(user.totp?.enabled)`）；不返回两步验证的其他字段。【R23】v1.2 追加 `emailMasked`（string 或 null）：有 `email` 子文档时为 `maskEmail(address)`（`a***@example.com` 形式），否则 null——完整地址不进入本域任何响应；【R24 修订】v1.3 追加 `emailStatus`（EP-IDENT-12）与 `emailPendingMasked`（有 `emailPending` 子文档时为 `maskEmail(pending.address)`，否则 null）——「验证中」候选自 v1.3 起以脱敏形式出现在响应里（修订 R23 D99 的「候选不出现在响应里」，D148）。【R27】v1.5 追加 `passkeyCount`（0–5 的整数，DA-17）。
- 【R23】`maskEmail(address)`：本地部分取首字符 + `***` + `@` + 域名（如 `alice@example.com` → `a***@example.com`）；实现置于 S-01 侧令牌工具（`resetTokens.maskEmail`，S-01 API v1.2 §4.1），本域调用。
- `toAdminListItem` 投影 = {id, name, ownerId, ownerUsername, createdAt, updatedAt, shareEnabled, shareToken（仅 shareEnabled 时为真实 token，否则 null）, isPublic}（server/lib/configDocs.js:254-266）。
- 枚举定义（已入池，引用 workspace/01-solution/common-spec/enum-pool.md，编号如下）：
  - `role`: EP-IDENT-01——`admin` / `user`（写入口仅接受 `admin`，其余值一律落 `user`，admin.js:125）
  - `disabled`: EP-IDENT-03——`true` / `false`（两态开关，无状态机）
  - 【R20】审计事件类型: EP-AUDIT-01——本域产生 `user_created`、`role_changed`、`status_changed`、`password_reset`、`user_deleted`、`audit_scrubbed`、`template_deleted_by_admin`、`totp_reset`；【R23】增 `password_reset_issued`（A8）；脚本经 `password_reset_completed`（channel `script`）
  - 【R20】两步验证渠道: EP-IDENT-06——A7 固定写 `admin`
  - 【R23】重置通道: EP-IDENT-10——A8 固定写 `admin`（签发）；`passwordReset.channel` 子文档同值
  - 【R24】邮箱状态: EP-IDENT-12——`unbound` / `pending` / `verified`（A1 的 `emailStatus` 投影；语义归属 S-01 的 email/emailPending 子文档，D-01 读出时派生）
  - 【R25】配置来源（复用）: EP-IDENT-04——`env` / `admin`（A10 的 `registration.source` 与 `mail.source` 是同一枚举：后台单例优先、环境变量兜底）
  - 【R25】发信服务未配置原因类别: EP-MAIL-03——`host` / `from` / `link_base` / `password`（A10 的 `mail.missing`，只读展示；语义与判定归 P-06）
- 【R20】本域新增端点的失败包络沿用 `{success:false, message}`，不加 `code` 字段（DA-6）。

## 4. 聚合根详细设计（无聚合根模块的接口归档）

> 本域无聚合根（1.4）。4.1 记录被治理对象的字段引用；4.2/4.3 不适用；4.4 承载接口详情；4.5 记录 SSE 集成。

### 4.1 领域模型（关联对象字段引用）

| 对象（集合） | 本域涉及字段 | 类型/约束 |
|-------------|-------------|----------|
| User（users） | `_id`（ObjectId）、`username`（唯一索引，S-01 建）、`passwordHash`（bcrypt 12 轮）、`role`（枚举 role）、`disabled`（布尔，缺省 false）、`createdAt`（epoch ms） | server/routes/admin.js:139-145、server/index.js:104 |
| Configuration（configurations） | `_id`、`ownerId`、`name`、`shareEnabled`、`shareToken`、`isPublic`、`createdAt`/`updatedAt` | server/lib/configDocs.js:254-266 |
| 不变量 | INV-1 任意时刻存在 ≥1 名可用管理员（`role:'admin' && disabled !== true`，由 countAdmins 守卫）；INV-2 不可禁用/删除操作者本人 | server/routes/admin.js:104-110,168-170,219-221 |
| 【R20】User 上的 `totp` 子文档 | `enabled`（经 A1 以 `totpEnabled` 暴露） | 本域只做整体移除（A7），不读取也不修改其中的密文 |
| 【R27】User 上的 `passkeys` 数组 | 数组长度（经 A1 与 A10 以 `passkeyCount` 暴露） | 本域只读长度、只做整体移除（A7，经 S-01 的 `resetTwoFactor`）；不读取条目内容 |
| 【R23】User 上的 `email` 子文档 | `address`（经 A1 以 `emailMasked` 脱敏暴露） | 本域只读脱敏值，不写不删；完整地址与「验证中」候选不出现在任何响应 |
| 【R23】User 上的 `passwordReset` 子文档 | A8 写入 `tokenHash`/`channel`/`expiresAt`/`requestedAt` | 本域只写入（签发）；完成与清除逻辑属 S-01（PASSWORD-RESET-COMPLETE）；字段语义见 S-01 API v1.2 §4.1 |
| 【R20】audit_logs（属 P-04） | 只经 `recordAudit` 写入；删除账号时经 `scrubUserAuditLogs` 删除与匿名化 | 本域不直接操作该集合 |

### 4.2 状态模型

不适用——`disabled` 为两态开关，无流转路径（PRD §7 T2）。

### 4.3 子流程设计

不适用——无审批、无多轮流程（PRD §6.3）。【R20】删除账号时对审计日志的清洗是 P-04 的子流程，本域只在 A4 中按固定顺序调用（见 A4）。

### 4.4 接口设计

#### 4.4.1 接口清单

| # | 方法 | 路径 | 说明 | 代码 |
|---|------|------|------|------|
| A1 | GET | `/api/admin/users` | 用户台账（全量，createdAt 升序）【v1.1 响应加 `totpEnabled`】【v1.2 响应加 `emailMasked`】【v1.3 响应加 `emailStatus`/`emailPendingMasked`】【v1.5 响应加 `passkeyCount`】 | admin.js:112-119 |
| A2 | POST | `/api/admin/users` | 管理员直接开账号（绕过注册开关）【v1.1 写审计事件】 | admin.js:121-151 |
| A3 | PATCH | `/api/admin/users/:id` | 禁用/启用、角色升降、重置密码【v1.1 写审计事件】 | admin.js:153-210 |
| A4 | DELETE | `/api/admin/users/:id` | 删除用户（清洗审计日志 + 级联删模板 + SSE）【v1.1 执行顺序调整】 | admin.js:212-241 |
| A5 | GET | `/api/admin/configurations` | 全部用户模板台账 | admin.js:243-260 |
| A6 | DELETE | `/api/admin/configurations/:id` | 强制删除任意模板【v1.1 写审计事件】 | admin.js:262-287 |
| 【R20】A7 | POST | `/api/admin/totp/reset` | 重置他人账号的两步验证（三段式）【v1.5 前置条件放宽，同时清空通行密钥】 | 规划：admin.js |
| 【R23】A8 | POST | `/api/admin/password-reset/issue` | 为他人账号签发一次性密码重置链接（三段式） | 规划：admin.js |
| 【R23】A9 | — | —（非 HTTP） | 服务器脚本 `node scripts/reset-password.js --username <name>`：独管理员忘记口令的自救通道 | 规划：server/scripts |
| 【R24】A10 | GET | `/api/admin/overview/summary` | 后台首页聚合（只读；实时聚合）【v1.4 响应增 `templateCount`/`publicTemplateCount`，`mailReady` 由 `mail` 状态对象取代；路径不变】【v1.5 `selfTotp` 增 `passkeyCount`】 | admin.js:172-219 |

挂载与鉴权：A1~A8 与【R24】A10 九个 HTTP 端点整体位于 `router.use(requireAuth, requireAdmin)` 之后（admin.js:82）；匿名 401、非 admin 403；均无限流（管理面，与 A1~A8 一致）。【R20】管理员的会话若仍有待办步骤，A1~A8 与 A10 同样被门控拒绝（S-01 API §3.5），管理员须先完成隐私确认与强制绑定。【R23】A9 是命令行脚本而非 HTTP 端点，不经过鉴权链——服务器命令行权限本身即执行授权（沿 reset-totp.js 先例）。【R24】A10 路径三段式（api-path-rules.md §2 第 2 条；资源 `overview` + 操作 `summary` 状态词，沿 `/api/announce/announcement/current` 先例）。【R25】A10 路径与编码不变——「总览」页被卡片首页取代，接口沿用（六个区域页的网址与各接口路径都不改，D204）。

#### 4.4.2 接口详情

**A1 `GET /api/admin/users`**

- 请求：无参数（全量）。
- 响应 200：`{success:true, data: AdminUser[]}`，按 `createdAt` 升序；`AdminUser = {id, username, role, disabled, createdAt, totpEnabled, emailMasked, emailStatus, emailPendingMasked}`。【R20】`totpEnabled` 为 v1.1 新增的布尔字段（DA-10）。【R23】`emailMasked`（string 或 null，DA-12）。【R24】追加 `emailStatus`（EP-IDENT-12 三态）与 `emailPendingMasked`（string 或 null，DA-14）：

```json
{ "success": true, "data": [
  { "id": "…", "username": "alice", "role": "user", "disabled": false, "createdAt": 1762800000000,
    "totpEnabled": true, "emailMasked": "a***@example.com", "emailStatus": "verified", "emailPendingMasked": null, "passkeyCount": 1 },
  { "id": "…", "username": "bob", "role": "user", "disabled": false, "createdAt": 1762800100000,
    "totpEnabled": false, "emailMasked": null, "emailStatus": "pending", "emailPendingMasked": "b***@example.com", "passkeyCount": 0 } ] }
```

- 【R23】语义注：`emailMasked` 为 null 表示未绑定；有值表示**已验证**（账号上不存在「已存未验证」的地址——已验证地址在 `email` 子文档，S-01 API §4.1）；管理页据此渲染「邮箱」列，不提供取回完整地址的任何入口。
- 【R24】`emailStatus` 三态判定（读出时派生，不落库）：`email` 子文档存在 → `verified`；否则 `emailPending` 存在 → `pending`；否则 `unbound`。`emailPendingMasked` 仅在 `pending` 时有值（`maskEmail(pending.address)`，沿 DA-12 同一脱敏函数）——**修订 R23 D99**：候选地址未确认前仍不属于账号的已验证数据、不参与唯一性，但其脱敏形式进入管理面以支撑「邮箱状态」列（治理需求：账号邮箱状态一目了然，D133/D148）；完整地址与令牌仍不出现。
- 【R27】`passkeyCount`（v1.5 新增，DA-17）：账号下通行密钥的条数（0–5；没有 `passkeys` 字段为 0）。与 `totpEnabled` 合起来，用户表「两步验证」列显示四种状态——未开启（两者皆无）、口令验证器、仅通行密钥（不显示条数）、两者都有（界面文案见 admin-page PageSpec v4.1 FX-43a；首页摘要另显示条数，DA-19）；「重置两步验证」入口在 `totpEnabled` 为真或 `passkeyCount > 0` 时可用（对应 A7 的前置条件）。任何管理接口都不返回通行密钥的名称、凭据标识与公钥。
- 规则：无筛选/分页（量级约束，3.2）。

**【R24】A10 `GET /api/admin/overview/summary`**（【R25】起为后台卡片首页 `/admin` 的聚合数据源）

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 A1~A8；无限流（管理面）。
- 请求：无参数。只读——不写任何集合、不写审计事件（A5 只读台账同口径，A6 无事件）。
- 处理：并行取七组数据，全部经各域**既有读取语义**（DA-15，不新增口径；【v1.4】其中第 4 项替换、新增第 8 项）：

| # | 数据项 | 来源（既有语义） |
|---|--------|------------------|
| 1 | `userCount` / `newUsers7d` | `users.countDocuments({})` / `users.countDocuments({ createdAt: { $gte: now − 7×86400000 } })`（createdAt 为 epoch-ms） |
| 2 | `registration` | D-02 FR-1 读取语义：`{registrationOpen, source:'env'\|'admin', envDefault, updatedAt, updatedBy}`（与 REG-GET 同式） |
| 3 | `announcement` | P-05 ANN-DETAIL 语义：生效中的公告投影 `{revision, text, link, level, publishedAt}` 或 null（已撤下/已自动下线视同无公告；不含 `lastAction`） |
| 4 | `mail`【v1.4，取代 `mailReady`】 | P-06 `getMailStatus(appSettings)`（P-06 API v1.2 §4.1.8）：`{configured, source, userVisible, missing}`——发信服务是否已配置（第一级）、配置来源（EP-IDENT-04）、是否对用户开放（第二级）、未配置原因类别（EP-MAIL-03）。R24 的 `mailReady: isMailReady()` 自 v1.4 起移除 |
| 5 | `selfTotp` | 当前管理员账号的 `Boolean(totp?.enabled)`，【v1.5】另加 `passkeys` 数组的长度 `passkeyCount`（本人状态，非他人治理数据；DA-19） |
| 6 | `recentAudit` | P-04 AUDIT-LIST 语义 `pageSize=5`：`{items(≤5), total}`——items 投影与 AUDIT-LIST 相同（type/result/at/actor/subject/ip/detail/anonymized；已删除账号的 actor/subject 为 null） |
| 7 | （导航入口） | 不在响应中：各区域入口由前端路由渲染（【v1.4】卡片首页的六张卡片入口同样由前端渲染），服务端不下发区域清单 |
| 8 | `templateCount` / `publicTemplateCount`【v1.4 新增】 | `configurations.countDocuments({})` / `configurations.countDocuments({ isPublic: true })`——全部赛制模板数与其中广场可见的份数；`isPublic` 为布尔字段，公开与否沿 S-03 广场过滤的既有语义（`server/routes/gallery.js:55`） |

- 响应 200：

```json
{ "success": true, "data": {
  "userCount": 12, "newUsers7d": 2,
  "templateCount": 24, "publicTemplateCount": 6,
  "registration": { "registrationOpen": true, "source": "admin", "envDefault": false, "updatedAt": 1766000000000, "updatedBy": "chief" },
  "announcement": { "revision": 3, "text": "…", "link": "https://…", "level": "important", "publishedAt": 1766131200000 },
  "mail": { "configured": false, "source": "env", "userVisible": false, "missing": ["host", "from", "link_base"] },
  "selfTotp": { "enabled": true, "passkeyCount": 1 },
  "recentAudit": { "items": [ { "id": "…", "type": "login_succeeded", "result": "success", "at": 1766131200000,
    "actor": { "id": "…", "username": "chief" }, "subject": { "id": "…", "username": "chief" }, "ip": "203.0.113.7", "detail": {}, "anonymized": false } ],
    "total": 128 } } }
```

- `announcement` 为 null = 当前无生效公告（界面显示「暂无公告」，D116 裁定原文「没有就说明没有」）。
- 【v1.4】`mail` 的用法（D-01 PRD v1.4 FR-12，P-06 API v1.2 §4.4.12）：首页「邮件」卡据 `mail.configured` 显示发信服务「已启用 / 未启用」、据 `mail.source` 显示「使用后台配置 / 使用服务器默认配置」、据 `mail.userVisible` 显示「已对用户开放 / 暂未对用户开放」（本轮恒为后者）；未启用时 `mail.missing` 说明缺的是哪一类。**面向用户的邮件界面是否出现只看 S-01 STATUS 的 `mailReady`**，`mail.userVisible` 是它的同值镜像。审计日志卡的摘要用既有 `recentAudit.total` 与首条事件（累计条数与最近一条的时间）。
- 【v1.4】`templateCount` 与 `publicTemplateCount` 是两次实时计数，不缓存；两者之差即未公开（含仅共享链接）的份数。
- 【v1.5】`selfTotp.passkeyCount`（DA-19）：首页「本人两步验证状态」同时说明口令验证器是否开启、通行密钥有几条。管理员两种方式都没有时，仍由 S-01 的 `totp_enroll` 待办强制绑定（S-01 API v1.5 §3.5）。
- 聚合中任一来源查询失败 → 整体 500（不做部分降级：总览是管理面低频页，宁可报错重试也不展示半缺数据）。
- 错误：401；403；403 `GATE_REQUIRED`；500。

**A2 `POST /api/admin/users`**

- 请求 body：`{username, password, role?}`。
- 校验/规则：
  1. `normalizeUsername`（trim+小写）后 `validateUsername`：`^[a-z0-9_]{3,32}$`，不符 400；
  2. `validatePassword`：8–200 字符，不符 400（admin.js:126-131）；
  3. `role` 仅接受字面量 `'admin'`，其余一律落 `'user'`（admin.js:125）；
  4. 用户名重复 → 409 `Username already taken`（admin.js:133-137）；
  5. 绕过注册开关——admin 开账号不查 app_settings（对比 S-01 `/register`）。
  6. 【R20】建号成功后写审计事件 `user_created`（actor 为当前管理员，subject 为新账号，detail `{role}`，consent 取 `consentOf(管理员)`）。此账号没有经过注册页，没有隐私同意记录，其首次登录会进入 S-01 的确认流程。
- 响应 201：`{success:true, data: AdminUser}`（含 `disabled:false`、`totpEnabled:false`）。

**A3 `PATCH /api/admin/users/:id`**

- 请求 body（三组字段均可选，可组合）：`{disabled?: boolean, role?: 'admin'|'user', password?: string}`。
- 校验/规则（按代码顺序）：
  1. `:id` 非 ObjectId → 400 `Invalid user id`；用户不存在 → 404 `User not found`（admin.js:155-164）；
  2. `disabled=true` 且目标是自己 → 400 `You cannot disable your own account`（admin.js:168-170）；
  3. `disabled=true` 且目标是管理员且排除后可用管理员为 0 → 400 `Cannot disable the last admin`（admin.js:172-174）；
  4. `role:'user'` 且目标原为 admin 且排除后可用管理员为 0 → 400 `Cannot demote the last admin`（admin.js:180-183）；
  5. `password` 提供时走 `validatePassword`（不符 400），通过后写 `passwordHash`（admin.js:187-194），并在同一次更新里清空该账号的全部通行密钥（`$unset: { passkeys: '' }`，口令验证器 `totp` 不动）——D330 修订 D286（管理员签发 / 邮件 / 服务器脚本三条路径同样清空）；
  6. 无任何更新字段 → 幂等返回当前用户 200（admin.js:196-199）；
  7. 更新含 `disabled` 或 `passwordHash` 时立即 `destroyUserSessions`（删除该用户全部会话文档，session.js:49-51）→ 被治用户全部端强制重新登录（admin.js:202-204）；改密时该账号全部通行密钥已随第 5 步清空（D330）。
  8. 【R20】审计（在 `users.updateOne` 成功之后，按实际发生的字段写，可同请求多条）：
     - `role` 提供且与原值不同 → `role_changed`，detail `{from, to}`；
     - `disabled` 提供且与原值不同 → `status_changed`，detail `{from, to}` 取 `enabled` 或 `disabled`；
     - 提供 `password` → `password_reset`，detail `{}`（不含任何口令值）；【D330】清空通行密钥不改事件类型与 detail，不逐条写 `passkey_removed`、不补记数量，detail 不记凭据标识与公钥。
     actor 为当前管理员，subject 为目标账号，consent 取 `consentOf(管理员)`。
- 响应 200：`{success:true, data: AdminUser}`（更新后重读，admin.js:205-206）。
- 副作用：会话销毁（仅 disabled/改密）、改密时清空该账号全部通行密钥（仅改密，D330）；无 SSE 广播（模板台账不受影响）。【R20】审计事件（规则 8）。

**A4 `DELETE /api/admin/users/:id`**

- 校验/规则：
  1. `:id` 非法 → 400；目标是自己 → 400 `You cannot delete your own account`（admin.js:219-221）；
  2. 用户不存在 → 404；
  3. 目标为管理员且排除后可用管理员为 0 → 400 `Cannot delete the last admin`（admin.js:228-230）。
- 执行序（v1.0）：`destroyUserSessions` → `configurations.deleteMany({ownerId})`（级联物理删除）→ `users.deleteOne` → `sse.broadcast({ownerId})`（admin.js:233-236）。
- 【R20】执行序（v1.1，DA-8）：

  ```
  ① 写审计事件 user_deleted（actor 管理员，subject 目标账号）
  ② scrubUserAuditLogs(auditLogs, 目标 id)   → { deleted, anonymized }
       · 删除以该账号为所涉账号的其他全部事件
       · 把仍以该账号为操作者的事件匿名化；user_deleted 自身的 subject 置空，管理员的 IP 保留
  ③ 写审计事件 audit_scrubbed（actor 管理员，subject 为空，detail { deleted, anonymized }）
  ④ destroyUserSessions
  ⑤ configurations.deleteMany({ ownerId })
  ⑥ users.deleteOne
  ⑦ sse.broadcast({ ownerId: String(userId) })
  ```

  清洗（②）先于删除账号（⑥）：若清洗成功而后续步骤失败，管理员重试删除即可；反过来一旦清洗失败，带标识的日志会永久残留。重试是安全的——清洗幂等，第二次匹配 0 条。
- 响应 200：`{success:true, message: 'User "<username>" deleted'}`。

**A5 `GET /api/admin/configurations`**

- 请求：无参数。
- 规则：全量按 `updatedAt` 降序（admin.js:245）；收集去重 ownerId 批量查 users 组装 `ownerUsername`（admin.js:246-252）；缺失归属人时 `ownerUsername` 落空串。
- 响应 200：`{success:true, data: AdminListItem[]}`，结构见 3.4。

**A6 `DELETE /api/admin/configurations/:id`**

- 校验/规则：`:id` 非 ObjectId → 400 `Invalid configuration id`；不存在 → 404 `Configuration not found`（admin.js:264-273）。
- 执行：`deleteOne` → `sse.broadcast({ownerId, name, shareToken: shareEnabled ? shareToken : undefined})`——携带 shareToken 使 display 端感知下线（admin.js:274-279）。
- 【R20】审计：删除成功后写 `template_deleted_by_admin`（actor 管理员，subject 为模板属主，detail `{ templateId }`，不含模板名称）。
- 响应 200：`{success:true, message: 'Configuration "<name>" deleted'}`。

**【R20】A7 `POST /api/admin/totp/reset`**

- 请求 body：`{ "userId": string }`。
- 校验/规则（按顺序）：
  1. `userId` 非法 ObjectId → 400 `Invalid user id`；
  2. 目标是自己 → 400 `You cannot reset your own account; rebind instead`；
  3. 用户不存在 → 404 `User not found`；
  4. 目标既没有开启口令验证器、也没有通行密钥 → 400 `Two-factor authentication is not enabled for this user`。【R27 修订】原判定只看 `totp.enabled`；两种方式都没有才是「未开启两步验证」，message 不变。
- 执行：【R27 修订】调用 S-01 的 `resetTwoFactor(targetId)`（原 `removeTotp`：`$unset: { totp: '', passkeys: '' }` 并销毁目标全部会话）→ 写审计事件 `totp_reset`（actor 管理员，subject 目标账号，detail `{ channel: 'admin' }`——事件不变，不另设事件）。
- 使用场景：目标账号丢失验证器且恢复码用尽。重置后管理员账号下次登录重新进入强制绑定，普通账号回到仅口令登录。【R27】重置后通行密钥也一并清空——想让某账号的其他设备立刻下线，这也是一条路径（本人在设置页删除单个通行密钥不会让任何设备下线）。
- 响应 200：`{success:true, message: 'Two-factor verification reset for "<username>"'}`。
- 不受服务是否配置主密钥的影响：无论 `TOTP_SECRET_KEY` 是否就绪都可重置。

**【R23】A8 `POST /api/admin/password-reset/issue`**

- 请求 body：`{ "userId": string }`（沿 A7 以 body 携带目标的三段式先例，DA-11）。
- 校验/规则（按顺序）：
  1. `userId` 非法 ObjectId → 400 `Invalid user id`；
  2. 目标是自己 → 400 `You cannot reset your own password; use the server script if you lost yours`（沿 A7 不能对自己操作的先例；独管理员的自救走 A9 脚本）；
  3. 用户不存在 → 404 `User not found`；
  4. **不因目标 `disabled` 或未绑定邮箱而拒绝**——链接由管理员转交、不依赖邮箱；重置不改变账号状态（S-01 PRD §5.11）；
  5. 生成令牌（32 字节 hex）→ `$set: { passwordReset: { tokenHash, channel: 'admin', expiresAt, requestedAt } }`——覆盖旧令牌，旧链接作废（单活动令牌，S-01 API §4.1 I16）；**签发不改变口令、不销毁目标会话**（完成时才由 S-01 销毁会话并清空该账号全部通行密钥——D330，口令验证器绑定不动，DA-11）。
- 审计：写入成功后 `password_reset_issued`（actor 当前管理员、subject 目标账号、consent `consentOf(管理员)`、detail `{ channel: 'admin' }`）。
- 响应 200（明文链接**仅此一次**，服务端不落任何日志）：

```json
{ "success": true, "data": {
  "resetLink": "https://debatetimer.tonyxyz.com/reset-password?token=…64-hex…",
  "expiresIn": 86400 } }
```

- `resetLink` 基址：`PUBLIC_ORIGIN` env 优先，缺省用请求 Host 头；前端路径 `/reset-password` 的最终形态由 D4 按根路径 404 跳转机制实测后定。
- 管理页入口：用户表行操作「重置密码」（对自己的行不显示），确认对话框说明「旧链接将作废」，成功后展示链接、复制按钮与 24 小时时效（交互规格见 admin-page PageSpec，D4 增量）。
- 错误：400；401；403；404；500。

**【R23】A9（非 HTTP）服务器脚本 `reset-password.js`**

- 用法：`node scripts/reset-password.js --username <name>`（`--yes` 跳过确认，沿 reset-totp.js）；需要服务器命令行权限——该带外权限即执行授权（DA-13）。自动化：stdin 为管道时只读一次、按提示顺序取行（不带 `--yes` 为确认用户名、新口令、再输一遍；带 `--yes` 为新口令、再输一遍；行数不足打印「输入不完整」并以非零码退出，解析纯函数为 `scripts/lib/resetPasswordAccount.js` 的 `splitPipedLines`/`assignPipedAnswers`）。
- 退出码：**0 仅表示口令确已重置**；确认没通过、两次输入不一致、口令不合要求、账号不存在、输入不完整与 Ctrl+C 取消均以非零码结束（【R23 复查修订 M-1】此前这些分支直接 return，退出码失真为 0）。
- 流程：确认提示 → 交互读取新口令两遍（不回显、不进 argv 以免进 shell 历史）→ `validatePassword`（与注册同一套，8–200）→ `$set: { passwordHash }` 并 `$unset: { passwordReset: '', emailPending: '', passkeys: '' }`（组合防护，S-01 API I17；D330 起同一次清空全部通行密钥，口令验证器 `totp` 不动）→ `destroyUserSessions` → 审计 `password_reset_completed`（actor null、subject 目标、consent `system`、detail `{ channel: 'script' }`，无请求来源故无 IP；D330：不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥）。
- 与 A8 的关系：A8 不能对自己签发，独管理员忘记口令时没有界面能解围，本脚本是唯一自救通道（用户裁定语境，PRD FR-9）。

#### 4.4.3 校验规则汇总（跨接口）

| 规则 | 端点 | 错误 |
|------|------|------|
| 路径 id 必须为合法 ObjectId | A3/A4（用户）、A6（模板） | 400 |
| 最后一名可用管理员不可禁用/降级/删除 | A3/A4 | 400 |
| 不可操作自己（禁用/删除） | A3/A4 | 400 |
| 用户名格式 `^[a-z0-9_]{3,32}$`、密码 8–200 字符 | A2（A3 改密复用密码规则） | 400 |
| 用户名唯一（users.username 唯一索引） | A2 | 409 |
| 治理动作即时踢会话 | A3（disabled/改密）、A4（前置销毁）、【R20】A7（销毁目标全部会话） | — |
| 【R20】每个治理动作写一条审计事件，同值重写不写 | A2、A3、A4、A6、A7 | — |
| 【R20】删除账号时先清洗审计日志再删账号 | A4 | — |
| 【R20】不能重置自己的两步验证 | A7 | 400 |
| 【R23】不能对自己签发重置链接；签发不销毁会话（完成时销毁） | A8 | 400；— |
| 【R23】任何管理接口不返回完整邮箱地址 | A1（脱敏投影 DA-12） | — |
| 【R24】emailStatus 三态读出时派生（email→verified、emailPending→pending、否则 unbound）；候选只以脱敏形式出现 | A1（DA-14） | — |
| 【R24】总览只读：不写任何集合、不写审计事件、聚合来源失败整体 500 | A10（DA-15） | — |
| 【R25】首页聚合只读不变；`mail` 取自 P-06 状态对象（本域不判定通道状态、不直接读发信服务配置）；`templateCount` / `publicTemplateCount` 为两次实时计数 | A10（DA-16） | — |
| 【R27】`passkeyCount` 读出时派生（`passkeys` 数组长度，不存在为 0）；任何管理接口不返回他人通行密钥的名称、凭据标识与公钥 | A1（DA-17） | — |
| 【R27】重置两步验证的前置条件为「口令验证器已开启或通行密钥至少有一条」；重置同时清空通行密钥，事件仍为 `totp_reset` | A7（DA-18） | 400 |

#### 4.4.4 服务方法规格

无独立 service 层——端点直写集合（薄适配，PRD §6.1「无业务状态机」）；可复用函数为 `countAdmins`（admin.js:104-110）、`toAdminUser`（admin.js:21-27）、`toRegistrationPayload`（归 D-02-settings 文档）。【R20】新增对两个外部函数的调用：`recordAudit`、`scrubUserAuditLogs`（均属 P-04，`server/lib/auditLog.js`）；A7 另调用 S-01 导出的 `removeTotp`（【R27】自 v1.5 起为 `resetTwoFactor`，同时清空通行密钥）。

### 4.5 领域事件与集成

| 触发端点 | 事件 | 载荷 | 投递面（P-01 Hub 语义） |
|---------|------|------|------------------------|
| A4 删除用户 | SSE `change` | `{ownerId: String(userId)}` | shareToken 匹配者（无，已随模板删除）/admin 全收/ownerId 匹配者（admin.js:236、sseHub.js:17-34） |
| A6 删除模板 | SSE `change` | `{ownerId, name, shareToken?}`（shareEnabled 才带 token） | 同上；display 端据此感知大屏链接失效 |

无 MQ、无仓储抽象（直写集合）；关联域调用仅 password.js 校验函数与 `destroyUserSessions`（S-01 上下文）。

【R20】审计事件（写入 P-04，字段与 IP 策略见 P-04 API §4.4.5）：

| 端点 | 事件 |
|------|------|
| A2 | `user_created` |
| A3 | `role_changed`、`status_changed`、`password_reset`（按实际发生的字段） |
| A4 | `user_deleted`（随清洗被匿名化）、`audit_scrubbed` |
| A6 | `template_deleted_by_admin` |
| A7 | `totp_reset`（【R27】重置同时清空通行密钥，事件不变） |
| 【R23】A8 | `password_reset_issued`（detail `{channel:'admin'}`） |
| 【R23】A9 脚本 | `password_reset_completed`（detail `{channel:'script'}`，consent `system`） |
| A5 | 无（只读） |

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| `/api/admin/users` ×4（A1~A4） | HTTP | 管理页 src/AdminPage.jsx（经 src/services/adminService.js:3-49） |
| `/api/admin/configurations` ×2（A5~A6） | HTTP | 管理页（adminService.js:51-61,89-101） |
| 【R20】`POST /api/admin/totp/reset`（A7） | HTTP | 管理页用户表「重置两步验证」（admin-page PageSpec v1.1 §4.4） |
| 【R23】`POST /api/admin/password-reset/issue`（A8） | HTTP | 管理页用户表「重置密码」（交互规格 D4 增量） |
| 【R24】`GET /api/admin/overview/summary`（A10） | HTTP | 后台卡片首页 `/admin`（【R25】取代 R24 的「总览」区域；只读聚合，FL v1.9 §2.3.3.3「所有设置」；交互规格 D4 增量） |
| 【R23】`scripts/reset-password.js`（A9；D330 起重置成功同时清空该账号全部通行密钥） | 命令行 | 独管理员本人（服务器命令行） |
| `resolveOwnerId`/`canAccessConfig` | 进程内导出 | S-02 configurations 路由（代管放行） |
| 管理页深链 `/settings?ownerId=<id>` | URL 约定 | 配置治理→代管编辑（AdminPage.jsx:312，本人模板无代管警告横幅） |
| `POST /api/gallery/:id/unpublish`（S-03 端点） | 复用 | 管理页下架公开模板（AdminPage.jsx:348，gallery.js:140 requireAdmin） |

### 5.2 SQL/集合清单（MongoDB，无 SQL）

| 集合 | 操作 | 说明 |
|------|------|------|
| users | find/sort、findOne、insertOne、updateOne($set)、deleteOne、countDocuments | 归 S-01 上下文，本域不建集合不建索引；【R24】A10 增两次 `countDocuments`（全量、createdAt ≥ now−7d） |
| 【R24】app_settings | `findOne({_id:'registration'})`（A10 第 2 项，D-02 读取语义） | 归 D-02 上下文，本域只读 |
| 【R24】announcements | `findOne({_id:'current'})`（A10 第 3 项，P-05 ANN 读取语义与生效推导） | 归 P-05 上下文，本域只读 |
| 【R24】audit_logs | `find + countDocuments`（A10 第 6 项，P-04 AUDIT-LIST 语义 pageSize=5） | 归 P-04 上下文，本域只读 |
| 【R25】configurations | `countDocuments({})`、`countDocuments({ isPublic: true })`（A10 第 8 项——模板总数与公开份数） | 归 S-02 上下文，本域只读；`isPublic` 语义同 S-03 广场过滤（`server/routes/gallery.js:55`） |
| 【R25】app_settings | 经 P-06 `getMailStatus(appSettings)` 读取 `_id='mail_smtp'`（A10 第 4 项，P-06 缓存优先） | 归 D-02 上下文、内容归 P-06；本域只读且不直接访问该文档 |
| configurations | find({}).sort、deleteMany({ownerId})、deleteOne、find({$in}) | 归 S-02 上下文 |
| sessions | deleteMany({userId}) | 平台托管数据（P6），随备份排除（server/scripts/backup.js:25 不含 sessions） |
| 【R20】users | updateOne($unset `totp`；【R27】起同一次 `$unset` 连 `passkeys` 一起移除) | A7 经 S-01 的 `removeTotp`（【R27】起 `resetTwoFactor`），本域不直接写 |
| 【R23】users | updateOne($set `passwordReset`，条件校验后) | A8 写入（channel=admin）；本域只签发，不消费 |
| 【R27·D330】users | updateOne($set `passwordHash` + $unset `passkeys`) | A3 直接改密（D330 清空该账号全部通行密钥；`totp` 不动） |
| 【R23】users | updateOne($set `passwordHash` + $unset `passwordReset`/`emailPending`/`passkeys`) | A9 脚本 `reset-password.js`（D330 起清空通行密钥；`totp` 不动） |
| 【R20】audit_logs（属 P-04） | insertOne；deleteMany 与 updateMany（仅 A4 的清洗） | 均经 P-04 的 `recordAudit`、`scrubUserAuditLogs`，本域不直接操作 |

### 5.3 DDL

本域不新增集合与索引。涉及索引均为上游域所建：`users.username` 唯一（server/index.js:104）、`configurations.ownerId+name` 唯一与 `updatedAt` 降序（server/index.js:107,112）。

## 6. 更新记录

| 版本 | 日期 | 变更类型 | 更新说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.5 | 2026-12-26 | rule_changed | 【D330 修订（就地，版本号不变；2026-12-26 负责人裁定，修订 D286）】密码重置成功后清空该账号的全部通行密钥——A3 直接改密（`password` 提供时）与 A9 服务器脚本 `reset-password.js` 在同一次写入里 `$unset: { passkeys: '' }`（口令验证器 `totp` 不动）；A8 签发的链接由持链接者完成重置时由 S-01 清空（PASSWORD-RESET-COMPLETE，口令验证器绑定不动）。审计沿用既有事件（A3 `password_reset`、A9 `password_reset_completed`），不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥（沿 A7 `totp_reset` 的既有口径）。§4.4.2 A3 / A8 / A9、§5.1、§5.2 同步；接口路径、响应与错误码零变更 | §4.4.2 A3 / A8 / A9、§5.1、§5.2 |
| v1.5 | 2026-12-25 | copy_changed | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】I-14：§4.4.2 A1 对 `passkeyCount` 的说明里，用户表四态由「通行密钥 n 条」更正为与界面文案一致的「仅通行密钥」（不显示条数；首页摘要仍显示条数——admin-page PageSpec v4.1 FX-43a / FX-43d）。wire 契约零变更；§6 与 changelog 各增一行、仍同为四行 | §4.4.2 A1 |
| v1.5 | 2026-12-25 | interface_changed | 【R27】（设计稿、未实现；全局 D314，DA-17 / DA-19）A1 `GET /api/admin/users` 响应新增 `passkeyCount`（0–5，通行密钥条数）；A10 `GET /api/admin/overview/summary` 的 `selfTotp` 由 `{ enabled }` 扩为 `{ enabled, passkeyCount }`——只增字段，路径与端点编码不变；不返回他人通行密钥的名称、凭据标识与公钥 | §4.4.1、§4.4.2 A1 / A10、§3.4 |
| v1.5 | 2026-12-25 | rule_changed | 【R27】A7 `POST /api/admin/totp/reset` 的前置条件由「已开启两步验证」放宽为「口令验证器已开启或通行密钥至少有一条」（message 不变）；执行改调 S-01 的 `resetTwoFactor`（同时清空通行密钥）；审计事件仍是 `totp_reset`（DA-18） | §4.4.2 A7、§4.4.3、§4.5、§5.2 |
| v1.5 | 2026-12-25 | rule_added | 【R27】设计决策 DA-17~DA-19（全局 D314 的模块落点）；§1.1 / §1.2 改述、§1.5、§3.2、§4.1 同步；接口数不变（九个 HTTP 端点），鉴权链、门控、限流不变 | §1、§3.2、§4.1 |
| v1.4 | 2026-12-21 | copy_changed | 【Gate 1 第 1 轮修订（就地，版本号不变）】I-3：§4.4.1 末段挂载与鉴权的旧行号引用改为 `admin.js:82`（本轮实读）；接口路径、请求、响应与规则零变更。同轮第 2 轮复查（就地）：I-7 §1.3 DA-1 行与 §3.3 权限守卫行的 `server/routes/admin.js` 行号引用同步改为 `:82`；W-12 文档头日期改 2026-12-21；§6 行数保持三行（与 changelog 三行一致） | §1.3、§3.3、§4.4.1 |
| v1.4 | 2026-12-20 | interface_changed | 【R25】A10 `GET /api/admin/overview/summary`（路径与端点编码不变）响应新增 `templateCount`（全部赛制模板）与 `publicTemplateCount`（其中广场可见的份数）——`configurations` 两次 `countDocuments`；`mailReady` 布尔由 `mail` 状态对象 `{configured, source, userVisible, missing}` 取代（经 P-06 `getMailStatus(appSettings)`；`mailReady` 自 R25 起只表示「对用户开放」，不能再表示通道状态）。移除 `mailReady` 属不兼容变化，按次版本登记——理由同 P-06 API v1.2 §6「兼容性说明」（唯一消费方是同批发布的后台前端，发布窗口很短）。A10 仍只读、不写审计、任一来源失败整体 500 | §4.4.1、§4.4.2 A10 |
| v1.4 | 2026-12-20 | rule_added | 【R25】设计决策 DA-16（全局 D204 的模块落点：首页聚合扩展字段）；§1.1 / §1.2 改述卡片首页；§1.5 增 P-06 上下文行；§3.4 枚举增 EP-IDENT-04（复用）与 EP-MAIL-03 两行；§4.4.3 规则 +1 行；§5.1 消费方改记卡片首页；§5.2 增 configurations 两次计数与 app_settings（经 P-06）两行；接口数不变（九个 HTTP 端点），鉴权链、门控、限流不变 | §1、§3.4、§4.4.3、§5 |
| v1.3 | 2026-12-19 | interface_added | 【R24】新增 A10 后台总览聚合 `GET /api/admin/overview/summary`（三段式；只读、无限流、不写审计——七项实时聚合全部经各域既有读取语义：users 计数×2、注册开关、当前公告、mailReady、本人两步验证状态、最近 5 条审计事件；聚合来源失败整体 500） | §4.4.1、§4.4.2 |
| v1.3 | 2026-12-19 | interface_changed | 【R24】A1 响应追加 `emailStatus`（EP-IDENT-12：unbound/pending/verified，读出时派生）与 `emailPendingMasked`（待验证候选地址的脱敏值或 null）——**修订 R23 D99**：候选地址以脱敏形式进入管理面（完整地址仍任何接口不返回）；管理页「邮箱」列旁新增状态列 | §4.4.2、§3.4 |
| v1.3 | 2026-12-19 | rule_added | 【R24】设计决策 DA-14/DA-15（全局 D148/D149 落点：邮箱状态投影与单端点实时聚合）；校验规则增「emailStatus 三态派生」「总览只读」两行；枚举 EP-IDENT-12 入池（enum-pool.md v1.5）；§5.2 增 app_settings/announcements/audit_logs 只读三行与 users 计数注 | §1.3、§3.4、§4.4.3、§5.2 |
| v1.2 | 2026-12-19 | rule_changed | 【R23 复查修订（M-1，就地，版本号不变）】A9 脚本 stdin 为管道时只读一次、按提示顺序取行（解析纯函数 `splitPipedLines`/`assignPipedAnswers`，行数不足非零码退出）；退出码改为说真话——0 仅表示口令确已重置，其余失败路径（确认未通过、两次不一致、口令不合要求、账号不存在、输入不完整、Ctrl+C）均非零码（此前直接 return 失真为 0）；`resetPasswordByUsername` 业务规则零变更 | §4.4.2 |
| v1.2 | 2026-12-19 | interface_added | 【R23】新增 A8 密码重置链接签发（三段式 `POST /api/admin/password-reset/issue`，body `{userId}` 沿 A7 先例；不能对自己签发；签发不改口令不销毁会话，明文链接仅在签发响应出现一次，PUBLIC_ORIGIN/Host 拼接基址）与非 HTTP 的 A9 服务器脚本 reset-password.js（交互输入新口令、channel=script、清除在途邮箱候选） | §4.4.1、§4.4.2 |
| v1.2 | 2026-12-19 | interface_changed | 【R23】A1 响应追加 `emailMasked`（string 或 null，读出时脱敏、不落库；完整地址任何管理接口不返回，「验证中」候选不进响应） | §4.4.2、§3.4 |
| v1.2 | 2026-12-19 | rule_added / event_added | 【R23】设计决策 DA-11~DA-13；校验规则增「不能对自己签发」「不返回完整邮箱」两行；审计事件增 `password_reset_issued`（A8）与 `password_reset_completed`（A9 脚本，channel `script`）；限流：A1~A8 均无限流（管理面一致），A9 非适用 | §1.3、§4.4.3、§4.5 |
| v1.1 | 2026-11-24 | interface_added / interface_changed / rule_added | R20 增量设计：新增 A7 两步验证重置（三段式 `POST /api/admin/totp/reset`）；A1 响应新增 `totpEnabled`；A2、A3、A6、A7 写审计事件；A4 改为「写 user_deleted → 清洗审计日志 → 写 audit_scrubbed → 销毁会话 → 删模板 → 删账号 → 广播」；设计决策 DA-7~DA-10 | — |
| v1.0 | 2026-11-11 | initial | 逆向归档初稿：按 d3 分册模板从现有实现（admin.js 六端点 + 鉴权链 + 代管放行）归纳；章节按主数据类裁剪（第 2 章不适用）。验证：`bun test server/` 85 pass / 0 fail（本归档会话执行） | — |
