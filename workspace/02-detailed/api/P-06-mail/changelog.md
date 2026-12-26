# P-06 邮件发送 API 设计 · 变更摘要

| 属性 | 值 |
|------|-----|
| 文档 | [api-P-06-mail.md](api-P-06-mail.md) v1.3 |
| 对比基线 | v1.2（2026-12-20，R25） |
| 生成日期 | 2026-12-21（v1.3 行）；2026-12-20（v1.2 行；v1.1 与 v1.0 两行为新建本文件时按主档 §6 补登）；2026-12-21 补登 v1.2 的 D4 就地注一行与 D190 确认一行（Gate 2 W-10 回写并入 D190 行） |
| 变更主题 | v1.3【R26】（已发布（2026-12-22，PR #97）；契约零变更）：渲染新增品牌字样替换（默认模板与内置测试文案的品牌字样以生效站点名称填充——正文替换值先 HTML 转义、已保存自定义模板不替换、未配置维持内置品牌）与发信链接基址兜底链（服务器默认路径改取生效站点对外地址：`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）；v1.2【R25】（已发布（2026-12-21，PR #96））：新增发信服务配置三端点 `/api/admin/mail-settings/<current\|save\|clear>`、两级可用性判定（`isMailReady` 改异步并表第二级、新增 `isMailConfigured`）、MAIL-TPL-CURRENT 的 `mailReady` 由 `mail` 状态对象取代、MAIL-TEST 判据改为第一级并取生效配置、审计两事件（EP-AUDIT-01 31→33）、枚举 EP-MAIL-02/EP-MAIL-03 入池；v1.1【R24 追加】：MAIL-TEST 发送测试邮件（同步等 SMTP 结果、per-账号 5/h、`mail_test_sent`）；v1.0【R24】：三个模板管理端点与进程内渲染入口 |

## 变更记录（结构化）

