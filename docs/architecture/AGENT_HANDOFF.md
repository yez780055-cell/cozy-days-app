# 当前开发检查点

## 2026-12-06 当前：本地 3D 与全部未推送成果上云

- 用户明确要求全部未上云成果上云，包含当前 14 文件的 3D／首页修改及本地独有 4 个提交。接管 main=9cf0b88，origin/main=eddb802。
- 生产与隔离构建通过；浏览器 cozy-assets 360px 保存待办超时，未达到合并发布门禁。先保存到一次性远端 PR 分支，继续协调远端 6 个更新提交并检查。详情见 docs/cloud-upload-20261206.md。
- 不操作生产数据库、不重建 APK；源码上传、合并、Pages、shell3 和实机验收分别记录。

## 2026-12-02 当前：以领先本地副本为准，本地检查已收尾，门禁未全绿

- 唯一开发／运行目录为 `D:\F盘项目\cozy days`；迁移目录已新增过期归档标记，原文件保留。旧应用 `49e5922` 是当前源码基线 `482368c` 的祖先，相差 45 个提交。
- 已 fetch 核对 `origin/main=eddb802`；本地基线独有 3 个 2.0 提交，远端独有 6 个更新／APK 提交，未合并或推送。不要用旧目录或远端快照整体覆盖当前 2.0 工作。
- 本批修复 Windows 静态资源目录复制崩溃、SVG 换行符／清单哈希、弹窗层级拦截和对应测试适配；根工具链兼容补丁已消除 critical，仍保留根工具链 3 项和 Worker 工具链 3 项审计告警。
- 检查结果：脚本 50/50、Worker 64/64、Worker dry-run、首批 UI 15/15、Pages/PWA 5/5、Android 更新/交互 19/19、合成签名与资源字节检查通过。完整 Web 首轮 206 通过/12 失败，后续定向 8 通过/6 失败；CloudBase Web 8 通过/1 超时/3 平台跳过，Android 云 11 通过/1 超时。整体未全绿，不合并或发布。
- 遗留：移动计时/撤销 2 项、旧插画测试适配后的长交互 3 项、快速重叠手势 1 项；双设备同步长用例在 Web/Android 各超时一次，根因未全部收敛，不能全部归因 3D。证据分别见 `final-state.json`、`repaired-state.json`、`remaining-state.json`（均在本轮忽略证据目录）。后两轮源码指纹前后一致。
- 本地开发服务为 `http://127.0.0.1:5174/`（5173 绑定被拒绝）；未触及真实浏览器数据库、生产数据库、正式签名或发布。原生 ART／实机验收尚未执行。
- 本轮完整事实、证据身份与剩余项见 `docs/local-validation-20261202.md`。用户已明确 3D 完善交给反重力，当前模型不继续改美术、模型、构图或交互设计；设计依据仍见 `docs/cozy-days-2.0/DESIGN_AND_HANDOFF.md`。

## 2026-12-01 当前：轻量CloudBase对象池与手机GitHub兜底改造
- 基线1526546；旧自动镜像开关已按用户新要求临时关闭。web14/15完整包TUS上传失败现场保留，未通过镜像验收。
- 当前改造：共享objects/file-SHA256去重，版本独立manifest/签名/latest/provenance；完整.cozyupdate只留GitHub。首批优先服务端复制已校验旧对象，报告真实确认上传量。
- 手机原生已分离CloudBase增量与固定GitHub完整包地址，保留旧布局/旧GitHub路径、全部签名与激活回滚保护；未来需新APK才能设备生效，本批不构建APK。
- PR远端用例与ART待执行，不做本地验证；通过后按已授权流程补传web14，实际字节和CI结果再更新。


## 2026-12-01 CloudBase 更新镜像（凭证接线修复中）
- PR #43 已 merge commit 合并为 6cf6c0c；本地 main 已 ff-only 同步。无本地验证、APK 构建或活动入口切换。
- shell-3/web-13 的46项原始资产已全部匿名下载比对，原证书/COZ1/Manifest通过；CI 46552558389 全绿（含 ART 和最终 verify）。证据 artifacts/cloudbase-updates-mirror/verified-ci-a236bc1/objects.json；首轮网络中断记录保留。
- 用户批准180天环境级 Key，在内存中直接写入 GitHub cloudbase-updates Environment Secret CLOUDBASE_UPDATES_API_KEY；到期北京时间2027-05-30 09:37。未打印或本机持久化密钥值。
- 用户已批准启用 CLOUDBASE_UPDATE_MIRROR_ENABLED=true 并同步web-14。Pages及GitHub web-14已公开成功；镜像两次运行因嵌套调用未显式传递 Secret 而在非空检查处失败（46553708696 attempt2、46555826955），未开始云端上传。
- 当前修复每层具名传递，保留专用Environment与仅镜像作业使用凭证；同步扩展契约检查，待PR远端验证和合并后继续补传web-14。新APK及活动入口仍需单独审批。
- 详情 docs/cloudbase-updates.md 与 ISSUE_LEDGER.md。

## 2026-11-30 UX P2-4 Android 两阶段静默更新与版本发现修复批次（本地 `main` 已提交，未推送）
- **远端 `origin/main` 已合并基线**：`dc12699`（PR #40）；本地 `main` 含 P2-1a (`fe0bcd5`)、P2-1b (`9d1d5cc`)、P2-2 (`2269a0e`)、P2-3 (`3daa901`) 及本批 P2-4 提交（P2 全部 5 个子批次已在本地 `main` 独立提交闭环）。
- **本批实施范围（P2-4 · 有界分页版本发现 + 两阶段静默更新）**：
  - 有界分页与高壳版本识别（`android/app/src/main/java/com/littledays/app/GitHubWebReleases.java`、`OnlineWebUpdates.java`、`AndroidShellPlugin.java`）：
    - 修正单页 `?per_page=100` 截断导致误报「当前已是最新版本」的问题：支持最多 `MAX_PAGES = 5`（每页 100 条）有界分页，识别更高外壳发布（`higherShell`）与满页截断（`truncated`），即使找到 `web <= current` 或 `web == failed` 也保留 `truncated` 标志；保留原 `check()` 签名与全部 RSA 签名、SHA-256、体积/路径/URL 重定向校验。
  - 两阶段静默更新与能力协商（`AndroidShellPlugin.java`、`src/native/shell.ts`、`src/native/webUpdate.ts`、`src/native/AndroidWebUpdate.tsx`）：
    - 原生层新增 `stageOnlineUpdate`（阶段一：后台非阻塞下载与验签，复用 `DeltaWebUpdates.prepareOrFull` 增量+完整包兜底，成功后保留 `stagedReady` 不重载）与 `activateStagedUpdate`（阶段二：短暂激活切换，完整保留启动令牌与 15 秒启动失败自动回滚）；`updateInfo()` 返回 `supportsTwoStage: true` 与 `stagedWeb`；`ready()` 触发 `prune()` 时跳过有效的 `stagedReady` 目录防止普通重载误删；手动导包/恢复内置时同步清理 `stagedReady`；
    - 前端仅在 `version.supportsTwoStage` 为真时呈现「后台准备」（旧 APK 零破绽且遇 `UNIMPLEMENTED` 自动降级单步更新）；阶段一后台下载期间不设 `.app-shell` `inert`，用户可继续操作应用；阶段二切换前调用 `persistPageSession()` 落盘当前账号草稿；无 `release` 的激活失败态提供「重新检查」而非无操作按钮；高壳或截断态清晰提示升级新版 APK（保留本机记录）。
  - Codex（`gpt-6.1-sol` + `high`）独立只读审查加固：静态确认 Java 语法/类型/签名/回滚无漏洞，全部修复 4 项 P2 边界问题（满页截断保留 `truncated`、显式 `supportsTwoStage` 能力协商与 `UNIMPLEMENTED` 降级、`ready()` `prune()` 保护有效 `stagedReady` 目录、无 `release` 失败态改显「重新检查」）。
