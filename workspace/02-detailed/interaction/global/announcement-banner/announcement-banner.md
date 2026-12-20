# PageSpec — 全站公告横幅（登录用户全局组件）

| 属性 | 值 |
|------|-----|
| 文档性质 | 现网事实【R21】：已实现并于 2026-12-19 发布（PR #93），文中组件、文案、交互与线上一致（设计时为前瞻设计稿，当时全代码库零处「公告」业务代码）。v1.1 增量以【R24】标注（分区分栏后白名单与挂载表更新，2026-12-20，已随 R24 上线——PR #95） |
| 版本 | v1.1 |
| 状态 | 已发布（v1.0，2026-12-19，PR #93；R21 新增）+ 已发布（v1.1【R24】，2026-12-20，PR #95） |
| 最后更新 | 2026-12-20 |
| 上游依据 | P-05 API v1.0（ANN-CURRENT）；P-05 PRD v1.0 §5.3（关闭与再触达）、§5.4（展示范围，D66）、§5.5（级别配色）、§9（异常降级）；用户裁定 D66/D67；【R24】D151/D153（后台七网址、设置页三栏——分区分栏不改变显示面）、admin-page v2.0 §4.0 FX-18g、S-01-account v1.2 §5.0 FX-15f、S-02-configurations v1.3（【Gate 1 第 2 轮 I-3】本行由两行「上游依据」合并为一行——原 R21 行与本轮补查行内容重叠，保留含 R24 增量的这行） |
| 归档分组 | `global/`（本流水线新分组）：**横幅为跨三类登录用户、四个页面族的全局组件，不属于任何单一既有 PageSpec**——并入任一页册会把同一组件规格碎片化；沿 R20 先例（跨页能力新建 S-01-account PageSpec、宿主页只登记挂载点），本组件规格单独立册，四个宿主页族各登记挂载点（§5） |
| 模块编码 | P-05-02 公告横幅展示（AA v1.3 §2.4.5；FL v1.3 §2.1.3.1 / §2.2.2.2 / §2.3.3.2） |
| 用户类型 | 计时操作员、注册用户、管理员（全部登录用户，同规格；访客与大屏观众按 D66 排除） |
| 实现锚点（规划落点） | `src/components/AnnouncementBanner.jsx`（新）；`src/App.jsx`（挂载于 OfflineBanner 同位，`App.jsx:26` 先例）；localStorage 键 `announce.dismissedRevision`（enum-pool.md §4）；`src/locales/{zh-Hans,en,fr-CA}.json`（词条 §7） |

> **栈适配声明**：同 S-02 册头注——d4 组件映射表为 vue3-engine 参考，本册按 React 19 + MUI 实际组件登记。
>
> **交互确认说明**：d4 Step 4 七项确认在本流水线无人工环节，以「用户裁定 D66/D67 + PRD §5.3/§5.4/§9 + 本册 §8.0 设计结论」替代。本组件非路由页面（无列表/表单/详情），d4 页面框架按全局组件规格裁剪（§9 自检记录）。

## 1. 组件元信息

