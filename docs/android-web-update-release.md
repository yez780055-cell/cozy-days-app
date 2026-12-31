# 小饱日常 Android 网页更新发布流程

## main 部署后的自动发布（当前默认，仅外壳 3）

[Deploy GitHub Pages](../.github/workflows/deploy-pages.yml) 并行执行 Pages 构建部署和 Android 网页验证。只有 `deploy` 与 `android-web-verify` 都成功、且未判定资源相同时，才调用 [Android 自动发布工作流](../.github/workflows/android-web-auto.yml)。自动发布只覆盖 shell 3，shell 2 保留既有版本。普通网页改动无需重建 APK。

### 为什么 Pages 已更新，手机没有新修订？

1. 先看 `android-web-verify` 的 `check-noop`。对尚未发布且有基线的提交，[发布脚本](../scripts/android-web-auto.mjs) 将 `dist-android/cozy-files.json` 与基线 Release 的 `web-manifest.json` 按路径、字节数和 SHA-256 比较。两份非空清单完全相同就跳过签发。读取基线失败时继续正常发布检查。
2. 再看 GitHub Release 是否已经公开。调用方已验证资源时，内部 `verify` 会跳过。`publish` 仅在没有取消且 `sign` 成功后执行，镜像同样要求 `publish` 成功。部署成功、验证通过、Draft 上传和公开是不同步骤。已公开的同一提交只复核原制品。
3. 使用 CloudBase 的设备还需检查镜像任务和活动清单。手机启动只检查，用户选择「立即更新」或「后台准备」后才下载。

### GitHub 发布与 CloudBase 镜像

GitHub 发布任务成功后，`CLOUDBASE_UPDATE_MIRROR_ENABLED=true` 才会自动调用[镜像工作流](../.github/workflows/cloudbase-update-mirror.yml)。另有 `CLOUDBASE_UPDATE_FEED_ENABLED=true` 时，镜像核验通过后才会尝试推进活动清单 `shell-3/latest.json`。上传文件和启用新修订是两个步骤。开关实际值以仓库配置为准。

- **检查版本**：[原生检查逻辑](../android/app/src/main/java/com/littledays/app/OnlineWebUpdates.java) 在未配置更新根地址时直接查询 GitHub。使用正式 CloudBase 地址时先读活动清单，有可安装修订就直接返回。清单缺失、读取或解析失败、修订不高于本机版本或命中自动跳过的失败修订时，再查 GitHub。因此两端有不同的可用版本时，客户端可能先收到镜像版本。
- **下载文件**：从 CloudBase 发现的修订使用镜像中的签名清单和增量文件。增量准备失败时清理暂存，按同一 shell 和修订号从 GitHub 下载完整包。完整包地址由客户端固定构造。

- 验证：以最近公开的外壳 3 网页标签为 diff 基线，运行构建、smoke、相关模块、Android 更新界面和实际统一 Android 资源的更新/离线 smoke。签名打包与发布策略另有小型测试。默认不跑完整回归；数据库迁移和既有关键改动规则仍升级检查。
- 版本：在 `android-web-release` 并发组中串行执行，与手动签发互斥。扫描全部 Release（含 Draft）及标签后自动分配更高网页修订，标签固定为 `android-web-shell-3-web-N`，指向成功部署的同一提交。
- 源码门禁：新发布及 Draft 恢复在规划、Draft 写入前、公开前重新读取当前成功的 `github-pages` 部署；来源必须匹配正式 Pages 的部署 SHA，同时不可变公开网页 tag 必须匹配其记录的来源 SHA，源码相对该公开基线只能 identical/ahead。更高修订号本身不能使旧源码合法。最新部署的最新状态为 pending/failure 不替换仍成功的站点；已 inactive 的历史成功不能充当当前部署。API、来源或 ancestry 不明时停止新发布，不触及已公开资产。main 可以因发布器或治理文档更新而领先部署，不要求部署 SHA 等于 main。计划/provenance 保留部署 ID 与来源证据；公开前重新取证，不能仅信规划时快照。普通入口不负责将旧内容发布为更高修订的显式回退。
- 密钥：复用 `android-release` 环境已有的四项 `ANDROID_*` Secrets 和原 APK 证书；不新增个人 Token，不将私钥写入代码、日志或制品。只有隔离的签名 job 可访问密钥，临时 keystore 使用 `umask 077` 和退出清理；签名前打包器核对固定正式证书，签名后再次独立验证 COZ1 和 Manifest RSA 签名。
- Secrets 传递：调用处逐项显式传递四项签名 Secrets，`workflow_call.secrets` 对四项均声明 `required: true`，不使用 `secrets: inherit`。签名 job 继续绑定 `android-release`，第一步在检出代码、下载制品和解码 keystore 前检查实际值非空；失败只报告缺失项名称并终止。PR 的 `verify` 检查覆盖映射、声明及空值拦截，测试仅使用合成值。
- 制品：同一份已验证 `dist-android` 生成整包、`latest.json`、`web-manifest.json`、`web-manifest.sig`、全部 `file-<sha256>`，附公开证书、SHA256SUMS、测试计划及来源记录。Manifest 和文件来自整包内的相同字节。
- 发布：仅发布 job 获得 `contents: write`，通过本次运行的 `GITHUB_TOKEN` 创建 Draft，上传全部资产并每批最多并发下载 4 个，逐项核对 SHA-256 后公开为普通 Release / Latest，再匿名核验公开 API 和全部固定下载地址。镜像任务在发布任务成功后独立执行。
- 部署读取：调用方、验证及发布 job 仅增加 `deployments: read` 用于上述源码核验；签名 job 不读取部署、仍只接触已验证制品。已公开原字节的 `verify-published` 恢复入口不执行新发布源码门禁，继续独立只读复核。
- 重试：验证/签名失败不发布；上传中断保留不可见 Draft，重跑同一提交可恢复该 Draft。已经公开的同一提交只下载和复核原制品，不重新签发、不覆盖公开资产，也不会将 Latest 移回较旧版本。公开后网络复核失败会将 Actions 标红，重跑恢复复核。

