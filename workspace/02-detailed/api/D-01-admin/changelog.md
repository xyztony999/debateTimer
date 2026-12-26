# D-01 权限与用户治理 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-D-01-admin.md](api-D-01-admin.md) v1.5 |
| 对比基线 | v1.4（2026-12-20，R25 卡片首页；2026-12-21 发布） |
| 生成日期 | 2026-12-26（v1.5 负责人裁定修订行）；2026-12-25（v1.5 行）；2026-12-20（v1.4 行；v1.0~v1.3 各行为新建本文件时按主档 §6 补登）；2026-12-21 补登 v1.4 的 I-3 行号引用更正一行 |
| 变更主题 | v1.5【R27】（已发布（2026-12-26，PR #98））：通行密钥联动——A1 增 `passkeyCount`、A7 重置的前置条件放宽并同时清空通行密钥、A10 `selfTotp` 增 `passkeyCount`，接口数不变；v1.4【R25】（已发布（2026-12-21，PR #96））：A10 在既有路径上为后台卡片首页扩展——新增 `templateCount` / `publicTemplateCount`，`mailReady` 布尔由 P-06 的 `mail` 状态对象取代；接口数与鉴权链不变；v1.4 就地注（2026-12-21）：§4.4.1 挂载与鉴权的 admin 路由行号引用更正 `admin.js:39→82`（I-3；接口契约零变更，Gate 1 第 2 轮 W-11 补登）；v1.3【R24】：新增 A10 总览聚合、A1 增 `emailStatus` / `emailPendingMasked`；v1.2【R23】：A8 密码重置链接签发、A9 服务器脚本、A1 增 `emailMasked`；v1.1【R20】：A7 两步验证重置、A4 执行顺序、治理动作写审计 |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
| v1.5 | 2026-12-26 | rule_changed | §4.4.2 A3 / A8 / A9、§5.1、§5.2 | 【D330 修订（就地，版本号不变；2026-12-26 负责人裁定，修订 D286）】密码重置成功后清空该账号的全部通行密钥——A3 直接改密（`password` 提供时）与 A9 服务器脚本 `reset-password.js` 在同一次写入里 `$unset: { passkeys: '' }`（口令验证器 `totp` 不动）；A8 签发的链接由持链接者完成重置时由 S-01 清空（PASSWORD-RESET-COMPLETE）。审计沿用既有事件（A3 `password_reset`、A9 `password_reset_completed`），不逐条写 `passkey_removed`、不补记清除数量，detail 不记凭据标识与公钥（沿 A7 `totp_reset` 的既有口径）；接口路径、响应与错误码零变更 |
| v1.5 | 2026-12-25 | copy_changed | §4.4.2 A1 | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】I-14：用户表四态的说明由「通行密钥 n 条」更正为「仅通行密钥」（与界面文案一致，不显示条数；首页摘要仍显示条数）。wire 契约零变更 |
| v1.5 | 2026-12-25 | interface_changed | §4.4.1、§4.4.2 A1 / A10、§3.4 | 【R27】（设计稿、未实现；全局 D314）A1 `GET /api/admin/users` 响应新增 `passkeyCount`（0–5，账号下通行密钥的条数，读出时派生）；A10 `GET /api/admin/overview/summary` 的 `selfTotp` 由 `{ enabled }` 扩为 `{ enabled, passkeyCount }`——只增字段，路径与端点编码不变。用户表「两步验证」列据此显示四种状态；任何管理接口都不返回他人通行密钥的名称、凭据标识与公钥 |
| v1.5 | 2026-12-25 | rule_changed | §4.4.2 A7、§4.4.3、§4.5、§5.2 | 【R27】A7 `POST /api/admin/totp/reset` 的前置条件由「目标已开启两步验证」放宽为「口令验证器已开启或通行密钥至少有一条」（两者都没有才 400，message 不变）；执行改调 S-01 导出的 `resetTwoFactor`（原 `removeTotp`——移除口令验证器、整体移除通行密钥、销毁目标全部会话）；审计事件仍是 `totp_reset` |
| v1.5 | 2026-12-25 | rule_added | §1、§3.2、§4.1 | 【R27】设计决策 DA-17~DA-19（全局 D314 的模块落点）；§1.1 / §1.2 改述通行密钥联动，§1.5、§3.2、§4.1 同步；接口数不变（九个 HTTP 端点），鉴权链、门控、限流不变 |
| v1.4 | 2026-12-21 | copy_changed | §4.4.1 | 【Gate 1 第 1 轮 I-3 修订（就地，版本号不变）】§4.4.1 末段挂载与鉴权的 `server/routes/admin.js` 行号引用由 `:39` 更正为 `:82`（本轮实读）；接口路径、请求、响应与规则零变更（Gate 1 第 2 轮 W-11 补登；同批 §1.3 DA-1 / §3.3 权限守卫的同类引用按 I-7 一并更正） |
| v1.4 | 2026-12-20 | interface_changed | §4.4.1、§4.4.2 A10 | 【R25】A10 `GET /api/admin/overview/summary` 响应新增 `templateCount`（`configurations.countDocuments({})`）与 `publicTemplateCount`（`countDocuments({ isPublic: true })`）；`mailReady` 布尔移除，由 `mail` 状态对象 `{configured, source, userVisible, missing}` 取代（经 P-06 `getMailStatus(appSettings)`——第一级：发信服务已配置；来源 EP-IDENT-04；第二级：对用户开放；未配置原因类别 EP-MAIL-03）。路径与端点编码不变；仍只读、不写审计、来源失败整体 500。移除 `mailReady` 属不兼容变化，按次版本登记（唯一消费方是同批发布的后台前端，发布窗口很短；理由同 P-06 API v1.2 §6） |
| v1.4 | 2026-12-20 | rule_added | §1、§3.4、§4.4.3、§5 | 【R25】设计决策 DA-16（全局 D204 的模块落点）；§1.1 / §1.2 改述「卡片首页 + 区域页」与 A10 的角色；§1.5 增 P-06 上下文行（A10 经 `getMailStatus` 读取、本域不判定）；§3.4 枚举增 EP-IDENT-04（复用）与 EP-MAIL-03；§4.4.3 规则 +1 行；§5.1 消费方由「总览」区域改记卡片首页 `/admin`；§5.2 增 configurations 两次计数与 app_settings（经 P-06）两行；接口数不变（九个 HTTP 端点） |
| v1.3 | 2026-12-19 | interface_added | §4.4.1、§4.4.2 | 【R24】新增 A10 后台总览聚合 `GET /api/admin/overview/summary`（三段式；只读、无限流、不写审计——七项实时聚合全部经各域既有读取语义；聚合来源失败整体 500） |
| v1.3 | 2026-12-19 | interface_changed | §4.4.2、§3.4 | 【R24】A1 响应追加 `emailStatus`（EP-IDENT-12：unbound/pending/verified，读出时派生）与 `emailPendingMasked`（待验证候选地址的脱敏值或 null）——修订 R23 D99：候选地址以脱敏形式进入管理面 |
| v1.3 | 2026-12-19 | rule_added | §1.3、§3.4、§4.4.3、§5.2 | 【R24】设计决策 DA-14 / DA-15（全局 D148 / D149 落点）；校验规则增「emailStatus 三态派生」「总览只读」两行；EP-IDENT-12 入池（enum-pool.md v1.5）；§5.2 增 app_settings / announcements / audit_logs 只读三行与 users 计数注 |
| v1.2 | 2026-12-19 | rule_changed | §4.4.2 | 【R23 复查修订（M-1，就地）】A9 脚本 stdin 为管道时只读一次、按提示顺序取行；退出码改为说真话——0 仅表示口令确已重置 |
| v1.2 | 2026-12-19 | interface_added | §4.4.1、§4.4.2 | 【R23】新增 A8 密码重置链接签发（三段式 `POST /api/admin/password-reset/issue`，body `{userId}`；不能对自己签发；签发不改口令不销毁会话，明文链接仅在签发响应出现一次）与非 HTTP 的 A9 服务器脚本 reset-password.js |
| v1.2 | 2026-12-19 | interface_changed | §4.4.2、§3.4 | 【R23】A1 响应追加 `emailMasked`（string 或 null，读出时脱敏、不落库） |
| v1.2 | 2026-12-19 | rule_added / event_added | §1.3、§4.4.3、§4.5 | 【R23】设计决策 DA-11~DA-13；校验规则增「不能对自己签发」「不返回完整邮箱」两行；审计事件增 `password_reset_issued`（A8）与 `password_reset_completed`（A9 脚本） |
| v1.1 | 2026-11-24 | interface_added / interface_changed / rule_added | §1.3、§4.4.2、§4.5 | R20 增量设计：新增 A7 两步验证重置（三段式 `POST /api/admin/totp/reset`）；A1 响应新增 `totpEnabled`；A2、A3、A6、A7 写审计事件；A4 改为「写 user_deleted → 清洗审计日志 → 写 audit_scrubbed → 销毁会话 → 删模板 → 删账号 → 广播」；设计决策 DA-7~DA-10 |
| v1.0 | 2026-11-11 | initial | §4.4 | 逆向归档初稿：按 d3 分册模板从现有实现（admin.js 六端点 + 鉴权链 + 代管放行）归纳；章节按主数据类裁剪（第 2 章不适用） |