| # | 项 | 值 |
|---|----|----|
| 1.1 | 组件 | `AnnouncementBanner`——单实例全局组件，挂载于 `App` 根（`OfflineBanner` 同位，`src/App.jsx:26` 先例），内部按登录态与路径白名单判定显隐（AB-3） |
| 1.2 | 显示面（白名单） | 【R24 v1.1】四条路径正则，均从头匹配到尾、查询参数不影响：① `^/$`（计时控制台，不变）② `^/settings(/timer|/account)?$`（设置页——分三栏后一条正则覆盖三栏：`/settings` 默认「赛制模板」栏、`/settings/timer`、`/settings/account`）③ `^/records(/[^/]+)?$`（记录与明细，不变）④ `^/admin(/(users|templates|announcements|mail|audit|settings))?$`（后台——分区后一条正则覆盖七个区域网址：`/admin` 总览与其余六区域）。依据：沿 R21 D66「四个页面族显示横幅」的裁定——R24 的后台分区（D151）与设置页分栏（D153）只是把这些页面族内部拆成子网址，**显示面没有扩大也没有缩小**；v1.0 的两条裸路径（`^/settings$`、`^/admin$`）在分区后会漏掉子网址，本条按已登记意图更新（主会话补查 A） |
| 1.3 | 排除面 | `/login`、`/gate`、`/display/:token`、`/gallery`（含 `/gallery/:id`）、404——不匹配白名单自然排除；未登录（`useAuth().user` 为空）一律不显示 |
| 1.4 | 页面类型 | 全局组件规格（非路由页；d4 列表/表单/详情框架裁剪，见 §9） |
| 1.5 | 刷新时机 | App 挂载后拉取一次 ANN-CURRENT；**无轮询、无推送**——公告变更在下次页面加载被看到（PRD §3.2）；SPA 内切换白名单页面不重复请求（单实例共享状态，AB-3） |

## 2. Action 定义

| 编码 | 名称 | 触发交互 | 调用接口 | 成功反馈 | 失败反馈 | 规划锚点 |
|------|------|---------|---------|---------|---------|---------|
| B01 | fetchCurrent | App 挂载后自动一次 | ANN-CURRENT `GET /api/announce/announcement/current`（requireAuth；门控未过 403 同样按失败处理） | 记录 `announcement`（null 或对象）到组件状态 | **静默**：与无公告同观感，不弹错误、不重试按钮（P-05 PRD §9——控制台页主任务是计时，公告属附属信息）；下次页面加载自然重试 | `AnnouncementBanner.jsx` |
| B02 | dismissBanner | 横幅右侧关闭 IconButton 点击 | **无接口**（服务端不知晓关闭，D67/D73） | 把当前 `announcement.revision` 写入 localStorage 键 `announce.dismissedRevision`（try/catch，隐私模式降级为会话内存变量，PRD §9）；本机立即隐藏 | 写入失败时仅本次会话内隐藏（内存态） | 同上 |

无其他动作：横幅不可点击展开、无「不再显示」偏好、无管理入口（管理在 admin-page v1.2 §4.7 公告管理卡）。

## 3. 显示判定与状态（核心规格）

### 3.1 判定式（服务端与客户端同式，P-05 API §4.1.4）

```
visible = 已登录 && 路径匹配白名单(§1.2) && announcement != null
          && localStorage.dismissedRevision !== announcement.revision
```

- `announcement.revision` 是「第几版发布」：**发布 +1（重新显示）、修改不变（不重触达）**——D75/D79；关闭写的是 revision 而非公告内容，故换一条新公告必然重新显示。
- 换设备、换浏览器或清除本机数据后再看到一次——D67 裁定语义，如实呈现给用户（横幅文案不为此道歉或解释）。

### 3.2 状态矩阵

| 场景 | 表现 |
|------|------|
| 请求进行中 | 不渲染（静默、无骨架——避免页面跳动） |
| `announcement: null`（无公告/已撤下/已自动下线） | 不渲染 |
| 有公告且本机未关闭该 revision | 渲染横幅（§4） |
| 有公告但本机已关闭同 revision | 不渲染 |
| 请求失败 / 403 GATE_REQUIRED | 不渲染（§2 B01） |
| localStorage 不可用 | 关闭退化为会话内内存隐藏；其余功能不受阻 |

## 4. 呈现规格

