# PRD — 系统配置（D-02）

| 属性 | 值 |
|------|-----|
| 版本 | v1.4 |
| 日期 | 2026-12-21 |
| 模块编码 | D-02（基础数据域，无子模块） |
| 状态 | v1.0 为逆向归档（系统已上线，如实反映现有实现）；v1.1 增量以【R20】标注，已随 R20 实现发布（2026-11-24，PR #91）；v1.2 增量以【R24】标注，已随 R24 发布（2026-12-20，PR #95）；v1.3 增量以【R25】标注，已发布（2026-12-21，PR #96）；v1.4 增量以【R26】标注——站点品牌配置单例存储，已发布（2026-12-22，PR #97） |
| 关联 | S-01 账号与准入（注册开关的业务消费方）、D-01 权限与用户治理（设置读写通道挂 admin 路由；【R24】站点设置区域的呈现归属）、S-02 赛制模板管理 / S-03 模板广场（预置导入的写入目标）、P-04 审计日志（开关变更事件的接收方）、P-06 邮件发送（【R24】邮件模板单例的存储宿主——存储语义归本域，内容校验与净化归 P-06；【R25】发信服务配置单例的存储宿主——存储语义归本域，校验、加密与生效配置解析归 P-06）、P-08 站点品牌（【R26】品牌配置单例的存储宿主——存储语义归本域，字段校验、两级生效解析与匿名出口归 P-08；官网形态开关字段同宿主、取值语义归 P-07） |
| 实现索引 | server/lib/authPolicy.js、server/routes/admin.js:41-102、server/routes/auth.js:35-54、server/index.js:87、server/scripts/backup.js、server/scripts/import-configurations.js；【R26】server/lib/siteBranding.js（新，规划落点见 P-08 PRD v1.0 表头） |

## 1. 业务目标与范围

### 1.1 业务目标（G1）

承载 BA 范围外的系统级配置两件事：**① 系统级设置的持久化存储**——`app_settings` 单文档模式，当前唯一实例为「注册开放开关」（管理侧持久化，重启与备份恢复后保持）；**② 预置赛制批量导入**——服务端 CLI 脚本把预置样例赛制（UOMDC/BP/奥瑞冈等）批量灌入库并可直接发布到模板广场，供新部署开箱即用（FL 2.3.2.2）。

【R24】v1.2 起扩展为三件事：**③ 邮件模板的存储宿主**——`app_settings` 新增 `_id='mail_templates'` 单例文档（`templates` 一个字段装六份自定义模板；存储语义归本域，内容校验、净化、渲染与回退归 P-06，见 P-06 PRD §5/§7；决策 D121/D127）；**站点设置区域**——后台的「站点设置」区域承载本模块设置项的管理面呈现（R24 时为左侧导航分区之一；现有注册开关在此区域，后续站点级设置也放这里；区域是呈现分组，不新增存储形态，用户裁定 D116、AA v1.6 D-02 功能说明）。

【R25】v1.3 起再扩一件事：**④ 发信服务配置的存储宿主**——`app_settings` 新增 `_id='mail_smtp'` 单例文档（主机、端口、加密方式、账号、密码封套、发件人显示名与地址、站点链接基址；存储语义归本域，校验、加密、生效配置解析与兜底归 P-06，见 P-06 PRD v1.2 §5.9；决策 D171 / D176 / D188）。它与邮件模板单例互相独立——清除发信服务配置不触动模板。「站点设置」区域本身不变，【R25】起区域的入口由后台卡片首页进入（D-01 PRD v1.4 FR-12）。

【R26】v1.4 起再扩一件事：**⑤ 站点品牌配置的存储宿主**——`app_settings` 新增 `_id='site_branding'` 单例文档（站点名称、Logo 图片数据、品牌主色、站点对外地址、官网形态开关取值、数值时间戳；存储语义归本域，字段校验、两级生效解析（后台优先、环境变量兜底）、缓存与匿名品牌出口归 P-08，见 P-08 PRD v1.0 §5/§7；官网形态开关字段的取值语义归 P-07，D227/D237）。它与邮件模板、发信服务配置两个单例互相独立——恢复品牌默认不触动另两者。品牌配置的管理面呈现也落在「站点设置」区域（FL v1.10 §2.3.3.4，D229），区域本身仍是呈现分组、不新增存储形态。