## 逐章对比说明（相对 v1.4）

| 章节 | v1.4 | v1.5 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.4；输入引 PRD v1.4 与 AA v1.7 | 版本 v1.5；状态加 v1.5【R27】设计稿；输入补 D-01 PRD v1.5 与 S-01 API v1.5（D314）；实现索引补 R27 规划落点 | 补充 |
| §1.1 | 至 R25 卡片首页 | 追加【R27】一段：A1 / A7 / A10 三处随通行密钥调整，端点数不变 | 补充 |
| §1.2 | 九个端点 | 做什么补三处联动；不做什么补「通行密钥归 S-01、本域只读条数」 | 补充 |
| §1.3 | DA-1~DA-16 | 追加 DA-17~DA-19（`passkeyCount` 投影、A7 前置条件与清除范围、A10 字段） | 新增 |
| §1.5 | 七个外部上下文 | S-01（两步验证）行补 `resetTwoFactor` 与条数读取 | 修订 |
| §3.2 | 依赖至 `getMailStatus` | `removeTotp` 行补改名与扩展 | 修订 |
| §3.4 | 投影至 `emailPendingMasked` | 追加 `passkeyCount` | 补充 |
| §4.1 | 至 audit_logs | 增「`passkeys` 数组」一行（只读长度、只做整体移除） | 补充 |
| §4.4.1 | A1 / A7 / A10 三行 | 三行各加【v1.5】注 | 修订 |
| §4.4.2 | A1、A10、A7 详情 | A1 响应加字段并新增语义注；A10 第 5 项与响应加 `passkeyCount` 并新增用法说明；A7 第 4 步判定、执行与使用场景改述；2026-12-25 就地注：A1 语义注里用户表四态由「通行密钥 n 条」更正为「仅通行密钥」（Gate 1 I-14）；2026-12-26 负责人裁定修订 D330：A3 直接改密同请求清空 `passkeys`（审计仍 `password_reset`）、A8 完成时由 S-01 清空通行密钥、A9 脚本 `$unset passkeys`（审计仍 `password_reset_completed`） | 修订 |
| §4.4.3 / §4.4.4 | 至 R25 | 规则 +2 行；`removeTotp` 改调 `resetTwoFactor` | 补充 |
| §4.5 | A7 写 `totp_reset` | 补「同时清空通行密钥，事件不变」 | 补充 |
| §5.2 | `updateOne($unset totp)` | 同一次 `$unset` 连 `passkeys` 一起移除；D330 增 A3 与 A9 两行（同一次写入 `$unset passkeys`，`totp` 不动） | 修订 |
| §6 | v1.4 三行 | v1.5 五行（三行增量 + 一行 Gate 1 第 1 轮就地修订 + 一行负责人裁定 D330 修订） | 扩展 |
| 其余各节 | — | 不变（A2、A4、A5、A6 的路径、请求、响应与规则未动；A1、A3、A7、A8、A9、A10 见上） | 无 |

