# 发版规定 / Release Policy

> 适用范围：辩论赛计时器 Debate Match Timer（github.com/xyztony999/debateTimer）。
> 核心原则：**本项目是持续部署的 Web 应用，不发 GitHub Release、不打版本 tag；「发版」= 把提交推送到 `deploy/production` 分支触发自动部署。**

## 一、部署模型（什么算发版）

| 分支 | 角色 |
|------|------|
| `master` | 主开发分支：功能、修复、文档都在这里开发并通过 CI |
| `deploy/production` | 发布分支：推送即触发生产部署（前端 + API 按改动路径自动拆分） |

推送 `deploy/production` 时：

- **前端** → GitHub Pages（`.github/workflows/deploy.yml`）：`bun install` → `bun run build`（`VITE_BASE=/app/`，`VITE_API_BASE_URL=https://api.debatetimer.tonyxyz.com`）→ 合并 `site/` 官网与 `app/` 应用产物 → 发布 Pages
  - 触发条件：`deploy/production` push，且改动**不包含** `server/**`、`deploy/**`、`.github/workflows/deploy-baota.yml`
- **API** → 宝塔服务器（`.github/workflows/deploy-baota.yml`）：SSH 到 `/www/wwwroot/debatetimer-api` → `git pull --ff-only origin deploy/production` → `deploy/baota/deploy.sh --api-only`
  - 触发条件：`deploy/production` push，且改动包含 `server/**`、`deploy/baota/**` 或该 workflow 文件；且仓库变量 `BAOTA_DEPLOY=true`
- **前端 → 自托管服务器（可选通道）** → `.github/workflows/deploy-frontend-selfhost.yml`：CI 构建后 scp `build/` 到目标目录
  - 默认关闭，需仓库变量 `SELFHOST_FRONTEND_DEPLOY=true` 及 `SELFHOST_FRONTEND_DIR`、`SELFHOST_API_BASE_URL`
- 所有部署 workflow 都支持 Actions 页面手动 `Run workflow` 单发

### 分支保护（Settings → Rules → Rulesets）

`master` 与 `deploy/*` 由两条 rulesets 保护，内容一致：

- **改动必须走 PR**（0 个必需批准——合并人自己的确认即把关）；提交必须带签名（`commit.gpgsign=true`）；禁止删除分支与强推（non-fast-forward）。
- **必过检查**：合并进分支的 PR 必须等 `test`（CI）、`e2e`、`lighthouse` 三个检查全部通过。e2e.yml 已加 `pull_request: branches: [master]`，让进 master 的 PR 能等到 e2e；发版 PR（master → deploy/production）的头提交是 master 顶端，天然带这三个检查的记录。
- **管理员可旁路**：维护者直推 `master`、紧急回滚直推 `deploy/production` 仍然可用；但直推后同样要等三项检查绿了才能进行下一步发版动作（见 checklist 第 2 条）。

## 二、什么改动会触发哪种部署（按路径自动拆分）

| 改动路径 | 后果 |
|---------|------|
| `src/**`、`public/**`、`index.html`、`vite.config.js`、`package.json`、`bun.lock`、`site/**` | 前端重新构建并发布 Pages |
| `server/**`、`deploy/baota/**` | API 在宝塔服务器拉取并重启 |
| 纯文档（README、`deploy/*/README.md`、`profiles/` 等） | 只有前端那条会被触发（若同时命中路径）——文档改动不要跟着推 `deploy/production`，留在 `master` 即可 |

## 三、版本号方案

- 本项目不维护发布版本号，也没有 GitHub Release / tag；`package.json` 的 `version` 不参与部署
- 发布标识 = `deploy/production` 上的 commit；回滚/排查以该分支的提交记录与 Actions 运行记录为准

## 四、发版时机

- 默认由维护者把 `master` 上验证过的提交合入/推送到 `deploy/production`；不自动把 `master` 的每次 push 发到生产
- 前后端可以独立发版：只改 `server/**` 的提交推过去只发 API；只改前端的提交只发 Pages
- 线上阻塞问题可由维护者直接走 revert / 修复提交到 `deploy/production`

## 五、发版 checklist（推送 `deploy/production` 前）

1. **查并行 WIP**：`git status`，只把本次要发布的内容带到 `deploy/production`。
2. **确认主分支门禁全绿**（`master` 上）：
   - `ci.yml`：`bun install --frozen-lockfile`（根与 `server/`）→ `bun run lint` → `bun run test` → `bun run build`
   - `lighthouse.yml`：性能预算（性能分 ≥ 0.8、脚本 ≤ 300 KiB、总量 ≤ 400 KiB；改了前端时特别要看）
   - `e2e.yml`：Playwright 前端 E2E（push 到 `master` 时自动跑 Chromium；也可手动触发全矩阵）
   - 本地预演：`bun run lint && bun test && bun run build`
3. **确认后端配置未丢**：`server/.env` 只在服务器上，不入库；新增环境变量时同步更新 `server/.env.example` 与 `deploy/baota/README.md` / `deploy/selfhost/` 说明。
4. **确认触发路径符合预期**：只改前端 → `deploy.yml` 会跑；改后端 → `deploy-baota.yml` 会跑（前提 `BAOTA_DEPLOY=true`）。
5. **推送 `deploy/production`**：
   ```bash
   git fetch origin
   git checkout deploy/production
   git merge --ff-only origin/deploy/production   # 或按维护者习惯 rebase/合并 master
   git cherry-pick <本次要发的提交>               # 或 git merge master（保持 deploy/production 干净）
   git push origin deploy/production
   ```
   也可在 Actions 页面手动运行单条部署 workflow。
6. **观察 Actions**：`Deploy React App to GitHub Pages`、`Deploy API to Baota`（若启用）绿色。
7. **验证**：
   - 打开 https://debatetimer.tonyxyz.com （官网）与 https://debatetimer.tonyxyz.com/app/ （应用），确认新版本页面可用
   - API 健康检查：`curl -sf https://api.debatetimer.tonyxyz.com/health`（或服务器本机 `curl -sf http://127.0.0.1:3001/health`）
   - 后端改动可 `ssh` 到服务器看 `deploy/baota/status.sh` 输出与进程状态
8. **通知**：如有用户可见变化，更新 README/站内说明（DR-03）。

### 漏步恢复 / 回滚

- **前端回滚**：在 `deploy/production` 上 `git revert <提交>` 并推送，Pages 自动重建；或手动 `workflow_dispatch` 重发
- **API 回滚**：同上 revert 推送 `deploy/production` 触发 `deploy.sh --api-only`；或 SSH 到服务器在 `/www/wwwroot/debatetimer-api` 切到上一个提交后手动跑 `bash deploy/baota/deploy.sh --api-only`
- **误推**：立刻 revert 并推送；`deploy.sh` 只做 `git pull --ff-only` 与重启，不会改 `server/.env` 与数据库
- 数据库/备份见 README「数据备份（服务器 cron）」，回滚应用不涉及回滚数据
- 自部署用户（`deploy/selfhost/README.md`）不受本流程影响，按各自部署方式更新

## 六、安装与升级口径（自部署）

- 完整自部署（前端 + API + MongoDB）见 [`deploy/selfhost/README.md`](deploy/selfhost/README.md)
- 宝塔 API 部署见 [`deploy/baota/README.md`](deploy/baota/README.md)
- 自部署升级 = 拉取最新仓库/镜像并按原方式重建；生产托管站由本文件流程自动更新
