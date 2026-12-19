# API 设计 — 站内公告（P-05-announcement）

| 属性 | 值 |
|------|-----|
| 版本 | v1.1 |
| 日期 | 2026-12-19 |
| 模块编码 | P-05（平台支撑域；P-05-01 公告发布与管理、P-05-02 公告横幅展示；文件夹 `P-05-announcement`） |
| 状态 | 已发布【2026-12-19，发版 PR #93；R21 代码阶段交付】；v1.1 为 Gate 2 W3 用户裁定增量（ANN-DETAIL `lastAction`），随代码实现 |
| 输入 | P-05-announcement PRD v1.0（含 D3 就地修订）+ AA v1.3 §2.4.5 + FL v1.3 §2.1.3.1/§2.2.2.2/§2.3.3.2 |
| 功能类型 | 主数据类（单实体管理 + 只读分发；无审批、无导出、无列表；承 PRD 第三部分完备性检查） |
| 实现索引（规划落点） | `server/routes/announcements.js`（新路由）、`server/lib/auditLog.js`（白名单扩三事件与四校验器）、`server/index.js`（挂载）、`server/scripts/backup.js`（集合名单 +1）、客户端 `AnnouncementBanner` 组件与 `AdminPage` 公告管理卡（交互规格由 D4 细化） |

> 章节裁剪依据 d3-api 分册裁剪矩阵（主数据类，单聚合根、无子流程）：第 1 章必填；第 2 章不适用；第 3 章必填；第 4 章必填（4.2 简化、4.3 不适用）；第 5 章给出集合与索引清单；第 6 章必填。

## 1. 模块设计概述

### 1.1 业务背景及目标

管理员需要一个「万一有话要说」的全站出口：一条公告，登录用户在应用页面顶部看到，可自行关闭。接口面很小：用户端一个只读接口，管理端一个读取加三个写动作。量级预期低频（年计数），设计取向是最简——单文档、无定时任务、无实时推送、无关闭回传。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | 公告的单文档存储与读取（含自动下线的生效推导）；发布、修改、撤下三个管理接口；三个审计事件接入 P-04 写入器；客户端关闭键 `announce.dismissedRevision` 的约定（存本机，服务端无关闭接口） |
| 不做什么 | 不做关闭回传、已读统计、送达确认；不做实时推送（下次页面加载才见新公告）；不做多条公告与历史版本；不做定时发布；不做按用户定向；不做富文本与多链接；登录页、`/gate`、`/display`、`/gallery`、404 页不拉取也不显示横幅（PRD §5.4） |
| 用户类型 | ANN-CURRENT：计时操作员、注册用户、管理员（全部登录用户）；ANN-DETAIL/PUBLISH/UPDATE/WITHDRAW：管理员 |
| 边界注记 | 横幅组件与管理卡的界面规格由 D4 PageSpec 细化（横幅挂载点、管理卡表单布局）；本档只定接口契约与校验 |

### 1.3 设计决策

| # | 决策 | 理由 |
|---|------|------|
| DA-1 | 集合至多一条文档，`_id` 恒为 `'current'`；发布用 `replaceOne(upsert)` 原子替换并使 `revision` +1 | 单文档窗口内的原子写，杜绝「插新删旧」两步写的双文档/零文档中间态（D79，对 PRD D74 的就地修订，见 PRD 更新记录） |
| DA-2 | 关闭判定的比对键是 `revision`（整数，发布 +1、修改不变），不是 `_id` | 语义与「新 _id」等价：新发布重触达、修改不重触达（D75/D79）；键值小、无需生成 ObjectId |
| DA-3 | 生效判定读取时推导（`status==='active' && (offlineAt==null \|\| now<offlineAt)`），无 TTL、无定时任务 | 到点即生效、无扫描线程；沿 ADR-7「服务端零 tick」取向（D74） |
| DA-4 | 五个接口均不加入 `GATE_EXEMPT` | 横幅只出现在门控已通过的四个页面族，放行无收益（D72；`server/lib/authGates.js:39-54` 默认全受控） |
| DA-5 | 服务端没有关闭接口：关闭状态只在客户端 localStorage | D67 用户裁定；不新增个人数据（D73） |
| DA-6 | 审计记概要（级别/有无链接/正文长度/有无自动下线），不抄正文与链接值 | 沿 P-04 §3.2 负面清单「不记录用户内容」（D76） |
| DA-7 | 撤下幂等：状态已是 `withdrawn` 时成功返回 `withdrawn:false` 且不写事件 | 幂等重放不产生事件（P-04 §5.2 既有规则，D82） |
| DA-8 | 修改的字段语义：缺席 = 不变，显式 `null` = 清除（仅 `link`、`offlineAt` 可清除） | 部分更新需要能区分「不改」与「清空」（D81） |
| DA-9 | 无新增限流器、无专项载荷配额 | 读取频率与页面加载同阶（configurations GET 同口径）；写请求体受 500 字符校验约束（D80） |
| DA-10 | 时间字段用数值 epoch 毫秒，不用 `Date` | 沿其余集合惯例，避开 P-04 §5.6 实测的「备份文本往返把 Date 退化为字符串」问题（D74） |