| # | 项 | 规格 |
|---|----|------|
| 4.1 | 位置与层级 | 各白名单页面 **AppBar 之上**（Gate 1 W-1 用户裁定统一）：App 根单实例挂载（`src/App.jsx:26`，`OfflineBanner` 同位），而四个页面的 AppBar 都在页面组件内部渲染（`src/TimerControlPage.jsx:388`、`src/DebateSetting.jsx:656`、`src/RecordsPage.jsx:74`、`src/AdminPage.jsx:165`；`src/App.jsx` 不渲染 AppBar），故 App 根挂载的横幅必然位于 AppBar 之上；普通文档流推下内容（不悬浮、不遮盖）——计时台为满屏操作面，横幅出现使内容区下移，属 D66 裁定范围（各宿主页登记见 §5） |
| 4.2 | 容器 | MUI `Alert`（`variant="standard"`，fullWidth，`role="status"` 沿 `offline-banner` 先例 `PwaBits.jsx:28`），`onClose` 接 B02 |
| 4.3 | 级别配色（AB-4，仅颜色差异——D71） | `level: important` → `severity="warning"`（醒目琥珀色条）；`level: normal` → `severity="info"`（常规蓝灰色条）；暗色模式随 MUI 主题自动适配 |
| 4.4 | 标签与正文 | 正文前加粗小标签 `announce.label`（「公告」）；`important` 级另加 `announce.importantTag`（「重要」）加粗标签；正文按**纯文本**渲染（React 文本节点，HTML 不解释，P-05 PRD §5.5），保留换行（`whiteSpace: 'pre-wrap'`——管理员可输入多行） |
| 4.5 | 链接 | `link` 非空时正文之后渲染文字链接 `announce.linkLabel`（「查看详情」），`href=link`、`target="_blank"`、`rel="noopener noreferrer"`（FX-135 同源约束） |
| 4.6 | 关闭控件 | `Alert` 自带 close IconButton（MUI `onClose`）；`aria-label={t('announce.close')}`；点击即 B02，无确认弹窗（关闭可逆——新发布即重见，无需确认） |
| 4.7 | i18n | 固定文案三语（§7）；公告**正文本身不分语言**（管理员中英混写，D71） |

## 5. 挂载点登记（四个宿主页族；【R24 v1.1】按分区分栏改写）

| 页面族 | 路由 | 宿主 PageSpec | 登记节 | 本组件在其页面内的位置 |
|--------|------|--------------|--------|----------------------|
| 计时控制台 | `/` | timer-console v1.2 | §2.5 | 满屏布局最顶部（AppBar 之上），内容区相应下移 |
| 模板与设置（三栏） | `/settings`（赛制模板栏）、`/settings/timer`（计时器设置栏）、`/settings/account`（账号与安全栏） | S-02-configurations v1.3（赛制模板与计时器设置栏）、S-01-account v1.2 §5.0（分栏骨架与账号与安全栏） | S-02 §5.13、S-01-account §5.0 FX-15f | AppBar 之上（各栏内容相应下移；三栏同位，切栏不重挂载——单实例共享状态） |
| 比赛记录与明细 | `/records`、`/records/:id` | S-04-matchlogs v1.1 | §4.0 | AppBar 之上（卡片流/明细汇总相应下移） |
| 管理后台（七区域） | `/admin`（总览）、`/admin/users`、`/admin/templates`、`/admin/announcements`、`/admin/mail`、`/admin/audit`、`/admin/settings` | admin-page v2.0 | §4.0（骨架与 FX-18g）、§4.9（总览）、§4.7 注记（公告管理卡，现公告区域） | AppBar 之上（各区域内容相应下移；七区域同位，切区域不重挂载）；公告管理卡现挂公告区域页，与横幅同域并存 |

排除面（§1.3）的页面册（login、display-follow、S-03-gallery）**不做登记**。

## 6. 数据源与接口引用

| 项 | 值 |
|----|----|
| 接口 | ANN-CURRENT（P-05 API v1.0 §4.4.3）：响应 `{announcement: null}` 或 `{announcement: {revision, text, link, level, publishedAt}}`；`updatedAt/status/withdrawnAt/offlineAt` 不返回（用户端无感知） |
| 本机存储 | `announce.dismissedRevision`（enum-pool.md §4【R21】）：存整数 revision；不设过期、不随公告撤下清理（revision 失配后为无害残留，下次关闭覆盖写入） |
| 不消费 | 无 SSE、无轮询、无已读统计回传（D67/D73） |