- **验证结果**：
  - `build`、`build:pages`、`build:android`（cloud/local）全部通过；`test:ci:policy` 21/21 全部通过。
  - `playwright.android.config.ts`：19/19 全部 `ok`（`interaction` 5/5 + `web-update` 14/14，含新增两阶段非阻塞后台准备/切换与高壳 APK 升级引导用例；Windows 沙箱 `webServer` teardown 仍需手动结束进程）。
  - 注：本机仅安装 JDK 17（`:capacitor-android` 需 JDK 21），完整 Android Gradle 编译与原生 ART 门禁须在推一次性 PR 分支后由 Linux CI `verify` / `native-delta` 门禁执行；未构建 APK，未推送远端。
- **下一步**：P2（P2-1a / P2-1b / P2-2 / P2-3 / P2-4）5 个提交已在本地 `main` 全部完成，可按既有流程推送一次性远端 PR 分支走 `verify` 与适用原生 ART 门禁验证。

---

## 2026-11-30 UX P2-3 备份恢复自动闭环与大容量解耦评估批次（本地 `main` 已提交 `3daa901`，未推送）
- **远端 `origin/main` 已合并基线**：`dc12699`（PR #40）；本地 `main` 含 P2-1a (`fe0bcd5`)、P2-1b (`9d1d5cc`)、P2-2 (`2269a0e`) 及本批 P2-3 提交。
- **本批实施范围（P2-3 · 备份恢复自动闭环 + 大容量解耦架构评估）**：
  - 备份恢复协调器与自动续接（`src/data/storageAccess.ts`、`src/data/backup.ts`、`src/app/todoUndo.ts`、`src/app/pageSession.ts`、`src/app/App.tsx`、`src/features/settings/BackupPage.tsx`）：
    - 恢复事务提交后在 Web Lock 内执行只读重校验（`verifyCommittedRestore()` 确认 `restoreJournal` 已清除且记录计数匹配），随即调用 `commitLoadedRevision(nextRevision)` 同步推进当前标签页版本，同时继续保持对其他旧标签页的并发拦截（`loadedRevision !== current` 仍触发 `dataChangedEvent` 告警防旧态覆写）；
    - 自动清理当前数据库作用域的 `todoUndo` 撤销栈与 `pageSession` 草稿/筛选态，并派发 `dataRestoredEvent` 触发 `App.tsx` 递增 `restoreEpoch` 重载业务页数据，消除恢复后的强制手动 `location.reload()`；
    - `BackupPage.tsx` 恢复完成后保持页面可用，立即刷新「下载最近一次替换前的备份」入口并提供「返回继续使用」直达续接。
  - 逻辑格式解耦与可校验分卷/附件评估（`docs/architecture/BACKUP_FORMAT_AND_CHUNKING.md`）：给出 `logicalSchema` 与物理 IndexedDB 版本解耦方案、v1/v2 → v3 无损只读兼容管线、ZIP Store 4 MiB 分卷 + 内容寻址去重图片附件（最高 200 MiB、逐卷 SHA-256 校验、保留两阶段导入与 `restoreJournal` 中断回滚）以及 Web / Android SAF 流式读写分阶段落地路线。
- **验证结果**：
  - `build`、`build:pages`、`build:android` 全部通过。
  - `tests/data-safety.spec.ts`：6/6 全部 `ok`（含无刷新自动闭环续接 `window.__p23Alive === true`、替换后立即下载替换前备份、`secondTab` 跨标签写入拦截告警与延迟失败双库回滚；Windows 沙箱 `webServer` teardown 仍需手动结束进程）。未构建 APK，未推送远端。
- **下一步**：继续推进 **P2-4（Android 两阶段静默更新与版本发现修复）**。

---

## 2026-11-30 UX P2-2 并发协调细化与冲突可恢复归档批次（本地 `main` 已提交 `2269a0e`，未推送）
- **远端 `origin/main` 已合并基线**：`dc12699`（PR #40）；本地 `main` 含 P2-1a (`fe0bcd5`)、P2-1b (`9d1d5cc`) 及本批 P2-2 提交。
- **本批实施范围（P2-2 · 共同基线三方合并 + 冲突可恢复归档）**：
  - 共同基线与字段级三方合并（`src/data/conflictMerge.ts`、`src/data/cloudStore.ts`）：在 `acceptPush()` 收到 `reason === 'version'` 冲突时，以 `row.value`（服务器最后确认版本）为共同基线对 `row.desired` 与 `latest.value` 做字段级三方合并；无交集修改与同值收敛自动合并并在同事务内更新 `syncRecords`（推进基线、清除旧 `attempt`、`dirty: 1` 触发幂等重推）与 `materialize()`，保留未知字段（含 `__proto__` 等特殊自有属性）、原始 ID、`updatedAt` 取最大值与分类引用协调；严守删除/创建、`periods` 区间数组、`anniversary` 历法强耦合字段组与 `category` `name/key` 强耦合边界，真实冲突继续保留双方副本与共同基线 `base` 交由用户确认。
  - 已解决冲突可恢复归档（`src/data/cloudTypes.ts`、`src/data/cloudStore.ts`、`src/data/recoveryArchive.ts`、`src/features/cloud/CloudAccount.tsx`）：`resolveSyncConflict()` 在同事务内将已解决冲突副本原子写入 `database.state`（`cloud:resolved-conflict:<operation>:<id>`）再移除活动冲突，不再直接硬删；支持在「账号与同步」页展开「已解决冲突归档」、查看差异、导出归档副本或「恢复到冲突列表」（若冲突表已存在同 `operation` 的不同记录则拒绝覆盖并保留源归档）；`recoveryArchive.ts` 向后兼容地支持可选 `resolvedConflicts` 字段并严格校验内外 ID 与结构，随版本 2 业务备份导出并在同账号同空间导入时补回。
  - Codex（`gpt-6.1-sol` + `high`）独立只读审查加固：无高风险，全部修复 2 中 1 低共 3 项边界问题（同 `operation` 碰撞保护源归档不静默删除、`Object.defineProperty` 保留 `__proto__` 等特殊未知自有属性、归档校验严格核对内外 ID 与冲突结构及界面按恢复结果准确提示）。