### 1.2 功能范围（G2）

**做什么**：
- app_settings 单文档存储模式：固定字符串 `_id` 的单例文档，天然唯一（无需索引）、非 24-hex 可在备份往返中按普通字符串存活（server/lib/authPolicy.js:1-4 注释）
- 注册开关读写通道：`GET/PUT /api/admin/settings/registration`（挂 D-01 admin 路由）；PUT 校验 boolean、upsert 写入 `{registrationOpen, updatedAt, updatedBy}`；GET 返回 `{registrationOpen, source: admin|env, envDefault, updatedAt, updatedBy}`（server/routes/admin.js:41-102）
- 回落语义：管理员从未写过时按 env `ALLOW_REGISTRATION`（默认关闭）；写过之后 DB 值优先，env 仅作紧急开关（删 app_settings 的 registration 文档可恢复 env 语义，server/.env.example 注释）
- 备份容错：app_settings 纳入备份集合清单，恢复副本必须保留开关，否则静默回落 env（server/scripts/backup.js COLLECTIONS 及注释）
- 预置导入脚本：`node scripts/import-configurations.js --file <export.json> --owner <username> [--dry-run] [--force] [--public]`，支持 4 种 JSON/NDJSON 导入格式，同名模板默认跳过、`--force` 覆盖（保留原 `_id` 与 createdAt），`--public` 直接发布到广场（server/scripts/import-configurations.js:12-35, 89-183）
- 【R24】邮件模板单例存储：`app_settings` 新增 `_id='mail_templates'` 文档，`templates` 字段按 `type:language` 六键装自定义模板（subject/html/updatedAt/updatedBy，数值时间戳）；未编辑的键不存在即默认模板；字段结构、封闭键集、净化与校验语义见 P-06 PRD §5.1/§5.2/§7（FR-3）——本域只提供「单例文档 + 读写通道」的存储语义，与注册开关同款
- 【R24】站点设置区域登记：后台「站点设置」区域（D-01 FR-10 分区之一）呈现本模块设置项；现有注册开关的管理界面归属该区域（D-01 FR-1 的读取语义与 FR-7 审计不变）；新增站点级设置时按「新增一个单例文档与读写端点」的既有扩展机制执行（§1.3 DS-1）。【R25】区域不变，入口自 D-01 v1.4 起由后台卡片首页进入（D-01 FR-12）
- 【R25】发信服务配置单例存储：`app_settings` 新增 `_id='mail_smtp'` 文档（主机、端口、加密方式、账号、密码封套、发件人显示名与地址、站点链接基址、数值时间戳）；文档不存在即未配置；密码在库里只有加密封套——字段含义、校验、加密与生效解析见 P-06 PRD v1.2 §5.9（FR-4）；本域只提供「单例文档 + 读写通道」的存储语义，与注册开关、邮件模板同款
- 【R26】站点品牌配置单例存储：`app_settings` 新增 `_id='site_branding'` 文档（站点名称、Logo 图片数据 base64、品牌主色、站点对外地址、官网形态开关取值、数值时间戳）；文档不存在即未配置（生效配置按 P-08 的兜底链解析）；字段含义、校验、两级生效解析与匿名品牌出口见 P-08 PRD v1.0 §5/§7（FR-5）；本域只提供「单例文档 + 读写通道」的存储语义，与注册开关、邮件模板、发信服务配置同款

