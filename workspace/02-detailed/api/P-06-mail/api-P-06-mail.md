# API 设计 — 邮件发送（P-06-mail）

| 属性 | 值 |
|------|-----|
| 版本 | v1.1 |
| 日期 | 2026-12-20 |
| 模块编码 | P-06（平台支撑域；P-06-01 邮件模板管理、P-06-02 模板渲染与投递；文件夹 `P-06-mail`） |
| 状态 | 已发布（v1.0 与 v1.1【R24 追加需求 D160~D163】，2026-12-20，PR #95） |
| 输入 | P-06-mail PRD v1.1（含 D126 净化选型与哨兵往返、D160~D163 追加）+ AA v1.6 §2.4.6 + FL v1.8 §2.3.3.3 + R24 用户裁定 D114 与设计决策 D120/D121/D160~D163（AA v1.6 更新记录）、D125~D133（P-06 PRD §13 与各 PRD 更新记录） |
| 功能类型 | 主数据类（单实例六键管理 + 纯机制渲染；无审批、无导出、无列表筛选；承 PRD 第三部分完备性检查） |
| 实现索引（规划落点） | `server/lib/mailTemplates.js`（新：读取/保存/恢复/渲染/派生纯文本/缓存）、`server/lib/mailer.js` 扩展（`sendVerificationMail`/`sendResetMail` 改经渲染取主题与正文；【R24 追加】`sendTestMail(to, lng)` 固定内置三语测试文案）、`server/routes/admin.js` 扩展（四个管理端点，MAIL-TEST 接 mailTest 限流器）、`server/lib/auditLog.js`（白名单扩两事件与四校验器；【追加】+1 事件、+1 失败类）、新增依赖 `sanitize-html`（`server/package.json`/`bun.lock`，公告保持 0 条）、客户端后台「邮件」区域（交互规格 D4 细化） |

> 章节裁剪依据 d3-api 分册裁剪矩阵（主数据类，单聚合根、无子流程）：第 1 章必填；第 2 章不适用；第 3 章必填；第 4 章必填（4.2 简化、4.3 不适用）；第 5 章给出集合与索引清单；第 6 章必填。

## 1. 模块设计概述

### 1.1 业务背景及目标

R23 建成了邮件投递通道，但两类邮件的文案写死在 `server/lib/mailer.js`。本轮把文案交给负责人在后台维护：三个管理端点（读取/保存/恢复默认）+ 一个进程内渲染入口（S-01 发信时调用）+ 一个测试发送端点（【R24 追加 D160~D163】MAIL-TEST——管理员当场验通道配置，详情 §4.4.6）。接口面刻意很小：模板是六份固定标识的配置内容，没有列表、筛选、版本或草稿；复杂度全部在**净化**（保存与渲染双净化、{{link}} 占位符与白名单的共存）与**回退**（渲染任一步失败自动改用默认模板）上。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | `app_settings` 单例 `_id='mail_templates'` 的存储与四个管理端点（三个模板端点 + 【R24 追加】MAIL-TEST 发送测试邮件，验通道配置）；保存时校验（{{link}} ≥1、长度、封闭键集）与净化（哨兵往返）；恢复默认（幂等）；发信渲染入口 `renderMailMessage`（进程内，非 HTTP）与失败回退；测试发送 `sendTestMail`（固定内置三语文案，不走模板存储，同步等 SMTP 结果）；三个审计事件接入 P-04 写入器；进程内缓存（保存/恢复即失效） |
| 不做什么 | 【R24 追加 D160 改写】~~不做发送测试邮件~~——v1.1 起提供 MAIL-TEST（固定内置三语文案验通道配置，预览承担排版职责）；不做可视化编辑器与图片上传；不做模板版本历史与草稿；不改变邮件通道启用条件（`isMailReady` 三键判定属 mailer 既有事实）；不承担发送时机、收件人、限流与防探测（属 S-01，D120/D129——MAIL-TEST 的限流为本模块治理面自身限流，非邮件业务限流）；不做面向用户的邮件接口（`mailReady` 驱动的界面显隐属 S-01） |
| 用户类型 | MAIL-TPL-CURRENT / SAVE / RESET：管理员；`renderMailMessage`：无用户面（S-01 进程内调用） |
| 边界注记 | 后台「邮件」区域的布局、预览沙箱与三语词条由 D4 PageSpec 细化；本档只定接口契约、校验与渲染语义 |

### 1.3 设计决策

