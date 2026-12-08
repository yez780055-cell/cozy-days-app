# 当前开发检查点

## 2026-12-08 批次 2：按需生成农历 SQL + 移除归档媒体与未用旧 2D 素材（本地 `main` 提交）
- 农历查表迁移（`scripts/generate-lunar-sql.mjs`）：导出 `buildLunarValidationSql()` 供 `scripts/lunar-validation.test.mjs` 与 `tests/cloudbase.spec.ts` 直接调用，仅 CLI 直接运行时生成 `cloudbase/003_lunar_validation.sql`；删除仓库追踪的 9,073 行（2.53 MB）生成 SQL 并加入 `.gitignore`，同步在 `scripts/ci-plan.mjs` 与 `ci-plan.test.mjs` 保留对 `scripts/generate-lunar-sql.mjs` 的 `schema/full` 门禁触发。
- `/review/` 静态壳瘦身：保留 `public/review/` 的 4 个轻量纯静态文件（`index.html`、`review.css`、`review.js`、`archive-manifest.json`，保持相对路径与子路径兼容），移除仓库中已归档至 Release `review-evidence-archive-20261130` 的 8 个历史媒体子目录（-48.41 MB）。
- 未用旧 2D 素材与一次性脚本清理：清理 `src/` 零引用的 10 张旧图（`bedroom_header`、`paper_texture`、`washi_pink`、`sparkle_gold`、`star_cream`、`original/{plant,cheer,books-bubble}`、`cats_empty_state`、`book_open_decor`，-5.4 MB）与 `period`/`anniversary` manifest，同步精简 `src/assets/manifest.ts` 与 `src/assets/ready-catalog.json`（20 → 10 项），移除 `tests/anniversary-m5-metadata.spec.ts`、`tests/apricot-capture.mjs`、`docs/v021/`、`docs/integration/m5-visual.mjs` 与历史 `*-results.json`。
- 顺手适配/精简关联测试：`pages.spec.ts` 与 `pwa.spec.ts` 适配到 2.5D v9 导航，精简 `pages.spec.ts` 与 `decorations.spec.ts` 为单典型视口校验；将在全部 4 批改造完后复审并全量运行 E2E。

## 2026-12-08 批次 1：移除字体选择功能，统一默认字体（本地 `main` `2fe9a7e`）
- 基于 `origin/main` (`01a73fe`) 对齐本地 `main`，已提交 `GEMINI.md` (`ecc7291`)。
- 删除 `src/assets/fonts/`（32.48 MB `.woff2` 与许可）、`src/styles/fontRegistry.ts`、`tests/font-switcher.spec.ts`；移除 `App.tsx` 与 `SettingsPage.tsx` 的字体状态/加载/切换与 `.font-preview-*` 样式，设置项收敛为「外观与光影」；移除 `ci-plan.mjs` 的 `font-switcher` 映射，更新 `home-ux.spec.ts`、`audit-regressions.spec.ts`、`motion-polish.spec.ts`、`pwa-update.spec.ts`。
- 保留 `tokens.css` 默认系统无衬线字体与宋体大标题栈，静默忽略旧端 `localStorage` 中可能残留的 `cozy-days.font-family`。
- 验证：`build`（cloud/local）、`build:pages`、`build:android`、`test:ci:policy` (24/24)、`smoke` (2/2)、`data-safety` (6/6)、`home-ux` (4/4) 全部通过；未适配 2.5D v9 的历史遗留测试待批次 4 统一整合重测。

---

## 2026-12-01 CloudBase 正式迁移
- 用户授权整批迁移/远端CI/APK；仅远端正式 main 629a477 为来源，排除本机 bcc61ed/025559a 3D，保留本机 main 不动，不在本地验证。
- APK安装版本4、兼容网页协议3；原证书、com.littledays.app、https://localhost、COZ1、签名、增量及回滚保留。
- CloudBase版本发现失败回GitHub发现；增量失败回同shell/web GitHub完整包；全失败保留稳定版。
- 资源预检及硬上限、不可变对象验收后显式单调推进活动入口已准备，待远端CI、云端及APK实际结果；未可称设备已完成迁移。
- PR45已合并629a477；web14共享池验收：新增对象上传0字节，4元数据6654字节，37对象服务端复制44016404字节，完整包0字节；此前CI/ART/verify通过。
- 凭证仅GitHub Environment cloudbase-updates，180天有效至2027-05-30 09:37（北京时间）；不得输出。自动镜像/活动入口开关在执行前仍关闭，后续状态以远端和证据为准。