## 7. 界面词条（三语，新增 `announce.*` 组）

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `announce.label` | 公告 | Notice | Avis |
| `announce.importantTag` | 重要 | Important | Importante |
| `announce.linkLabel` | 查看详情 | View details | Voir le détail |
| `announce.close` | 关闭公告 | Dismiss notice | Fermer l’avis |

文案遵循 frontend-rules R6：直白、不堆感叹号与 emoji；`aria-label`（关闭）描述结果而非图标形状。

## 8. 全局一致性

### 8.0 设计结论（d4 Step 4 七项的替代确认）

| 确认项 | 结论 |
|--------|------|
| 1 元信息 | §1：全局组件、非路由页、三类登录用户（D66） |
| 2 查询条件 | 不适用（无列表） |
| 3 表格列 | 不适用 |
| 4 operList | 唯一动作 = 关闭（B02），恒可用，无权限 key |
| 5 表单分组 | 不适用（无表单） |
| 6 详情 Card | 不适用 |
| 7 页面类型覆盖 | 全局组件规格（裁剪说明见 §9） |

### 8.1 组件级设计决策（AB 系列，模块内编号）

| # | 决策 | 理由 |
|---|------|------|
| AB-1 | 关闭判定用 `revision` 整数比对，不存公告内容或 id | P-05 API D79 的配套：发布 +1 重触达、修改不变不重触达（D75）；键值小、无生成成本 |
| AB-2 | 请求失败静默不渲染、无重试按钮 | P-05 PRD §9：公告是附属信息，不得打断计时主任务；下次页面加载自然重试 |
| AB-3 | App 根单实例 + 路径白名单，而非四页各自挂载 | 一次拉取共享状态；SPA 切页不重复请求；关闭状态跨页连续；集中一处维护白名单。与 `OfflineBanner` 同位挂载（`App.jsx:26`），但内部多一层登录态与路径判定（OfflineBanner 无此判定，故登录页也显示——先例只取位置，不取行为）。App 根挂载的横幅必然在各页 AppBar 之上：四页族 AppBar 均由页面组件内部渲染（`TimerControlPage.jsx:388`、`DebateSetting.jsx:656`、`RecordsPage.jsx:74`、`AdminPage.jsx:165`），`App.jsx` 不渲染 AppBar（Gate 1 W-1 依据） |
| AB-4 | 级别映射 `important→warning`、`normal→info`（MUI Alert severity） | D71「两级仅影响颜色」；MUI 语义色自带暗色适配，不引入自定义调色 |
| AB-5 | 正文 `whiteSpace: 'pre-wrap'` 保留换行 | 管理员多行输入如实呈现；纯文本渲染无注入面（FX-136 同源） |

### 8.2 其余一致性项

| # | 项 | 处置 |
|---|----|------|
| 1 | i18n | 固定文案三语（§7）；正文单语混写（D71） |
| 2 | 暗色 | MUI Alert 随主题；两级别两套语义色均有暗色变体 |
| 3 | 无障碍 | `role="status"`（先例 `PwaBits.jsx:28`）；关闭钮 `aria-label` 三语；`important` 级另有文字标签（§4.4），颜色不是唯一区分手段 |
| 4 | 跳转安全 | 链接 `target="_blank"` + `rel="noopener noreferrer"`（admin-page FX-135 同源） |
| 5 | XSS | 正文/链接均 React 文本节点与 href 属性渲染，无 `dangerouslySetInnerHTML`；href 仅接受服务端已校验的 http(s) URL（P-05 API §4.4.2） |
| 6 | 离线 | 请求失败按 AB-2 静默；与 OfflineBanner（断网提示）互不影响、纵向堆叠 |
| 7 | 401 协同 | 会话过期时 axios 拦截器弹回登录页（apiClient.js:21-30），横幅随之消失（非白名单路径），无需组件处理 |