客户端代码、原签名信任、文件级与整包回退、15 秒启动确认、失败回滚、离线完整目录及 IndexedDB 数据兼容机制保持现有实现。客户端交互见下文。

原 `Android web package` 手动工作流继续用于独立候选制品和显式完整验收；下文其人工发布步骤属于历史/维护流程，不再是 main 网页更新的必要步骤。

### 仅恢复失败的 publish 复核（不重新签名）

已公开版本的匿名复核失败时，运行 `Retry Android web publish verification`，输入原失败运行 ID（修订 3 为 `44990551368`）。此流程只有只读的 `publish` 任务：核对原运行属于本仓库的 main 部署，且网页验证/签名成功、publish 失败；下载原 `deployed-signed-android-web` 制品，使用原提交 SHA 校验来源，再匿名查询 Release 并下载全部资产。固定证书、Manifest/COZ1 签名、版本、资产集合、大小和 SHA-256 校验全部保留，不重新构建、签名、上传或修改公开 Release。旧运行绑定旧工作流版本，恢复入口从 main 使用修复后的复核代码。

API 查询与资产下载分开记录；诊断制品保存每次完整响应头和完整 API/错误正文。明确的主限流按 `X-RateLimit-Reset`，次限流按 `Retry-After` 或至少一分钟的递增等待处理，每个请求最多 5 次、总等待预算 10 分钟。超过预算报告最早重试时间，不提前请求；非限流 403 立即终止。始终匿名，不用认证请求替代。PR 中的独立探针只收集 runner 的 API 和 `latest.json` 诊断，不把限流视为完整发布复核通过。

仅修改部署/发布工作流、测试目录（`tests/**`、`tests-android/**`）、CI 规划脚本、`workers/**`、`docs/**`、`GEMINI.md` 等非产品交付路径（见 `deploy-pages.yml` `paths-ignore`）时，不触发新的网页签名版本；混有任何其他改动仍按正常 main 自动部署流程执行。

## 外壳 3：文件级更新（0.2.3）

外壳 3 保留完整内置网页、原证书、`https://localhost` 源站、IndexedDB、手动导入和恢复内置网页。新能力需要同签名 APK 覆盖安装。[Gradle 配置](../android/app/build.gradle) 用 `WEB_UPDATE_SHELL=3` 匹配网页和本地版本目录。[签名工作流](../.github/workflows/android-apk.yml) 默认 `versionCode=4`，可沿用原有 shell 3 网页和回滚目录。正式 CloudBase 更新源要求 `versionCode` 至少为 4。外壳 2 的已安装网页不会直接作为外壳 3 的激活版本，外壳 3 首次启动使用 APK 内置网页。

发布端使用同一次已验证构建生成两条安装通道：原 COZ1 `.cozyupdate` 和文件级制品。`latest.json` 继续为原有 `schema=1`，字段和整包命名保持兼容。独立文件协议同样从自己的 `schema=1` 开始，不替换旧目录协议。