**不做什么**：
- 不定义注册准入的业务规则——「何时允许注册、首用户短路、关闭时访客提示」归 S-01-03（本模块只提供存储与读写通道）
- 不做设置项的通用管理界面（当前唯一设置项的开关 UI 归管理页，FL 2.3.1.1）
- 不做运行时热加载/多设置项注册框架（新增设置项 = 新增一个单例文档与读写端点）
- 导入脚本不做 schema 演进迁移以外的数据清洗（老 schema 由 parse/migrate 链路归一化）
- 【R20】不提供审计日志的存储与查阅（属 P-04）；本模块只在开关变化时调用审计写入器
- 【R24】不承担邮件模板内容的校验、净化、渲染与回退（属 P-06 PRD §5.2/§5.4/§5.5）；本域只保证单例文档的存储与备份存活
- 【R24】不建站点设置区域的通用配置框架/界面生成器：区域是后台导航的呈现分组（D-01 FR-10），设置项仍按单例文档逐个登记
- 【R25】不承担发信服务配置内容的校验、加密与生效配置解析（属 P-06 PRD §5.9）；本域只保证单例文档的存储与备份存活，也不保存服务器环境变量的任何副本（环境变量只由 P-06 在没有后台配置时读取）
- 【R26】不承担站点品牌配置的字段校验、两级生效解析、缓存与匿名品牌出口（属 P-08 PRD v1.0 §5）；本域只保证单例文档的存储与备份存活，不保存服务器环境变量的任何副本（`SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL` 只由 P-08 在没有后台配置时读取）；官网形态开关字段的取值语义（根路径占用、能力判定）归 P-07（D227）

### 1.3 决策记录（现有实现的关键取舍）

| # | 决策 | 依据（代码注释/实现） |
|---|------|---------------------|
| DS-1 | 单文档固定字符串 `_id`（如 `'registration'`）而非配置表 | 天然唯一免索引；非 24-hex 备份往返存活（server/lib/authPolicy.js:1-4） |
| DS-2 | env 是回落不是覆盖：admin 写过之后 env 失效，可删文档恢复 | server/lib/authPolicy.js:17-22；.env.example 紧急开关说明 |
| DS-3 | `/api/auth/status` 与 `/register` 共享同一次读取的快照（userCount + setting 并行读），首用户角色判定与开关不会互相矛盾 | server/routes/auth.js:35-54 注释 |
| DS-4 | 首用户短路优先于一切：空库时永远开放注册，防止陈旧「关闭」文档锁死新部署 | server/lib/authPolicy.js:12-16 注释 |
| DS-5 | 导入脚本自建索引（ownerId+name 唯一、updatedAt 降序）并总是关闭连接（防 CI 挂起） | server/scripts/import-configurations.js:175-181 注释 |

## 2. 角色与对象

- **角色（G3）**：管理员（设置读写与预置导入的操作者，导入脚本以既有账号 `--owner` 落归属）；访客/注册用户为注册开关的间接受影响方（语义归 S-01）。
- **领域对象（G4/G5）**：AppSetting 单例文档（键值型设置项，按固定 `_id` 定位）；导入脚本产出的 Configuration 归 S-02/S-03。详见 §6。

## 3. 功能需求

### FR-1 注册开关设置存储（app_settings 单例）

- 文档形如 `{_id: 'registration', registrationOpen: boolean, updatedAt, updatedBy}`，`updatedBy` 取操作管理员用户名（server/routes/admin.js:82-87）
- 写入：`PUT /api/admin/settings/registration`，body 非 boolean 400；`updateOne + upsert`（server/routes/admin.js:76-102）
- 读取：`GET /api/admin/settings/registration` 返回生效值 + 来源标记（`source: 'admin' | 'env'`）+ env 默认值 + 审计字段（server/routes/admin.js:45-74）
- 生效判定（消费方实现，归属 S-01 语义）：`userCount===0` 短路开放 → DB 值优先 → env 回落（server/lib/authPolicy.js:11-23）
- 备份：app_settings ∈ COLLECTIONS；sessions 故意排除（server/scripts/backup.js）
- 【R20】变更留痕：PUT 在存储值实际变化时写审计事件 `registration_setting_changed`（`from`、`to` 为变化前后的存储值，首次写入时 `from` 为 null）；同值重写不产生事件。事件只含开关值，不含其他设置
- 【R20】管理页展示：开关下方显示最后一次修改的管理员与时间；`source` 为 `env` 时显示「尚未在后台设置，当前按服务器默认（开放或关闭）」。此前后台已返回这两个字段但界面未展示（admin-page PageSpec v1.0 §4.3 登记的现状缺口 G3，自 v1.1 关闭）