| # | 决策 | 理由 |
|---|------|------|
| DA-1 | 存储为 `app_settings` 单例 `_id='mail_templates'`，`templates` 一个字段按 `type:language` 六键装自定义值；**未编辑的键不存在** | 沿 D-02 单文档模式与 P-05 DA-1 单例先例（D121/D127）；不存默认值副本，「默认」永远只在代码里 |
| DA-2 | 保存 = 对该键整体覆盖（`$set templates[key]`），恢复默认 = `$unset templates[key]` | 键值对象整体替换、不追加历史（P-06 PRD 第二部分值对象判定） |
| DA-3 | 校验次序：键集 → 主题 → 正文长度 → {{link}} 计数 → 净化；任一失败 400、**不写库不写审计** | D114「不合规存不进去」；净化失败同样拒绝保存（存脏内容比保存失败危险） |
| DA-4 | {{link}} 占位符与净化的共存用**哨兵地址往返**：净化前把每个 `{{link}}` 字面量临时替换为 `https://link-placeholder.invalid/x`（合法 https、服务端持有、不外发），净化后还原回字面量 | 占位符常被写在 `<a href>` 里，直接净化会被协议白名单剥掉（D126）；哨兵为定长字符串、往返精确无损 |
| DA-5 | 保存与渲染**两处**净化、同一份白名单（sanitize-html + htmlparser2 解析重建，不用正则） | D114 双净化；渲染侧再净化是纵深防御（防存储层被旁路写入） |
| DA-6 | 渲染失败回退默认模板：任一步（取模板/净化/派生）失败即放弃该份、用默认重走；默认模板代码内置、不产生审计事件 | D114「保证邮件发得出去」；回退是运行时保护而非内容变更 |
| DA-7 | 纯文本备用部分在渲染时由净化后 HTML 自动派生（去标签、链接元素转「引导语+URL」行），不单独存储、不单独编辑 | D127；默认模板派生文本与 R23 §8.2/§8.3 逐字一致（代码阶段校验基准） |
| DA-8 | 三个端点均 `requireAuth + requireAdmin`、**不入 `GATE_EXEMPT`**、无限流（【R24 追加】MAIL-TEST 例外：同一鉴权口径，但增 mailTest 限流——每次调用是一次真实 SMTP 外发，D161） | 管理面沿 D-01 A1~A8 惯例；门控沿 P-05 DA-4（`authGates.js:39-54` 默认全受控） |
| DA-9 | 错误包络 `{success:false, message}` **无 `code` 字段**；字段级错误用 message 区分 | 沿 admin 路由 DA-6 惯例（D-01 API §3.4），与 configurations 路由的带 code 包络不同 |
| DA-10 | MAIL-TPL-CURRENT 同时返回六份的**生效内容**与**默认全文**（`defaultSubject`/`defaultHtml`） | 恢复默认后编辑框需回填默认全文；六份一次取齐（约 50 KB 上限、管理面低频，D137），避免按份再取 |
| DA-11 | 恢复默认幂等：键本就不存在时成功返回默认全文、**不写审计事件** | 幂等重放不产生事件（P-04 §5.2 既有规则；沿 P-05 DA-7 撤下幂等先例） |
| DA-12 | 审计记概要（type/language/subjectLength/bodyLength），**不记主题与 HTML 正文全文** | 沿 P-04 §3.2 负面清单「不记录用户内容」与 P-05 DA-6（D132）；内容全貌以单例文档当前值与 14 天备份为准 |
| DA-13 | 进程内缓存单例文档整份；保存/恢复成功后整份失效；无多实例（单进程部署） | D121；architecture-choices §2.2 单实例缓存一致性成立 |
| DA-14 | 时间字段 epoch 毫秒数值、`updatedBy` 存管理员用户名字符串 | 沿 P-05 DA-10 数值时间戳（避开备份日期还原）与 D-02 注册开关 `updatedBy` 口径 |

**全局决策编号（接续自 D133，本文 DA 列为其模块落点）**：

| # | 决策 |
|---|------|
| D134 | 路径与资源模型：三段式 `/api/admin/mail-templates/<current\|save\|reset>`——资源 `mail-templates`（单例集，连字符沿 A8 `password-reset` 先例）；读操作 `current`（状态词，沿 `/api/privacy/notices/current` 与 P-05 `announcement/current` 先例）、写操作 `save`/`reset`（动词） |
| D135 | 错误包络无 `code`（DA-9 细化）；字段级 400 用 message 区分（主题/正文/占位符/未知键各自一句） |
| D136 | 净化落点：保存与渲染两处服务端执行、哨兵往返（DA-4/DA-5 细化 D126）；预览为前端沙箱 iframe（`sandbox` 不带 `allow-scripts`、`srcdoc` 注入、假地址占位），**无服务端预览接口** |
| D137 | MAIL-TPL-CURRENT 同时返回生效内容与默认全文（DA-10） |
| D138 | 审计接入：`mail_template_updated`/`mail_template_reset` 两事件入 P-04 白名单（EP-AUDIT-01 28→30），`FIELD_VALIDATORS` 扩 `type`（EP-MAIL-01 二值）/`language`（EP-I18N-01 三值）/`subjectLength`/`bodyLength`（非负整数）四校验器（DA-12 细化 D132） |
| D139 | 门控与限流落点：三端点 requireAuth+requireAdmin、不入 `GATE_EXEMPT`、无新增限流器（DA-8 细化；【R24 追加】MAIL-TEST 例外——同鉴权口径、增 mailTest 限流，D161） |
| D140 | 渲染为进程内函数 `renderMailMessage(type, language, link) → {subject, html, text}`（非 HTTP）；S-01 的 `sendVerificationMail`/`sendResetMail` 两处调用点改经渲染取主题与正文（令牌只在服务端替换进链接、不经模板存储；S-01 侧落点记其 D32） |
| D141 | 枚举：新增 EP-MAIL-01（mailTemplateType：`password_reset`/`email_verify`）；模板语言复用 EP-I18N-01（同语义三值，common-enums §2 复用优先）——均入 enum-pool.md v1.5 |

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 邮件模板集 | 聚合根（单实例） | `app_settings` 文档 `_id='mail_templates'`，`templates` 六键对象；单文档即完整一致性边界（沿 P-05 公告判定） |
| 邮件模板（单份） | 域内对象·值对象 | 键 `type:language`；字段 subject/html/updatedAt/updatedBy；整体替换；未编辑即无记录 |
| 通道判定 | 机制 | `isMailReady()`（mailer 既有，R23）；本模块读取展示、不修改 |
| 审计事件 | 关联领域对象 | 经 `recordAudit` 写入 `audit_logs`（P-04），模板文档不存审计字段 |

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| S-01 账号与准入 | 发信方经 `renderMailMessage` 取主题与正文（D140）；发送时机/收件人/限流/审计触发属 S-01 | OHS（本模块向调用方提供渲染能力，不感知邮件业务规则） |
| P-04 审计日志 | SAVE/RESET 两个写端点在业务写入成功后调用 `recordAudit`；【R24 追加】MAIL-TEST 在 SMTP 返回后调用（result 可为 failure）；白名单扩三事件、校验器扩四键（§4.4.7） | 遵奉者 |
| D-02 系统配置 | 存储语义归 D-02（app_settings 单文档模式、备份随集合名单），内容校验归本模块 | 遵奉者 |
| D-01 权限与用户治理 | 四端点（三模板端点 + 【R24 追加】MAIL-TEST）挂 admin 路由（requireAuth+requireAdmin 整体拦截）；「邮件」区域呈现归属 D-01 治理面 | 遵奉者 |
| S-01 登录后门控 | 挂载于门控中间件之后，无放行条目（DA-8） | 遵奉者 |
| P-02 接口防护 | 三模板端点无新增限流器（DA-8）；【R24 追加】MAIL-TEST 增 mailTest 限流器（EP-PROTECT-05，per-账号 5/h） | 引用 |
| 备份脚本 | `app_settings` 已在 `COLLECTIONS`；数值时间戳无需日期复活；无孤儿清洗（不存账号 id——`updatedBy` 为用户名字符串，沿注册开关口径） | 遵奉者 |