- **验证结果**：
  - `build`、`build:pages`、`build:android` 全部通过。
  - `playwright.cloudbase.config.ts`：9/9 Web 用例全绿（含新增 `mergeThreeWay` 单元矩阵 + `__proto__` 往返 + 畸形归档校验 + 双设备无交集自动合并/同字段真实冲突归档/恢复回冲突列表端到端用例，3 项 Android 专用预期跳过；Windows 沙箱 `webServer` teardown 仍需手动结束进程）。未构建 APK，未推送远端。
- **下一步**：继续推进 **P2-3（备份恢复自动闭环与大容量解耦）**，随后推进 **P2-4（Android 两阶段静默更新与版本发现修复）**。

---

## 2026-11-30 UX P2-1b 账号密码登录、设密契约与重装免登安全评估批次（本地 `main` 已提交 `9d1d5cc`，未推送）
- **远端 `origin/main` 已合并基线**：`dc12699`（PR #40）；本地 `main` 含 P2-1a 提交 `fe0bcd5` 及本批 P2-1b 提交。
- **本批实施范围（P2-1b · 密码登录与设密 + 代理契约 + 重装免登评估）**：
  - CloudBase 密码认证与二次验证设密（`src/data/cloudbase.ts`）：新增 `authenticateWithPassword()`（`POST /auth/v1/signin` `{ username, password }`）、`reauthenticateWithPassword()`（同代际锁校验 + 换号防护）、`sendPasswordVerifyCode()`（`POST /auth/v1/user/reauthenticate` `{ verify_opt: 'email_code' }`）与 `updatePassword()`（`PATCH /auth/v1/user/password` `{ new_password, confirm_password, verify_code, old_password? }`，严格禁止跨会话代际重试）；`authenticate()` 支持注册时可选附带 `password`；补齐密码错误/弱密码/未开启密码登录错误映射。
  - 前端密码交互与系统密码库自动填充（`src/features/cloud/CloudGate.tsx`、`src/features/cloud/CloudAccount.tsx`、`src/features/cloud/cloud.css`）：登录页与原位重新验证弹窗支持「邮箱验证码 / 密码登录」切换，使用标准 `autoComplete="username"` / `"current-password"` / `"new-password"` 适配系统密码管理器一键填充，忘记密码一键回退邮箱验证码（保留已填邮箱）；注册页提供可选设密字段；账号页提供「设置或修改登录密码」面板（先发邮箱安全验证码再保存，含同步防重入锁、30 秒冷却与暂停态保护）；所有模式切换、关闭弹窗及密码失败路径统一清理内存密码态与明文显隐状态，绝不写入 `localStorage`/`sessionStorage`。
  - Worker 代理按路径最小方法白名单（`workers/cloudbase-proxy/src/proxy.js`、`test/proxy.test.mjs`、`scripts/probe-live.mjs`、`docs/cloudbase-proxy.md`）：从 9 条扩展至 11 条精确路由（10 条 `POST` + 仅 `/auth/v1/user/password` 允许 `PATCH`），预检 CORS 与 405 `Allow` 头按路径精确匹配；**尚未重新部署线上 staging Worker**，也不改动 CloudBase 控制台配置。
  - 重装快速免登安全评估（`docs/architecture/REINSTALL_FAST_LOGIN.md`）：严守禁止裸设备码直签会话红线，确立「阶段一：邮箱+密码+系统密码库自动填充（已落地）」与「阶段二：Android Credential Manager + Passkey（含 `assetlinks.json`、`android:apk-key-hash` 原生 Origin 校验、受控云函数验签与 `POST /auth/v1/signin/custom`）」的分层路线。
  - Codex（`gpt-6.1-sol` + `high`）独立只读安全审查加固：无高风险，全部修复 3 中 2 低共 5 项问题（补齐官方 `reauthenticate` + `verify_code` 改密流、改密同代际防跨会话重试、验证码证明与规范化邮箱强绑定、统一清理密码敏感状态与显隐态、修正 Passkey 文档自定义登录端点为 `/auth/v1/signin/custom` 并补齐 Android 原生 Origin 校验）。
- **验证结果**：
  - `workers/cloudbase-proxy/test/proxy.test.mjs`：63/63 全部通过（含 11 条路由源码严格对齐与 `PATCH` 路径隔离）。
  - `npm run test:cloudbase:gateway`：5/5 全部通过。
  - `build`、`build:pages`、`build:android` 全部通过。
  - `playwright.cloudbase.config.ts`：7/7 Web 用例全部 `ok`（含新增 P2-1b 密码设密/错误校验/密码登录/忘记密码回退/密码原位续登端到端用例，3 项 Android 专用预期跳过；Windows 沙箱 `webServer` teardown 仍需手动结束进程）。未构建 APK，未部署 Worker，未推送远端。
- **待用户确认的外部步骤**：1）核实 CloudBase 控制台已开启“用户名密码登录”；2）如需同步更新 staging Worker，经确认后再执行 `wrangler deploy` 与 `probe:live`。
- **下一步**：继续推进 **P2-2（并发协调细化与冲突归档）**，或先将 P2-1（P2-1a + P2-1b）推一次性 PR 分支验证合并。

---

## 2026-11-30 UX P2-1a 认证暂停替代被动强退批次（本地 `main` 已提交 `fe0bcd5`，未推送）
- **远端 `origin/main` 已合并基线**：`dc12699`（PR #40 UX P0+P1 已以 merge commit 合并，且 `Deploy GitHub Pages` Run `46403202320` 已成功完成；本地 `main` 已 `ff-only` 同步至 `dc12699` 后开始本批提交）。
- **本批实施范围（P2-1a · 认证暂停与原位续接）**：
  - 会话代际与锁校验（`src/data/cloudbase.ts`）：为 `Session` 引入 `generation` 代际标识与 `withAuthLock` 跨标签互斥；新增 `reauthenticate()`（按 `expectedUserId` 与代际校验，同账号保留 `scope` 原位更新，不同账号暂存候选不覆写当前会话）与 `commitSession()`（锁内校验代际后再写入并仅对确认匹配的旧会话发 `signout`）；`CloudError` 携带失败请求所属 `authGeneration`。
  - 同步引擎暂停冻结与恢复（`src/data/cloudSync.ts`）：新增 `phase: 'paused'` 与 `resume()`；收到 `authRequired` 时若检测到另一标签页已更新同账号代际则直接重试不误入暂停，否则冻结网络同步并通知上层，保留 `liveQuery(syncCounts)` 实时反映本机离线/暂停期写入。
  - 按账号隔离的草稿落盘（`src/app/pageSession.ts`、`src/features/todo/TodoForm.tsx`、`src/features/anniversary/AnniversaryPage.tsx`）：以 `cozy-days:page-session:<spaceId>:<userId>` 持久化至 `localStorage`，覆盖首页快速待办、待办新建/编辑表单与纪念日新建/编辑表单；主动退出或换号前先落盘不删除原账号隔离副本，确保切回原账号可恢复且跨账号零泄露。
  - 温和重新验证与跨标签协同（`src/features/cloud/CloudGate.tsx`、`src/features/cloud/CloudAccount.tsx`、`src/features/settings/SettingsPage.tsx`、`src/app/App.tsx`、`src/features/cloud/cloud.css`）：Token 过期不再调用 `forgetSession()` 或后台 `location.reload()`；在页面展示非阻塞 `.auth-paused-banner` 提示条并在设置/账号页呈现「需重新验证 / 登录已过期，同步已暂停」；按需打开 `Modal` 原位验证，同账号续登自动恢复同步，不同账号弹「确认切换账号？」保护现场；多标签同账号续登自动解除暂停，主动退出/换号继续严格隔离并刷新；成员数更新不再重建同步引擎；首次发送与重发共用按规范化邮箱的 30 秒冷却。
  - Codex（`gpt-6.1-sol` + `high`）独立只读审查加固：全部修复 1 高 4 中 1 低共 6 项问题（换号保护原账号草稿、续登/换号代际锁校验、晚到 401 防永久卡死、晚到成员查询不重建同步引擎、待办/纪念日编辑器草稿落盘、更换邮箱不绕过 30 秒冷却）。
