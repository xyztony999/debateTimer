# 辩论赛计时器 Debate Match Timer

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/xyztony999/debateTimer/actions/workflows/ci.yml/badge.svg)](https://github.com/xyztony999/debateTimer/actions/workflows/ci.yml)

> 发版规则见 [RELEASING.md](RELEASING.md)，参与贡献见 [CONTRIBUTING.md](CONTRIBUTING.md)。

因 React 的 Create React App 已被官方弃用，本项目已迁移至 **Vite** 构建，并使用 **Bun** 作为包管理器与脚本运行工具。网页通过 GitHub Actions 自动构建并部署。`master` 分支为主程序，`deploy/production` 分支为封装的静态网页版本。

## 简介

本项目是一款开源的辩论赛计时工具：赛制可自由编排，支持大屏同步、远程控制、模板广场与比赛记录复盘。

- 项目官网（功能介绍 / 快速上手 / 自部署指引）：[https://debatetimer.tonyxyz.com](https://debatetimer.tonyxyz.com)
- 计时器应用：[https://debatetimer.tonyxyz.com/app/](https://debatetimer.tonyxyz.com/app/)

> 路径拓扑：官网静态页位于仓库 `site/`，占域名根路径；应用构建注入 `VITE_BASE=/app/`（见 `.github/workflows/deploy.yml` 与 `vite.config.js`），整体运行在 `/app/` 子路径。旧版根路径深链（`/gallery`、`/display/:token` 等）经产物根 `404.html` 跳转自动进入应用。本地 `bun start`、`vite preview` 与 selfhost 构建不受影响（默认 `base=/`）。

## 开发命令

需先安装 [Bun](https://bun.sh/)，然后在项目根目录执行：

| 命令 | 说明 |
|------|------|
| `bun install` | 安装依赖 |
| `bun start` | 启动开发服务器 |
| `bun run lint` | 运行 ESLint 检查 |
| `bun test` | 运行测试 |
| `bun run build` | 构建生产版本 |

## 质量门禁：Lighthouse CI 与性能预算

推送到 `master`/`main` 或提 PR 时自动运行（`.github/workflows/lighthouse.yml` + 根目录 `lighthouserc.json`）：`bun run build` → `vite preview`（127.0.0.1:39173，SPA fallback）→ Lighthouse 审计 `/` 3 次 → 断言性能预算，任一 error 级断言失败即 job 红；报告上传 LHCI 临时存储（链接见 Action 日志）。也支持在 Actions 页手动触发（workflow_dispatch）校准阈值。

本地预演（无需安装依赖，报告落 `.lighthouseci/`；断言全过时默认静默，加 `--includePassedAssertions` 可见）：

```bash
bun run build && bunx --package @lhci/cli@0.15.1 lhci autorun
# 上传临时存储的 endpoint 国内网络不可达时，本地加 --no-upload 跳过
```

| 断言 | 级别 | 阈值 | 说明 |
|------|------|------|------|
| `categories:performance` | error | ≥ 0.8 | 性能分硬门槛（本地实测 0.84–0.88，取 3 次最优聚合） |
| `resource-summary:script:size` | error | ≤ 300 KiB | 关键路径 JS 传输量（实测 ≈235 KiB，2026-10-27） |
| `resource-summary:total:size` | error | ≤ 400 KiB | 页面资源传输总量（实测 ≈283 KiB） |
| `total-byte-weight` | warn | ≤ 500 KiB | 网络负载观察项（实测 ≈283 KiB，含 Google Fonts） |

> `resource-summary:*:size` 是**传输口径**（transferSize，vite preview 走 gzip），非磁盘 raw 体积（raw ≈731 KiB / 1.1 MiB）。预算基于实测基线上浮约 25–75%，回归超限即 CI 红。

范围说明：

- 只审计 `/`：`base: '/'` + 绝对路径资源，深路由需 SPA fallback，只有 `vite preview` 能正确服务（`staticDistDir` 不行）。
- 不压 Best Practices / PWA 分数：CI 构建不注入 `VITE_API_BASE_URL`，`/api` 请求失败属预期噪音；headless 下 Service Worker / 可安装性检查不稳定，PWA 回归靠人工验证。

## 目前功能

本项目目前已完成如下功能

### 黑暗主题
在启动黑暗模式的系统上，计时器将自动切换为黑暗模式。亦支持手动调整，并会记住你的选择。

### 切换辩论阶段

1. 点击上方的下拉菜单切换，或使用 ← / → 快捷键切换上一 / 下一阶段
2. 在设置页可自由添加、删除、更改比赛阶段、时长与单/双计时模式，并支持拖拽调整阶段顺序

### 配置模板

1. 支持新建、切换、保存修改与删除辩论流程模板（默认模板不可删除）
2. 模板数据存放于自建 MongoDB API，计时器页与设置页会同步当前模板
3. 提供服务端配置导入脚本（`server/scripts/import-configurations.js`）便于批量导入

### 多语言支持
- 支持语言：中文、英文、法语（加拿大）
- 自定义阶段名称可分别填写多语言文案

### 操作倒计时启动、暂停、重置

1. 点击每个阶段中的按钮

2. 键盘快捷键：
   - **单计时器模式**：空格（启动/暂停）、Shift+R（重置）
   - **双计时器 / 自由辩论模式**：A（正方启停）、Shift+Q（正方重置）；L（反方启停）、Shift+O（反方重置）
   - **切换阶段**：←（上一阶段）、→（下一阶段）

### 自由辩论自动切换

1. 在设置页可将阶段计时模式设为「自由辩论（自动切换）」
2. 显式停止一方（按钮或 A / L）后，另一方自动开始计时
3. 一方时间耗尽自动切换至对方；双方均耗尽则环节锁定，重置后恢复手动操作

### 超时宽限（grace period）

1. 阶段可配置宽限秒数（0–300，默认关闭）
2. 时间到 → 短铃 + 橙色闪烁进入宽限收尾倒计时；宽限耗尽 → 长鸣 + 红色闪烁锁定（铃声语义区分「时间到 / 必须停」）
3. 宽限相位经快照同步到大屏；单 / 双 / 自由辩论计时均适用

### 提示音自定义

1. 按告警节点（30 秒提醒 / 时间到 / 必须停）分别选择铃声方案与音量，可试听
2. 偏好保存在本设备（控制端与显示端各自配置）；设置页与大屏页均有入口

### 队名显示与自动推进

1. 模板可配置正反方队名，计时页与大屏以「正/反徽标 + 队名」展示
2. 阶段可开启「自动进入下一阶段」：阶段彻底结束（含宽限）3 秒后自动切换，期间任意操作取消；最后一个阶段不推进

### 大屏实时同步（控制会话）

1. 计时操作员在计时页「开启大屏同步」后，可用手机 / 电脑远程控制计时
2. 分享链接打开的大屏在会话期间**只读跟随**：实时显示当前阶段与倒计时（本地插值 + 心跳校准），30 秒提醒与结束铃声同步
3. 断线自动重连并重新校准；会话结束（主动停止 / 心跳超时 / 分享停用）后，大屏提示并回退为独立计时页
4. 无活跃会话时，分享页保持原有独立计时行为；旧版本前端遇到「自由辩论」模式按双计时降级

### 比赛记录与复盘

1. 计时过程自动累计每阶段实绩：计划 vs 实际用时（正反方分开）、超时次数（宽限耗尽计超时）
2. 计时页「保存记录」随时提交快照式记录；控制会话结束时自动保存
3. 「比赛记录」页：历史列表 + 阶段明细对比 + CSV（Excel 中文兼容）/ JSON 导出 + 删除；模板与队名以快照留存，赛后改模板不影响历史

### 模板广场（公开赛制库）

1. 设置页可将模板「发布到模板广场」；广场匿名可浏览（不显示归属人信息）
2. `/gallery`：卡片列表（阶段数/总时长/模式构成）+ 详情 + 一键「复制到我的模板」
3. 管理员可强制下架；导入脚本支持 `--public`，`server/scripts/presets/` 预置 UOMDC/BP/奥瑞冈样例赛制

### 站内公告

1. 管理员可在后台发布一条全站公告：正文纯文本（最长 500 字）、可选一个链接、分「普通 / 重要」两级（只影响颜色）、可设自动下线时间，也可随时撤下；发布新公告即替换旧公告
2. 登录后的应用页顶部显示公告横幅（登录页与投屏大屏页不显示）；用户可关闭，关闭状态只记在本机浏览器，换设备会再看到一次；每次发布、修改、撤下都写入审计日志

### 设置页分栏与管理后台

1. 设置页分为「赛制模板」「计时器设置」「账号与安全」三栏，每栏有独立网址（`/settings`、`/settings/timer`、`/settings/account`）：模板相关设置都在赛制模板栏（保存按钮只在这一栏），提示音与语音播报在计时器设置栏，两步验证、通行密钥、登录记录与邮箱在账号与安全栏
2. 管理后台首页是卡片式的「所有设置」（`/admin`）：用户、赛制模板、公告、邮件、审计日志、站点设置六张卡片，各自带状态摘要（用户数与最近 7 天新增、模板数、当前公告、邮件通道状态等），点卡片进入对应区域（六个区域各有独立网址；手机宽度单列；区域页顶部可返回所有设置）
3. 后台「邮件」区域第一块直接配置发信服务（SMTP）：主机、端口、加密方式（STARTTLS / SSL）、账号、密码（加密保存、不回显）、发件人、站点链接基址；保存即生效，可「发送测试邮件」当场看到成功或可读的失败原因；服务器环境变量仍可作兜底（后台保存的配置优先），也可一键清除配置
4. 后台「邮件」区域可编辑六份邮件模板（重置密码邮件、验证邮箱邮件 × 中文 / 英文 / 法文）：写 HTML 源码、旁侧实时预览，按份保存或恢复默认；正文必须带 `{{link}}` 占位符，保存时自动净化并记审计日志
5. 后台「站点设置」区域可定制站点品牌：站点名称（浏览器标签页、应用内品牌区、PWA 安装名与邮件文案跟随）、上传 Logo（页头 / 登录页 / 大屏角落 / favicon / PWA 图标跟随）、品牌主色（深浅主题即时生效）、站点对外地址（同时是通行密钥的适用域）；随时恢复默认；服务器环境变量（`SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL`）可作兜底，后台保存的配置优先——后台不保存就一切保持默认
6. 邮件的用户侧功能（注册页选填邮箱、设置页绑定邮箱、忘记密码页的邮件表单）要等隐私说明更新、正式开放之后才出现：其中注册页的邮箱是选填的，填了就发验证邮件，验证前账号照常使用、只是不能用邮箱找回密码，不填也能注册

### 账号安全与隐私

1. 登录支持两步验证（验证器 App 的动态口令，或用通行密钥）：普通账号在设置页自愿开启，管理员账号必须开启（口令验证器或通行密钥任一）
2. 丢失验证器时用一次性恢复码登录，或由管理员重置
3. 通行密钥（Passkey）登录：登录页与两步验证页可用指纹、面容或设备 PIN 完成验证——登录页免密登录，已开两步验证的账号用它登录视为完成验证，两步验证页也可用它代替动态口令；设置页「账号与安全」可添加、改名、删除通行密钥（每账号最多 5 个）。通行密钥绑定站点对外地址：后台「站点设置」已登记站点对外地址（或配置了 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN`）且为 HTTPS 域名后自动开放，未配置时登录页不出现入口、功能整体停用；换域名后已添加的通行密钥失效，需要重新添加
4. 注册需阅读并同意隐私说明；说明更新后，已有用户下次登录时重新确认
5. 注册、登录、两步验证、通行密钥、账号与管理操作会写入审计日志，管理员可在后台按事件类型、用户名、时间筛选查看；日志留存 184 天后自动删除
6. 忘记密码：管理员可在后台为其他账号签发 24 小时内有效、只能用一次的重置链接，转交给对方设置新密码；重置成功后该账号全部设备下线、该账号的全部通行密钥一并清空，两步验证绑定不变
7. 发信服务（SMTP）由管理员在后台「邮件」区域配置；邮件的用户侧功能（设置页绑定并验证邮箱、注册时选填邮箱、忘记密码时用已验证邮箱接收重置邮件）在隐私说明更新后开放，之前这些界面不出现、管理员签发链接照常可用

### PWA 与手机适配

1. 可安装到桌面 / 主屏幕；断网时应用壳离线可用（计时核心不依赖网络，API 数据不缓存）
2. 离线时顶部红色横幅提示「计时可用，云同步暂不可用」
3. 触屏优化：隐藏键盘快捷键提示、加大按钮触达区；小屏秒表字号自适应

### 在倒计时还有30秒和结束时

- 在倒计时还有30秒时，时间会闪烁3秒，并会播放提示音
- 在倒计时结束时，时间会持续红色闪烁提示，并会播放提示音

## 生产部署

推送 `deploy/production`（按改动路径自动拆分，也可在 Actions 手动单发前端 / 后端）：

- **前端**：GitHub Pages（`.github/workflows/deploy.yml`，改动不含 `server/**`、`deploy/**` 时触发）
- **API / MongoDB**：宝塔，`deploy.sh --api-only`（[说明](deploy/baota/README.md)；改动含 `server/**` 或 `deploy/baota/**` 时触发）
- **前端 → 自托管服务器**（可选通道）：`deploy-frontend-selfhost.yml`，CI 构建后下发 `build/`，默认关闭

```bash
bash /www/wwwroot/debatetimer-api/deploy/baota/deploy.sh --api-only
```

## 自部署（Self-hosting）

想在自己服务器跑一套完整的前端 + API + MongoDB？见 [`deploy/selfhost/README.md`](deploy/selfhost/README.md)：
一键脚本支持全栈一体化（一个 Node 进程同时托管页面与 API，`STATIC_DIR=../build`）或
Nginx 静态 + API 反代两种拓扑，适合内网与社区私有化部署。自部署前请留意两步验证的主密钥、隐私说明与审计日志这三处，见自部署说明中的对应一节；发信服务（SMTP）可以在后台「邮件」区域直接配置（保存密码需先配好主密钥 `TOTP_SECRET_KEY`），管理员签发重置链接不需要任何配置；站点品牌（名称 / Logo / 主色 / 对外地址）可以在后台「站点设置」区域直接定制，也可用 `SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL` 三个可选环境变量作兜底——都不配置时保持默认外观。通行密钥（Passkey）登录以站点对外地址为适用域：登记站点对外地址（或配 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN`）且为 HTTPS 域名后自动开放，未配置时功能停用、登录页与原先一致；本地开发可用 `PASSKEY_RP_ID` 与 `PASSKEY_ORIGIN` 两个可选变量（详见部署说明）。

### 数据备份（服务器 cron）

`server/scripts/backup.js`：纯驱动导出 `configurations / users / match_logs / app_settings / audit_logs / announcements` 为 NDJSON 快照（`server/backups/`），保留 14 天自动轮换；`--restore <名称> --force` 整库回放（含 ownerId 深层复活）。服务器 crontab 示例：

```bash
30 4 * * *  cd /www/wwwroot/debatetimer-api/server && node scripts/backup.js >> /www/wwwlogs/debatetimer-backup.log 2>&1
```

## 技术栈

- 前端：React + Vite + Bun；界面使用 Material UI
- 后端：Express + MongoDB（配置模板 API）
- 部署：前端 GitHub Pages（`deploy/production`）；API 宝塔脚本见 [`deploy/baota/README.md`](deploy/baota/README.md)
