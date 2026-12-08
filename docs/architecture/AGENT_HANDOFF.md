# 当前开发检查点

## 2026-12-08 批次 1：移除字体选择功能，统一默认字体（本地 `main` 提交）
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