同一不可变 Release 必须上传以下资产：

- 原 `latest.json`、`Cozy-Days-Web-<shell>-<web>.cozyupdate`。
- `web-manifest.json`，含 `schema`、`shell`、`web`、`packageBytes`、`packageSha256` 和 `files[{path,bytes,sha256}]`。
- `web-manifest.sig`，使用原正式 APK 证书对应私钥对 manifest 原始 UTF-8 字节执行 `SHA256withRSA`，客户端不重新序列化 JSON。
- manifest 中每个唯一 SHA-256 对应的 `file-<sha256>` 原始文件资产。文件 URL 由原生层固定拼接，不接受 manifest 内任意远程 URL。

打包器从已签名 ZIP 的同一份内容生成 manifest 和文件资产。必须完整上传到 Draft 并核验后再公开；不要覆盖已发布版本的资产。缺失或不匹配的增量制品会自动退回整包。

客户端开始增量准备时先验证 manifest 签名、外壳/网页版本及整包身份，再比较当前本地文件清单。未变化文件复制到新暂存目录，新增或 hash 改变的文件才下载，删除文件不进入目标目录。旧版本无本地清单时可扫描其本地完整目录；无法可靠读取时直接回退整包。APK 内置清单由 `build:android` 生成并受 APK 签名保护。

组装后重新校验全部目标文件，包括复制的文件。验证完成后可保留在暂存目录。激活时才重命名为完整版本目录并提交待确认状态，继续原有 15 秒启动握手和启动中断回滚。增量准备任一步失败都先清理暂存，再对同一修订尝试一次原整包流程；整包仍保留长度、SHA-256、RSA、外壳/网页版本及解包校验。两者均失败不更改当前稳定版本。激活后的启动失败使用原回滚，避免重复安装同一问题版本。

启动仍只静默检查，不自动下载；文件下载进度使用原生实际字节总量，回退整包时重置下载任务进度。所有激活目录均拥有完整文件，不依赖网络、不依赖其他版本目录。元数据上限 512 KiB、最多 1,999 个运行文件（兼容整包 2,000 条 ZIP 记录限制）、总运行文件上限 96 MiB；目录与文件名沿用 `index.html`、`assets/**`、`icons/**` 白名单。

开发验证：`npm run test:android:delta`（设置 `ANDROID_HOME`、`JAVA_HOME`、隔离模拟器 `ANDROID_SERIAL`）、Android 网页更新 Playwright、Android 构建和必要 smoke。原生测试在 Android ART 上运行实际 Java，包含本机 HTTPS 故障源并核对请求日志，确认未变化字体/HTML 不发生下载。开发和本次正式候选均按用户指定的必要验证范围执行：构建、更新相关用例、smoke、签名及实际 APK 覆盖安装、回滚、离线验收。完整回归仅在显式选择 full_regression=true 时运行。

网页发布工作流新增 `shell_code`（2 或 3）。外壳 3 正常发布 `android-web-shell-3-web-<递增修订>`；外壳 2 如需继续接收网页更新，继续签发独立匹配 shell=2 的原完整包。两者共享正式通道，不引入用户通道开关。下文「外壳 2」流程保留为历史及旧客户端维护依据。

## 外壳 2 正式发布线（网页修订 9 起，保留兼容）

- 使用现有正式 APK `com.littledays.app`、外壳 2 和原证书；不增加 APK 或原生更新协议。主线默认包含邮箱注册/登录、双人共享空间、CloudBase 同步和账号范围的 IndexedDB 离线缓存。
- 只发布一个正式网页包，标签 `android-web-shell-2-web-<递增修订>`，设为普通 Release 和 Latest。设置不再提供预发布开关，网页始终以 `prerelease:false` 调用现有原生检查接口，忽略遗留偏好。
- 新的统一首版为修订 9，高于历史修订 6、7、8。旧网页曾开启预发布的设备须在旧设置关闭该开关一次后检查正式更新，或导入同一份签名包；更新后不再区分通道。不要发布第二份包作为迁移渠道。
- 工作流 `.github/workflows/android-web-release.yml` 只在 main 上手动运行，输入修订号和验证等级。候选制品默认按改动范围加 Web/Android 更新链路检查，不公开 Pre-release；正式发布必须选 `validation=formal`，完整数据/交互、Pages/PWA、CloudBase 及实际 Android 集成门禁通过后才签名。仅正式门禁制品可公开为正式 Release，测试隔离资源不进入签名制品。详见 [CI 测试策略](ci-testing.md)。
- 下载签名制品并用 `VerifyAndroidWeb.java` 与归档 APK 独立验签；核对清单、长度、SHA-256、源提交后上传 Draft，完整核验后公开为正式 Latest。发布后匿名下载并复核哈希与签名。
- 旧单机 IndexedDB 保留，账号缓存独立。历史记录不会自动成为双人空间的共享记录；不删除数据、不重置数据库、不轮换成员或邀请码。
- 已有预发布记录仅作历史归档，不再维护或签发双人预发布包。旧的暂存签名工作流移除，不再运行旧 release 分支的签名任务。