**全局决策编号（接续自 D77，本文 DA 列为其模块落点）**：

| # | 决策 |
|---|------|
| D78 | 路径与资源模型：三段式 `/api/announce/announcement/<操作>`，单资源 `announcement`，操作含状态词 `current`（沿 `/api/privacy/notices/current` 先例） |
| D79 | 发布身份机制：固定 `_id='current'` + `revision` 计数原子 `replaceOne`（对 D74 的 D3 就地修订，见 PRD 更新记录），客户端关闭判定键 = `revision` |
| D80 | 门控与限流落点：五接口均不入 `GATE_EXEMPT`（细化 D72）；无新增限流器，读取频率与 configurations GET 同阶 |
| D81 | 修改语义：字段缺席 = 不变、显式 `null` = 清除（仅 `link`/`offlineAt`）；已撤下修改 409；已自动下线可修改，`offlineAt` 改到未来即恢复可见且不重触达 |
| D82 | 幂等与审计：撤下幂等且状态未变化不写事件；发布/修改每次成功各写一条事件；审计 detail 校验器扩 `level`/`hasLink`/`textLength`/`hasOfflineAt` 四键 |

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 公告 | 聚合根（单实例） | `announcements` 集合，至多一条文档，`_id='current'` |
| 关闭记录 | 过程数据（本机） | localStorage `announce.dismissedRevision`，非服务端对象 |
| 审计事件 | 关联领域对象 | 经 `recordAudit` 写入 `audit_logs`（P-04），本集合不存审计字段 |

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| P-04 审计日志 | 三个写接口在业务写入成功后调用 `recordAudit`；白名单扩三事件、校验器扩四键（§4.4.8） | 遵奉者 |
| S-01 登录后门控 | 路由挂载在门控中间件之后，无放行条目 | 遵奉者 |
| P-02 接口防护 | 无直接集成：不新增限流器（DA-9） | 引用 |
| 备份脚本 | `COLLECTIONS` 增加 `announcements`；恢复无需日期复活（数值时间戳）、无需孤儿清洗（不存账号 id） | 遵奉者 |
| 客户端横幅组件与管理卡 | 消费 ANN-CURRENT 与管理三接口；关闭键约定见 §4.4.3 | 消费方（交互规格 D4） |

## 2. 跨聚合根设计（裁剪：不适用）