### FR-2 预置赛制批量导入（服务端脚本）

- 入参：`--file`（必填，JSON/NDJSON）、`--owner`（非 dry-run 必填，须为已存在账号，否则报错提示先建号）、`--dry-run`（仅解析预览）、`--force`（同名覆盖）、`--public`（导入即发布广场）（server/scripts/import-configurations.js:12-79, 135-140）
- 支持格式：① `{"configurations": {名: 字段}}` 包装 ② 顶层层对象 ③ 文档数组 ④ NDJSON——由 parseConfigExport 统一归一化（server/scripts/import-configurations.js:29-34、scripts/lib/parseConfigExport.js）
- 落库字段：ownerId/name/schemaVersion(默认 2)/debateStages/timerSettings/stageOrder/stageLabels/stageGrace?/stageAutoAdvance?/teamNames?/shareToken=null/shareEnabled=false/isPublic（server/scripts/import-configurations.js:89-111）
- 冲突策略：同 owner 同名默认跳过并提示；`--force` 时 replaceOne 保留原 `_id` 与 createdAt（server/scripts/import-configurations.js:147-173）
- 收尾：建 `ownerId+name` 唯一索引与 `updatedAt` 降序索引；输出 inserted/updated/skipped 统计；finally 关闭 Mongo 连接（server/scripts/import-configurations.js:175-183）

### FR-3 【R24】邮件模板单例存储

- 文档形如 `{_id: 'mail_templates', templates: { '<type>:<language>': {subject, html, updatedAt, updatedBy}, ... }, updatedAt}`；键集封闭（`password_reset`/`email_verify` × `zh-Hans`/`en`/`fr-CA` 六键，未知键在 P-06 校验层拒绝，本域不感知键语义）
- **未编辑的键不存在**——「默认模板」只在 P-06 的代码里，数据库不存默认值副本（D127；文档被删即全部回默认，容错语义与注册开关被删回落 env 同款）
- 时间字段用数值时间戳（epoch-ms）：沿 P-05 D74 教训，`app_settings` 经备份往返时无需进日期还原清单（备份的日期还原名单不含 app_settings——P-04 §5.6 只还原 `audit_logs`/`users` 的 Date 字段）
- 读写通道挂 admin 路由（路径由 D3 按 API 规范定稿，`requireAuth`+`requireAdmin`，不加入 `GATE_EXEMPT`）；审计事件（`mail_template_updated`/`mail_template_reset`）由 P-06 写入点触发，本域不新增审计
- 备份与还原随 `app_settings` 集合既有名单走，无需改备份脚本

### FR-4 【R25】发信服务配置单例存储

- 文档形如 `{_id: 'mail_smtp', host, port, security, user, pass?, fromName, fromAddress, linkBase, updatedAt, updatedBy}`；`pass` 是密码的加密封套 `{iv, passEnc, authTag}` 或整个字段不存在——**数据库里永远没有明文密码**（P-06 PRD v1.2 §5.9.2）；各字段含义、校验规则、加密与生效配置解析（后台配置优先、服务器默认配置兜底）见 P-06 PRD §5.9，本域不感知其语义（与 FR-3「本域不感知键语义」同款）
- **文档不存在即「未配置」**：生效配置回到服务器默认配置（环境变量）——容错语义与注册开关被删回落 env（DS-2）、邮件模板被删回默认同款
- 与 `_id='mail_templates'` 是两个互相独立的文档：保存或清除发信服务配置不触动邮件模板，反之亦然
- 时间字段用数值时间戳（epoch-ms），沿 FR-3 的理由：`app_settings` 不进备份的日期还原清单
- 读写通道挂 admin 路由（路径由 D3 定稿，`requireAuth` + `requireAdmin`，不加入 `GATE_EXEMPT`）；审计事件（`mail_settings_updated` / `mail_settings_cleared`）由 P-06 写入点触发，本域不新增审计
- 备份与还原随 `app_settings` 集合既有名单走，无需改备份脚本；备份里的密码是密文、主密钥不在备份里（P-06 PRD §5.9.9）
- 决策 D188（存储语义归本域、内容与校验归 P-06——沿 R24 邮件模板的先例 D121）