- **验证结果**：
  - `build`（cloud 与 `VITE_CLOUDBASE_ENABLED=false` local 双模式）、`build:pages`、`build:android` 全部通过。
  - Playwright 影响集：`playwright.cloudbase.config.ts` 6/6 Web 用例通过（含新增 P2-1a 认证暂停/草稿落盘/冻结同步/换号确认/冷却拦截/跨标签自动续登/跨标签换号切回恢复草稿用例，3 项 Android 专用预期跳过）；本地模式 `anniversary` (3) + `home-ux` (4) + `todo` (9) 共 16/16 全获 `ok`（注：Windows 沙箱 `webServer` teardown 仍需手动结束进程）。未构建 APK，未推送远端。
- **下一步**：继续推进 **P2-1b（账号密码登录 + CloudBase 能力与 Worker 白名单核实 + 重装免登安全评估）**，随后按序推进 P2-2、P2-3、P2-4。

---

## 2026-11-30 UX P1 公共基础设施与高频体验升级批次（已于 PR #40 `dc12699` 合并）
- **远端 `origin/main` 已合并基线**：`61bcf62`（PR #39 已合并）；本地 `main` 含 P0 提交 `b1ffd4d` 及本批 P1 提交。
- **本批实施范围（P1 · 保留全部数据/并发/账号隔离边界）**：
  - 统一文件导出适配（`src/data/fileExport.ts`）：抽离 Android `BackupFile` 插件与 Web Blob 下载及统一保存状态反馈，接入 `BackupPage.tsx`、`CloudAccount.tsx`（冲突副本导出）与 `PeriodRecovery.tsx`（生理期恢复备份导出）。
  - 应用级按账号隔离的跨页 Undo（`src/app/todoUndo.ts`、`App.tsx`、`TodoPage.tsx`、`HomePage.tsx`、`useTodos.ts`、`swipe.css`）：以 `database` 实例做 `WeakMap` 隔离，保留原有快照/期望值/分类迁移重放与并发冲突校验；在待办页删除/完成切到首页后 10 秒撤销仍可用，在首页勾选待办同样获得跨页撤销能力。
  - 切 Tab 页面会话上下文恢复（`src/app/pageSession.ts`）：按 `database` 作用域隔离，保留待办日期/视图/分类/已完成展开态、纪念日筛选/搜索/网格态、生理期所选日期/月份，以及首页快速添加未提交草稿。
  - 高频交互直达优化：生理期锁定日期旁直达「修改这次经期」（`DailyPeriodRecord.tsx`、`PeriodPage.tsx`）；纪念日 `PhotoEditor.tsx` 质量压缩到下限后自动逐级缩放长边（1200 → 960 → 720 → 540）适配体积限制；`CloudGate.tsx` 将「更换邮箱或重新发送」拆为带 30 秒冷却的「重新发送验证码」与「更换邮箱」，并自动聚焦 6 位验证码框。
  - 冲突与备份只读业务差异预览（`src/data/businessDiff.ts`、`CloudAccount.tsx`、`BackupPage.tsx`）：冲突对比首屏展示字段级中文差异与双人共享影响，原始 JSON 改为按需点击懒展开；备份导入确认前只读预估合并新增条数或替换影响的本机现有条数。
  - Codex（`gpt-6.1-sol` / `medium`）独立抽查加固：`businessDiff.ts` 改为严格只读 `'r'` 事务（遇 `restore-journal` 放弃预览不触发隐式回滚）并复用 `mergeBackup()` 精确计算新增与冲突，补齐 `periods` 区间、待办分类、纪念日历法/计时与未知字段差异提示；`todoUndo.ts` 补齐 `try/finally`、锁释放后彻底清理 `history/expected` 与无条件跨页广播；`HomePage.tsx` 写入成功同步清理匹配的会话草稿；`TodoPage.tsx` 区分 `followsToday` 避免隔天停在昨天；`CloudGate.tsx` 按规范化邮箱保留 30 秒重发冷却。
- **验证结果**：
  - `tsc -b` + `build`、`build:pages`、`build:android`（含云端与本地双模式）全部通过。
  - Playwright 影响集：`playwright.cloudbase.config.ts` 5/5 Web 用例通过（3 项 Android 专用预期跳过）；核心 Web 影响集 `anniversary-photo-backup`、`categories-time`、`data-safety`、`home-ux`、`period-recovery`、`swipe`、`todo-concurrency`、`todo` 75/75 全获 `ok`，加固后复测 `data-safety` + `home-ux` + `todo-concurrency` 20/20 与 `cloudbase` 5/5 全部通过（注：Windows 沙箱 `webServer` teardown 仍需手动结束进程）。未构建 APK。
- **下一步**：将本地 `main` 上的 P0 + P1（2 个提交）推送一次性 PR 分支走 `verify` 门禁合并发布；后续 P2（认证暂停续登、账号密码登录/Passkey、字段级并发合并、备份分卷与 Android 两阶段更新）按专项分批推进。

---