单一聚合根（公告），无跨聚合根不变量或编排。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 前缀与挂载 | `/api/announce`，在 `server/index.js` 中挂载于 `attachUser` 与登录后门控中间件之后（与 `/api/audit` 同位） |
| 路径格式 | 三段式 `/api/announce/<资源>/<操作>`（api-path-rules.md §2 第 2 条）；资源恒为 `announcement`（单实例），操作取 `current`/`detail`/`publish`/`update`/`withdraw`（状态词先例：`/api/privacy/notices/current`） |
| HTTP 方法 | 读 GET，写 POST（沿 `/api/privacy/consent/accept` 的写动作先例） |
| 响应包络 | `{success:true, data}`；失败 `{success:false, message}`（无 `code` 字段；`GATE_REQUIRED` 例外来自门控中间件自身，带 `code` 与 `gates`） |
| 时间戳 | 请求与响应中的时间字段均为 epoch 毫秒整数 |
| 标识 | `revision` 是「第几版发布」的标识，也是客户端关闭判定的比对键；`_id` 固定不外泄意义（用户端响应不返回它） |

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| `announcements` 集合（MongoDB） | 存储 | 无新增索引（单文档，默认 `_id` 索引足够，§5.3） |
| `auditLogs` 集合（经 `recordAudit`） | 只增写入 | 白名单扩三事件（§4.4.8）；写入失败则请求 500（P-04 PA-6） |
| `requireAuth`、`requireAdmin` | 组件 | 由 `createAuthMiddleware` 提供，`server/index.js` 注入同一实例 |
| 登录后门控中间件 | 组件 | 无放行条目（DA-4） |
| 常量 `ANNOUNCE_*` | 代码常量 | 不设环境变量（§4.1.6） |

### 3.3 权限模型

| 角色 | ANN-CURRENT | ANN-DETAIL | ANN-PUBLISH / ANN-UPDATE / ANN-WITHDRAW |
|------|-------------|------------|------------------------------------------|
| 计时操作员 / 注册用户 | ✓ 当前生效公告（或 null） | ✗ 403 `Admin access required` | ✗ 403 |
| 管理员 | ✓（后台页顶部横幅同样消费） | ✓ 完整文档 + 派生提示 | ✓ |
| 访客 | ✗ 401 `Authentication required` | ✗ 401 | ✗ 401 |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（不在放行清单内，DA-4） | ✗ 403 | ✗ 403 |

数据权限：单条全站公告，无行级数据权限；管理员之外无人可写（PRD G3）。

### 3.4 公共规范

**错误码语义表**（本模块全量）：

| HTTP | 触发 | message |
|------|------|---------|
| 400 | `text` 缺失、空白或超长 | `Invalid announcement text` |
| 400 | `link` 存在但不是 http(s) 绝对 URL | `Invalid announcement link` |
| 400 | `level` 不是 EP-ANN-01 取值 | `Invalid announcement level` |
| 400 | `offlineAt` 不是晚于当前时刻的整数 | `offlineAt must be a future timestamp` |
| 400 | ANN-UPDATE 未提供任何字段 | `No fields to update` |
| 401 | 匿名调用 | `Authentication required` |
| 403 | 非管理员调用管理接口 | `Admin access required` |
| 403 | 门控未过（全局中间件返回） | `Additional steps are required before continuing`，带 `code:'GATE_REQUIRED'` 与 `gates` |
| 404 | ANN-UPDATE / ANN-WITHDRAW 时集合无文档 | `No announcement` |
| 409 | ANN-UPDATE 作用于已撤下公告 | `Announcement withdrawn` |
| 500 | 数据库或审计写入异常 | error.message |

**枚举定义**（已登记入池 enum-pool.md，编号如下）：

| 枚举 | 池编号 | 值 |
|------|-----|------|
| announceLevel | EP-ANN-01 | `normal` / `important`（仅影响横幅配色） |
| announceStatus | EP-ANN-02 | `active` / `withdrawn` |
| auditEventType（扩值） | EP-AUDIT-01 | 增 `announce_published` / `announce_updated` / `announce_withdrawn`（20→23 值，enum-pool.md §3.7） |

**配置项**：无环境变量；常量见 §4.1.6。

## 4. 聚合根详细设计

### 4.1 领域模型

#### 4.1.1 表结构组合