## 2. 跨聚合根设计（裁剪：不适用）

单一聚合根（邮件模板集），无跨聚合根不变量或编排。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 前缀与挂载 | `/api/admin`，四端点（三模板端点 + 【R24 追加】MAIL-TEST）在 `server/routes/admin.js` 内、`router.use(requireAuth, requireAdmin)` 之后（与 A1~A8 同位） |
| 路径格式 | 三段式 `/api/admin/mail-templates/<操作>`（api-path-rules.md §2 第 2 条）；操作取 `current`（读）/`save`/`reset`（写），D134；【R24 追加】MAIL-TEST 为 `/api/admin/mail/test`（资源 `mail`、操作 `test`——测试验的是通道，不是某一份模板） |
| HTTP 方法 | 读 GET，写 POST（沿 P-05 与 `/api/privacy/consent/accept` 先例） |
| 响应包络 | 成功 `{success:true, data}`；失败 `{success:false, message}`（无 `code`，DA-9）；`GATE_REQUIRED` 例外来自门控中间件自身 |
| 时间戳 | epoch 毫秒整数（`updatedAt`/`updatedBy` 时间语义） |
| 标识 | 模板份的标识 = `type:language` 复合键（六键封闭集合）；单例文档 `_id` 固定、不外泄意义（响应不返回它） |

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| app_settings 集合（`_id='mail_templates'`） | 存储 | 无新增索引（单例文档，默认 `_id` 索引足够，§5.3）；集合已在备份名单 |
| `sanitize-html` | 库（新增依赖） | 白名单净化（§4.1.6）；`server/bun.lock` 安全公告保持 0 条为代码阶段门槛，回退方案 parse5 自行重建（D126） |
| `recordAudit` / `consentOf`（P-04） | 组件 | 白名单扩两事件、校验器扩四键（§4.4.7；【追加】+1 事件 `mail_test_sent`、`AUDIT_FAILURE_TYPES` 扩入）；写入失败则请求 500（P-04 PA-6） |
| mailer SMTP 传输与 `describeDeliveryError`（R23 既有） | 组件 | 【R24 追加】`sendTestMail` 复用既有传输与脱敏摘要纯函数；不新增依赖 |
| `requireAuth`、`requireAdmin` | 组件 | `createAuthMiddleware` 提供，`server/index.js` 注入同一实例 |
| 登录后门控中间件 | 组件 | 无放行条目（DA-8） |
| 常量 `MAIL_TPL_*` | 代码常量 | 不设环境变量（§4.1.6） |

### 3.3 权限模型

| 角色 | MAIL-TPL-CURRENT | MAIL-TPL-SAVE / MAIL-TPL-RESET | 【R24 追加】MAIL-TEST | `renderMailMessage`（进程内） |
|------|------------------|--------------------------------|------------------------|-------------------------------|
| 管理员 | ✓（六份 + 默认全文 + 通道状态） | ✓ | ✓（per-账号 5 次/h 限流；通道未启用 503） | —（非 HTTP） |
| 注册用户 / 计时操作员 | ✗ 403 `Admin access required` | ✗ 403 | ✗ 403 | — |
| 访客 | ✗ 401 `Authentication required` | ✗ 401 | ✗ 401 | — |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（不在放行清单，DA-8） | ✗ 403 | ✗ 403 | — |
| S-01 发信路径 | — | — | — | ✓（进程内调用，鉴权由调用方上下文保证） |

数据权限：六份固定模板、无行级归属；管理员之外无人可写。`updatedBy` 记录最后保存人，不做归属隔离。

### 3.4 公共规范

**错误码语义表**（本模块全量；无 `code` 字段，DA-9）：

| HTTP | 触发 | message |
|------|------|---------|
| 400 | `type` 或 `language` 不在封闭集合内 | `Unknown mail template` |
| 400 | 主题缺失、空白或超 200 字符 | `Invalid template subject` |
| 400 | 正文缺失、空白、超 65,536 字符，或净化失败 | `Invalid template body` |
| 400 | 正文不含 `{{link}}` 占位符 | `Template must contain the {{link}} placeholder` |
| 【追加】400 | MAIL-TEST 收件地址缺失、格式不符或超 254 字符 | `Invalid test recipient address` |
| 401 | 匿名调用 | `Authentication required` |
| 403 | 非管理员 | `Admin access required` |
| 403 | 门控未过（全局中间件） | `Additional steps are required before continuing`（带 `code:'GATE_REQUIRED'` 与 `gates`，中间件自身行为） |
| 【追加】429 | MAIL-TEST 命中 per-账号限流（mailTest） | 限流器 JSON body（P-02 统一格式，含 Retry-After） |
| 【追加】503 | MAIL-TEST 时通道未启用（`isMailReady()` 为 false） | `Email features are not available on this server`（沿既有 EMAIL_UNAVAILABLE 口径；P-06 包络无 code 字段） |
| 500 | 数据库、净化运行时异常或审计写入失败 | error.message |