## Android 客户端更新交互

- 启动时静默检查一次，不显示检查动画、遮罩、检查结果或网络错误，也不锁定正常使用。仅发现兼容、可安装的新网页版本时展示现有样式的更新提示。
- 上次检查为已是最新、离线或检查失败时，回到前台或恢复网络会再检查。两次在线自动检查至少间隔 5 分钟，离线启动后首次联网可以立即检查。没有定时轮询或自动下载。用户点过「稍后更新」后，本次页面运行不再自动复查。
- 点击「立即更新」开始下载并直接进入安装流程，显示原生回传的字节进度、现有动画、校验及安装状态。安装后的完成或自动回滚结果继续沿用现有反馈。
- 点击「稍后更新」后，本次页面运行不再自动检查或重复提示。用户仍可主动在设置点击「检查更新」，查看检查状态、无更新、离线或失败结果，并再次选择更新。
- 自动检查失败时保留当前网页正常运行；不自动下载或安装。签名校验、自动安装、试运行失败回滚、离线启动、手动导入和恢复内置网页继续使用现有原生实现。
- 原生桥报告 `supportsTwoStage` 时可选「后台准备」。下载期间可点「后台继续」。校验完成后选「现在切换」，或点「稍后切换」并从设置进入「切换至已准备的网页版本」。[网页层](../src/native/webUpdate.ts) 在切换前保存当前会话草稿。就绪信息保存在原生插件内存中，进程重启后可能需要重新准备。
- 自动检查跳过已记录的启动失败修订。设置中的手动检查允许重试。切换后的 15 秒启动确认及回滚适用于两种安装方式。

## 正式外壳 2 验收