**announcements**（聚合根存储，至多一条文档）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | string | 恒为 `'current'` | 固定文档标识（DA-1） |
| `revision` | 整数 | ≥1，发布 +1 | 发布版本号；客户端关闭判定键（DA-2） |
| `text` | string | 1–500 字符（`.length`，存去除首尾空白后的值） | 正文纯文本 |
| `link` | string 或 null | http(s) 绝对 URL | 可选链接 |
| `level` | string | EP-ANN-01 | 级别 |
| `publishedAt` | number | epoch ms | 最近一次发布时间 |
| `updatedAt` | number | epoch ms | 最近修改时间；发布时等于 `publishedAt` |
| `offlineAt` | number 或 null | epoch ms，设置时须为未来 | 自动下线时刻；null = 不自动下线 |
| `status` | string | EP-ANN-02 | 生效中 / 已撤下 |
| `withdrawnAt` | number 或 null | epoch ms | 手动撤下时刻 |

示例（一条生效中的公告）：

```json
{
  "_id": "current",
  "revision": 3,
  "text": "12 月 25 日 20:00–22:00 服务器维护，期间暂停使用。/ Server maintenance Dec 25, 8–10 PM.",
  "link": "https://debatetimer.tonyxyz.com/status",
  "level": "important",
  "publishedAt": 1766131200000,
  "updatedAt": 1766217600000,
  "offlineAt": 1766673600000,
  "status": "active",
  "withdrawnAt": null
}
```

#### 4.1.2 领域对象及角色

公告为聚合根，没有域内对象；`_id` 固定使「单实例」成为结构性质而非数据巧合（INV-1）。

#### 4.1.3 不变量

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-1 | 集合至多一条文档且 `_id === 'current'` | 所有写入走 `replaceOne({}, doc, {upsert})` / `updateOne({}, …)`，不存在按其他条件写入的路径 |
| INV-2 | `revision` 随发布单调递增（首发布 =1），修改与撤下不改变它 | ANN-PUBLISH 计算现有值 +1 |
| INV-3 | `text` 去首尾空白后 1–500 字符；`link` 为 null 或 http(s) 绝对 URL；`level` ∈ EP-ANN-01 | ANN-PUBLISH / ANN-UPDATE 校验 |
| INV-4 | `offlineAt` 为 null 或（设置时刻的）未来整数；读取时不回改存储 | 写接口校验；过期由读取推导（INV-6），无修复路径 |
| INV-5 | `status === 'withdrawn'` 当且仅当 `withdrawnAt != null` | ANN-WITHDRAW 同步置两者 |
| INV-6 | 用户端只看到 `status==='active'` 且未过 `offlineAt` 的公告 | ANN-CURRENT 过滤（DA-3） |
| INV-7 | 三个写动作各至多写一条审计事件；重复撤下不写事件 | §4.4.8 |

#### 4.1.4 生效判定与派生

```js
// 读取时的唯一生效判定（服务端与客户端同式）：
function isActiveNow(doc, now = Date.now()) {
  return doc.status === 'active' && (doc.offlineAt === null || now < doc.offlineAt);
}
// 管理端派生提示：autoOfflinePassed = status==='active' && offlineAt !== null && now >= offlineAt
```

「已自动下线」不落库：`status` 仍是 `active`，管理卡据 `autoOfflinePassed` 展示。修改已自动下线的公告合法；把 `offlineAt` 改到未来即恢复可见（`revision` 不变，已关闭用户不会重见，D75）。

#### 4.1.5 领域服务

| 服务 | 文件 | 职责 |
|------|------|------|
| `validateAnnouncementInput(body, { partial })` | `server/routes/announcements.js` | §4.4.2 的字段校验；partial 模式用于修改 |
| `buildAnnouncementDoc(existing, body, now)` | 同上 | 发布组装：`revision = (existing?.revision ?? 0) + 1` |
| `isActiveNow(doc, now)` / `autoOfflinePassed(doc, now)` | 同上 | 生效判定与派生（§4.1.4） |
| `userView(doc)` / `adminView(doc)` | 同上 | 响应投影（§4.4.3 / §4.4.4） |

#### 4.1.6 业务常量

| 常量 | 值 | 说明 |
|------|-----|------|
| `ANNOUNCE_DOC_ID` | `'current'` | 固定文档 `_id` |
| `ANNOUNCE_TEXT_MAX_LENGTH` | `500` | 正文长度上限（JS `.length` 口径，前后端一致） |
| `ANNOUNCE_LEVELS` | `normal` / `important` | EP-ANN-01 |
| `ANNOUNCE_STATUSES` | `active` / `withdrawn` | EP-ANN-02 |
| `announce.dismissedRevision`（客户端键） | — | localStorage：本机已关闭公告的 revision（enum-pool.md §4，【R21】） |