### FR-5 【R26】站点品牌配置单例存储

- 文档形如 `{_id: 'site_branding', siteName, logo?, primaryColor, publicBaseUrl, siteMode, updatedAt, updatedBy}`；`logo` 是 `{data, width, height, size}`（base64 PNG 数据与元数据）或整个字段不存在——图片只存库、不落盘任何路径；各字段含义、校验规则、两级生效解析（后台优先、环境变量 `SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL` 兜底、对外地址次级回落既有 `PUBLIC_ORIGIN`）与匿名品牌出口见 P-08 PRD v1.0 §5/§7，本域不感知其语义（与 FR-3/FR-4 同款）
- `siteMode`（官网形态开关取值，`site`/`app`）随本文档存储：字段校验与「静态托管形态下不可变更」的保存约束在 P-08（P-08 PRD v1.0 §5.6），取值的作用语义归 P-07（D227/D237，P-07 PRD v1.0）
- **文档不存在即「未配置」**：生效配置按 P-08 的兜底链解析，各呈现面维持现状内置值——容错语义与注册开关被删回落 env（DS-2）、邮件模板被删回默认同款
- 与 `_id='mail_templates'`、`_id='mail_smtp'` 是互相独立的文档：恢复品牌默认不触动另两者，反之亦然
- 时间字段用数值时间戳（epoch-ms），沿 FR-3 的理由：`app_settings` 不进备份的日期还原清单
- 读写通道挂 admin 路由（路径由 D3 定稿，`requireAuth` + `requireAdmin`，不加入 `GATE_EXEMPT`）；匿名品牌出口是独立公开端点（P-08 PRD v1.0 §5.9）；审计事件（`site_branding_updated` / `site_branding_cleared`）由 P-08 写入点触发，本域不新增审计
- 备份与还原随 `app_settings` 集合既有名单走，无需改备份脚本
- 决策 D230（存储语义归本域、内容与校验归 P-08——沿 R24 D121 / R25 D188 先例）

## 4. 非功能需求（N1）

- 设置读取路径在 `/api/auth/status` 每请求一次（并行 count + findOne），量级无压力
- 备份轮转 14 天（KEEP_DAYS），设置随备份恢复不丢
- 导入脚本为离线运维操作，无并发诉求；执行时长以模板数量十级计

## 5. 验收标准

1. 管理员从未写开关时 `GET settings/registration` 返回 `source:'env'`；写入后返回 `source:'admin'` 且值持久（重启后保持）（server/routes/adminRoutes.test.js、server/lib/auth.test.js 覆盖，`bun test server/` 85 pass，2026-11-11 执行）
2. 空库（无用户）时无论开关/环境变量如何，注册始终开放（首用户短路）
3. `bun test` 中 backup 套件断言「COLLECTIONS 含 app_settings、不含 volatile sessions」（server/scripts/backup.test.js，已随上述套件通过）
4. 导入脚本：`--dry-run` 零写入；同名无 `--force` 跳过；`--force` 覆盖后 `_id`/createdAt 不变；`--public` 导入项 isPublic=true（脚本逻辑为现有实现；本归档会话未实际连库执行）
5. 管理页开关：PUT 成功后开关态更新、失败回弹（e2e/registration-toggle.e2e.js:27 既有规格；本归档会话未运行 Playwright）

## 6. 领域建模（D2-2）

### 6.1 本域信息