## 2026-11-30 UX P0 体验收口批次（本地 `main` 已提交，待推 PR）
- **远端 `origin/main` 已合并基线**：`61bcf62`（PR #39 已合并）。
- **本批实施范围（P0 · 不动数据/同步协议）**：
  - 首页提交语义与原位重试（`HomePage.tsx`、`home.css`）：快速添加补齐同步防重入锁与提交态，拆离 `todoRepository.add()` 写入与 `all()` 刷新失败避免诱导重复添加；首页勾选待办补齐 `catch` 失败提示与 `aria-busy`/禁用态；首屏读取失败提供原位「重新读取」按钮。
  - 关闭与危险操作防护（`CategoryManager.tsx`、`PeriodForms.tsx`、`CycleInfoPage.tsx`、`CloudAccount.tsx`）：分类管理、生理期历史编辑与周期设置接入 `Modal` `dirty` 未保存关闭确认（`PeriodEditor` 统一走 `closeEditor` 返回历史列表）；云端冲突页移除原生 `window.confirm`，为「保留云端版本（放弃本机修改）」与「重新应用我的修改」统一补齐 `Modal` 二次确认。
  - 空态、文案与无障碍收口（`AnniversaryPage.tsx`、`TodoPage.tsx`、`SettingsPage.tsx`、`PeriodForms.tsx`、`AndroidWebUpdate.tsx`、`BackupPage.tsx`、`PwaUpdate.tsx`）：纪念日空库收起无用搜索/筛选栏、筛选为空提供一键清除、日期滚轮展开时明确提示不再静默禁用保存、非输入类报错不误导修改输入；待办分类筛选为空说明原因并给「查看全部分类」；设置页 `cloudStatus` 优先透出 `error` 同步失败态；周期设置将预测公式折叠进 `<details>`；Android 更新主文案去除 `SHA256withRSA` / 启动握手等术语并收紧回滚承诺；备份页统一页内返回与 Android 返回键并通俗化环境提示；`PwaUpdate` 补齐焦点进入、Tab 陷阱、Escape 关闭、`.app-shell` `inert` 与关闭后焦点恢复。
  - 测试适配（`tests/categories-time.spec.ts`、`tests/cloudbase.spec.ts`、`tests-android/interaction.spec.ts`、`tests-android/web-update.spec.ts`）：同步覆盖新增的分类未保存确认、冲突放弃二次确认、空库搜索入口前置数据与更新帮助文案。
- **验证结果**：
  - `tsc -b` + `build`（cloud/local）、`build:pages`（cloud/local）、`build:android`（cloud/local）全部通过。
  - Playwright 影响集：`playwright.pwa-update.config.ts` 3/3 通过并正常退出；`playwright.cloudbase.config.ts` 5/5 通过（3 项 Android 专用预期跳过）；`playwright.android.config.ts` 17/17 通过（`interaction` 5/5 + `web-update` 12/12）；Web 核心影响集 `anniversary-list` (4)、`anniversary-timing-list` (3)、`anniversary-visual` (3)、`categories-time` (7)、`data-safety` (6)、`home-ux` (4)、`period-ux` (6)、`period` (4)、`todo` (9) 共 46/46 项均获 `ok`（注：Windows 沙箱 `webServer` teardown 仍需手动终止）。未构建 APK，未推送远端或创建 PR。
- **下一步**：可将本批 P0 提交推一次性 PR 分支走 `verify` 门禁合并，或继续推进 UX P1（应用级跨页 Undo、页面上下文恢复、统一 `saveJsonFile`、只读冲突/备份业务差异预览等）。

---

## 2026-11-30 专项推进（P2-06 归档瘦身 + 历史工作流退役 + 专项 3 前置核查）
- **远端 `origin/main` 已合并基线**：`fbf9be4`（PR #38 已合并并发布 `android-web-shell-3-web-9`）。注：生产 SQL 迁移、CloudBase 代理接入客户端与真实账号验收、实机验收仍待完成。
- **Batch 1（P2-06，本地 `main` 提交 `0d46195`，未推送）**：
  - 将 `public/review/` 全部 187 文件（50,757,733 字节 / 48.41 MB，来源 `fbf9be4`）打包生成 `cozy-days-review-evidence-fbf9be4.tar.gz`（SHA-256 `dc8342d6358407570d990964daae9434c31bc283440d23c6af76257a2d5ffc96`）、`SHA256SUMS.txt` 与 `manifest.json`，上传至独立非 Latest GitHub Release `review-evidence-archive-20261130`（确认 `Latest` 仍为 `android-web-shell-3-web-9`），并完成**匿名 HTTPS 下载与 187/187 逐文件 SHA-256 校验**。
  - 修改 `vite.config.ts`（`command === 'build'` 时使用 `webPublicAssets()`，默认仅复制轻量 `/review/` 静态壳，保留 `COZY_INCLUDE_REVIEW_MEDIA=true` 完整开关；`vite dev` 保持完整 `public/` 静态服务），新增 `public/review/archive-manifest.json`，更新 `public/review/index.html`、`public/review/review.js`（保留纯静态及相对路径/子路径兼容）及 `tests/pages.spec.ts`（含瘦身防回归断言）。
  - 实测 `dist/review/` 与 `dist-pages/review/` 由 **187 文件（48.41 MB）瘦身至 5 文件（23.21 KB）**，`sw.js` 正常收录 `assets/` 与 `icons/`。
  - 验证：`npm run build`、`build:pages`（cloud/local）、`build:android` 全通过；`test:ci:policy` 21/21 通过；`playwright.pages.config.ts` 5/5 通过；dev 模式 `anniversary-assets` + `period-assets` 9/9 通过（Windows 沙箱 `webServer` teardown 仍需手动终止）。
- **Batch 2（历史工作流退役与 shell2 冻结盘点，本地 `main` 提交待推送）**：
  - 安全退役两个一次性历史工作流：`.github/workflows/android-draft-archive.yml`（Run `40104811391`，制品已留存 Draft Release `v0.2.1-android.1`）与 `.github/workflows/android-device-test.yml`（Run `44932335116`，硬编码旧基线）。保留全部 8 个现役工作流。
  - 按 2026-11-22 授权条款 6 保持 `shell2` 冻结态（不删除紧急维护支持与公开历史资产），在 `.github/workflows/android-web-release.yml` 明确标注 `shell_code: 2` 为冻结态紧急维护专用，并新增 `docs/archive/WORKFLOW_AND_SHELL2_RETIREMENT.md` 记录退役依据、恢复办法与 `shell2` 退役前设备盘点清单。
  - 验证：`test:ci:policy` 21/21 通过；`lunar-validation.test.mjs` 1/1 通过（`test:android:auto` 11/13 通过，其余 2 项为 Windows 沙箱 CRLF / Git Bash 环境限制，Linux CI 正常）。
- **Batch 3（专项 3 · CloudBase staging 代理真实验收记录，本地 `main` 提交待推送）**：
  - 使用独立测试小号经 `https://cozy-days-cloudbase-proxy-staging.yez780055.workers.dev`（`Origin: https://yez780055-cell.github.io`）完成真实公网 **6/6 认证与只读 RPC 全链路验收**（零库改动、不碰正式空间）：`POST /auth/v1/verification`、`POST /auth/v1/verification/verify`、`POST /auth/v1/signin`、`POST /auth/v1/token`（验证 `sameSub` 与 `rotatedAccessToken`）、`POST /v1/rdb/rest/rpc/cozy_days_space`（`{ p_invite: null }` 返回 `null` 未绑定）、`POST /auth/v1/user/signout` 均返回 HTTP 200 且 CORS / `Cache-Control: no-store` 严格符合契约；无写入负向探针 15/15 同日复测通过。临时会话已销毁，脱敏证据留存本机 `artifacts/cloudbase-proxy/live-auth-evidence.json`。
  - 仍未验证项（如实保留）：新账号 `/auth/v1/signup`、绑定空间后的 `pull`/`push` 双人同步、前端 `VITE_CLOUDBASE_API_BASE` 最小接入与实机回归，以及 `003_lunar_validation.sql` 生产迁移（生产 DB 操作须先盘点备份并另行授权）。