### 4.2 状态模型

`status` 二态 + 一个读取时派生（PRD §6）：

```
（无文档）--ANN-PUBLISH--> 生效中(active, revision=n) --ANN-WITHDRAW--> 已撤下(withdrawn, withdrawnAt)
                                │↑                                        │
                                │└────────────── ANN-PUBLISH（替换，revision+1）──┘
                                └-- now ≥ offlineAt（派生，不改存储）--> 用户端视同无公告
```

- 已撤下只能被下一次发布替换，没有「重新上线」动作（PRD §6）。
- 修改不改变状态；已自动下线（派生）的公告可修改并经 `offlineAt` 改未来恢复可见（§4.1.4）。

### 4.3 子流程设计（裁剪：不适用）

无子流程：自动下线是读取时推导（§4.1.4），无审批（PRD T3 不适用）。

### 4.4 接口设计

#### 4.4.1 接口清单

| # | 编码 | 方法 | 路径 | 鉴权 | 用户类型 | 说明 |
|---|------|------|------|------|---------|------|
| 1 | ANN-CURRENT | GET | `/api/announce/announcement/current` | requireAuth | 全部登录用户 | 当前生效公告（用户端视图；无则 `announcement:null`） |
| 2 | ANN-DETAIL | GET | `/api/announce/announcement/detail` | requireAuth + requireAdmin | 管理员 | 管理卡数据（完整字段 + 派生提示 + 最近一次操作 `lastAction`） |
| 3 | ANN-PUBLISH | POST | `/api/announce/announcement/publish` | requireAuth + requireAdmin | 管理员 | 发布（首发或替换，`revision`+1） |
| 4 | ANN-UPDATE | POST | `/api/announce/announcement/update` | requireAuth + requireAdmin | 管理员 | 修改当前公告（`revision` 不变） |
| 5 | ANN-WITHDRAW | POST | `/api/announce/announcement/withdraw` | requireAuth + requireAdmin | 管理员 | 手动撤下（幂等） |

#### 4.4.2 字段校验（发布与修改共用）

| 字段 | 发布（必填性） | 规则 | 违规 |
|------|----------------|------|------|
| `text` | 必填（修改时提供才更新） | 字符串；`trim()` 后长度 1–500（`.length`）；存 trim 后的值 | 400 `Invalid announcement text` |
| `link` | 可选 | 缺席/null → null；存在则 `new URL(v)` 成功且 `protocol` 为 `http:` 或 `https:` | 400 `Invalid announcement link` |
| `level` | 必填（修改时提供才更新） | EP-ANN-01 取值 | 400 `Invalid announcement level` |
| `offlineAt` | 可选 | 缺席 → null（发布）/不变（修改）；显式 null → 清除；整数且 > `Date.now()` | 400 `offlineAt must be a future timestamp` |

ANN-UPDATE 附加规则：请求体不含任何可识别字段（含显式 null）→ 400 `No fields to update`（DA-8）。

#### 4.4.3 ANN-CURRENT — GET /api/announce/announcement/current

- 鉴权：requireAuth（401）；门控中间件对未过门控的会话返回 403 `GATE_REQUIRED`（§3.3）。
- 处理：`findOne({})` → 无文档或 `isActiveNow` 为假 → `announcement: null`；否则投影为用户端视图。**不返回** `updatedAt`、`status`、`withdrawnAt`、`offlineAt`（自动下线对用户端等价于无公告）。
- 响应 200（有生效公告）：

```json
{
  "success": true,
  "data": {
    "announcement": {
      "revision": 3,
      "text": "12 月 25 日 20:00–22:00 服务器维护，期间暂停使用。/ Server maintenance Dec 25, 8–10 PM.",
      "link": "https://debatetimer.tonyxyz.com/status",
      "level": "important",
      "publishedAt": 1766131200000
    }
  }
}
```