| 项目 | 内容 |
|------|------|
| 本域名称 | 系统配置（D-02） |
| 领域分层 | 基础数据域（AA v1.0：系统级引用数据与治理，无业务状态机，薄适配） |
| 聚合根 | 无（AppSetting 为键值单例值对象集合，无一致性边界诉求） |

### 6.2 领域对象清单

| 对象名 | 分类 | 与上级关系 | 核心业务字段 | 关键枚举字段 | 备注 |
|--------|------|-----------|------------|------------|------|
| AppSetting·注册开关 | 值对象（单例文档） | — | registrationOpen / updatedAt / updatedBy | registrationOpen: true / false | 固定 `_id='registration'`；source(env/admin) 为读取时派生 |
| 【R24】AppSetting·邮件模板集 | 值对象（单例文档） | — | templates（六键对象）、updatedAt | type: password_reset/email_verify；language: zh-Hans/en/fr-CA（键语义归 P-06，本域只管存储） | 固定 `_id='mail_templates'`；键不存在即默认模板；字段、生命周期与不变量见 P-06 PRD §7 与第二部分 |
| 【R25】AppSetting·发信服务配置 | 值对象（单例文档） | — | host、port、security、user、pass（封套或无）、fromName、fromAddress、linkBase、updatedAt、updatedBy | security: starttls / ssl（两项、不含「不加密」——D190 已于 2026-12-21 确认；取值归 P-06，D3 入池） | 固定 `_id='mail_smtp'`；文档不存在即未配置（生效配置回到服务器默认配置）；库里只有密码封套；字段、生命周期与不变量见 P-06 PRD v1.2 §7 与第二部分 |
| 【R26】AppSetting·站点品牌配置 | 值对象（单例文档） | — | siteName、logo（数据与元数据，或无）、primaryColor、publicBaseUrl、siteMode、updatedAt、updatedBy | siteMode: site / app（取值语义归 P-07，D237；封闭枚举 D3 入池） | 固定 `_id='site_branding'`；文档不存在即未配置（生效配置按 P-08 兜底链解析、呈现面维持现状内置值）；库里只有 Logo 的 base64 数据无路径；字段、生命周期与不变量见 P-08 PRD v1.0 §7 与第二部分 |
| 导入任务 | 子流程（运维脚本型） | 输入文件 + owner → 批量 Configuration | 见 FR-2 字段清单 | — | 一次性批处理，无持久化过程数据 |

### 6.3 子流程 I/O 契约

| 子流程 | 触发条件 | 输入 | 输出 | 输出写入 |
|--------|---------|------|------|---------|
| 预置赛制导入 | 运维手动执行 CLI | 导出文件（4 种格式）+ 归属账号 + dry-run/force/public 开关 | 标准化 Configuration 文档批次 + inserted/updated/skipped 统计 | S-02 configurations 集合（isPublic=true 时同时进入 S-03 广场可见集） |

### 6.4 关联领域对象

| 关联领域对象 | 所属业务域 | 关联字段 | 需获取信息 | 触发关系 | 映射模式 |
|------------|--------|---------|----------|---------|---------|
| User（账号） | S-01 账号与准入 | `_id`（owner）/ `updatedBy`(用户名) | 用户存在性、用户名 | 导入归属校验；开关审计字段 | 遵奉者 |
| Configuration（赛制模板） | S-02 赛制模板管理 | ownerId / name | 落库字段约定与索引 | 导入子流程批量写入 | OHS（复用 S-02 文档结构与唯一索引约定） |
| 注册准入判定 | S-01 账号与准入（S-01-03） | `setting.registrationOpen` | 生效布尔值 | 每次注册相关请求读取 | PL（读取方仅依赖「生效布尔值」这一发布契约，不感知存储细节） |
| 【R25】发信服务配置 | P-06 邮件发送 | 固定 `_id='mail_smtp'` | 无（校验、加密与生效解析归 P-06） | P-06 管理接口读写；发信前由 P-06 读取并解析 | 遵奉者（存储语义归本域，内容归 P-06——沿邮件模板先例） |
| 【R26】站点品牌配置 | P-08 站点品牌 | 固定 `_id='site_branding'` | 无（字段校验、两级生效解析、缓存与匿名出口归 P-08；siteMode 取值语义归 P-07） | P-08 管理接口读写；前端品牌区经匿名出口消费；P-06 渲染与 P-07 形态判定经解析层读取 | 遵奉者（存储语义归本域，内容归 P-08——沿邮件模板先例） |