**枚举定义**（已登记入池 enum-pool.md v1.6，编号如下）：

| 枚举 | 池编号 | 值 |
|------|-----|------|
| mailTemplateType | EP-MAIL-01（新增） | `password_reset` / `email_verify` |
| 模板语言（复用） | EP-I18N-01 | `zh-Hans` / `en` / `fr-CA`（与界面语言同语义，common-enums §2 规则 2 复用） |
| auditEventType（扩值） | EP-AUDIT-01 | 增 `mail_template_updated` / `mail_template_reset`（28→30 值）；【R24 追加】再增 `mail_test_sent`（30→**31** 值，enum-pool.md v1.6 §3.7） |

**配置项**：无环境变量；常量见 §4.1.6。

## 4. 聚合根详细设计

### 4.1 领域模型

#### 4.1.1 表结构组合

**app_settings · `_id='mail_templates'`**（聚合根存储，单例文档，随集合已有文档并存）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | string | 恒为 `'mail_templates'` | 固定单例标识（D-02 DS-1：非 24-hex，备份往返存活） |
| `templates` | object | 键为 `<type>:<language>` 六键封闭集合 | 自定义模板集；**未编辑的键不存在**（DA-1） |
| `templates[key].subject` | string | 1–200 字符（trim 后） | 自定义主题（纯文本，邮件头） |
| `templates[key].html` | string | 1–65,536 字符；**已净化**内容；含 ≥1 个 `{{link}}` | 自定义 HTML 正文 |
| `templates[key].updatedAt` | number | epoch ms | 最近保存时间 |
| `templates[key].updatedBy` | string | 管理员用户名 | 最近保存人 |
| `updatedAt` | number | epoch ms | 单例文档整体最近写入时间 |

示例（两份已编辑、其余四份未编辑的存储形态）：

```json
{
  "_id": "mail_templates",
  "templates": {
    "password_reset:zh-Hans": { "subject": "重置你的 Debate Match Timer 密码", "html": "<p>有人请求重置…</p><a href=\"{{link}}\">设置新密码</a>", "updatedAt": 1766131200000, "updatedBy": "chief" },
    "email_verify:en": { "subject": "Confirm your Debate Match Timer email", "html": "<p>Someone requested…</p>", "updatedAt": 1766131300000, "updatedBy": "chief" }
  },
  "updatedAt": 1766131300000
}
```

#### 4.1.2 领域对象及角色

邮件模板集为聚合根；六份模板为域内值对象（键标识、整体替换、不追踪版本）。默认模板**不是数据**：任何键在无存储记录时的生效内容即代码内置默认（`server/lib/mailTemplates.js` 内置，文字基准 R23 §8.2/§8.3，HTML 排版版、不引外图），数据库不存默认值副本。

#### 4.1.3 不变量

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-1 | 单例文档 `_id === 'mail_templates'`，至多一条 | 所有写入走 `updateOne({_id}, …)`/`updateOne({_id}, …, {upsert})`，不存在其他写入路径 |
| INV-2 | `templates` 的键集 ⊆ 六键封闭集合；未知键在任何入口 400 | SAVE/RESET 键校验（§4.4.2）；渲染按白名单键取值 |
| INV-3 | 存储记录中的 `html` 必已按白名单净化且含 ≥1 个 `{{link}}` | SAVE 校验+净化（DA-3/DA-4）；渲染侧再净化兜底（DA-5） |
| INV-4 | 未编辑键不落库；`subject` 1–200、`html` 1–65,536（trim 后 `.length`） | SAVE 写入与校验 |
| INV-5 | 每键至多一条记录；保存为整体覆盖、恢复默认删除记录，无历史追加 | DA-2；`updatedAt`/`updatedBy` 随覆盖刷新 |
| INV-6 | 一次保存或恢复至多写一条审计事件；幂等恢复不写 | §4.4.5（DA-11） |

#### 4.1.4 渲染语义（P-06-02，进程内）

```js
// server/lib/mailTemplates.js（规划）
function renderMailMessage(type, language, link) → { subject, html, text }
// 步骤（DA-4~DA-7）：
// 1. 取模板：缓存 → 单例文档 templates[key]；无记录用默认（language 非法回退 'en'，沿 EP-I18N-01 既有回退）
// 2. 哨兵替换：html 中每个 '{{link}}' → SENTINEL_LINK
// 3. 再净化：§4.1.6 白名单
// 4. 链接替换：SENTINEL_LINK → 真实 link（出现几次替换几次；link 由 S-01 以 PUBLIC_ORIGIN 生成）
// 5. 派生纯文本：去标签保留文字、链接元素转「引导语 + 原始 URL」行、压缩空行
// 6. 任一步失败 → 用默认模板重走 1~5（DA-6）；默认模板渲染失败理论不可达（代码内置并经代码阶段校验），发生时抛错交 S-01 按其投递语义处理
// 令牌约束：link 由调用方组装（token 只在服务端进入 link），模板存储与审计不出现令牌（R23 既有约束不变）
```

#### 4.1.5 领域服务

| 服务 | 文件 | 职责 |
|------|------|------|
| `validateTemplateInput(body)` | `server/routes/admin.js`（或 `mailTemplates.js`） | §4.4.2 校验 |
| `sanitizeTemplateHtml(html)` | `server/lib/mailTemplates.js` | 哨兵往返 + sanitize-html 白名单（§4.1.6） |
| `renderMailMessage(type, language, link)` | 同上 | §4.1.4 渲染与回退 |
| `derivePlainText(html)` | 同上 | 纯文本派生（DA-7） |
| `getTemplateSet(db)` / 缓存失效 | 同上 | 单例读取 + 进程内缓存（DA-13） |
| `defaultTemplate(type, language)` | 同上 | 代码内置默认（R23 §8.2/§8.3 文案的 HTML 排版版） |