- 响应 200（无公告 / 已撤下 / 已自动下线）：`{"success": true, "data": {"announcement": null}}`。
- 客户端约定：横幅组件在应用加载时调用一次（无轮询无推送）；关闭时把 `revision` 写入 localStorage 键 `announce.dismissedRevision`；显示条件 = 本机存储值 ≠ 当前 `revision`（且服务端返回非 null）。键值不设过期，`_id` 固定后旧键随下一次关闭覆盖。
- 错误：401；403；500。无参数。

#### 4.4.4 ANN-DETAIL — GET /api/announce/announcement/detail

- 鉴权：requireAuth + requireAdmin（401、403）；门控同上。
- 处理：`findOne({})` → 无文档返回 `announcement: null`；否则返回完整字段加 `autoOfflinePassed` 派生布尔（§4.1.4）。另返回 `lastAction`——最近一次操作（W3 用户裁定，2026-12-19）：
  - 取审计集合里 `type ∈ {announce_published, announce_updated, announce_withdrawn}` 的事件按 `at` 降序（并列取 `_id` 降序，同 AUDIT-LIST 排序口径）的第一条；`announcement` 文档不存任何操作者字段（PRD §11，避免第二处个人标识）。
  - `action`：该事件的类型，取值即 EP-AUDIT-01 的三个公告事件值。
  - `actor`：操作账号当前的账号名（读取时由 `actorUserId` 解析 `users` 集合）。**`null` = 操作账号已被删除或已不存在**——账号删除时其公告事件已由账号删除清洗（`scrubUserAuditLogs`）把 `actorUserId` 匿名化为 `null`；界面按审计卡同口径显示「—」。
  - `at`：事件发生时刻，epoch 毫秒（本模块数值时间戳口径）。
  - 整体为 `null` = 没有可引用的公告审计事件（例如审计记录超过 184 天留存期被清理，或公告从未发布过）；界面此时整行不显示。
- 响应 200：

```json
{
  "success": true,
  "data": {
    "announcement": {
      "revision": 3,
      "text": "…",
      "link": "https://…",
      "level": "important",
      "publishedAt": 1766131200000,
      "updatedAt": 1766217600000,
      "offlineAt": 1766673600000,
      "status": "active",
      "withdrawnAt": null,
      "autoOfflinePassed": false
    },
    "lastAction": {
      "action": "announce_updated",
      "actor": "chief",
      "at": 1766217600000
    }
  }
}
```

- `lastAction` 仅出现在本接口（管理卡展示用）；ANN-PUBLISH/UPDATE/WITHDRAW 的响应不含它，动作方自己刚完成操作、无需回显。
- 错误：401；403；500。无参数。

#### 4.4.5 ANN-PUBLISH — POST /api/announce/announcement/publish

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ text, link?, level, offlineAt? }`（§4.4.2；`link`/`offlineAt` 可省略或显式 null）。
- 处理：校验 → `findOne({})` 取现有文档 → `buildAnnouncementDoc`（`revision = (existing?.revision ?? 0) + 1`，`publishedAt = updatedAt = now`，`status:'active'`，`withdrawnAt: null`）→ `replaceOne({}, doc, { upsert: true })` → 写审计事件 `announce_published`（§4.4.8）→ 返回管理端视图。
- 发布即替换：无论现有文档是生效中还是已撤下，都被新文档覆盖（PRD §5.1）。
- 响应 200：`{"success": true, "data": {"announcement": <管理端视图，同 §4.4.4>}}`。
- 错误：400；401；403；403 `GATE_REQUIRED`；500（含审计失败）。
- 并发：两管理员同时发布，后写胜出（同一文档原子替换；不做乐观锁，PRD §9）。

#### 4.4.6 ANN-UPDATE — POST /api/announce/announcement/update

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ text?, link?, level?, offlineAt? }`，全字段可选；字段缺席 = 不变，显式 null = 清除（仅 `link`、`offlineAt`，DA-8）。
- 处理：`findOne({})` → 无文档 404 → `status === 'withdrawn'` 409（需走发布重新上线）→ 校验提供的字段（无任何字段 400）→ `updateOne({}, { $set: {…提供字段, updatedAt: now } })` → 写审计事件 `announce_updated`（detail 按修改后状态计算）→ 返回管理端视图。
- 已自动下线（`active` 且过 `offlineAt`）的公告可修改；把 `offlineAt` 改到未来即恢复可见（`revision` 不变，已关闭用户不重见）。
- 响应 200：同 §4.4.4 结构。
- 错误：400；401；403；404 `No announcement`；409 `Announcement withdrawn`；500。