正式候选包为 `com.littledays.app`，`versionName=0.2.2`，`versionCode=2`。正式签名沿用外壳 1 的证书 `c85fe70fff2425ad2b95d3dfa8f28ef7173027e744b03f57b721896fca40d3d8`。正式构建在现有 GitHub `android-release` 环境进行，沿用 `ANDROID_KEYSTORE_PATH`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS` 和 `ANDROID_KEY_PASSWORD`。构建前会签名随机数据并用固定证书验证。Gradle 同时核对待用密钥库的证书，正式构建使用默认 GitHub 更新源。

覆盖验收使用归档的同签名外壳 1。先在旧包的界面录入合成待办、纪念日、经期和流量日记，再用 `adb install -r` 安装正式候选包。更新后的应用导出记录供后续网页安装、失败回滚和离线启动逐项对比。

本轮正式候选包和正式签名测试网页包通过 Actions 制品交付。验证使用全新隔离模拟器。模拟器的本地代理模拟 GitHub Release API、资产地址和 CDN HTTPS 重定向，验收同一正式 APK 的默认网络路径。临时 TLS 信任仅存在于隔离模拟器。测试网页包的签名匹配正式 APK 证书，验收结束前没有新增 GitHub Release。

正式外壳的第一个网页包使用 `shell=2`，修订号从 2 开始。将来得到发布许可后，正式版清单和包应同属 `android-web-shell-2-web-<修订号>`。制品生成命令由 `.github/workflows/android-apk.yml` 保存。

正式签名使用 `release/android-*` 分支，在 Actions 手动运行 **Signed Android APK** 并传入目标 `version_code`。完整网页回归和正式签名挑战均通过后才组装 APK。工作流生成 `formal-apk` 制品；开启 `sign_qa_fixtures` 才额外生成隔离验收用网页包。

已验收制品 `Cozy-Days-Android-0.2.2-2.apk` 的 SHA-256 为 `ed013395ce76df4c16f2aa93cd8b0bf28a970ea408423d97b0f91e030036d7a9`，构建源码为 `9b787f83092bbff0686a9d33287f2332adc4a81c`。CI 通过 Web E2E 168 项、Android 网页回归 13 项、Pages 与 PWA 5 项。 [签名构建及回归记录](https://github.com/yez780055-cell/cozy-days-app/actions/runs/44666634717)

API 37 模拟器使用同一 APK 验证正式外壳 `1 → 2` 直接覆盖安装、网页 `1 → 2 → 3` 连续更新、断网后恢复、校验和签名失败拦截、启动失败自动回滚、离线冷启动和手动导入。旧版合成待办、纪念日、经期和日记均保留，各阶段的完整导出记录一致。在线故障用例使用隔离的 HTTPS 更新源。

## 实验外壳 5 历史流程

外壳 `5` 使用公开 GitHub Releases 作为网页更新源。验收 APK 覆盖上一轮外壳 `4`，沿用 `com.littledays.capacitorexperiment` 和同一证书。应用默认检查普通 Release。需要验收 Pre-release 时，可在「设置 → Android 版本」打开「接收预发布网页更新」，然后点「检查更新」。同一 APK 可切换通道。通道偏好保存在本机。

## 历史：实验外壳生成和暂存（已停止）

1. 先完成全量回归，并核对目标外壳的 `versionCode`。下面用外壳 `5` 及其首个网页修订 `2`。同一外壳后续发布须递增网页修订号。APK 内置修订号为 `1`。
2. 使用上一轮 APK 对应的发布 RSA 密钥。按现有本机签名流程注入 `COZY_EXPERIMENT_KEYSTORE`、`COZY_EXPERIMENT_STORE_PASSWORD`、`COZY_EXPERIMENT_KEY_ALIAS` 和 `COZY_EXPERIMENT_KEY_PASSWORD`。签名前对照上轮 APK 的证书 SHA-256 `04b3957c60fdbe0e05f257a1fce99c4d501df58dfec76777aaea032aefda9a9c`。签名材料留在安全的本机存储。
3. 在项目根目录生成网页包。此步骤只构建网页资源。

   ```powershell
   npm run build:android
   java scripts/PackAndroidWeb.java dist-android 5 2 artifacts/Cozy-Days-Web-5-2.cozyupdate artifacts/android-web-release
   ```

4. 将签发的 `Cozy-Days-Web-5-2.cozyupdate` 和 `shell-5/latest.json` 作为同一 Pre-release 的资产上传。标签为 `android-web-shell-5-web-2`，应指向生成网页包的已审阅提交。先在草稿中上传两个资产和核验，再发布为 Pre-release。
5. 匿名打开 [发布列表 API](https://api.github.com/repos/yez780055-cell/cozy-days-app/releases?per_page=100)。确认标签、`draft=false`、`prerelease=true` 及两个资产均存在。通过资产的 `browser_download_url` 下载两份文件，检查清单中的 `schema`、`shell`、`web`、`bytes` 和 `sha256`，校验下载的包与本地签发包一致。
6. 确认本地和暂存验证通过，清除本地夹具变量 `COZY_ANDROID_WEB_UPDATE_ROOT` 和 `COZY_ANDROID_WEB_UPDATE_QA_CA`。使用相同密钥及 `COZY_EXPERIMENT_VERSION_CODE=5` 同步 Web 资源并构建一次签名 APK。
7. 在隔离设备覆盖安装外壳 `4 → 5`。先验证默认通道不会收到 Pre-release，再开启预发布，检查并安装已验证的网页更新。对照覆盖安装前后导出的待办、纪念日和生理期记录，并验证离线冷启动、手动导入、更新中断及试运行回滚。
8. 验收结束后保持 Pre-release，等待发布批准。正式通道使用普通 Release。为同一外壳发布较高修订时，将其设为 Latest；当 Latest 是其他类型的发布时，应用会在最近 100 条公开发布中查找兼容版本。

APK 通过 [正式 Release API](https://api.github.com/repos/yez780055-cell/cozy-days-app/releases/latest) 检查正式版本，不携带 GitHub Token。它从仓库的 Release 下载路径请求资产，仅跟随到受限的 GitHub CDN HTTPS 地址。更新包大小和 SHA-256 必须与清单一致，RSA 签名须匹配 APK 证书。GitHub API 暂不可用或限流时继续使用本地网页。

## 安装、失败与恢复

- 原生层下载到缓存目录，校验整个 `.cozyupdate` 的长度和 SHA-256，再按 APK 的证书校验签名。下载或校验失败时，应用继续使用当前网页版本，并提供重试入口。
- 手动入口仍可直接导入既有签名包。外壳验证签名和版本，写入临时目录并解包到暂存目录，验证后切换资源目录。安装保留原 WebView 源 `https://localhost` 和 IndexedDB 架构。
- 新页面未在 15 秒内完成启动握手，或试运行被进程中断时，外壳会恢复上一稳定版本。没有可用的上一稳定版本时，使用 APK 内置修订 `1`。回滚后可在设置重新检查。出现线上回归时，可撤下问题清单，并将上一稳定内容以更高修订号重新签发。