- **Batch 4（`shell2` 正式退役，本地 `main` 提交 `ac87daa`，未推送）**：
  - 用户于 2026-11-30 确认两位成员所有已知 Android 设备均已升级至 `v0.2.3-android.3`（Shell 3，`versionCode = 3`）且完成备份；将 `.github/workflows/android-web-release.yml` 收敛为仅 `shell_code: ['3']`，保留全部公开历史资产（`android-web-shell-2-web-8`/`9` 等）与历史兼容测试，更新 `docs/archive/WORKFLOW_AND_SHELL2_RETIREMENT.md`。`test:ci:policy` 21/21 通过。
- **Batch 5（前端 `VITE_CLOUDBASE_API_BASE` 最小接入，本地 `main` 提交待推送）**：
  - 新增 `scripts/cloudbase-gateway.mjs`、`src/data/cloudbaseGateway.ts` 与 `scripts/cloudbase-gateway.test.mjs`，最小接入 `src/data/cloudbase.ts`、`vite.config.ts`、`package.json`（`build:pages` 显式 `--mode pages`）与 `.github/workflows/deploy-pages.yml`（仅 Pages build 单步注入 `vars.VITE_CLOUDBASE_API_BASE`）。未配置该变量时正式 Pages 保持原直连网关不变；默认 Web/dev/Android 强制忽略误注入；非法 URL 在 Pages 构建期 fail closed。
  - 验证：`test:cloudbase:gateway` 5/5（含 5 组真实构建产物字节扫描与 `tsc -b`）、`build`、`build:pages`、`build:android`、Worker 路径契约单测全通过。
- **下一步**：将本地 `main` 上的 Batch 1–5（5 个提交）推送至一次性远端 PR 分支走 `verify` 门禁并按持续授权合并发布；等待用户用只读 SQL 完成生产库盘点与备份后再定 `003_lunar_validation.sql` 迁移。

---

以下保留此前批次的历史检查点供追溯；当前状态以上方 2026-11-30 记录及 Git 为准。

## 2026-11-30 历史包袱清理（Batch A + Batch B，已于 PR #38 `fbf9be4` 合并）
- **远端 `origin/main` 已合并基线**：`1d81f55`（已含 PR #35 `e69c779`、PR #36 `87b3d2c`、PR #37 `1d81f55`）。注：代码已合并进 `main`，**不代表**生产 SQL 迁移已执行、CloudBase 代理已接入客户端或完成真实账号验收，也不代表实机验收已完成（当前 `src/data/cloudbase.ts` 仍直连 CloudBase 网关）。
- **Batch A（本地 `main` 提交 `a6b0aed`，未推送）**：
  - 删除 `src/features/anniversary/AnniversaryDoodle.tsx`、`artwork.ts`、`src/assets/placeholders/*`、`ExampleUnitTest.java`、`ExampleInstrumentedTest.java`；移除 `cloudbase.ts` 未使用导出 `cloudEnabled`、`anniversary/model.ts` 未使用常量 `icons`（保留 `Anniversary.icon` 字段）及 `App.tsx` 不可达的 `@capacitor/keyboard` 分支；卸载 `@capacitor/keyboard` 并执行 `cap sync android`；同步更新 `docs/anniversary.md`。
  - 修复 `src/native/keyboard.ts` 弹窗高度收缩晚一帧落位时 `revealFocusedField()` 不再触发的时序竞态（增加 `ResizeObserver`，键盘收起时解绑），并修复 `tests-android/interaction.spec.ts` 两处仍点击已移除首页快捷按钮的旧入口。
  - 验证：`npm run build`、`build:pages`、`build:android`、`android:sync` 全通过；`test:ci:policy` 21/21 通过；`smoke` 2/2、`anniversary` + `anniversary-assets` 7/7、`tests-android/web-update.spec.ts` 12/12、`tests-android/interaction.spec.ts --repeat-each=3` 连续 3 轮均 `ok`（Windows 沙箱 `webServer` teardown 仍需手动结束）。未构建 APK，未推送远端或创建 PR。
- **Batch B（本批文档与根目录归档，本地 `main` 提交待推送）**：
  - 将根目录 `AGENT_ROUTING.md`、`GOAL.md`、`GOAL-V021.md` 归档至 `docs/archive/` 并加历史标注；为 `docs/android-capacitor-experiment.md` 补齐历史实验提示；统一 `README.md`、`src/features/period/README.md`、`docs/development-workflow.md`、`public/review/index.html`、本交接及 `ISSUE_LEDGER.md` 中的状态漂移。
- **下一步**：按需将本地 `main` 上的 Batch A + Batch B 推送一次性 PR 分支走 `verify` 门禁；后续专项（P2-06 `public/review/` 归档瘦身、shell2/历史工作流退役、生产 SQL 与代理真实验收）另批推进。

---

以下保留此前批次的历史检查点供追溯；当前状态以上方 2026-11-30 记录及 Git 为准。

## 2026-11-30 Cozy Days 2.0 UI 重构第 3 批（生理期与纪念日页重构，已于 PR #37 `1d81f55` 合并）
- **实施范围**：
  - 生理期页重构（`CycleSummary.tsx`、`PeriodCalendar.tsx`、`PeriodArt.tsx`、`period.css`）：`CycleOverview` 补齐下次预测倒计时、周期进度条与开始/预计日期；`PeriodCalendar` 收进纸面卡片，实现连续经期/易孕期胶囊区间与 `data-diary` 伪元素日记圆点（保持格内仅 `<span>` 与 `32px` 触控标注）；`PeriodArt` 将 9 种心情统一为柔和线条 SVG 图标；`period.css` 为经期开关加入 `translateX` 丝滑过渡动画，保持选择按钮 `44px` 最小触控高度。
  - 纪念日页重构（`AnniversaryPage.tsx`、`anniversary.css`）：移除三道杠折叠菜单，将「全部 / 即将到来 / 累计中 / 已过去」筛选胶囊直接外露至搜索栏下方；新建/编辑表单补齐「主题票根色」（恋爱/生日/生活/成长）选择，列表与票根同步呈现主题色标；精选卡升级为暖桃藕粉渐变双线边框票券风格。
  - 测试适配（`tests/anniversary-list.spec.ts`、`tests/anniversary-timing-list.spec.ts`）：更新为直接点击外露的「纪念日筛选」胶囊。
- **验证结果**：
  - `npm run build`、`npm run build:pages`、`npm run build:android`（`tsc -b && vite build`）全部通过。
  - Playwright 影响集：`anniversary-list` (4)、`anniversary-timing-list` (3)、`anniversary-visual` (3)、`anniversary` (3)、`period-ux` (6)、`period` (4) 共 23 项在 `COZY_E2E_PORT=5182` 全部 `ok`；调整 `.period-choices .button` 最小高度回 `44px` 后，`period-assets` (5) 在 `COZY_E2E_PORT=5183` 全部 `ok`（注：Windows 沙箱中 `webServer` teardown 仍需手动结束任务）。未构建 APK，未推送远端或创建 PR。