#### 4.1.6 业务常量

| 常量 | 值 | 说明 |
|------|-----|------|
| `MAIL_TEMPLATES_DOC_ID` | `'mail_templates'` | 单例文档 `_id` |
| `MAIL_TPL_TYPES` | `password_reset` / `email_verify` | EP-MAIL-01 |
| `MAIL_TPL_LANGUAGES` | `zh-Hans` / `en` / `fr-CA` | 复用 EP-I18N-01 |
| `MAIL_TPL_SUBJECT_MAX` | `200` | 主题长度上限（trim 后 `.length`） |
| `MAIL_TPL_HTML_MAX` | `65536` | 正文长度上限（安全上限，默认模板约 2–4 KB） |
| `SENTINEL_LINK` | `'https://link-placeholder.invalid/x'` | 净化往返哨兵（合法 https、服务端持有、不外发；不出现在落库内容与发出的邮件里——落库前还原回 `{{link}}`，发信时替换为真实链接） |
| `MAIL_TPL_CACHE` | 进程内 Map | 单例文档缓存；SAVE/RESET 成功后整份失效 |

sanitize-html 白名单（`sanitizeTemplateHtml` 配置，D126/PRD §5.4）：

```js
allowedTags: ['a','p','div','span','br','hr','h1','h2','h3','h4','h5','h6','strong','em','b','i','u','s',
  'small','sub','sup','ul','ol','li','blockquote','table','thead','tbody','tfoot','tr','td','th','caption','img','center'],
allowedAttributes: {
  '*': ['style','align','valign','width','height','border','cellpadding','cellspacing','bgcolor','dir','lang','title','role'],
  a: ['href','target','rel'], img: ['src','alt'], td: ['colspan','rowspan'], th: ['colspan','rowspan']
},
allowedSchemesByTag: { a: ['http','https','mailto'], img: ['https'] },   // href 三协议；img 仅 https；data: 不允许
allowedSchemes: ['http','https','mailto'],
allowProtocolRelative: false,   // 以 // 开头的协议相对地址一律拒绝（不在协议清单内，会静默继承打开环境的协议）
allowedStyles: { '*': {   // 22 项 style 属性（【2026-12-20 走查 W-2 更正】原记 20 项、实装 22 项——
                          // 多出 border-top（落款分隔线）与 padding-top（落款块上留白），默认模板骨架要用）
  'background': [/^.*$/i], 'background-color': [/^.*$/i], 'border': [/^.*$/i], 'border-radius': [/^.*$/i],
  'border-top': [/^.*$/i], 'color': [/^.*$/i], 'font-family': [/^.*$/i], 'font-size': [/^.*$/i],
  'font-weight': [/^.*$/i], 'font-style': [/^.*$/i], 'text-align': [/^.*$/i], 'text-decoration': [/^.*$/i],
  'line-height': [/^.*$/i], 'padding': [/^.*$/i], 'padding-top': [/^.*$/i], 'margin': [/^.*$/i],
  'width': [/^.*$/i], 'height': [/^.*$/i], 'max-width': [/^.*$/i], 'vertical-align': [/^.*$/i],
  'letter-spacing': [/^.*$/i], 'display': [/^.*$/i] } },
transformTags: { a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) },
nonTextTags: ['script','style','noscript','textarea','option'],           // 连同内容一起丢弃
// 其余一切标签/属性/协议/on* 事件属性/注释按白名单制排除；id/class 不在白名单
```

### 4.2 状态模型

每份模板两态（PRD §6）：

```
默认（无存储记录，生效内容=代码内置默认模板）
   ──MAIL-TPL-SAVE（校验+净化通过）──→ 已自定义（templates[key] 覆盖生效内容）
已自定义 ──再次 SAVE──→ 已自定义（整体覆盖，updatedAt/updatedBy 刷新）
已自定义 ──MAIL-TPL-RESET──→ 默认（$unset templates[key]；写 mail_template_reset）
```

- 发信读取只看「有记录用之、无则默认」，与编辑态无关。
- 两态迁移均为整份替换，无部分更新、无版本历史。

### 4.3 子流程设计（裁剪：不适用）

渲染与回退（§4.1.4）是发信路径上的纯函数式步骤，无独立生命周期、无跨请求状态；恢复默认是聚合根上的直接操作（PRD T3 不适用）。

### 4.4 接口设计

#### 4.4.1 接口清单

| # | 编码 | 方法 | 路径 | 鉴权 | 用户类型 | 限流 | 说明 |
|---|------|------|------|------|---------|------|------|
| 1 | MAIL-TPL-CURRENT | GET | `/api/admin/mail-templates/current` | requireAuth + requireAdmin | 管理员 | 不限 | 六份模板全量读取（生效内容 + 默认全文 + 通道状态） |
| 2 | MAIL-TPL-SAVE | POST | `/api/admin/mail-templates/save` | requireAuth + requireAdmin | 管理员 | 不限 | 保存一份（校验 + 净化 + 审计） |
| 3 | MAIL-TPL-RESET | POST | `/api/admin/mail-templates/reset` | requireAuth + requireAdmin | 管理员 | 不限 | 恢复一份默认（幂等 + 审计） |
| 【R24 追加】4 | MAIL-TEST | POST | `/api/admin/mail/test` | requireAuth + requireAdmin | 管理员 | per-账号 5 次/3600s（EP-PROTECT-05 `mailTest`） | 发送测试邮件（同步等 SMTP 结果；D161） |

动作接口：save/reset/test 即动作（test 挂在 `mail` 资源上——测试验的是通道，不是某一份模板）。服务依赖清单：app_settings 集合、sanitize-html、`recordAudit`/`consentOf`、mailer 传输与 `describeDeliveryError`（§3.2）。工作流回调：无。MQ 事件：无。标签重建：无。