#### 4.4.7 ANN-WITHDRAW — POST /api/announce/announcement/withdraw

- 鉴权：requireAuth + requireAdmin。无请求体。
- 处理：`findOne({})` → 无文档 404 → 已是 `withdrawn`：**不写事件、不改文档**，返回 `withdrawn:false`（幂等，DA-7）→ 否则 `updateOne({}, { $set: { status:'withdrawn', withdrawnAt: now } })`，写审计事件 `announce_withdrawn`，返回 `withdrawn:true`。
- 响应 200：`{"success": true, "data": {"withdrawn": true, "announcement": <管理端视图>}}`；重复调用 `withdrawn` 为 `false`。
- 撤下后用户端立即视同无公告（`status` 过滤）；文档保留供管理卡回看，直到下一次发布替换。
- 错误：401；403；404 `No announcement`；500。

#### 4.4.8 审计写入器扩展（P-04 白名单 +3 事件、+4 校验器）

`server/lib/auditLog.js`（既有文件，本轮扩展）：

```js
// AUDIT_DETAIL_KEYS 增加（EP-AUDIT-01 由 20 值扩至 23 值）：
announce_published: ['level', 'hasLink', 'textLength', 'hasOfflineAt'],
announce_updated:   ['level', 'hasLink', 'textLength', 'hasOfflineAt'],
announce_withdrawn: [],

// FIELD_VALIDATORS 增加：
level:          (v) => ANNOUNCE_LEVELS.has(v),          // 'normal' | 'important'
hasLink:        (v) => typeof v === 'boolean',
hasOfflineAt:   (v) => typeof v === 'boolean',
textLength:     isCount,                                 // 非负整数（trim 后的 .length）
```

事件源接入清单：

| 事件 | 调用点 | actor | subject | consent | detail |
|------|--------|-------|---------|---------|--------|
| `announce_published` | ANN-PUBLISH 替换成功后 | 管理员 | null | `consentOf(admin)` | `{level, hasLink, textLength, hasOfflineAt}`（按新文档状态） |
| `announce_updated` | ANN-UPDATE 更新成功后 | 管理员 | null | `consentOf(admin)` | 同上（按修改后状态） |
| `announce_withdrawn` | ANN-WITHDRAW 且本次调用使状态变化 | 管理员 | null | `consentOf(admin)` | `{}` |

- 三个事件均为 success 类，`FAILURE_TYPES` 不变；`recordAudit` 失败即请求 500（P-04 PA-6）。
- 不记正文与链接值：审计回答「谁在何时以什么概要动了公告」（DA-6）；正文全貌以集合当前值与 14 天备份为准。
- IP 记录沿 P-04 §5.1 既有策略，本模块不新增规则。

#### 4.4.9 校验规则汇总

| 规则 | 位置 | 结果 |
|------|------|------|
| `text`/`level`/`link`/`offlineAt` 合法性 | ANN-PUBLISH / ANN-UPDATE | 400（§3.4） |
| update 无可识别字段 | ANN-UPDATE | 400 |
| 集合无文档时修改/撤下 | ANN-UPDATE / ANN-WITHDRAW | 404 |
| 修改已撤下公告 | ANN-UPDATE | 409 |
| 非管理员写 / 读管理接口 | requireAdmin | 403 |
| 门控未过 | 全局中间件 | 403 `GATE_REQUIRED` |
| 重复撤下 | ANN-WITHDRAW | 成功 `withdrawn:false`，无事件 |

### 4.5 领域事件与集成

