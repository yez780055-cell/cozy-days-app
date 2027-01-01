# 当前开发检查点

## 2.5D 清理与发布复核

首页摘要由 HomePage 维护。检查发布失败时，手动提供失败的 Pages 运行编号，复核仅接受同次成功签名的未过期产物，发布跳过不适用。保留内部验证兼容入口，尚未确认仓库外调用方。

## 仓库体积精简

8 张插画沿用同一素材 ID、尺寸和透明度，静态路径改为 WebP。经期症状与心情由 DailyPeriodRecord 直接列出，保留原顺序与取值。

## Android 发布耗时与更新发现

发布排查先看 deploy 和 android-web-verify，再看 sign、publish 和镜像各自的结果。新网页在恢复联网或回到前台可静默复查，仍须用户选择下载。

## Android 更新说明（核对基线 `bb9375c`）

发布与排查见 [Android 网页更新](../android-web-update-release.md)。APK 版本号和网页兼容编号独立。GitHub 提供完整包，CloudBase 镜像与活动清单分别受开关控制。本次只更新文档，未调整线上配置。

## 云岛建模样稿
- 开发环境 `/?island=1` 已实现**生理期 3D 池塘日期卵石界面**（`island/pond-calendar.js` + `src/dev/PeriodPondOverlay.tsx`）：点击「生理期」镜头聚焦小池塘，当月 28–31 颗鹅卵石沿真实水岸线带阻尼弹簧 `duang duang` 弹出并激起水纹；支持直接点选石头、点击「经期来了/结束」实时变色与弹跳、记症状亮起露珠、切月沉浮及复用原历史/周期设置与冲突恢复逻辑；生产构建零侵入。
- 开发环境 `/?island=1` 可进三个原功能页，编辑会真实保存。已联调待办花径、纪念花和默认关闭的周期水色。仅看效果用 `node island/build.mjs --demo`。E16 待办手账已接入，单文件演示用 `node island/build.mjs --journal`。下一步先按[全局界面规划](../../island/UI-PLAN.md)做 U1 待办阅读态，水岸木牌顺延。多年生长与真机验收待办。
- 独立入口 `/island/` 已完成 [W1 至 P1 及 E1–E12 共二十四项](../../island/ROADMAP.md) 的本地样稿。默认均衡，可切精细、节能并打开性能数据。正式首页未变。
- P1 软件渲染对照见手册，手机帧时间、发热与耗电待真机复核。主岛已支持点选定轴、指向缩放至 12 倍和双指平移。新增可选环境音、树后花园、岩洞、蛛网近景与月相。E12 月面已改为球体受光，支持八种月相和联动水中月影。另待真机复核点选、声场和功耗。见[复测步骤](../../island/README.md)。

## 2026-12-08 批次 4：测试集整合瘦身 + 2.5D UI 适配 + 全套验证（本地 `main` 提交）
- **合并并清理冗余测试**：删除 2 份未使用的 Playwright 配置（`playwright.anniversary.config.ts`、`playwright.period.config.ts`）与 22 份冗余/重复的旧 E2E 文件，保留 19 份核心 Web `.spec.ts` + 4 份 helper + 2 份 `tests-android/*.spec.ts`，在全量保留业务/并发/恢复/归档/离线/安全/原生壳覆盖的同时压缩测试体量。
- **适配 2.5D v9 UI 与同步 CI 规划**：将 `period.spec.ts`、`period-recovery.spec.ts`、`todo.spec.ts`、`home-ux.spec.ts`、`anniversary.spec.ts`、`anniversary-storage.spec.ts`、`pwa-update.spec.ts`、`review-evidence.spec.ts`、`cloudbase.spec.ts` 及 `tests-android/interaction.spec.ts` 全部适配至 2.5D v9 交互；同步更新 `scripts/ci-plan.mjs` 与 `scripts/ci-plan.test.mjs`，确保所有 `add(...)` 映射的 spec 文件真实存在且补齐 `cloud-reconcile`、`recovery-archive`、`review-evidence` 触发规则。
- **验证结果（本地 `main` 实测，无真机/模拟器）**：`tsc -b` 通过；`test:ci:policy` 24/24 通过；`lunar-validation` + `cloudbase-gateway` 6/6 通过；`test:android:auto` 13/13 通过；`test:android:pack` 通过（`test:android:delta` 完成 Java 打包/签名/增量对象校验后因无模拟器 `ANDROID_SERIAL` 终止，未跑实机/模拟器安装回滚）；`test:smoke` 2/2 通过；`test:e2e` 125/125 通过；`test:pages` 3/3 通过；`playwright.pwa-update.config.ts` 3/3 通过；`test:cloudbase` 6/6 + 9 通过（3 项 Android 专属跳过）；`playwright.android.config.ts` 19/19 通过；`playwright.cloudbase.android.config.ts` 12/12 通过。

## 2026-12-08 批次 3：世界舞台统一 + 移除校准器 + 清理冗余 CSS + `CloudGate` 去重（本地 `main` 提交）
- **统一子页舞台与工作区样式**：将 `TodoBookStage.tsx`、`AnniversaryArchStage.tsx`、`PeriodPlantStage.tsx` 合并进 `src/world/WorldFocusShell.tsx` 统一配置化 `WorldObjectStage` 并删除三份重复组件；同步去重 `src/world/world-workspaces.css` 重复过渡动画规则，保留原有专属安全区与 `9:16` 背景锁定。
- **移除 `World25dCalibrator` 与废除 3D/renderMode 类型**：删除 `src/world/World25dCalibrator.tsx`，清理 `World25dStage.tsx`、`world25dConfig.ts`、`world.css` 中的 `?calibrate=1` / `.is-calibrating` / `.world25d-cal-*`；移除 `world/types.ts` 与 `worldPreferences.ts` 中不再使用的 `WorldFocus`、`WorldRenderMode`、`ProjectedAnchor(s)` 与 `renderMode`（读取 `cozy-days:world-prefs:v1` 时保持兼容）。
- **清理旧 2.0 死 CSS 与重复滚动条规则**：精简 `home.css` 移除旧 2.0 首页场景与卡片样式（-331 行），清理 `global.css` 与 `window.css` 的 `.bottom-nav*`、`tokens.css` 的 `.home-empty`、`period.css` 的 `.period-today-panel`、`anniversary.css` 的 `.ann-destructive-link`、`todo.css` 的 `.todo-option` 及已被 `global.css` `*` 全局覆盖的重复滚动条规则（主样式产物 `index.css` 104.58 kB → 88.61 kB）。
- **去重 `CloudGate.tsx`**：抽离局部辅助 hook/组件（`normalizeEmail`、`resolveVerifiedProof`、`useEmailCooldown`、`AuthModeToggle`、`SecretField`、`VerificationActions`），主登录流与重新验证弹窗复用同一套密码显示切换、倒计时与验证码校验缓存逻辑，完整保留 `proof`/`reauthProof` 隔离、按小写邮箱冷却与切换/失败清空密码等安全边界（`CloudGate.js` 20.49 kB → 19.40 kB；批次净减 1,181 行源码）。
- **验证**：`build`（cloud 与 local）、`build:pages`、`build:android`、`test:ci:policy` (24/24) 全部通过。

## 2026-12-08 批次 2：按需生成农历 SQL + 移除归档媒体与未用旧 2D 素材（本地 `main` `bb3c5a0`）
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