## 逐章对比说明（相对 v1.3）

| 章节 | v1.3 | v1.4 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.3；输入引 PRD v1.3 与 AA v1.6 | 版本 v1.4；状态加 v1.4【R25】设计稿；输入改引 PRD v1.4、AA v1.7 / FL v1.9、D185 / D204 与 P-06 API v1.2；实现索引补 R25 规划落点 | 补充 |
| §1.1 | R24 的 A10 总览与 A1 邮箱状态 | 追加【R25】卡片首页一段：A10 路径不变、补两类字段、接口面仍九个 | 补充 |
| §1.2 | 九个端点、总览只读 | 做什么补「A10 扩展为首页聚合」；不做什么补「首页聚合只读、发信服务判定属 P-06」 | 补充 |
| §1.3 | DA-1~DA-15 | 追加 DA-16（A10 扩展字段与 `mail` 状态对象） | 新增 |
| §1.5 | 七个外部上下文 | 增 P-06 一行（A10 经 `getMailStatus`） | 新增 |
| §3.4 | 枚举清单至 EP-IDENT-12 | 增 EP-IDENT-04（复用）与 EP-MAIL-03 两条 | 补充 |
| §4.4.1 | A10「后台总览聚合（七项）」、代码列「规划」 | A10 说明改为首页聚合并注明 v1.4 响应变化；代码列更正为 `admin.js:172-219`；补「路径与编码不变」一句；2026-12-21 就地注：末段挂载与鉴权的路由行号引用更正为 `admin.js:82`（I-3） | 修订 |
| §4.4.2 A10 | 第 4 项 `mailReady`；响应含 `mailReady: false` | 第 4 项改 `mail` 状态对象、新增第 8 项两个模板计数；响应同步；新增两条用法说明（`mail` 四字段的消费方式、模板计数的含义） | 修订 / 补充 |
| §4.4.3 | 至「总览只读」一行 | 增「首页聚合只读不变、`mail` 取自 P-06、两个计数实时」一行 | 补充 |
| §5.1 | A10 消费方为「总览」区域 | 改记卡片首页 `/admin`（FL v1.9「所有设置」） | 修订 |
| §5.2 | 至 audit_logs 只读一行 | 增 configurations 两次计数与 app_settings（经 P-06）两行 | 补充 |
| §6 | v1.3 三行 | v1.4 三行（2026-12-20 两行 + 2026-12-21 一行 I-3 行号引用更正；Gate 1 第 2 轮 W-11 与主档 §6、INDEX 同步） | 扩展 |
| 其余各节 | — | A1~A9 不变（路径、请求、响应、规则、审计事件、SSE 均未动） | 无 |