进程内（非 HTTP）：`renderMailMessage(type, language, link)`——S-01 发信路径调用（§4.1.4，D140）；`sendTestMail(to, lng)`——MAIL-TEST 调用（固定内置三语文案，不走模板存储，D160）。

#### 4.4.2 字段校验（SAVE 与 RESET 共用键校验）

| 字段 | 规则 | 违规 |
|------|------|------|
| `type` | EP-MAIL-01 取值 | 400 `Unknown mail template` |
| `language` | EP-I18N-01 取值 | 400 `Unknown mail template` |
| `subject`（SAVE 必填） | 字符串；`trim()` 后 1–200；存 trim 后的值 | 400 `Invalid template subject` |
| `html`（SAVE 必填） | 字符串；`trim()` 后 1–65,536；含 ≥1 个 `{{link}}`（对原始输入计数）；净化成功 | 400 `Invalid template body` / `Template must contain the {{link}} placeholder` |

净化执行次序（DA-3/DA-4）：`html` 长度校验 → `{{link}}` 计数（原始输入）→ 哨兵替换 → sanitize-html → 哨兵还原 →（还原后复含 ≥1 个 `{{link}}`，作为 INV-3 的落库前断言）。净化抛错按 400 `Invalid template body` 处理（拒绝保存优于存入脏内容）。

#### 4.4.3 MAIL-TPL-CURRENT — GET /api/admin/mail-templates/current

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 §3.3。
- 处理：`getTemplateSet()`（缓存优先）→ 六键按固定顺序（`password_reset` × `zh-Hans`/`en`/`fr-CA`，然后 `email_verify` × 同序）逐键组装：有存储记录则 `edited:true` 并返回自定义值与 `updatedAt`/`updatedBy`，否则 `edited:false`、`updatedAt`/`updatedBy` 为 null、返回默认值；另附 `mailReady`（`isMailReady()` 结果，mailer 既有判定）。
- 响应 200：

```json
{
  "success": true,
  "data": {
    "mailReady": false,
    "templates": [
      { "type": "password_reset", "language": "zh-Hans", "edited": false,
        "subject": "重置你的 Debate Match Timer 密码",
        "html": "<p>有人请求重置与这个邮箱关联的…</p>",
        "updatedAt": null, "updatedBy": null,
        "defaultSubject": "重置你的 Debate Match Timer 密码",
        "defaultHtml": "<p>…默认 HTML 全文…</p>" }
      // …共六份，顺序固定
    ]
  }
}
```

- `defaultSubject`/`defaultHtml` 恒返回（不论该键是否已编辑）——前端「恢复默认」预览与编辑框回填的数据源（DA-10）。
- 错误：401；403；403 `GATE_REQUIRED`；500。无参数。

#### 4.4.4 MAIL-TPL-SAVE — POST /api/admin/mail-templates/save

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ "type": string, "language": string, "subject": string, "html": string }`（§4.4.2）。
- 处理：校验（§4.4.2 次序）→ `updateOne({_id:'mail_templates'}, { $set: { ['templates.'+key]: {subject, html: 净化后, updatedAt: now, updatedBy: 操作管理员用户名}, updatedAt: now }, }, { upsert: true })` → 缓存失效 → 审计 `mail_template_updated`（§4.4.7）→ 返回该份（生效内容即新值，`edited:true`）。
- 通道未启用时照常保存（先编辑后启用是支持场景，D114）。
- 响应 200：

```json
{ "success": true, "data": { "type": "password_reset", "language": "zh-Hans", "edited": true,
  "subject": "…", "html": "…净化后…", "updatedAt": 1766131200000, "updatedBy": "chief" } }
```

- 并发：两管理员同时保存同一键，后写胜出（单文档 `$set` 原子覆盖；不做乐观锁，PRD §9）。
- 错误：400（§3.4 四类）；401；403；403 `GATE_REQUIRED`；500（含审计失败）。

#### 4.4.5 MAIL-TPL-RESET — POST /api/admin/mail-templates/reset

> 【R24 追加需求 D161】MAIL-TEST 接口详情见 §4.4.6（RESET 之后新增；审计扩展节顺延为 §4.4.7、校验规则节顺延为 §4.4.8）。

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ "type": string, "language": string }`。
- 处理：键校验 → `updateOne({_id:'mail_templates'}, { $unset: { ['templates.'+key]: '' }, $set: { updatedAt: now } }, { upsert: true })` → 缓存失效 → **键本就存在时**写审计 `mail_template_reset`；键本就不存在（幂等重放）不写事件（DA-11）→ 返回默认全文。
- 响应 200：

```json
{ "success": true, "data": { "type": "password_reset", "language": "zh-Hans", "edited": false,
  "subject": "…默认主题…", "html": "…默认 HTML 全文…" } }
```

- 错误：400 `Unknown mail template`；401；403；403 `GATE_REQUIRED`；500。

#### 4.4.6 MAIL-TEST — POST /api/admin/mail/test（【R24 追加需求 D160~D163】）

