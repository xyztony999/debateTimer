# D-01 权限与用户治理 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-D-01-admin.md](api-D-01-admin.md) v1.4 |
| 对比基线 | v1.3（2026-12-19，R24 后台分区与总览） |
| 生成日期 | 2026-12-20（v1.4 行；v1.0~v1.3 各行为新建本文件时按主档 §6 补登）；2026-12-21 补登 v1.4 的 I-3 行号引用更正一行 |
| 变更主题 | v1.4【R25】（已实现（2026-12-21 交付，待发版））：A10 在既有路径上为后台卡片首页扩展——新增 `templateCount` / `publicTemplateCount`，`mailReady` 布尔由 P-06 的 `mail` 状态对象取代；接口数与鉴权链不变；v1.4 就地注（2026-12-21）：§4.4.1 挂载与鉴权的 admin 路由行号引用更正 `admin.js:39→82`（I-3；接口契约零变更，Gate 1 第 2 轮 W-11 补登）；v1.3【R24】：新增 A10 总览聚合、A1 增 `emailStatus` / `emailPendingMasked`；v1.2【R23】：A8 密码重置链接签发、A9 服务器脚本、A1 增 `emailMasked`；v1.1【R20】：A7 两步验证重置、A4 执行顺序、治理动作写审计 |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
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

## 变更类型词汇表

| 变更类型 | 含义 | 需要目标节号 |
|---------|------|------------|
| `initial` | 首次生成 | 否 |
| `interface_added` / `interface_changed` / `interface_removed` | 接口增删改 | 是 |
| `rule_added` / `rule_changed`、`event_added` / `event_changed` | 规则、领域事件增删改 | 是 |
| `enum_added` / `enum_value_added` / `enum_value_changed` | 枚举增删改 | 是 |
| 其余 | 同引擎 d3-api 分册词汇表 | 是 |

## 版本号规则

`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。v1.4 移除了 A10 响应里的 `mailReady` 字段，属不兼容变化，按次版本登记——理由见主档 §6 v1.4 行（唯一消费方是同批发布的后台前端、发布窗口很短；与 S-01 API v1.1 对 REGISTER 必填字段、P-06 API v1.2 对 MAIL-TPL-CURRENT 的处理一致）。
