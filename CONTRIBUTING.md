# 参与贡献 / Contributing

辩论赛计时器（Debate Match Timer）是一款开源的辩论赛计时工具：赛制可自由编排，支持大屏同步、远程控制、模板广场与比赛记录复盘。准备动手改之前，先读 [README](README.md) 与 [RELEASING.md](RELEASING.md)。

## 开发环境

| 依赖 | 说明 |
|---|---|
| [Bun](https://bun.sh/) | 包管理器与脚本运行（`bun install` / `bun test` / `bun run build`） |
| Node.js | 需要时用于 Playwright E2E（`bun run e2e`） |

```bash
bun install                 # 根依赖
cd server && bun install    # API 依赖
bun start                   # 本地开发服务器
bun run lint                # ESLint（src/**/*.{js,jsx}）
bun test                    # 单元测试（src/ 与 server/）
bun run build               # 生产构建
bun run e2e                 # Playwright E2E（前端全 mock）
```

## 目录结构

```
src/               React 19 + Vite + MUI 前端
server/            Express + MongoDB API
site/              项目官网静态页（占域名根路径）
deploy/baota/      宝塔 API 部署脚本与说明
deploy/selfhost/   自部署（一体化 / Nginx 静态 + API 反代）
e2e/               Playwright 前端 E2E
.github/workflows/ ci.yml / deploy.yml / deploy-baota.yml / e2e.yml / lighthouse.yml 等
profiles/debate-timer/  设计档案与知识库（ai-project-engine 工作区）
```

## 分支与提交

- `master` 是主开发分支；`deploy/production` 是发布分支，**推送到它即上线**（见 [RELEASING.md](RELEASING.md)），不要把未验证的提交推过去
- 功能在 `master` 上开发；合并用 squash / rebase 保持历史清晰；提交信息可用 Conventional Commits 前缀（`feat:` / `fix:` / `docs:`）
- 只提交自己的改动；不要卷入工作区里其他会话的未提交文件
- 用户可见变化同步更新 README（功能/用法/部署说明，引擎规则 DR-03）；领域视图 `profiles/debate-timer/doc-center.json` 为**手工维护**（无 `_generated` 标记；`engine-cli doccenter` 生成器只认 `domain-model.md` / `data-model*.md` 等固定文件名，读不到本仓现行的 `00-architecture/domain-arch/` 文档，跑它会 WARN 跳过），改了领域划分/领域模型后直接手工同步该文件，不要用 `--force` 覆盖（DR-04）

## 质量门禁

- `ci.yml`：lint + test + build（所有 PR / push 到 `master`）
- `lighthouse.yml`：性能预算——性能分 ≥ 0.8、关键路径脚本 ≤ 300 KiB、资源总量 ≤ 400 KiB（阈值见 `lighthouserc.json`；本地 `bunx --package @lhci/cli@0.15.1 lhci autorun --no-upload`）
- `e2e.yml`：Playwright 前端 E2E（`master` push 跑 Chromium；也可手动触发全矩阵）
- 后端测试在 `server/lib/*.test.js`；新增接口/规则改动要补对应测试

## 运行时约定

- 两步验证主密钥 `TOTP_SECRET_KEY` 只在服务器 `.env` 配置，不入库（未配置时两步验证不生效，见部署说明）
- 服务器 `server/.env` 与 `.env.example` 保持键同步；新增配置项必须同时写进部署文档
- 数据备份脚本 `server/scripts/backup.js` 不可被破坏性改动（保留 14 天轮换、支持 `--restore`）

## 报告问题

提 issue 时带上：复现步骤、浏览器与版本、是否有后端报错（`/www/wwwlogs/` 或宝塔日志）、截图或录屏；不要贴账号凭据或 token。