### 6.5 过程数据分类表

| 数据项 | 类别 | 处理方式 |
|--------|------|---------|
| env 默认值（ALLOW_REGISTRATION 及限流等 env） | P7 计算中间值 | 读取时解析，不持久化 |
| source/envDefault 派生字段 | P2 展示数据 | 响应时计算 |
| CLI 参数与导入统计（inserted/updated/skipped） | P4 请求/响应结构 | 控制台输出，不落库 |
| 导入文件解析中间结构 | P7 计算中间值 | 解析后即弃 |
| 【R25】发信服务的生效配置、来源与未配置原因 | P2 展示数据（派生逻辑归 P-06） | 读取时由 P-06 派生（后台配置或服务器默认配置），不落库；环境变量六个键不进本域任何文档 |
| 【R26】站点品牌的生效配置、来源与派生标记 | P2 展示数据（派生逻辑归 P-08） | 读取时由 P-08 派生（后台配置、服务器默认配置或站点默认），不落库；`SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL` 不进本域任何文档 |

## 7. PRD 完备性检查（D2-1）

功能类型：**主数据（系统设置）+ 工具（批量导入脚本）**

| 层 | 检查项 | 结果 | 依据 |
|----|--------|------|------|
| G1 | 业务目标 | ✅ | §1.1 |
| G2 | 功能范围 | ✅ | §1.2 |
| G3 | 角色定义 | ✅ | §2 |
| G4 | 领域对象 | ✅ | §6.2 |
| G5 | 对象关系 | ✅ | §6.3/§6.4 |
| T1 | 业务字段 | ✅ | §6.2/FR-2 字段清单 |
| T1a | 被引用关系 | ✅ | 注册开关被 S-01 每次注册请求读取 |
| T2/T3/T4/T5 | 流程/审批/筛选/导出 | 不适用 | 设置为两态值；导入为一次性脚本 |
| T6 | 对接系统 | 不适用 | 无外部系统（文件导入非系统对接） |
| T7 | 数据映射 | ✅（导入格式归一化） | FR-2 四种格式 → 标准文档 |
| T8 | 幂等策略 | ✅ | 同名跳过 / `--force` 覆盖（保留 _id/createdAt） |
| T9 | 输入输出规格 | ✅ | FR-2 CLI 参数与统计输出 |
| N1 | 非功能 | ✅ | §4 |
| N2 | 异常场景 | ✅ | owner 不存在、格式非法、连接兜底关闭 |
| N3 | 业务规则细节 | ✅ | §1.3 回落/短路/备份规则 |
| N4 | 历史需求 | ✅（v1.1） | 开关有 updatedAt/updatedBy；v1.1 起每次变更入审计日志，留存 184 天（v1.0 时只有最后一次修改记录，无变更历史） |

**结论**：通过（G 全过、适用 T 项全过、N4 为建议项），可进入 D3 API 设计（设置读写两端点 + 导入脚本说明）。

【R25】v1.3 增量后复查：结论不变——FR-4 只是又一份单例文档的存储登记（与 FR-3 同款），不新增读取路径、审计或领域对象类型；T1 ✅（§6.2 新行）、T1a ✅（被 P-06 管理接口与发信路径读写）、T8 ✅（整份覆盖、清除幂等——语义在 P-06）。本轮决策 D188。