## 与其他模块的衔接

| 对方模块 | 衔接内容 | 对方文档 |
|---------|---------|---------|
| P-06 邮件发送 | A10 的 `mail` 状态对象经 P-06 进程内 `getMailStatus(appSettings)` 取得；本域不读发信服务配置文档、不判定通道状态；`mailReady` 移除后，面向用户的邮件界面显隐仍只看 S-01 STATUS | P-06 API v1.2 §4.1.8、§4.4.12 |
| S-02 / S-03 | `templateCount` / `publicTemplateCount` 读 `configurations` 集合；公开与否沿 `isPublic` 布尔的广场过滤语义（`server/routes/gallery.js:55`） | S-02 API v1.0、S-03 API v1.1 |
| P-04 审计日志 | A10 的 `recentAudit` 经 AUDIT-LIST 语义只读（pageSize=5）；发信服务配置两事件经同一通道在审计日志卡可见 | P-04 API v1.5 |
| 枚举池 / 通用枚举 | EP-IDENT-04（配置来源，复用）与 EP-MAIL-03（未配置原因类别）在 A10 只读展示 | enum-pool.md v1.7、common-enums.md v1.6 |
| S-01 账号与准入【R27】 | A1 与 A10 读取账号文档里 `passkeys` 的条数（`passkeyCount`，与 S-01 的 TOTP-STATUS、LOGIN 挑战响应同一字段名）；A7 改调 `resetTwoFactor`（同时清空通行密钥）；审计事件仍为 `totp_reset` | S-01 API v1.5 §3.5、§4.4 |

## 变更类型词汇表

| 变更类型 | 含义 | 需要目标节号 |
|---------|------|------------|
| `initial` | 首次生成 | 否 |
| `interface_added` / `interface_changed` / `interface_removed` | 接口增删改 | 是 |
| `rule_added` / `rule_changed`、`event_added` / `event_changed` | 规则、领域事件增删改 | 是 |
| `enum_added` / `enum_value_added` / `enum_value_changed` | 枚举增删改 | 是 |
| 其余 | 同引擎 d3-api 分册词汇表 | 是 |

## 版本号规则

`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。v1.4 移除了 A10 响应里的 `mailReady` 字段，属不兼容变化，按次版本登记——理由见主档 §6 v1.4 行（唯一消费方是同批发布的后台前端、发布窗口很短；与 S-01 API v1.1 对 REGISTER 必填字段、P-06 API v1.2 对 MAIL-TPL-CURRENT 的处理一致）。v1.5 只增加字段、不改路径，内部函数改名不上 wire——按次版本登记。