- 无 MQ、无 SSE、无推送：公告变更经下次页面加载被看到（PRD §3.2）。
- 仓储：`announcements` 集合直访（与既有模块一致，无仓储抽象层）。
- 关联域调用：仅 P-04 `recordAudit`（§4.4.8）；不读写 `users`（不存任何账号 id，D73）。
- 备份：`server/scripts/backup.js` 的 `COLLECTIONS` 增加 `announcements`；恢复无需日期复活（数值时间戳）、无需孤儿清洗。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| ANN-CURRENT | HTTP | 横幅组件（D4 PageSpec 待出）：计时控制台、模板与设置、比赛记录（含详情）、后台四页族 |
| ANN-DETAIL | HTTP | 后台公告管理卡（admin-page PageSpec 增量，D4） |
| ANN-PUBLISH / ANN-UPDATE / ANN-WITHDRAW | HTTP | 同上 |
| `announce.dismissedRevision` 键约定 | 客户端 localStorage | 横幅组件（enum-pool.md §4） |

### 5.2 集合操作清单

| 集合 | 操作 | 位置 |
|------|------|------|
| `announcements` | `findOne({})` | ANN-CURRENT（过滤投影）、ANN-DETAIL、ANN-PUBLISH/UPDATE/WITHDRAW（取现有值） |
| `announcements` | `replaceOne({}, doc, { upsert: true })` | ANN-PUBLISH（INV-1/INV-2） |
| `announcements` | `updateOne({}, { $set })` | ANN-UPDATE、ANN-WITHDRAW |
| `audit_logs` | `insertOne`（经 `recordAudit`） | 三个写接口 |

### 5.3 索引

无新增索引：单文档集合，默认 `_id` 索引足够；所有读写在唯一文档上进行。

## 6. 更新记录

**变更类型词汇表**：`initial` 为首次生成；`interface_added`、`field_added`、`enum_added`、`rule_added`、`event_added` 等按引擎分册。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.1 | 2026-12-19 | copy_changed | 发版事实登记（就地修订，接口契约零变更）：五个接口随发版 PR #93 于 2026-12-19 上线，线上匿名读取返回 401（路由已部署且鉴权生效）；文档状态改「已发布」 | 文档头 |
| v1.1 | 2026-12-19 | field_added | Gate 2 W3 用户裁定（2026-12-19，范围变更）：ANN-DETAIL 响应新增 `lastAction`（最近一次公告审计事件的 action/actor/at，读取时从审计集合推导，公告文档不存操作者；`actor` 为 null 表示操作账号已删除或不存在，无事件时整体为 null）。仅本接口，其余四接口契约零变更 | §4.4.1、§4.4.4 |
| v1.0 | 2026-12-19 | copy_changed | Gate 1 用户确认修订（W-6，2026-12-19 裁定）：§1.3 DA-4 引用行号 `authGates.js:37-54` → `39-54`（37-38 行为注释，GATE_EXEMPT 定义在 39-54；与 PRD §5.7 口径一致）。接口规格零变更 | §1.3 |
| v1.0 | 2026-12-19 | initial | R21 新增模块：五个三段式接口（用户端读取 + 管理端读取与发布/修改/撤下）、单文档领域模型（固定 `_id` + `revision` 计数、发布原子替换、自动下线读取时推导）、关闭键 `announce.dismissedRevision` 约定、审计三事件接入与写入器白名单扩展、备份集合名单 +1 | — |

### 模板符合性自检记录（M1~M5）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构完整 | ✅ 1.x、2.x、3.x、4.x、5.x、6.x 齐全；第 2 章与 4.3 裁剪并标注 |
| M2 | 接口路径三段式 | ✅ 五接口均为 `/api/announce/announcement/<操作>`（api-path-rules.md §2 第 2 条） |
| M3 | 枚举引用有定义 | ✅ EP-ANN-01/02 新入池（enum-pool.md §3.8）、EP-AUDIT-01 扩值（§3.7）；无未定义引用 |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录含本次更新行 | ✅ §6 v1.0 行；v1.1 行（Gate2 W3、发版事实登记） |