- **下一步**：Cozy Days 2.0 UI 重构 3 个批次均已完成，可按需运行本地预览验收或进入 PR 交付流程。

## 2026-11-30 Cozy Days 2.0 UI 重构第 2 批（首页与待办页重构）
- **实施范围**：
  - 首页重构（`HomePage.tsx`、`home.css`）：顶部增加快速记一条待办 `+` 按钮与内联输入条；Hero 场景改为局部径向柔光遮罩以露出星星灯串与台灯，支持点击切换早/午/晚问候语；今日待办卡支持直接勾选完成/取消、展示进度胶囊与进度条；移除与底部 Tab 重复的 3 颗快捷按钮，补齐「生理期轻摘要卡」（周期天数、状态、预测倒计时与细进度条），并将纪念日卡升级为日历票根样式。
  - 待办页重构（`TodoPage.tsx`、`TodoWeek.tsx`、`TodoCard.tsx`、`todo.css`）：顶部精简并在非今日时条件显示「回今天」（保留 `aria-label="今天"`）；周历收进纸面卡片并在每日数字下方增加未完成/全完成圆点指示，保证 360px 屏下 44px 触控宽度；分段控件统一视图切换、分类胶囊化；进度胶囊上移至列表标题旁；待办列表采用纸面卡片容器、收藏任务左侧暖金细边与双猫空状态插画。
  - 测试适配（`tests/home-ux.spec.ts`、`tests/cloudbase.spec.ts`、`tests/original-illustrations.spec.ts`）：同步移除首页重复快捷按钮后的入口路径，并补充首页快速添加/直接勾选、生理期摘要卡、待办周历圆点与空状态断言。
- **验证结果**：
  - `npm run build`、`npm run build:pages`、`npm run build:android`（`tsc -b && vite build`）全部通过。
  - Playwright 影响集 `home-ux` (4)、`apricot-foundation` (5)、`todo` (11)、`swipe` (7)、`categories-time` (10)、`startup-readiness` (13) 经 `COZY_E2E_PORT=5180` 运行共 50/50 项 `ok`（注：Windows 沙箱中 `webServer` teardown 阶段仍需手动结束任务；`original-illustrations.spec.ts` 未包含在该 50 项内，另行保持仅入口适配）。未构建 APK，未推送远端或创建 PR。
- **下一步**：第 3 批（生理期与纪念日页重构）。

## 2026-11-30 Cozy Days 2.0 UI 重构第 1 批（视觉基座 + 更新 UI + 设置页）
- **实施范围**：
  - 暖纸轻手账视觉基座（`tokens.css`、`global.css`）：收敛暖纸底色 `#faf4e8`、细点阵纹理、杏棕主色 `#7d4b2d`、鼠尾草绿成功态与语义色板；`fontRegistry.ts` 修复系统默认字体保留宋体大标题（`DEFAULT_HEADING_FONT_STACK`）。
  - 壳层与首页（`App.tsx`、`HomePage.tsx`、`home.css`）：进入设置页时隐藏底部 `.bottom-nav` 并调整 `.restore-reload` 位置；首页右上角设置按钮增加待更新提示小红点。
  - 更新 UI（`AndroidWebUpdate.tsx`、`webUpdate.css`、`PwaUpdate.tsx`、`pwa-update.css`）：升级 Android 外壳 3 非阻塞顶部轻卡（增量徽标、版本与体积信息、更新成功与 15 秒启动失败自动回滚安心提示）、紧凑居中毛玻璃进度弹窗，以及 PWA 网页版新版提示弹窗；保留既有 `inert`、返回键拦截、无障碍属性及原文案契约。
  - 设置页与邀请码（`SettingsHeader.tsx`、`SettingsPage.tsx`、`settings.css`、`CloudGate.tsx`、`cloud.css`）：返回按钮统一左置；合并为「偏好与记录」「双人空间与数据 / 数据」「应用与更新」分组，收折「高级维护（本地导包 / 重置内置）」；字体页增加大标题与正文双行预览；邀请码支持等宽明文核对与显隐切换。
- **验证结果**：
  - `VITE_CLOUDBASE_ENABLED=false` 下 `build`、`build:pages`、`build:android` 通过；`VITE_CLOUDBASE_ENABLED=true` 下 `build`、`build:android` 通过。
  - `playwright.pwa-update.config.ts`：3/3 通过并正常退出。
  - 以下使用 Playwright `webServer` 的套件在当前 Windows 沙箱中全部输出 `ok`/`skipped`（无失败结果），但测试结束后的 `webServer` teardown 阶段挂起未自动退出：`apricot-foundation` 5、`categories-time` 7、`font-switcher` 4、`home-ux` 4、`startup-readiness` 13（共 33 项 `ok`）；`playwright.android.config.ts` 17 项 `ok`；`playwright.smoke.config.ts` 2 项 `ok`；`playwright.cloudbase.config.ts` 5 项 `ok`、3 项 Android 跳过；`playwright.cloudbase.android.config.ts --grep "unified Android"` 3 项 `ok`；`period` / `period-ux` / `period-recovery` 共 38 项 `ok`。未构建 APK，未推送远端或创建 PR。
- **下一步**：第 2 批（首页与待办页重构）。

## 2026-11-26 CloudBase 代理 staging（待真实账号验收）
- 接管本地 main、缓存 origin/main 及真实远端均为 Web 6 `e69c7797779f8dc615ff8477014fe37e0feaae84`，工作区干净。单模型实施，无子代理/新本地分支/worktree；没有 reset、clean、stash。
- 新增 `workers/cloudbase-proxy/`，固定 CloudBase 上游、6 个认证端点及 3 个具名 RPC，单一 Pages Origin、严格头部白名单、1 MiB 入站、12 秒全程超时、无日志/Secret。仅部署 staging：`https://cozy-days-cloudbase-proxy-staging.yez780055.workers.dev`，最终 Worker version `e62a6d7d-e24a-4cb1-a47d-501d6da27e5e`；Secret 列表为空，无绑定，未配置 Git 自动部署。原 Cloudflare Pages 项目未修改。
- 独立测试 63 项（含真实 workerd/合成上游）与 Wrangler dry-run 通过；真实 HTTPS 9 条预检 204、非授权/无 Origin 拒绝通过；无效登录 400、匿名空间 RPC 401 业务码与真实 CloudBase 直连一致。**这些拒绝探针不等于真实账号认证成功**。本地生产构建、2 项手机/桌面 smoke、CI 策略21、发布器13、匿名HTTP6通过。
- Pages 公网 HTML/入口及懒加载脚本 200，build-info 仍为 e69c779；部署 `8076735885`、公开 `android-web-shell-3-web-6` 资产存在。`src/`、Android、根 package/锁、Vite、数据库/备份/离线/更新逻辑均未修改；未构建 APK，未发邮件或写生产数据库，手机登录未重测。
- 用户明确测试邮箱和隔离空间“暂未准备”，故尚未做真实发送/校验/注册/登录/刷新/登出/已认证 RPC/双人同步/真机回归，前端环境变量选择与构建目标测试也按先后门禁尚未实施。**保持草稿 PR，不合并，不改 Pages 生产配置**；既有 Pages main 部署会自动发布 Shell 3 网页，不可误触发。
- 详细契约、操作、缺口及 Web 6 回退边界见 [代理文档](../cloudbase-proxy.md)。本批提交/PR/适用 CI 以 Git 和本批后续交付证据为准；待测试资源就绪后继续真实验收，再最小接入 Pages，生产启用仍须具体授权。