- 鉴权：requireAuth + requireAdmin（401、403）；**不进登录后门控的放行清单**（GATE_EXEMPT 无条目——管理员会话欠待办步骤时 403 `GATE_REQUIRED`，沿 admin 面既有口径）。限流：per-账号 5 次/3600s（EP-PROTECT-05 `mailTest`，env `MAIL_TEST_RATE_WINDOW_MS`/`MAIL_TEST_RATE_MAX`——每次调用都是一次真实 SMTP 外发，账号键防误触连发且比 IP 键稳定，D161）。
- 请求体：`{ "address": string, "lng"?: string }`——`address` 必填，trim；格式校验复用 S-01 既有地址规则（含一个 @、域名含点），不符 400 `Invalid test recipient address`；长度 ≤254 字符（RFC 5321 现实上限），超限同 400。`lng` 可选（EP-I18N-01 三值，随管理员界面语言由客户端携带；缺失或非法按 `en` 归一、不报错——见处理顺序第 4 步）。
- 处理顺序：
  1. `isMailReady()` 为 false → 503（message `Email features are not available on this server`，沿既有 EMAIL_UNAVAILABLE 口径；不触 SMTP、不写审计）；
  2. 地址校验（400）→ 归一化；
  3. 限流（429 + Retry-After）；
  4. `sendTestMail(to, lng)`——**同步等 SMTP 结果再响应**（D161：本端点的目的就是当场看到结果，与 REGISTER/PASSWORD-RESET-REQUEST 的响应先行、投递后台相反；SMTP 同步调用秒级，管理员手动触发量级可接受）；邮件为**固定内置三语测试文案**（D160：不走六份模板的存储与编辑——模板写坏了反而测不出通道；验的是通道配置，模板样式由预览承担；正文含服务器发信时间，不含任何密钥/配置值/令牌；纯文本无 HTML 版；语言随管理员界面语言，缺失或非法回退 `en`）；
  5. 审计 `mail_test_sent`（result 随投递结果 success/failure——`AUDIT_FAILURE_TYPES` 扩入本事件；detail `{ maskedAddress }`，收件地址按既有脱敏口径；consent `consentOf(admin)`）；
  6. 响应。
- 响应 200（投递成功）：`{ "success": true, "data": { "sent": true } }`
- 响应 200（**投递失败——测试的预期输出之一，不是接口错误**）：`{ "success": true, "data": { "sent": false, "reason": "<可读失败原因>" } }`——`reason` 为 `describeDeliveryError(error)` 脱敏摘要（mailer.js 既有纯函数：message 中的地址/URL/64-hex 替换为 [address]/[link]/[token]，无 message 记类型名）；**绝不带出配置密钥、SMTP 口令、收件地址全文与邮件正文**；原始错误对象不进响应、不进日志。
- 错误：400 `Invalid test recipient address`；401；403；403 `GATE_REQUIRED`；429（限流）；503（通道未启用）；500（数据库/审计写入失败——PA-6；测试结果已获知但因审计失败返回 500，界面提示重试）。无 `code` 字段（DA-9）。

#### 4.4.7 审计写入器扩展（P-04 白名单 +3 事件、+4 校验器；【R24 追加】+1 事件、+1 失败类）

`server/lib/auditLog.js`（既有文件，本轮扩展）：

```js
// AUDIT_DETAIL_KEYS 增加（EP-AUDIT-01 由 28 值扩至 30 值；【追加】30→31 值）：
mail_template_updated: ['type', 'language', 'subjectLength', 'bodyLength'],
mail_template_reset:   ['type', 'language'],
mail_test_sent:        ['maskedAddress'],

// FIELD_VALIDATORS 增加：
type:          (v) => MAIL_TPL_TYPES.has(v),      // 'password_reset' | 'email_verify'
language:      (v) => MAIL_TPL_LANGUAGES.has(v),  // EP-I18N-01 三值
subjectLength: isCount,                            // 非负整数
bodyLength:    isCount,                            // 非负整数（净化后 html 的 .length）
// maskedAddress 校验器已由 R23 注册（脱敏格式），mail_test_sent 复用
```

事件源接入清单：

| 事件 | 调用点 | actor | subject | consent | detail |
|------|--------|-------|---------|---------|--------|
| `mail_template_updated` | MAIL-TPL-SAVE 写入成功后 | 管理员 | null | `consentOf(admin)` | `{type, language, subjectLength, bodyLength}`（bodyLength 按净化后 `.length`） |
| `mail_template_reset` | MAIL-TPL-RESET 且本次调用删除了存储记录 | 管理员 | null | `consentOf(admin)` | `{type, language}` |
| 【追加】`mail_test_sent` | MAIL-TEST（SMTP 调用返回后） | 管理员 | null | `consentOf(admin)` | `{ maskedAddress }`（收件地址按既有脱敏口径；不含 reason 与正文——失败摘要在服务端日志） |

- `mail_template_*` 两事件均为 success 类；【追加】`mail_test_sent` **result 可为 success/failure**——`AUDIT_FAILURE_TYPES` 扩入本事件（首个由管理员主动触发、可能失败的治理触发事件：测试的意义就是暴露配置错误，成败都是排查事实）；`recordAudit` 失败即请求 500（P-04 PA-6）。
- 不记主题与 HTML 正文全文（DA-12）；保存失败不落库也不写事件（没有「成功之外的独立事实」）；测试发送的投递失败**写 failure 事件**（真实外发已发生，成败都是事实——与「保存失败不写」不同类）。
- IP 记录沿 P-04 API §4.1.4 既有策略（管理员操作，按操作者同意状态判定），本模块不新增规则。

#### 4.4.8 校验规则汇总（跨接口）

| 规则 | 端点 | 结果 |
|------|------|------|
| `type`/`language` 在封闭集合内 | SAVE / RESET | 400 `Unknown mail template` |
| 主题 1–200、正文 1–65,536、含 `{{link}}`、净化通过 | SAVE | 400（§3.4 三类 message） |
| 保存失败（校验或净化）不写库不写审计 | SAVE | 400 |
| 恢复默认幂等：键不存在时成功且不写事件 | RESET | 200 默认全文、无事件 |
| 非管理员读写 | 四端点（含 MAIL-TEST） | 403 |
| 门控未过 | 全局中间件 | 403 `GATE_REQUIRED` |
| 渲染失败回退默认、不写审计 | `renderMailMessage` | 进程内回退（§4.1.4） |

### 4.5 领域事件与集成