## 9. 质量自检（d4 输出校验，裁剪版）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构 | ✅ 全局组件规格按元信息/Action/显示判定/呈现/挂载点/数据源/词条/一致性/更新记录组织；列表/表单/详情框架不适用（§1.4 已声明） |
| M2 | Action 接口映射 | ✅ B01→ANN-CURRENT（P-05 API §4.4.1 编码存在）；B02 无接口（本机行为，已声明） |
| M3 | 字典/枚举来源 | ✅ `announce.dismissedRevision` 登记于 enum-pool.md §4；level 值域 EP-ANN-01（总册 §3.8） |
| M4 | 占位符残留 | ✅ 无（`{{…}}` 不涉及） |
| M5 | 变更记录含本次行 | ✅ §10 v1.0 |
| FX 抽核 | 显隐判定（§3.1）与 P-05 API §4.4.3/PRD §5.3 一致；排除面与 PRD §5.4（D66）逐行一致；文案三语齐备 | ✅ |

## 10. 更新记录

**变更类型词汇表**：同引擎分册。版本号 `vMAJOR.MINOR`。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.1 | 2026-12-20 | route_changed / copy_changed | 【R24】分区分栏后的白名单与挂载表更新（主会话补查 A——admin-page v2.0 FX-18g 与 S-01-account FX-15f 已登记依赖，对面本册同步）：§1.2 显示面由「四页五条正则（含两条裸路径）」改为**四条正则**——设置页一条 `^/settings(/timer|/account)?$` 覆盖三栏、后台一条 `^/admin(/(users|templates|announcements|mail|audit|settings))?$` 覆盖七区域，计时台与记录页不变；均从头匹配到尾、查询参数不影响。依据：沿 R21 D66「四个页面族显示横幅」的裁定，分区分栏（D151/D153）不改变显示面——v1.0 的两条裸路径在分区后会漏掉后台六个子页与「计时器设置」「账号与安全」两栏（照现状实现横幅会在这些页面消失）。§5 挂载登记表按三栏、七区域改写（宿主册指向 S-01-account v1.2 §5.0、S-02-configurations v1.3、admin-page v2.0）；§1.3 排除面不变；§1.5/AB-3 的「SPA 内切换白名单页面不重复请求」语义随白名单扩大自然覆盖子网址。显示判定、关闭行为、配色、词条零变更；代码落点 `src/utils/announcement.js:21` 的 `BANNER_PATHS` 两条正则同步扩写（R24 设计说明 §11.2 调整清单已列） | §1.2、§5、文档头 |
| v1.0 | 2026-12-19 | copy_changed | 发版事实登记（就地修订，规格零变更）：公告横幅随发版 PR #93 于 2026-12-19 上线，线上应用包含公告服务与横幅关闭键（只读核对）；文档状态改「已发布」，文档性质由「设计稿」改为「现网事实」；§8.2 一致性表各行补上序号一格（原缺一格，渲染错位） | 文档头、§8.2 |
| v1.0 | 2026-12-19 | copy_changed | Gate 1 用户确认修订（W-1，2026-12-19 裁定）：横幅位置统一为「AppBar 之上」——§4.1 改写并补 AppBar 渲染归属依据（四页族 AppBar 在页面组件内部、App.jsx 不渲染），§5 挂载登记表 S-02/S-04/admin 三行位置描述同步（timer-console 行本为「AppBar 之上」不动），AB-3 补依据。显示判定、关闭行为、词条零变更 | §4.1、§5、§8.1 |
| v1.0 | 2026-12-19 | initial | R21 新增（判定为新建 PageSpec，理由见头部归档分组说明）：显示判定（revision 比对 + 路径白名单 + 登录态）、两级配色、关闭只记本机、四宿主页族挂载点登记、静默失败降级；组件级决策 AB-1~AB-5 | 全文 |