## 本地验证命令

```powershell
npm run build:android
npx playwright test --config playwright.android.config.ts
npx playwright test tests/data-safety.spec.ts --config playwright.config.ts
```

网页测试模拟 Capacitor 桥接。Windows 使用本机 Edge 时可先设置 `$env:PLAYWRIGHT_CHANNEL = 'msedge'`。原生测试使用 `tests-android/update-fixture.mjs` 和 `tests-android/native-update-qa.ps1`，只连接模拟器及回环 HTTPS。生产构建使用系统信任链，清除 `COZY_ANDROID_WEB_UPDATE_QA_CA` 和 `COZY_ANDROID_WEB_UPDATE_ROOT` 后使用默认 GitHub 源。可用 `tests-android/GitHubWebReleaseProbe.java` 在已联网的隔离 Android 模拟器验证原生 API 和 CDN 数据传输。

## 外壳 4 验收

- 测试 APK 为 `0.2.1-experiment.4`，`versionCode` 为 `4`。包名为 `com.littledays.capacitorexperiment`，签名证书与外壳 `3` 一致。统一构建的 APK 使用 `https://127.0.0.1:4474/` 和本地验收证书。模拟器通过 `adb reverse tcp:4474 tcp:4474` 访问测试源。
- Android API 37 模拟器覆盖安装 `3 → 4`，再依次在线安装网页修订 `1 → 2 → 3`。每次升级后重新导出备份，待办、纪念日、生理期记录与升级前逐项一致。
- 测试源分别中断下载、返回错误 SHA-256 和提供签名不匹配的包。三次更新均被拦截，应用保留修订 `3`。随后安装签名有效但缺少启动握手的修订 `4`，应用自动回到上一稳定网页修订 `3`，三类数据仍与基线一致。
- 模拟器无默认网络时冷启动，应用继续运行网页修订 `3`。在同一离线环境通过设置手动导入签名包，成功安装修订 `5`。两次导出的三类数据均与基线一致。
- 模拟器下载修订 `3` 时实际显示 `16%` 和 `48%`，对应 `6.8 MB / 41.1 MB` 与 `19.8 MB / 41.1 MB`。Android 网页 Playwright 12 项通过，另验证校验与安装等待、动画开启、减少动态效果和小屏键盘下的可视区域。
- Web 和 Pages 生产构建通过。Pages 与 PWA 回归 5 项通过。
- 全量 Web E2E 共 168 项，140 项通过、28 项失败。按用例 ID 在本轮开发前的提交 `48b1e27` 复测，28 项均复现失败。日志位于 `artifacts/native-update-v4-qa/web-e2e-final.log` 和 `artifacts/native-update-v4-qa/baseline-last-failed.log`。正式发布待全量回归通过后再准备。

## 外壳 3 历史验证结果

| 验证 | 结果 |
| --- | --- |
| Android 网页构建 | 通过。构建 HTML、JS、CSS 和静态资源。 |
| Android 网页 Playwright | 9 项通过。覆盖启动版本比较、稍后更新、设置页复查、外壳不匹配、离线、导入入口、连接中断、文件截断和 SHA-256 不匹配。原生桥接在浏览器测试中使用模拟实现。 |
| IndexedDB 数据安全回归 | 6 项通过。覆盖待办、纪念日及生理期记录的备份、恢复和中断回滚。 |
| Pages 和 PWA 回归 | 5 项通过。覆盖三档屏幕、静态验收页及 PWA 离线重开和保存。 |
| 网页发布打包 | 使用独立测试证书生成签名包。手动包、发布包和清单的 SHA-256 一致。 |
| Android API 37 模拟器，现有外壳 3 | 通过。无默认网络时冷启动并导入同签名修订 `101`，合成待办仍可读取。篡改包被拒绝并保留 `101`。签名有效但缺少启动握手的修订 `102` 触发回退，恢复到内置修订 `1`，合成待办仍可读取。 |