【R26】v1.4 增量后复查：结论不变——FR-5 只是又一份单例文档的存储登记（与 FR-3/FR-4 同款），不新增读取路径、审计或领域对象类型；T1 ✅（§6.2 新行）、T1a ✅（被 P-08 管理接口、匿名出口、P-06 渲染与 P-07 形态判定读写）、T8 ✅（整份覆盖、恢复默认幂等——语义在 P-08）。本轮决策 D230。

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v1.4 | 2026-12-21 | 【R26】增量设计（站点品牌配置单例存储，设计稿、未实现）：新增 FR-5——`app_settings` 新增 `_id='site_branding'` 单例文档（站点名称、Logo base64 数据与元数据、品牌主色、站点对外地址、官网形态开关取值 `siteMode`、数值时间戳）；图片只存库不落盘；文档不存在即未配置（生效配置按 P-08 兜底链解析、呈现面维持现状内置值）；与 `mail_templates` / `mail_smtp` 互相独立；读写挂 admin 路由、匿名出口与审计由 P-08 写入点触发、备份随集合名单走。存储语义归本域，字段校验、两级生效解析与匿名品牌出口归 P-08（P-08 PRD v1.0 §5/§7），siteMode 取值语义归 P-07（D227/D237）——沿 R24 D121 / R25 D188 先例；§1.1 范围（第五件事）、§1.2 做什么与不做什么各一条、§6.2 领域对象一行、§6.4 关联一行、§6.5 过程数据一行、§7 增量后复查同步。本轮决策 D230；决策编号接续自 D229（D231~D236/D239~D242 在 P-08 PRD、D237 在 P-07 PRD、D238 在 P-06 PRD） |
| v1.3 | 2026-12-21 | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】§6.2 领域对象表「发信服务配置」行的 `security` 约束注记改为「两项、不含『不加密』——D190 已于 2026-12-21 确认」；存储字段与规则零变更 |
| v1.3 | 2026-12-20 | 【R25】增量设计（发信服务配置单例存储，设计稿、未实现）：新增 FR-4——`app_settings` 新增 `_id='mail_smtp'` 单例文档（主机、端口、加密方式、账号、密码封套或无、发件人显示名与地址、站点链接基址、数值时间戳）；库里只有加密封套、没有明文密码；文档不存在即未配置（回到服务器默认配置）；与 `_id='mail_templates'` 互相独立；读写挂 admin 路由、审计由 P-06 写入点触发、备份随集合名单走。存储语义归本域，校验、加密与生效配置解析归 P-06（P-06 PRD v1.2 §5.9）——沿 R24 邮件模板先例（D121）；§1.1 范围（第四件事）、§1.2 做什么一条与不做什么一条、站点设置区域入口改述（卡片首页进入）、§6.2 领域对象一行、§6.4 关联一行、§6.5 过程数据一行、§7 增量后复查同步。本轮决策 D188；决策编号接续自 D185（D186/D187 在 P-06 PRD） |
| v1.2 | 2026-12-19 | 【R24】增量设计（站点设置区域与邮件模板存储）：新增 FR-3 邮件模板单例存储——`app_settings` 新增 `_id='mail_templates'` 单例文档（`templates` 一字段装六份自定义模板，未编辑键不存在即默认、数值时间戳、备份随集合名单走、读写挂 admin 路由）；存储语义归本域、内容校验/净化/渲染/回退归 P-06（P-06 PRD §5/§7，决策 D121/D127/D133）；登记站点设置区域（后台「站点设置」区域承载注册开关的管理面呈现，后续站点级设置也放这里——呈现分组，不新增存储形态与框架，用户裁定 D116/D122）；§1.1 范围、§1.2 做什么/不做什么、§6.2 领域对象清单同步。决策编号接续自 D124 |
| v1.1 | 2026-11-24 | R20 增量设计：注册开关变更写审计事件 `registration_setting_changed`（仅实际变化时）；管理页显示最后修改人与时间及来源；N4 由「部分」转为通过 |
| v1.0 | 2026-11-11 | 逆向归档初稿：按 D2 分册模板从现有实现（app_settings 单文档模式、import-configurations 脚本）归纳生成 |