## 2026-11-26 第三批恢复保护补充
- 在 `dfe24d2` 上补充版本 2 业务备份：保留版本 1 读取，导出账号数据库的同步记录、冲突、cursor 和分类协调快照，以及已保存的恢复归档；无损 JSON 校验失败时拒绝导出。旧客户端会明确拒绝版本 2，不能假定它能读取新备份。
- 导入保留不可自动重放的恢复材料；同账号同空间只在目标不存在时补回隔离/冲突和分类快照，不覆盖目标内容，不导入活动 cursor 或重放旧 outbox。旧版单条隔离导出没有账号来源，可单独导入为无来源归档并再次导出。导入若会更改尚未同步的目标记录则事务拒绝；云数据库原子提交，本地双库沿用恢复日志。跨账号/本地数据库仅保留来源材料，不能自动将其变为活动队列。
- 合成隔离测试覆盖版本 1、单条隔离导入、版本 2 跨设备/数据库和 52 位 ID、原始字段、目标待发操作、重复导入及两种数据库中断回滚。ART 在专用模拟器 39 断言及 HTTPS 故障测试通过；未构建 APK。完整 PR 门禁、PR/发布及生产迁移状态以 Git 和后续实际验证为准。
- 普通备份仍有 20 MB 上限；恢复材料会增加大小，超限时导出失败而非静默截断。旧端整机恢复、自动重放归档队列、无墓碑分类的自动推断及生产数据/SQL 仍未验证或未执行。

## 2026-11-26 第三批本地实现
- P1-01/P1-03 已作本地实现与影响集验证，尚未通过 SQL 迁移要求的完整 PR 门禁，也未部署迁移、合并或发布。最终提交及远端状态以 Git 为准。
- `003_lunar_validation.sql` 是基于锁定日期库生成的兼容迁移，旧字段缺省可用，不一致农历写入返回冲突。异常入站原文与诊断保存在冲突表并可导出，cursor 与隔离同事务；暂时阻塞的 outbox 等待有效后继版本，不清空。隔离记录不包含在普通业务备份中。
- 已知墓碑触发分类引用协调，保留待办原快照、ID、in-flight 和冲突副本；分页完成后才按需建立兜底。仅缺失、无墓碑的引用保留不改写，避免误判乱序。冲突重新应用也执行协调。
- PGlite 农历测试、同步专项 8 项、原影响集 33 项、CloudBase Web 4 项（3 项平台 skip）、统一 Android 7 项、真实分页测试双平台各 1 项、策略 19 项与 TypeScript 通过。仅为本地合成/隔离验证；旧 shell2 同步代码保留拒绝副本，但完整 UI 取回与整机联网回退未证明。生产数据库操作仍须对具体迁移另行授权，未构建 APK。

## 2026-11-26 第三批接管记录（当时未完成）
- 接管时本地 main、origin/main 均为 `49697961d03da42e20d870078377cce3a6a9e27b`（PR #34 合并提交），工作区干净；实时 GitHub 命令行核对因代理连接失败。未提交业务改动，未创建 PR、合并或发布。
- P1-01/P1-03 仍待实施。隔离 PGlite 合成探针确认当前 SQL 接受有效闰月、不一致及非法农历，亦接受缺省旧字段；shell2-web9 编辑日期保留未知农历字段，故不能假设旧端联网回退安全。旧端 `invalid` 冲突可展示本机副本，但不提供直接重新应用；完整取回和恢复仍需实测。
- 分类云视图 fallback 不改变存储引用；删除仅迁移本机已有待办。后续须覆盖跨设备、待发队列、重建、分页和乱序，并完成异常隔离、cursor、服务端兼容迁移及相应测试。无生产数据库操作；用户要求生产迁移单独暂停并说明。

以下保留 2026-11-25 历史检查点；当前状态以上方 2026-11-26 记录及 Git 为准。开发规则见 [AGENTS.md](../../AGENTS.md)，完整台账和授权见 [ISSUE_LEDGER.md](ISSUE_LEDGER.md)。

## 当前 Git 与本批范围
- 唯一目录 cozy-days-app，本地 main。接管 HEAD f042e839422be3c6945ff2f942c2ec8b3c6c4bd6，origin/main a4a008a（PR #33）；已正常 fetch 核实。
- 接管时的 15 个修改文件和 2 个未跟踪文件均属 P1-04/P1-08/P2-05，保留已有实现。本轮另修 tests/home-ux.spec.ts 的旧日期操作并更新台账/交接；提交仅包含这些相关文件，不创建本地功能分支或 worktree。
- 本批提交 SHA、树、PR 与后续交付状态见 Git 和 artifacts/p1-batch-20261125/。历史 PR #17 不操作；不直接推送 main。

## 本批实现与验证
- P1-04：显式已提交 surface 和本地启动首读成功才发送 ready；欢迎/登录不等网络成功，坏缓存/ACK 失败不提前确认。保留 token、超时、原生试运行与回滚。启动13、首页4、待办9、Android交互/更新17、统一Android云7、Web云4通过（3个Android专用预期skip）。
- P1-08：计划、Draft写入前、公开前重新核对当前成功 Pages 和公开内容 ancestry；旧SHA、并发高修订、排队Draft重试受保护；公开原字节复核独立。真实只读API验证 a4a008a 当前部署/公开基线 identical，远端旧来源被拒绝。
- P2-05：按目标公开稳定 Release 选基线，Draft/预发布排除；无基线/API失败停止。formal/full 不缩小，dry run 核实完整执行范围。策略/发布保护32通过。
- local/unified Web/Android与TypeScript构建通过；隔离模拟器生产Java ART 39断言、HTTPS及整包故障兜底通过。完整实机 MainActivity 超时/升级验收仍待完成；本轮未构建正式APK。
- 普通失败已修复并重测，详细失败与证据见台账本批验证。验证均为合成/隔离数据；没有生产数据库操作，没有实施P1-01/03。

## 交付与后续
- 本地实现及影响集已验证；本批PR、最终verify、合并、Pages、签名内容公开、匿名复核分别跟踪，不混称完成。
- 既有已发布基准：PR #33 a4a008a，发布45003040535，shell3-web4共46资产；真实设备验收未做。
- 后续P1-01/03需单独开批，本轮不实施；生产SQL、异常数据、备份恢复能力未知，不假定旧端可安全联网回滚。
- 风险与恢复边界继续按AGENTS/台账：普通失败自行修；生产DB、数据丢失、签名/协议异常、不可恢复或越权须暂停相关操作并保留现场。