- 无 MQ、无 SSE、无推送：模板变更在下次发信时生效（缓存已失效）；管理界面即时回显。
- 仓储：app_settings 直访（与既有模块一致，无仓储抽象层）。
- 关联域调用：仅 P-04 `recordAudit`（§4.4.7）；不读写 `users`（`updatedBy` 为用户名字符串，不存账号 id——沿注册开关口径，无孤儿清洗需求）。
- 备份：`app_settings` 已在 `COLLECTIONS`（D-02 FR-1），邮件模板随集合走；数值时间戳无需日期复活（P-04 §5.6 还原名单不含 app_settings）。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| MAIL-TPL-CURRENT / SAVE / RESET | HTTP | 后台「邮件」区域（admin-page PageSpec 增量，D4） |
| MAIL-TEST（【R24 追加】） | HTTP | 后台「邮件」区域通道状态块（admin-page v2.0 §4.10，D163） |
| `renderMailMessage(type, language, link)` | 进程内函数 | S-01 `sendVerificationMail` / `sendResetMail`（注册验证邮件、设置页绑定验证邮件、邮件自助重置邮件三处共用渲染路径） |
| 白名单净化（哨兵往返） | 进程内函数 | 本模块保存与渲染两处 |

### 5.2 集合操作清单

| 集合 | 操作 | 位置 |
|------|------|------|
| app_settings | `findOne({_id:'mail_templates'})` | MAIL-TPL-CURRENT、`renderMailMessage`（缓存未命中时） |
| app_settings | `updateOne({_id:'mail_templates'}, { $set: { 'templates.<key>': …, updatedAt } }, { upsert })` | MAIL-TPL-SAVE |
| app_settings | `updateOne({_id:'mail_templates'}, { $unset: { 'templates.<key>': '' }, $set: { updatedAt } }, { upsert })` | MAIL-TPL-RESET |
| audit_logs | `insertOne`（经 `recordAudit`） | SAVE、（删除记录时的）RESET 与 MAIL-TEST（【R24 追加】，成败均写） |

### 5.3 DDL / 索引

无新增集合、无新增索引：单例文档在 `app_settings` 上以 `_id` 定位（默认索引足够）；`templates` 为文档内对象键，不需要键级索引（六键全量读取、按键 `$set`/`$unset`）。

## 6. 更新记录

**变更类型词汇表**：`initial` 为首次生成；`interface_added`、`field_added`、`enum_added`、`rule_added`、`event_added` 等按引擎分册。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.1 | 2026-12-20 | field_added / copy_changed | 【Gate2 走查 W-1/W-2 回写】① §4.4.5 MAIL-TPL-RESET 键集校验收紧：`type`+`language` 按与 SAVE 同一封闭集合（`isKnownTemplateKey`）在入口校验，集合外（未知 language 在内）一律 400 `Unknown mail template`、不写库不写审计——此前未知 language 经 `defaultTemplate` 回落 en 返回 200（实现侧 server/routes/admin.js，测试 adminMailRoutes.test.js 补一例）；② §4.1.6 SANITIZE_OPTIONS 配置块按实装更正：allowedStyles **原记 20 项、实装 22 项**（补 `border-top` 落款分隔线、`padding-top` 落款块上留白——默认模板骨架要用），补 `allowProtocolRelative: false`（以 `//` 开头的协议相对地址一律拒绝）。接口路径、成功响应、错误 message 零变更 | §4.4.3、§4.1.6 |
| v1.1 | 2026-12-20 | interface_added | 【R24 追加需求 D160~D163】新增第 4 个端点 MAIL-TEST `POST /api/admin/mail/test`（三段式）：管理员当场输入收件地址、同步等 SMTP 结果再响应（成功 `sent:true`；投递失败 **200** `sent:false` + `reason` 为 `describeDeliveryError` 脱敏摘要——测试的预期输出之一，不是接口错误；绝不带出密钥/口令/地址全文/正文）；固定内置三语测试文案**不走模板存储**（D160：验通道配置，模板样式由预览承担；正文含发信时间、无密钥）；503 沿 EMAIL_UNAVAILABLE 口径；per-账号 5 次/3600s 限流（EP-PROTECT-05 `mailTest`）；审计 `mail_test_sent`（EP-AUDIT-01 30→**31**，result 可为 failure——`AUDIT_FAILURE_TYPES` 扩入，detail 只记脱敏地址）；requireAuth+requireAdmin、不入 `GATE_EXEMPT`；不新增任何依赖 | §4.4.1、§4.4.6、§3.4、§4.4.7 |
| v1.0 | 2026-12-19 | initial | 【R24】新增模块（P-06 首份 API 文档）：三个三段式管理端点（`/api/admin/mail-templates/<current\|save\|reset>`）+ 进程内渲染入口 `renderMailMessage`；单例存储（`_id='mail_templates'`，未编辑键不落库）；{{link}} 必含校验与哨兵往返净化（sanitize-html，公告 0 条门槛）；渲染失败回退默认；纯文本由 HTML 派生；进程内缓存；审计两事件接入（EP-AUDIT-01 28→30）；枚举 EP-MAIL-01 入池、语言复用 EP-I18N-01 | — |

### 模板符合性自检记录（M1~M5）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构完整 | ✅ 1.x、2.x、3.x、4.x、5.x、6.x 齐全；第 2 章与 4.3 裁剪并标注 |
| M2 | 接口路径三段式 | ✅ 四端点：`/api/admin/mail-templates/<current\|save\|reset>` 与 `/api/admin/mail/test`（api-path-rules.md §2 第 2 条；资源连字符沿 A8 `password-reset` 先例、读操作状态词沿 `current` 先例） |
| M3 | 枚举引用有定义 | ✅ EP-MAIL-01 新入池（enum-pool.md §3.9【R24】）、EP-I18N-01 复用（§3.6）、EP-AUDIT-01 扩值（§3.7；v1.1 追加后 31 值）；无未定义引用 |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录含本次更新行 | ✅ §6 v1.1 行（【R24 追加】）+ v1.0 initial 行 |
