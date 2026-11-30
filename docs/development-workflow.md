# PR 开发与在线验收

> 当前开发与合并规则以根目录 [AGENTS.md](../AGENTS.md) 与 [CI 测试策略](ci-testing.md) 为准。

## 日常功能任务

1. 本地统一在 `main` 分批开发（不创建本地功能分支或 worktree），开始前先检查分支、HEAD、远端引用与本地修改，保护已有成果。
2. 按本次改动影响范围运行验证（详见 [CI 测试策略](ci-testing.md)），普通改动不默认跑全量回归；schema 迁移或重大架构按 `ci:full` 门禁。
3. 一个批次完成并核对完整 Diff 与验证结果后，只暂存本批文件并提交到本地 `main`，再推送一次性远端 PR 分支（不直接推送远端 `main`），以 `main` 为目标创建 PR。
4. GitHub Actions 的 **PR validation / verify**（含适用 ART 门禁）通过后，按 `AGENTS.md` 中的持续授权规则合并并 `fetch` / `ff-only` 同步本地 `main`。

PR 验收页路径为 `/review/`，保留纯静态与相对路径/子路径兼容，供独立查看历史评审证据与当前构建元数据。浏览器证据由 Playwright 在隔离临时上下文中使用合成数据生成，不读取真实用户数据。

## Cloudflare Pages Preview 历史背景与边界

早期因 Vercel 手机验证不可用，PR 独立预览改用 Cloudflare Pages（见提交 `07aaa33`）。正式站继续由 GitHub Pages 发布，**Cloudflare `main` 自动生产部署须保持关闭**，仅用于非 `main` 分支的 Preview 预览。

## 验收证据与产物路径

- 静态验收页路径为 `/review/`（保留历史阶段截图、录屏与来源记录）。
- 每次 PR 检查的 Playwright 诊断制品可从对应 GitHub Actions Artifact 下载。
- GitHub Pages 正式路径为 `https://yez780055-cell.github.io/cozy-days-app/`；主站部署及随后的 shell3 签名网页自动发布由 `.github/workflows/deploy-pages.yml` 管理。
- 默认 Web 构建输出 `dist/`，GitHub Pages 构建使用 `/cozy-days-app/` base 与 `dist-pages/`，Android 专用构建使用 `--mode android` 输出 `dist-android/`（自动排除 `/review/`）。

## 合并规则

任何 PR 合并前都须确认目标为 `main`、最新 head、无冲突且最终 `verify`（及适用 ART 检查）通过；禁止直接推送远端 `main`、强推或自动合并历史 PR。具体授权边界见 [AGENTS.md](../AGENTS.md) 与 [ISSUE_LEDGER.md](architecture/ISSUE_LEDGER.md)。