| 版本 | 日期 | 变更类型 | 目标节号 | 摘要 |
|------|------|---------|---------|------|
| v1.3 | 2026-12-21 | rule_changed | §1.3、§4.1.4、§4.1.8 | 【R26】（设计稿、未实现；决策 D238/D253，接续自 D242）契约零变更的两处行为注记：① 渲染步骤新增第 4½ 步——默认模板与内置测试文案的品牌字样以生效站点名称填充（DA-24：正文替换值先 HTML 转义、替换发生在净化之后；主题纯文本直接替换；未配置时维持内置品牌「Debate Match Timer」；**已保存的自定义模板不做品牌替换**、按存入文本原样渲染；派生纯文本的表头跳过逻辑由字面量比对参数化为比对生效名称；名称取自 P-08 `resolveSiteBranding()` 进程内缓存，不给发信路径增加数据库读取）；② 发信链接基址兜底链（D202【R26 修订】/D253）：来源为服务器默认配置时 `settings.linkBase` 改取**生效站点对外地址**（P-08 解析结果，兜底链 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`——未设新键的既有部署行为逐字节不变）；后台发信记录 `linkBase` 整份语义不变（来源 admin 时整份取自记录）；`missing` 的 `link_base` 判定随兜底链。接口路径、请求、响应结构、错误 message、限流、领域模型零变更；P-04 审计不扩值（站点品牌两事件的写入点在 P-08，见 P-04 API v1.6） |
| v1.2 | 2026-12-21 | copy_changed | §1.3、§3.4、§4.1.8 | 【D190 已确认（负责人补充裁定 2026-12-21，版本号不变）】EP-MAIL-02 加密方式确认为两项 `starttls` / `ssl`，不含「不加密」；D193 行与枚举定义表待确认注记改为已确认，取值集合与校验规则零变更；同轮 Gate 2 第 2 轮复查 W-10 回写（就地，版本号不变）：§4.1.8 服务器默认配置映射表 host 去首尾空白并转小写、user 去首尾空白，并补交叉规则比较前同口径规范化说明（与实现 `server/lib/mailSettings.js:174-182,442-443` 一致）——接口契约与行为零变更 |
| v1.2 | 2026-12-20 | interface_added | §3.1~§3.4、§4.4.1、§4.4.9~§4.4.11 | 【R25】新增三个三段式管理端点（D191~D196）：MAIL-SET-CURRENT `GET /api/admin/mail-settings/current`——读取视图 `{configured, source, userVisible, missing, hasPassword, settings{host, port, security, user, fromName, fromAddress, linkBase}, updatedAt, updatedBy}`，密码与封套永不返回；MAIL-SET-SAVE `POST /api/admin/mail-settings/save`——封闭八键、固定校验次序（键集 → 主机 → 端口 → 加密方式 → 账号 → 密码 → 显示名 → 发件地址 → 链接基址 → 读保存前生效配置 → 密码留空的交叉规则 → 主密钥 → 加密 → 整份覆盖），字段级 400 带可选 `field`，内容相对保存前的后台记录没变且密码留空则不写事件；MAIL-SET-CLEAR `POST /api/admin/mail-settings/clear`——删除后台记录、幂等、只动发信服务配置。三端点均 requireAuth + requireAdmin、不入 `GATE_EXEMPT`、不限流 |
| v1.2 | 2026-12-21 | copy_changed | §4.4.12 | 【R25 D4 就地注，版本号不变】后台邮件区域发信服务状态块的数据来源由 MAIL-TPL-CURRENT 的 `mail` 更正为 MAIL-SET-CURRENT 的读取视图——状态块与配置表单共用一次读取，保存 / 清除的响应直接回填两处（admin-page PageSpec v3.0 §4.10，设计决策 D211）；MAIL-TPL-CURRENT 响应里的 `mail` 契约不变、本轮界面不读；末条补注三语文案与字段级提示落位已细化（admin-page v3.0 §5.4）、测试发送是保存之后的独立动作。接口路径、请求、响应结构、错误 message 零变更 |
| v1.2 | 2026-12-20 | interface_changed | §4.4.3、§4.4.6、§4.4.12 | 【R25】MAIL-TPL-CURRENT 响应去掉 `mailReady`、增 `mail` 状态对象 `{configured, source, userVisible, missing}`（通道状态字段改为第一级判定，D197——不兼容变化按次版本登记，理由见主档 §6 兼容性说明）；MAIL-TEST 第 1 步判据改为 `isMailConfigured()`（message 不变）、第 4 步投递取生效配置——路径、请求、错误 message、限流不变；新增 §4.4.12 前端显隐依据（STATUS `mailReady` 在「对用户开放」成立前恒 false） |
| v1.2 | 2026-12-20 | rule_added / enum_added / event_added | §1、§2、§3.2、§4.1.7~§4.1.9、§4.2、§4.4.7、§4.4.8、§5 | 【R25】设计决策 DA-15~DA-23（全局 D191~D202 的模块落点）；发信服务配置文档 `_id='mail_smtp'` 字段表与不变量 INV-7~INV-12；生效配置解析（后台配置整份优先、服务器默认配置整份兜底、不逐项合并）、两级判定与缓存；密码只写不读（HKDF-SHA-256 子密钥 + AES-256-GCM 封套）与可解性探测（D199）；`isMailReady(appSettings)` 由同步改异步（D198）；三个发信函数签名不变、内部取生效配置（D202）；审计 `mail_settings_updated` / `mail_settings_cleared` 入白名单（EP-AUDIT-01 31→33）与五校验器（D200）；枚举 EP-MAIL-02（加密方式，两项、不含「不加密」——D190 于 2026-12-21 确认）、EP-MAIL-03（未配置原因类别）入池，来源复用 EP-IDENT-04（D193） |
| v1.1 | 2026-12-20 | field_added / copy_changed | §4.4.5、§4.1.6 | 【Gate2 走查 W-1/W-2 回写】MAIL-TPL-RESET 键集校验收紧为与 SAVE 同一封闭集合（集合外 400，不写库不写审计）；sanitize-html 配置按实装更正（allowedStyles 22 项、`allowProtocolRelative: false`）。路径、成功响应、错误 message 零变更 |
| v1.1 | 2026-12-20 | interface_added | §4.4.1、§4.4.6、§3.4、§4.4.7 | 【R24 追加 D160~D163】新增 MAIL-TEST `POST /api/admin/mail/test`：同步等 SMTP 结果（成功 `sent:true`、投递失败 200 `sent:false` + `reason` 脱敏摘要）；固定内置三语测试文案不走模板存储；503 沿 EMAIL_UNAVAILABLE 口径；per-账号 5 次/3600s 限流（EP-PROTECT-05 `mailTest`）；审计 `mail_test_sent`（result 可为 failure） |
| v1.0 | 2026-12-19 | initial | — | 【R24】P-06 首份 API 文档：三个三段式管理端点 `/api/admin/mail-templates/<current\|save\|reset>` + 进程内 `renderMailMessage`；单例存储 `_id='mail_templates'`；{{link}} 必含校验与哨兵往返净化；渲染失败回退默认；纯文本由 HTML 派生；进程内缓存；审计两事件接入（EP-AUDIT-01 28→30）；EP-MAIL-01 入池 |

## 逐章对比说明（相对 v1.1）

| 章节 | v1.1 | v1.2 | 变化性质 |
|------|------|------|---------|
| 文档头 | 版本 v1.1；模块编码两个子模块；单聚合根 | 版本 v1.2；子模块 +P-06-03；功能类型增「配置管理（单例）」；实现索引补 `mailSettings.js` 等规划落点与「不新增依赖」；裁剪注改记两个聚合根 | 补充 |
| §1.1 | 模板机制的目标 | 追加【R25】发信服务配置段 | 补充 |
| §1.2 | 四端点边界 | 做什么 +发信服务配置三端点与两级判定；「不改变邮件通道启用条件」一条标作废并改述；不做什么 +四条；用户类型、边界注记补 R25 | 修订 |
| §1.3 | DA-1~DA-14、全局 D134~D141 | 追加 DA-15~DA-23 与全局 D191~D202 | 新增 |
| §1.4 | 四个对象 | 「通道判定」行改为两级判定归本模块；新增发信服务配置（聚合根）、密码封套、生效配置三行 | 修订 / 新增 |
| §1.5 | 七个外部上下文 | S-01、P-04、D-02、D-01、登录后门控、P-02、备份脚本七行各补 R25 衔接 | 补充 |
| §2 | 单一聚合根 | 改记两个聚合根、唯一跨聚合根约束（互不读写）；仍裁剪 | 修订 |
| §3.1 | 四端点、三段式模板路径 | 七端点；路径格式 +`mail-settings`；HTTP 方法、响应包络（`field`）、标识各补注 | 补充 |
| §3.2 | 七行依赖 | +4 行（`mail_smtp` 存储、`mailSettings.js`、`resetTokens.js` 校验函数、P-04 写入器 R25 注） | 新增 |
| §3.3 | 五列权限矩阵 | 新增发信服务配置三端点同口径矩阵与数据权限说明 | 新增 |
| §3.4 | 错误码表与三行枚举 | 503 行判据改述；+11 行字段级 400；枚举 +3 行（EP-MAIL-02、EP-MAIL-03、EP-IDENT-04 复用），EP-AUDIT-01 扩至 33；配置项补环境变量退为兜底的说明 | 扩展 |
| §4.1 | 4.1.1~4.1.6 | 新增 4.1.7（`mail_smtp` 文档、值对象、INV-7~INV-12）、4.1.8（生效配置解析与两级判定、mailer 扩展）、4.1.9（服务与常量） | 新增 |
| §4.2 | 每份模板两态 | +发信服务配置两态加一个异常态的状态图 | 补充 |
| §4.3 | 渲染无生命周期 | 补一句生效配置解析同此 | 补充 |
| §4.4.1 | 四个接口 | +3 行接口；动作接口与服务依赖段、进程内函数段补 R25 | 扩展 |
| §4.4.3 | MAIL-TPL-CURRENT 响应含 `mailReady` | `mailReady` 移除、`mail` 状态对象取代；处理步骤与说明同步 | 修订 |
| §4.4.6 | MAIL-TEST 判据 `isMailReady()` | 第 1 步判据改 `isMailConfigured()`；新增投递取生效配置一条 | 修订 |
| §4.4.7 | 审计 +3 事件 +4 校验器 | 标题与代码块 +2 事件 +5 校验器；事实源说明；事件源表 +2 行；说明 +1 条 | 扩展 |
| §4.4.8 | 七行规则 | 「四端点」改「七端点」；+7 行 | 扩展 |
| §4.4.9~§4.4.12 | — | 新增 MAIL-SET-CURRENT / SAVE / CLEAR 三个接口详情与前端显隐依据 | 新增 |
| §4.5 | 四条集成说明 | 各条补 R25 | 补充 |
| §5.1~§5.3 | 服务三行、集合操作四行、DDL 说明 | 服务 +3 行、集合操作 +4 行、DDL 补 `mail_smtp` | 扩展 |
| §6 | v1.1 两行 + v1.0 一行 | v1.2 三行 + 变更摘要（逐接口对比与兼容性说明）；M1~M5 自检更新 | 扩展 |

## 与其他模块的衔接

| 对方模块 | 衔接内容 | 对方文档 |
|---------|---------|---------|
| S-01 账号与准入 | `isMailReady()` 改异步并表第二级：STATUS 与三处用户侧邮件入口的四处调用点加 `await` 与 `appSettings` 实参；三处 `sendResetMail` / `sendVerificationMail` 调用点不变（已传 `templates: appSettings`）；HTTP 契约零变更 | S-01 API v1.4 §1.3 D33、§4.4 STATUS |
| D-01 权限与用户治理 | A10 首页聚合新增 `mail` 状态对象（经 `getMailStatus(appSettings)`）与两个模板计数字段；`mailReady` 移除 | D-01 API v1.4 §4.4.2 A10 |
| P-04 审计日志 | `AUDIT_DETAIL_KEYS` +2、`FIELD_VALIDATORS` +5（`host` / `port` / `security` / `fromMasked` / `hasPassword`）；两事件恒 success 类，`AUDIT_SELF_TYPES` 与 `AUDIT_FAILURE_TYPES` 不变 | P-04 API v1.5 §4.4.2、§4.4.5 |
| 选择池 | SP-12 `mail` 分组 +两事件（31→33 选项）与三语标签设计稿；SP-13 失败档不含两新事件；新增 SP-14 加密方式下拉 | select-pool.md v1.7；SP-14 三语标签由 D4 定稿于 v1.8（2026-12-21） |
| 枚举池 | EP-AUDIT-01 33 值；新增 EP-MAIL-02、EP-MAIL-03；EP-IDENT-04 登记复用 | enum-pool.md v1.7 §3.7、§3.9、§3.1 |

## 变更类型词汇表

| 变更类型 | 含义 | 需要目标节号 |
|---------|------|------------|
| `initial` | 首次生成 | 否 |
| `interface_added` / `interface_changed` / `interface_removed` | 接口增删改 | 是 |
| `field_added` / `field_changed` / `field_removed` | 字段增删改 | 是 |
| `enum_added` / `enum_value_added` / `enum_value_changed` | 枚举增删改 | 是 |
| `rule_added` / `rule_changed`、`event_added` / `event_changed` | 规则、领域事件增删改 | 是 |
| `copy_changed` | 文字更正、契约零变更 | 否 |

## 版本号规则

次版本（+0.1）随接口契约变化递增；wire 结构出现语义不兼容的变化时升主版本。v1.2 移除了 MAIL-TPL-CURRENT 的 `mailReady` 响应字段，属不兼容变化，按次版本登记——理由见主档 §6「兼容性说明」（唯一消费方同批发布、发布窗口很短、旧前端只会显示状态未知；沿 S-01 API v1.1 对 REGISTER 必填字段的同一处理）。
