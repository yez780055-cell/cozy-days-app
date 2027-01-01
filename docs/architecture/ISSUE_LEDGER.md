# 架构整改台账

## 2.5D 清理与发布复核

基线 `c585794`。移除 3D 旧订阅、未消费摘要、固定导航参数、空字体缓存分支及仅测试使用的网关替身。首页继续负责读取和返回刷新，保留筛选、快速输入、离线旧标签回退。默认验收页根据构建信息跳过已归档媒体。增加 world 路径分流和翻牌边界用例。发布失败复核改用指定尝试、原签名任务时间窗及唯一未过期产物 ID，兼容内外两种验证任务组合。用 web22 元数据模拟发布失败可选回原产物，实际成功运行被拒绝。未改签名、发布权限、数据格式或原生协议。

本地验证通过 CI 策略 27、自动发布 14、HTTP 与复核 7、网关 5、UI 47、Pages 3、PWA 切换 3。待办跨日编辑并行超时后按原门限独立复跑通过。隔离环境实际构建复测三次，指定 IndexedDB 冷启动读取均为 9 次，模拟刷新均为 9 次。

## 仓库体积精简

基线 `a1ca9d5` 的 Git 跟踪文件共 5,756,260 字节。8 张 PNG 合计 3,145,868 字节，WebP 合计 268,528 字节。透明通道逐像素一致，颜色有损。移除未调用的组件、样式和动画，合并 Web 与 Android 的资源复制逻辑。测试增加全目录图片解码与尺寸检查。

## Android 发布耗时与更新发现

基线 `54030fd`。历史运行 `48163638399` 签名成功但发布跳过。已调整显式依赖条件、PR 树和测试覆盖核对、浏览器准备、桌面并行、资产批量复核和 Android 前台检查。正式发布与真机耗时按实际运行另行核验。

- Android 更新文档核对（`bb9375c`）已对照工作流、发布脚本、Gradle、原生检查与网页交互，修正并行验证、相同资源跳过发布、shell 3 兼容、双源回退和后台准备说明。仅文档变更，不涉及签发或设备验收。

审计基准：`78716f1ee5d4fa929274253ac1d3a3d612fdcd64`；来源：2026-11-22《Cozy Days 完整架构、业务逻辑与代码审计报告》。已合并基准：`a4a008a0f174b19cad4229125f7cd8236a1b6552`（PR #33）；该基准不包含后续批次实现。状态核对：2026-11-25。

当前单模型按批次直接推进。状态分别记录实施、验证、合并、发布、匿名复核和真实设备验收；已完成实现不重复实施，未完成验收单独保留。授权边界见下文。

- 2026-11-30 合并状态核对：PR #35（`e69c779`）、PR #36（`87b3d2c`，staging Worker 代理）、PR #37（`1d81f55`，Cozy Days 2.0 UI 重构）与 PR #38（`fbf9be4`，清理与归档，发布 `android-web-shell-3-web-9`）均已合并进 `origin/main`；但生产 SQL 迁移、CloudBase 代理接入客户端与真实账号验收、实机验收均仍待完成，不得将代码合并混同为生产启用。
- 2026-12-08 精简与测试整合（基于 `origin/main` `01a73fe`）：批次 1 (`2fe9a7e`) 移除字体选择与 `src/assets/fonts/`（-32.48 MB），统一默认系统字体与宋体大标题栈；批次 2 (`bb3c5a0`) 将 `003_lunar_validation.sql`（-9,073 行 / -2.53 MB）改为由 `scripts/generate-lunar-sql.mjs` 按需生成、清理已归档 `/review/` 媒体（-48.41 MB）与 10 张零引用旧图（-5.4 MB，目录 20 → 10 项）及一次性脚本，并顺手适配精简 `pages.spec.ts` / `pwa.spec.ts` / `decorations.spec.ts`；批次 3 (`1ebd3c4`) 将 3 个展开舞台组件并入 `WorldFocusShell.tsx` 并去重 `world-workspaces.css`，删除 `World25dCalibrator.tsx` 与废弃 `renderMode`/3D 类型，清理 `home.css`/`.bottom-nav*` 等旧 CSS（`index.css` 104.58 kB → 88.61 kB）并去重 `CloudGate.tsx`（净减 1,181 行）；批次 4 删除 2 份废弃 Playwright 配置与 22 份冗余旧 `.spec.ts`，整合保留 19 份 Web spec + 4 份 helper + 2 份 Android spec，适配 `cloudbase.spec.ts` 与 `tests-android/interaction.spec.ts` 至 2.5D v9 并同步 `scripts/ci-plan.mjs`/`ci-plan.test.mjs`，完成全套 Web/Pages/PWA/CloudBase/Android 构建与自动化验证（其中 `test:android:delta` 仅缺真机/模拟器 `ANDROID_SERIAL`，Java 打包/增量校验通过）。

## 2026-11-26 CloudBase 代理专项（独立于原22项）
- 接管与真实远端核对：main `e69c7797779f8dc615ff8477014fe37e0feaae84`（Web 6 / PR #35），工作区干净。单模型，无子代理或并行目录，未改既有业务模块。
- 实现固定主机、9 个精确 POST API、单一 Pages Origin、合法 OPTIONS 204、受限头部/体积/超时、无 Secret/敏感日志的独立 Worker，并将离线测试和 dry-run 纳入现有只读 PR gate。CloudBase 鉴权照原请求转发，无管理身份、数据库迁移或安全设置变更。
- staging 已部署，地址及最终 version 见交接；Worker 无绑定、Secrets 为空。独立 Node/workerd 合成测试63、dry-run、本地生产构建、手机/桌面smoke2、策略21、发布器13、匿名HTTP6通过。真实公网9个预检、拒绝非授权/无Origin，以及真实CloudBase无效登录400/匿名RPC401业务码一致通过；没有将合成结果或拒绝响应当作真实登录/同步成功。
- 2026-11-30 staging 代理真实公网认证与只读 RPC 验收通过（零库改动）：使用未绑定空间的独立测试小号经 staging Worker 完成 `/auth/v1/verification`、`/auth/v1/verification/verify`、`/auth/v1/signin`、`/auth/v1/token`（Token 轮换）、已认证 `/v1/rdb/rest/rpc/cozy_days_space({ p_invite: null })`（返回 `null` 未绑定）与 `/auth/v1/user/signout` 共 6 步真实公网请求，全部 HTTP 200 且 CORS / `Cache-Control: no-store` 校验通过，无写入负向探针 15/15 同日复测通过；脱敏记录见本机 `artifacts/cloudbase-proxy/live-auth-evidence.json`（临时会话已销毁）。新账号 `signup`、双人空间 `pull`/`push` 同步、前端 `VITE_CLOUDBASE_API_BASE` 最小接入及生产启用仍待后续授权与验收。
- 真实Pages仍200且build-info=e69c779；Web6公开资产存在。本批无生产数据库操作、真实验证码发送或APK构建。具体生产启用与任何测试空间生产操作仍须单独明确授权；回退不清库、不降Android网页修订、不覆盖历史资产。详见 [代理专项文档](../cloudbase-proxy.md)。

## 路线与依赖
0. 建立治理、线上版本/设备/备份能力盘点；未知生产事实不假定成立。
1. P0-01、P1-01/03，同时设计P1-02混合版本规则。事务CAS、契约、引用一致性先于优化。
2. P1-05/06/07/08、P2-04/05。测试操作层可提前用于阶段1验证；数据变更合并前对应可靠门禁必须就绪。
3. P1-04明确就绪；欢迎/登录/离线不要求联网成功，缓存失败不提前确认。
4. P1-09/10、P2-01/02/03。可验证备份恢复先于存储迁移和按记录优化。
5. P1-02/11及历史工作流退休。设备等待不阻塞独立任务。
6. P2-06/07/08、P3-01/02。先归档证据，再精简和统一表达。

上述路线表示依赖顺序，不要求重做已完成项目。第三批 P1-01/03 的本地状态见下表和本轮记录；生产数据库不在本轮操作范围。

## 全部22项
路径相对仓库；问题表中的原始符号证据绑定审计基准 78716f1，修复结果绑定下方实际提交和发布来源，不能把原问题描述当作当前实现。

| 编号 | 状态 | 优先级 | 证据与预计模块 | 验收与依赖 |
|---|---|---|---|---|
| P0-01 | 已合并/已发布/匿名复核通过；实机未验 | P0 | TodoForm初始状态；database.update无基线；TodoForm/useTodos/TodoPage/database.ts | 同事务比较原始基线；旧表单、远端删除、完成/撤销、离线及事务失败；输入保留 |
| P1-01 | 本地实现及影响集通过；迁移未部署、PR/完整门禁待 | P1 | 001_shared_space.sql validate_record、cloudStore materialize | 递进迁移；农历/公历一致、闰月、旧字段、异常原文隔离、cursor不漏数；线上SQL/备份先核实 |
| P1-02 | 一次性历史工作流与 shell2 发布入口均已退役（`d10c37f`、`ac87daa`）；待 PR | P1 | shell2-web9历史model无农历、当前新字段校验；`WORKFLOW_AND_SHELL2_RETIREMENT.md` | 用户已确认全设备升至 Shell 3 并备份；历史公开资产与兼容回归测试保留 |
| P1-03 | 本地实现及影响集通过；PR/完整门禁待 | P1 | database.all视图fallback；cloudStore分类删除无协调 | 乱序/分页/离线新增/分类重建；存储一致且可备份；不错误覆盖待发记录 |
| P1-04 | 本地实现及影响集通过；待本批PR/发布/实机 | P1 | window.ts两帧ready；MainActivity确认试运行 | 显式本地就绪、坏缓存、欢迎页、离线、中断、原生回滚；保留token/超时 |
| P1-05 | 已合并/已发布/匿名复核通过；实机未验 | P1 | verify-pr.yml并列任务；线上仅必需verify | 最终verify汇总；规划失败、适用任务失败/取消/意外跳过均阻塞；统一native scope |
| P1-06 | 已合并/已发布/匿名复核通过；实机未验 | P1 | cloudbase.spec旧日期输入操作 | 滚轮helper；保留断网/重试/冲突全部断言；Web/Android云覆盖 |
| P1-07 | 已合并/已发布/匿名复核通过；实机未验 | P1 | ci-plan普通数据不选cloud、model漏日期 | 显式依赖映射及策略测试；仓储/日期/helper；纯UI不全量 |
| P1-08 | 本地实现及影响集通过；待本批PR/发布/实机 | P1 | auto计划只对同源已有Release检查过时 | 未发布旧SHA、并发、排队重试拒绝；公开前核来源；显式回退独立 |
| P1-09 | 待实施 | P1 | CloudGate门禁、历史库与账号库分离 | 登录前只读发现/预览/导出；重复导入/换号；共享导入确认；源库保留 |
| P1-10 | 待实施 | P1 | backupModel20MiB、replace前encodeBackup | 分卷/附件、大图片、字节/内存/配额/中断恢复；v1导入保留 |
| P1-11 | 待实施 | P1 | GitHubWebReleases单页100条/2MiB | 旧APK明确下载升级入口；未来APK分页/限额/发现失败；原生变更受控发布 |
| P2-01 | 待实施 | P2 | cloudStore前后capture、period/repository | 依赖正确性；按ID原子outbox，批量恢复及desired/attempt/seen保留 |
| P2-02 | 待实施 | P2 | backupModel全局scope、物理版本4/1 | 逻辑格式分离、显式上下文、52-bit ID、v1、业务备份/恢复归档分开 |
| P2-03 | 待实施 | P2 | period/recovery槽与冲突累计 | 空槽安全回收；冲突先导出/确认；多标签/账户/配额降级；不TTL删草稿 |
| P2-04 | 已合并/已发布/匿名复核通过；实机未验 | P2 | anniversary/period专用webServer丢env | 共用服务器环境；local/cloud明确；默认专用命令可用 |
| P2-05 | 本地实现及影响集通过；待本批PR/发布/实机 | P2 | collectPlan默认shell2 tag | 按目标公开基线；草稿不算；无基线fail closed/全量；formal不缩小 |
| P2-06 | 本地已完成独立归档验证与构建瘦身（`0d46195`）；待 PR | P2 | public/review 187文件48.41MB独立归档至 `review-evidence-archive-20261130`，默认Web/Pages瘦身至23.21KB | 先SHA/哈希/稳定链接归档并匿名校验187/187，再减少制品；保留静态相对索引 |
| P2-07 | 已合并/已发布（PR #38 `fbf9be4`）；待实机键盘验收 | P2 | 不可达Doodle/artwork、Java模板、App键盘分支 | 引用/资源核查；真实测试不删；Keyboard单独平台验收 |
| P2-08 | 待实施 | P2 | lock CLI→rimraf→glob→minimatch历史公告 | 重查权威公告；兼容上游升级；安装/Capacitor/原生工具验证；不force fix |
| P3-01 | 待实施 | P3 | package0.2.1、APK0.2.3/3、网页/外壳UI | Android0.2.3(构建3)·内容修订N；来源可查；协议/标签/历史字段不改 |
| P3-02 | 已合并/已发布（PR #38 `fbf9be4`） | P3 | README无账号/旧dist、period纯本地说明 | 当前运行准确；历史标适用SHA/版本；一份当前操作入口 |

## 验证、回退与授权
- 只验证本次影响范围；核心按涉及风险覆盖多标签/双设备、权限、离线、幂等、冲突、未知字段和原子性。迁移/重大架构及 APK 按 AGENTS 和现有测试策略执行，不默认全量回归。
- 数据修复保留原内容和待发队列，不批量清洗。SQL先盘点/备份/恢复演练，兼容递进迁移；失败不以接受坏数据作为默认回退。
- Dexie版本不假定可逆；先证明旧代码兼容或导出恢复。新备份格式先兼容读取，保留旧解码器。
- 更新保留稳定目录/试运行/完整包；公开资产不覆盖；已公开制品优先原字节复核。显式回退使用更高修订并留内容来源。
- 普通测试/实现 Bug/可恢复构建失败由当前模型自行定位修复并运行受影响重测，不因失败次数增加自动暂停；失败期间禁止合并/发布。遇到数据丢失风险、生产数据库操作、签名/更新协议异常、不可恢复状态、权限不足或超出授权时，立即暂停相关操作待确认。保存命令/SHA/日志，不盲重试、不降门禁，未受影响证据复用。

用户于2026-11-22确认下列有条件授权：
1. 生产SQL仅新增兼容迁移；真实版本、异常数据、可验证备份和恢复能力确认后执行；禁止删/清洗/改权限。
2. 客户端迁移保全历史字段/ID/草稿/冲突/待发队列，有失败恢复和旧端兼容；不卸载清库。
3. 可拒绝旧端不一致写入并引导升级，先验证内容可取回，不全面封禁。
4. 可增加版本化/分卷/附件备份，保留v1；恢复归档不含认证凭据。
5. 必要APK同包名/证书/origin、增加code，验升级/离线/回滚/数据保全；普通内容不重建APK。
6. shell2先冻结，实际设备升级/恢复条件满足才退休；shell3当前维护，有合格继任APK才进入退休。
7. 归档先验证可取回再退役入口，公开签名资产/标签/来源保留。
8. 显式回退独立入口、更高修订、明确兼容证据；实际回退仍须明确目标授权。

条件满足不逐阶段重复询问；不满足或超范围即暂停。用户后续明确：生产数据库操作仍须暂停并就具体操作等待确认；本条优先于上述生产迁移的一般边界。具体共享导入/替换/冲突决策仍须用户确认。

## 长期收敛
- shell2保留下载、恢复、整包、签名和必要紧急维护；按两位成员所有已知设备code/修订/备份盘点，不用下载量推断活跃。shell3旧修订也属于混合兼容范围。
- 原生 ART、按需完整回归、只读发布复核、COZ1 能力保留；历史workflow须无当前调用、制品/哈希/证书/来源长期留存、恢复责任明确才退役。
- 测试身份含源码/合并树、锁文件、配置、平台/base、云模式、计划和制品哈希；签名只签已测字节；PR merge SHA与最终main分开。
- 预估16–28有效工程日，线上/设备观察另计；用风险覆盖、CI耗时、制品大小和写入成本衡量，不追求删代码/PR/文档数。

## 解决记录与历史证据

- 第三批恢复保护补充：版本 2 业务备份携带同步队列/attempt/seen、冲突、隔离原文、cursor、分类协调快照及既有恢复归档；保留 v1 读取，旧端明确拒绝 v2。恢复材料作为被动归档保留，可再次导出；同账号同空间的冲突和快照仅在目标不存在时恢复，不覆盖现有内容、不覆盖目标 cursor、不自动重放 outbox。旧版单条隔离 JSON 可作为无账号来源的被动材料导入。目标业务恢复若改动已有待同步记录则拒绝，避免改写队列。云端缓存恢复在一个 IndexedDB 事务内提交，本地双库采用现有回滚日志。
- 隔离恢复专项覆盖跨设备/跨数据库、52 位 ID、原文/未知字段、旧版 v1、重复、已存在队列、冲突、旧版单条文件、云/本地中断。专用模拟器 ART 39 断言、HTTPS 和失败回退通过。SQL 迁移的生成文件超过原 Git diff 计划器默认缓冲，已修复计划器并保留迁移触发完整门禁的策略；首次完整计划失败和修复后的状态分别记录，不将失败视为通过。
- 固定提交 `09e7c7a` 的首次本地完整 Web 回归为 205/210：1 项旧日期输入操作、3 项因 Pages 产物在测试后才构建而缺文件，另 1 项因并行定向测试共用 Playwright 输出目录造成制品丢失。旧日期用例改用现有滚轮 helper 并通过定向重测；完整脚本调整为先构建 Pages，隔离重测 3 项 PWA 更新及插画用例均通过，策略测试 21 项通过且完整门禁未缩小。首次失败不计为通过，修复后必须重新执行完整门禁。
- 首次完整回归的 Review 证据测试改写了接管时干净的受跟踪历史证据；已将本次生成的截图/视频及 SHA-256 保存在 `artifacts/third-batch-review-generated-20261126/`，再仅恢复该历史目录至原提交。测试默认输出改到隔离 `artifacts/review-evidence-tests`，仍允许显式指定输出；不将新生成文件混入提交。
- [PR #35 首轮检查 45754518335](https://github.com/yez780055-cell/cozy-days-app/actions/runs/45754518335) 的 ART 通过，Web 为 206/210，4 项失败与上述旧日期和缺 Pages 产物一致，最终 verify 正确失败。修复后日期、3 项 PWA 和 3 项 Review 输出隔离定向测试 7/7 通过；历史目录保持干净。须以修复后的最新提交重新执行全部适用门禁。
- 尚需完整 PR 门禁、GitHub PR/合并及 Pages/shell3 公开核验；本轮不运行生产 SQL、不构建 APK。版本 2 和恢复材料受现有 20 MB 上限约束；跨账号被动归档不等于恢复到活动队列，也不能证明旧客户端联网回退安全。

- 2026-11-26 第三批本地实现：`003_lunar_validation.sql` 从锁定的 lunar-typescript 数据生成 1000–9998 年月表，保留旧记录缺省字段；带农历字段须与公历一致，旧端留下不一致字段返回既有 `invalid` 冲突，不自动猜测或删字段。含儒略/格里历切换和闰月校验。客户端隔离畸形纪念日，按远端版本保留原记录、诊断和冲突副本，与 cursor 同事务；阻塞时保留 in-flight/outbox，后续有效版本可恢复重试，提供完整冲突 JSON 导出。分类只依据已知墓碑协调；分页结束后必要时建立兜底，同事务保留原待办快照并排队，保留 in-flight 和冲突副本，重复及重应用均覆盖。
- 本地验证：隔离 PGlite 农历迁移及历史年份/闰月/重复迁移测试通过；分类、待办并发、备份和日期影响集 33 项通过，最终同步专项 8 项通过；CloudBase Web 4 项通过、3 项 Android 专用跳过，统一 Android 7 项通过；真实分页异常测试 Web/Android 各 1 项通过；策略 19 项及 TypeScript 构建通过。测试均用合成数据；未操作生产数据库、构建 APK 或运行完整门禁。最后的小范围冲突恢复变更已由同步专项覆盖，不复用旧结果声称整套最终构建复测。历史 shell2-web9 同步代码的隔离测试证明被拒绝副本包含照片与未知字段；旧端 UI 隐藏照片且无 invalid 重应用，整机恢复与联网回退仍未证明。
- 限制：仅有缺失而无墓碑的分类引用不自动改写，避免将未到达的分页/并发创建误当删除；隔离记录需导出后修复，普通业务备份不包含隔离条目和分类协调快照。上线前须单独核实线上 SQL、异常数据、备份/恢复和混合客户端，再就具体生产迁移获授权。SQL 迁移触发现有完整 PR 门禁；PR、合并、Pages、shell3 发布及实机验收均另计。

- 2026-11-26，第三批接管核查（未实施、未交付）：本地 main 与本地 origin/main 均为 PR #34 合并提交 `49697961d03da42e20d870078377cce3a6a9e27b`，接管时工作区干净；GitHub 命令行因本机代理连接失败，未独立核实实时远端。内存 PGlite 和合成数据验证原 `validate_record` 对正确闰二月、旧端改公历造成的不一致、无效农历及无农历旧字段均返回 null。历史 `android-web-shell-2-web-9` 的纪念日表单用展开操作保留未知字段，修改 `date` 不同步农历；其冲突副本保存在本机且 UI 可比较，但 `invalid` 不提供重新应用按钮，完整取回与恢复尚未验证。不能据此宣称旧端联网回滚安全。分类云视图只显示 fallback，存储引用未协调；分类删除只迁移该设备当时已有的待办，离线新增与乱序仍需处理。未操作生产数据库；本次探针不是修复验证。

以下按发生顺序保留证据；早期失败及当时“未提交/未发布”描述不代表当前状态。当前状态以表格和最终交付记录为准。

- 2026-11-22：用户批准完整整改方案及有条件授权。首批实现最初在审计基准 78716f1 加未提交修改上验证，不能视为该基准干净代码的测试。原始 patch、文件 SHA256 和失败 trace/context 保存在忽略目录 `artifacts/governance-first-batch/`。
- 首轮：`npm run test:ci:policy` 15 通过；`npm run build`（含 TypeScript）通过；`npm run test:android:auto` 7 通过；CloudBase 4 通过、1 按 Android 平台范围跳过，均为隔离/合成数据。
- 历史全量早停：`npm run test:e2e -- --max-failures=1 --reporter=line` 共 176 项，45 通过、1 失败、130 未运行。`tests/categories-time.spec.ts:43` 的 line54 分类删除后撤销未恢复可见：新基线保护误判本机分类迁移为外部并发；当时 P0-01 不可验收。失败原件在 `failure/`，保留原断言后修复实现，没有把早停结果标为全通过。
- 用户恢复授权后，本机分类迁移成功提交才返回精确 before/after 凭证，旧期望完整匹配 before 才推进 undoExpected；外部 pull/其他标签不获该凭证，restore 使用实际存储行。原失败用例 1/1 通过；相关 41 项通过（categories7/data-safety6/swipe9 共 22 项未受影响证据复用，最终 todo-concurrency10/todo9 共 19 项通过）。新增故障注入测试曾提前读取未提交状态，补真实 completed 与撤销提示等待后通过，回滚断言保留；原件在 `resume-fixture-race/`。
- 已知边界仍保留：optional baseline 缺省旧 API 不是 CAS；无持久 revision 不能检测同值 ABA/删除重建再删，未拉取云版本不由本地快照全面识别；分类改名并发和完整旧端兼容未完成。P1-07 曾漏选 cloudStore/cloudSync 的 todo-concurrency，已补依赖映射和策略断言。
- 首批最终本地证据：policy15；CloudBase4/平台 skip1（含双上下文断网/重试/冲突、TypeScript/正式云 Web 构建）；anniversary/period 专用配置真实待办 UI smoke 各 1 项（显式 local）；publisher7 相关文件未改，复用旧证据。历史实现/交叉审查和独立 UX 复核通过，不等于真实账号或实机验收。未重跑无关 176 项全量；无 schema/数据库迁移。配置输出在 `anniversary-config-results/`、`period-config-results/`，后续文件哈希在 `resume-final/`。
- 提交 `76926f66860684b6dd5f2685a7038afce67b912d` 创建 [PR #33](https://github.com/yez780055-cell/cozy-days-app/pull/33)。[首次 CI 45001978195](https://github.com/yez780055-cell/cozy-days-app/actions/runs/45001978195) 的 ART 通过、受影响测试 40 通过 1 失败，最终 verify 正确阻止合并。Trace 证实连续 undo 读库早于提交；仅修测试等待，保留业务、断言、timeout/retry。原失败例连续 3 次通过，另两个受 helper 影响例 2/2 通过；首次红色运行不标绿，完整制品在 `pr33-attempt1/`。
- PR #33 最终 head `31071d5639c01dc95f915ccbd74a68d289b22487`，[CI 45002593000](https://github.com/yez780055-cell/cozy-days-app/actions/runs/45002593000) 全绿，包含真实 ART、云/统一 Android 及最终 verify。以 merge commit `a4a008a0f174b19cad4229125f7cd8236a1b6552` 合并，本地 main 随后 ff。2026-11-23 再次通过 GitHub PR 元数据核实 merged=true 和 merge SHA。
- [发布 45003040535](https://github.com/yez780055-cell/cozy-days-app/actions/runs/45003040535) 的 Pages、内容验证、原证书签名、公开发布与匿名复核全部成功；[shell3 内容修订4](https://github.com/yez780055-cell/cozy-days-app/releases/tag/android-web-shell-3-web-4) 公开 46 资产，来源 a4a008a，完整包/每文件/签名及匿名下载验证通过。P0-01、P1-05/06/07、P2-04 的实现和交付已完成，不重复实施；真实设备验收未做，不宣称全部关闭。未构建物理 APK，未改历史资产或生产 DB。记录见 `current-delivery.json`。
- 历史公开 shell3-web3 来源 `0826d70221bcfd3f9e5d73e49be0bafc28913277`；原运行 44990551368 失败、只读复核运行 44992183427 成功，不与修订4混用。
- 后续 P1-04/P1-08/P2-05 已有本地未提交实现，尚未形成新批有效验证/合并/发布证据。P1-01/03 未实施；服务端/入站隔离设计仍需证明旧端降级与生产前提，即使不升 Dexie 物理版本也不能推定旧端可安全回滚联网。

## 下一批已有实现的技术约束

### 本批验证（2026-11-25）

- 从 f042e83 接管全部 15 个修改文件和 2 个未跟踪文件，逐项检查 Diff 后保留原实现。P1-04 的显式 surface、同账号 in-flight 首读、Home 返回 fresh read、token 和原生 ACK 已有；P1-08 的三次来源检查及 P2-05 的目标公开 Release 选择已存在，本轮主要补齐有效验证和普通测试修复。
- 策略与发布保护 32/32；覆盖目标 shell2/shell3 的实际 tag 解析、Draft/预发布排除、无公开基线/API 失败停止、formal/full 不依赖基线且完整、过时未发布 SHA、公开前部署变化、并发高修订和排队 Draft 重试，以及共享发布并发组。formal 执行器 dry run 确认完整 Web/Pages/Android/云命令，未把 dry run 算成全量回归。
- 启动 13/13、待办 9/9、首页 4/4、Android 交互/更新 17/17、统一 Android 云 7/7、Web 云 4/4（3 项 Android 专用按预期跳过）。覆盖延迟/坏 bridge token、撤销/脱离 surface、StrictMode、ACK 失败、首读失败、快速导航、晚到快照、欢迎/登录、离线重开、账号坏缓存。合成账号和隔离 PGlite/浏览器数据库，无生产数据操作。
- 隔离 CozyDeltaQA 模拟器执行生产 Java ART：39 项断言通过，包含试运行中断离线回滚、失败修订保留、确认后离线启动；HTTPS 增量/整包兜底/双失败保全及请求日志通过。不等于真实设备或 MainActivity 整机 15 秒超时验收；未改 Java 状态机、未构建正式 APK。
- TypeScript、local/unified Web、local/unified Android 构建通过。首次测试误用默认云 dist，启动夹具漏 React preamble，候选范围旧断言和首页旧日期 input 操作导致失败；纠正构建模式、夹具、预期和滚轮 helper 后相关重测通过，未降低门禁/删断言。失败 trace 保留在 artifacts/p1-batch-web-results/ 和 test-results/；汇总、文件哈希、提交身份见 artifacts/p1-batch-20261125/。
- GitHub 只读核对当前 Pages 部署 7976181968 与公开 shell3-web4 均来源 a4a008a，来源门禁返回 identical；本地治理 HEAD 尚未推送导致 compare API 404，按预期 fail closed，但首次探针误期待具体错误文本而失败，此探针不算通过。后续用远端已知旧 SHA 重测，结果见本批证据。历史 PR #17 不操作。本批 PR/最终 verify/合并/发布/匿名复核单独记录，未完成前不标为已交付。

- P1-04：保留 token/ready 字段和 Java 状态机；启动 Promise 只按同账号数据库共享 in-flight，settle 清理，首次 Home 复用、导航返回 fresh read。快速导航不依赖 Home 仍挂载，不禁用导航掩盖问题。ready 证明本地启动缓存与当前提交表面可用，不声称所有模块未来请求均成功；欢迎/登录/离线不要求联网成功，缓存失败不提前确认，保留原生超时与回滚。
- P1-08/P2-05：计划及公开前核当前成功 Pages 部署与最新公开内容 ancestry；不要求 source 等于可能只维护推进的 main。按目标真实公开 Release 基线，Draft 不算；无基线 fail closed 或全量，formal 不缩小。拒绝未发布旧 SHA、并发及排队重试的过时发布；显式回退独立，原字节只读复核保留。此前部署 API 已只读核对，新流程尚待验证。

## 本轮治理整理（2026-11-23）

仅重写 AGENTS、更新本台账和精简交接；保留全部 22 项编号、优先级、依赖、审计证据及有效授权。检查文档一致性、完整 Diff、暂存范围和其他文件内容哈希后单独提交，不实施业务修复，不运行无关应用回归，不发布。当前交接及下一批见 [AGENT_HANDOFF.md](AGENT_HANDOFF.md)。
## 2026-12-01 CloudBase 更新镜像接入（本批实施中）
- 起点：本地 main 与真实远端 main 均为 500f5adb13d4452aa782a89b4d750990e9f0c215，工作区原本干净。
- 用户批准云端核对、镜像流水线及远端 CI；禁止本地验证；正式入口与新 APK 另行批准。
- 已按 46 项本机制品清单逐一匿名 HEAD 核对：45 项 HTTP 200 且大小一致；file-3dd6ee3b6fbe40ead16d6a13174573cd6c7abe17774a060f9bb855d694c36d83 尚缺，已弹窗请用户补传。完整包 43,221,941 字节已存在。脱敏证据 artifacts/cloudbase-updates-mirror/head-evidence.json（忽略目录）。HEAD 不代表字节或签名校验通过。
- 新增固定环境/桶的镜像脚本，复用原证书、COZ1、Manifest 校验；补传只写缺失版本对象，禁止覆盖与活动入口写入；PR 增加远端全字节匿名校验。
- 自动镜像由现有 GitHub 发布成功后调用，需显式变量 CLOUDBASE_UPDATE_MIRROR_ENABLED=true 与 cloudbase-updates Environment 的 CLOUDBASE_UPDATES_API_KEY；当前未配置/启用，凭证需用户后续批准并配置。
- 已有原生 HTTPS 更新源分支可复用；新 APK 版本码与签名包 shell 绑定，后续需单独设计新 shell 的发布，不能给 shell 4 直接用 shell 3 制品。未构建 APK、未切换入口、未操作生产数据库；正式网页继续 Pages。
- 细节见 docs/cloudbase-updates.md。提交、远端 CI 与字节验收结果待追加，不把实现完成当成验收完成。
- 远端首轮 run 46550836518：构建/影响集/原生 ART 及既有 verify 通过；CloudBase 完整包下载在约 11 MB 时被对端关闭（UND_ERR_SOCKET），未发生签名/哈希不一致。现场 artifact 15441995743 保留。补传文件国内直连 HEAD 200、大小 11,827,616；标准 Range 探针返回 206。改为原生 HTTPS 直连、1 MiB 分段、传输有限重试和四个只读下载 worker，仍逐完整文件计算 SHA-256；新增 CloudBase 结果纳入最终 verify，不降低原有门禁。后续复测结果待更新。
- 第二轮 run 46552216736 的既有 CI 契约用例仍断言最终 verify 仅有两个依赖，因此策略用例失败；已同步扩展为三依赖状态矩阵（含 CloudBase failure/cancelled/skipped/缺失均拒绝），保留原有断言强度。未在本地运行用例，随 PR 远端复测。
- PR #43 (a236bc1 head) 全部门禁在 run 46552558389 通过：46个CloudBase资产完整SHA-256、原证书/COZ1/Manifest、ART与最终verify；用户补传缺项后验收完成。PR merge 6cf6c0c已同步。Pages与GitHub web-14发布成功（46553708696 attempt1）。
- 用户明确批准180天环境级凭证独立配置，CLI捕获返回值仅在内存中经stdin写GitHub cloudbase-updates Environment的CLOUDBASE_UPDATES_API_KEY，到期2027-05-30 09:37（北京时间）；自动审批先拒绝包含DPAPI持久化回退的命令，该命令未执行；移除回退后通过并执行成功，无密钥值落盘/输出。
- 用户批准开启自动镜像并同步web-14；变量已设true。46553708696 attempt2及新运行46555826955均在镜像Secret非空检查失败，尚未上传。排除旧运行快照后，依据GitHub当前官方文档补齐每层具名Secret传递，维持环境级存储和镜像独占，未新增凭证或放宽存储权限。后续结果待追加。
- 增加镜像工作流的手动 upload=false 默认开关与明确来源输入：手动模式从指定已有公开 Release 恢复字节，自动模式从本次已签 artifact 恢复；用于用户批准的web-14定点补传，避免反复重跑Pages及创建额外修订。所有上传仍只写缺失版本对象、不写活动入口。

## 2026-12-01 CloudBase SHA-256共享对象与GitHub完整包兜底（当前实施）
- 基线1526546，本地/远端main一致，开始时工作区干净；用户要求先检查CI与手机端，禁止每次向CloudBase上传完整包。旧镜像变量临时设false，无运行中的上传。末次普通完整包上传命令被自动审批按新要求拦截，未执行。
- 此前web-14官方TUS远端上传超时（46557539497），国内直连报STORAGE_REQUEST_ERROR，请求02e062af-d766-42af-b077-f9cd2a499951；自动web-15同错（46557510770，请求1c047ec7-e9f7-471c-96bc-5ec365b6bfbb）。凭证注入已修复并成功，错误现场保留；未宣称web14/15镜像通过。
- 现上传白名单仅objects/file-SHA256及4个版本元数据；先完整哈希校验复用，旧版本同哈希对象服务端复制到池，仅新增/修改对象普通上传；统计上传、复用、服务端复制的有效载荷，禁止覆盖和完整包上传。
- 原生Release拆分完整包、元数据、共享对象来源；CloudBase objectLayout标记选择固定池，旧布局兼容，完整包固定GitHub同shell/web地址并沿用重定向白名单、SHA/COZ1、Manifest绑定、激活/回滚保护。未建新APK，真实设备行为仍待后续验收。
- 增加远端复用/零上传/错误哈希断言、跨来源HTTPS故障与安全重定向ART用例；不做本地验证。实际上传/CI结果待本批后续记录。


## 2026-12-01 CloudBase 正式迁移（进行中）
- 用户批准整批迁移与远端CI构建APK，明确排除本地3D两提交；以629a477远端正式树生成迁移提交，本机main/工作区保留，不本地验证。
- 与安装版本号解耦的网页协议常量固定3：APK4复用既有已签名shell3更新、目录与回滚身份，原证书/应用ID/origin不变。
- 补齐发现级GitHub兜底、固定正式CloudBase源、资源预检/硬上限、验证后单调活动入口推进；完整包仅GitHub。
- 此记录仅实现/授权状态。远端CI、实际对象计量、APK字节/证书及覆盖安装设备结果分别待验收后补记。

## 云岛首页建模预览
- 从 bb9375c 在环境提供的 work 分支制作独立 island/ 样稿。正式入口、业务数据和部署未变动。
- 三维几何按部件生成，天空使用生成的背景图片。通过 Vite 构建、隔离 Chromium 正面与旋转视角截图、GLB 导出及网格回读检查。见 island/README.md。
- 待评审构图及写实程度，移动端性能、业务接入与转场未验收。

## 云岛环境动效
- 在独立 island/ 预览加入共享风场、季节植被、雨雪和水纹、蝴蝶与蜜蜂。天气为本地演示，未新增远程连接或数据写入。
- 记录 440 组花心与根部坐标，检查顶点数和两分钟模拟飞行位置。离线预览检查入口为 island/check.mjs。未做手机真机性能验收，未接入正式首页。

## 云岛自然场景审查与续作计划
- 以 `4beac9d` 为现状基线，[持续开发手册](../../island/ROADMAP.md)记录草叶抽样、分批任务、四季布景与验收方法。状态以手册为准。
- 本批仅文档，未改变渲染或正式应用。下一项 W1 从池塘出口到水雾的连续性，先留对照证据。

## 云岛首轮 W1、W2、G1、G2、T1
- 在 `404e250` 基础上修改独立预览。首版动效为 `4beac9d`。水膜和出水口连通，加入后岸泉眼、反射、水底碎石及焦散。分段草叶、蕨类、树皮、短枝和叶柄共用风场。未接入正式首页。
- 以 `node island/measure.mjs` 检查网格、漂叶水域、出口、叶片邻域和草尖，数值见[手册](../../island/ROADMAP.md)。静态 GLB 导出后回读得到 14 个网格、613,401 三角面，属性有限且索引未越界。
- 通过 `node island/build.mjs` 生成离线文件。使用 `DETAILS=1 CHROMIUM_PATH=/usr/bin/chromium node island/check.mjs` 检查四季、四个近景、复位以及天气切换和暂停。截图在本机 artifacts/ 下，包含 Spring、Outlet、Pond、Path、Oak、Reset、Rain、Autumn、Snow。
- 瀑布以相同的 capture.mjs 在旧模型和新模型上各渲染 96 帧。种子 1298，正面与侧面，晴天风力 0 和 1，雨天风力 2.178。交付的 Waterfall.mp4 按半速并列回放，每个条件展示 1 秒模拟时间。局部镜头关闭全景倒影、动态阴影、昆虫与降水粒子，保留水幕、喷雾和水面效果。证据为本地交付文件，未入库。
- 仅在软件 WebGL 环境验证。未验收手机帧时间、发热和耗电。下一项 S1 先保存当前四季画面，再调整独立花期和植被。

## 云岛第二轮 S1、L1、C1
- 基于 `257a8fc` 改造独立预览。新增八组季节模型、分株花期、昼夜光照与云雾、15 个天气预设和六项手动气象参数。修复首次进入太阳投影落在岛底的问题。正式首页保持原状。
- `node island/measure.mjs` 统计含非当季模型共 766,217 个三角面。通过 `node island/conditions.test.mjs` 检查预设、雨雪相态、太阳方向、季节植被和 43 个共用访花点。
- `node island/build.mjs` 构建后运行 `SEASONS=1 CHROMIUM_PATH=/usr/bin/chromium node island/check.mjs`，检查同机位晴天四季、晨雾、夕照、月夜、雷雨和自定义气象。在本地 artifacts/ 保留旧版对照目录 257a8fc、离线样稿 CozyDays-Seasons.html 和图集 CozyDays-Gallery.html，未入库。
- 仅验证软件 WebGL，手机性能待测。天气和天体为离线模拟。C2 继续处理降水与场景交互、雨后湿润和冰雪留痕。

## 云岛第三轮 C2、R1、B1
- 基于 `46360f8`，保留独立的 `/island/`、15 个天气预设和 17 段自动演示。未修改正式首页和业务数据。天气记忆仅在当前页面生效，雨丝检测静水面，未逐片检测遮挡物。
- C2 雨滴命中与水纹共享时间和坐标，加入叶尖滴水、径流滞后、湿润消退、积雪融冰和落叶漂移。R1 连续岩壳匹配草地边沿，焊合接缝并增加根须、侵蚀与垂藤。B1 按花期与天气选择可达的上层花心，最多三只同时在场。修正首版低处落点被花瓣遮挡、来访间隔过密和岛底过尖的问题。
- `node island/measure.mjs` 测得模型 792,845 个三角面，含未显示的季节批次。14,400 个叶基点和 40,853 株草通过原有检查。`node island/conditions.test.mjs` 覆盖 15 种天气和四季模型。`node island/nature.test.mjs` 检查边界、天气留痕、漂叶以及昆虫。春季风力 0.75，以每步 50 毫秒连续模拟 120 秒，访问 24 个不同花心，累计 13.55 秒没有可见昆虫。此为程序跟踪，未连续录制两分钟视频。
- 使用 `node island/build.mjs` 构建。设置 `CHROMIUM_PATH=/usr/bin/chromium` 后运行 `node island/check.mjs`、`node island/replay.mjs` 和 `node island/orbit.mjs`。竖屏截图为 450 × 800，上午 9 点，使用预设风力和固定种子。环绕单独显示岩壳、草地表面、岩石、根须、垂藤和瀑布，风力 0.65，省略倒影和阴影。48 帧按每秒 8 帧输出 6 秒一周。证据在本机 artifacts/ 下，含 46360f8/、CozyDays-Island-CRB.html、Island-Changes.html 和 Island-Orbit.mp4，未入库。
- 软件 WebGL 仅用于功能和外观检查，手机帧率、耗电及发热待测。下一项 P1 采集设备基线，优先检查换季和池面近景。

## 云岛第四轮 P1 性能分级
- 基于 `9d18db0`，仅改独立浮岛。增加精细、均衡、节能三档，默认均衡。复用顶点与风场，切换草叶、圆石和部分地形及花心的索引。分档设置渲染像素比、阴影尺寸与更新频率、倒影尺寸及动画节奏。近景保留完整细节，对主相机按范围裁剪，保持阴影和倒影投射物。内置性能数据显示帧间隔与实际绘制量。
- `node island/quality.test.mjs` 检查索引、草尖、视野可见性、镜像相机、还原索引、缩放阈值与导出模型。完整、均衡、节能全景几何分别为 792,845、545,757 和 509,265 个三角面，含未显示的季节模型。此数字与含多通道的实际提交量分开计算。
- 设置 `CHROMIUM_PATH=/usr/bin/chromium`。对旧源码运行 `node island/perf.mjs baseline`，对新源码运行 `node island/perf.mjs balanced`。五个场景的实测数据和限制见 [P1 本地性能记录](../../island/ROADMAP.md)。仅裁剪草叶时，雨中池塘平均提交 690,696 面，中位耗时从 3,181 ms 增到 3,252 ms。扩展到地形等大批次后复测为 324,020 面、1,925 ms。两次均衡档的池塘末帧 PNG 字节一致。
- 运行 `node island/build.mjs`、`node island/quality.check.mjs` 和 `node island/check.mjs` 检查离线版。覆盖 DPR 2 三档切换、暂停与模拟页面隐藏和恢复、减少动态效果、季节天气轮播。修正窄屏设置文字截断、底部按钮遮盖控件。证据位于本机 artifacts/ 的 perf-baseline、perf-first、perf-balanced、perf-controls、CozyDays-Island-P1.html 和 Island-P1-Report.html，未入库。
- 暂无目标手机，实际帧时间、长时发热和耗电待设备复核。软件渲染同步回读仅作局部排障。首次进入近景需要建立分区，峰值内存和切换延迟也应在真机检查。后续候选 E1 调整花草与石径时复用本轮场景。

## 云岛第五轮 E1–E4 岛上与远方
- 基于 `90ba6fb`，仅改独立样稿。E1 共用贴坡石径与植被遮罩，增加磨损土边和花草群落。E2 扩展树冠纵深、树皮细节与枝影。E3 连接后坡溪床、碎石浅滩和池塘，增加水草、浮萍、香蒲及五条鱼。E4 增加五座远岛和分层云片，节能档保留两岛。新增林间溪流、远岛云海机位。
- 运行 island/ 下的 measure.mjs、conditions.test.mjs、quality.test.mjs、nature.test.mjs 和 landscape.test.mjs。修正陡岸强风穿地，复测四档通过。花根避让、鱼群路径、远岛视差和分档数量见 [第五轮记录](../../island/ROADMAP.md)。静态主岛均衡档面数较 P1 增加约 4.2%，不含远岛及鱼群。
- 运行 build.mjs、check.mjs、quality.check.mjs 与 landscape.check.mjs，天气轮播、三档切换、暂停恢复及窄屏设置检查通过。使用 Chromium 对照旧、新离线版。发现暂停时雪景后的暖季机位残留积雪，改在雪景前采集并重新拍摄两处新机位。本机 artifacts/E-before、E-after 共 18 张 360 × 640 样图。离线版 CozyDays-E1-E4.html 和同机位对照 CozyDays-E1-E4-Gallery.html 未入库。
- 远岛按镜头方向模拟视差，云雾为分层贴片，近景隐藏远景。鱼群在高光中偏淡。仍需真机复查缩放切换、鱼群辨识度、帧时间、耗电和温升。正式首页、数据及发布流程未动。

## 云岛第六轮 自由观察
- 基于 `0ca4fd1`。原相机禁用平移并固定中心缩放。独立预览增加主岛网格点选定轴、近景旋转前深度校正、指向缩放、双指和右键平移，最大倍率由 7 调至 12。新增返回全景按钮，保留双击、Home 和九个预设机位。正式首页未动。
- `node island/inspection.test.mjs` 通过，覆盖偏心点选、旋转、画布偏移、12 倍锚点稳定、右键平移与深度校正。`node island/build.mjs` 和 `CHROMIUM_PATH=/usr/bin/chromium node island/inspection.check.mjs` 通过。360 × 640 Chromium 模拟触屏与鼠标，检查池塘点选、返回、滚轮、拖动、Home、双指缩放平移及双击复位。样图为 artifacts/Inspect-Pond.png、Inspect-Tree.png、Inspect-Pinch.png。
- 远岛、天空不参与点选，动态顶点着色器位移与网格拾取存在差异。待真机复核触摸响应和密集几何拾取成本。

## 云岛第七轮 E5–E8 生态、物候、连锁反应与奇遇
- 以 `4543ff6` 为基线，按用户明确的 E1–E17 清单实施 E5–E8。移除中途试作的岩壁布景，保留鸟巢和四季花境。新增鸟类停栖、蜻蜓巡水、鱼群午间避光与萤火。接入项目已有 lunar-typescript，提供跟随今天与手动节气选项。归巢震露及点水避鱼共享原有水滴和波纹。四种奇遇按日抽取并有独立预览。
- 首次拆分岩壁代码时遗漏鸟巢随机源，模型检查与浏览器检查发现并修复，补充初始化错误断言。按相机射线选取无遮挡的鸟巢观察角度。运行 `node island/habitat.test.mjs` 验证 730 天、24 节气、365 日中 62 个候选日、触发门槛及页面内去重。模拟 66 秒，10、30、60 Hz 均为四次点水、两次归巢。240 秒路径样本中鱼中心距池底至少 16.38 设计单位。
- 运行 island/ 下的 conditions、nature、quality、landscape、inspection 的 .test.mjs 检查通过。静态三档分别为 871837、591503、555585 面，详见 [手册](../../island/ROADMAP.md)。运行 build.mjs 和 Chromium habitat.check.mjs 采集全景和近景。最终调整机位、预览冰雪初始值、降雨条件和离线许可信息后复测 nest、aurora 两个机位，quality.check.mjs 三档切换、暂停恢复、减少动态效果及窄屏设置通过。其他图来自本轮前一构建。habitat.gallery.mjs 输出 14 张图的离线图册，artifacts/CozyDays-E5-E8.html 和图册未入库。
- 限制包括参数化动物路线、温带示意气候、二维天空事件、当日去重仅页面内有效。未接业务记录、长期生长、真实天气及声音。后续候选 E9 空间声场，待手机长时复核动物绘制和交互成本。

## 云岛第八轮 E9–E12 岛后与月夜
- 基线 `bf7639b`，只改 /island/ 独立样稿及交接文档。新增默认关闭的六路 Web Audio 环境音、树后花园、背面晶石岩洞、滴水涟漪、近景蛛网与叶石水材质、日期估算月相及池中月影。初次截图发现岩台边缘过于平直，改为底部收进岩层的不规则岩台，调高洞口机位并复拍。保留原有自由定轴。
- island/ 下的 explore.test.mjs、nature.test.mjs、quality.test.mjs、inspection.test.mjs、measure.mjs 通过。覆盖八种相位面积、两个参考日期、旋转及缩放声像、十次滴水、岩层接缝、三档索引及草尖四档风场。静态主岛精细、均衡、节能档分别为 901365、621031、585113 面。均衡较上轮增加约 5%，不等于帧时间变化。
- build.mjs 构建。设置 CHROMIUM_PATH=/usr/bin/chromium，explore.check.mjs 采集 12 张 360 × 640 样图，检查默认静音、六路声像及暂停增益。quality.check.mjs 通过三档切换、暂停恢复、减少动态与窄屏设置检查。listen.mjs 用相同声音引擎离线渲染 16 秒 24 kHz 双声道，峰值 0.078。explore.gallery.mjs 生成内嵌试听的图册。证据在本机 artifacts/E12、CozyDays-E9-E12.html、CozyDays-E9-E12-Gallery.html、CozyDays-Island.wav，未入库。
- 声音采用程序合成，月相按平均朔望月估计，星位及倒影为视觉近似。手机帧率、发热、耗电与实际听感待验证。下一批候选 E13 生活物件，沿用首页留白要求。

## 云岛 E12 月面修订
- 基于 `42d5934`。用户指出旧版弦月像贴纸。移除二维月盘和固定深色暗面，用 Three.js 球面网格、程序起伏、法线光照及偏向亮面的柔光绘制。月盘遮住后方星点，水面采用相同的入射光方向与独立水波。新增四种中间相位，保持旧预设顺序。
- 运行 island/ 下的 moon.test.mjs、explore.test.mjs、build.mjs，使用 `CAPTURE_DIR=artifacts/Moon SHOTS=wax,wane,crescent,waning,full,pool,waxPool,gibbous,late,dark CHROMIUM_PATH=/usr/bin/chromium node island/explore.check.mjs`。八种月相、四档缩放、两个参考日期、晴夜十张截图与音频回归通过。moon.gallery.mjs 对照上轮 artifacts/E12 截图，生成 CozyDays-Moon-Gallery.html。动态版 CozyDays-Moon.html 位于 artifacts/，均未入库。
- 亮面倾角、位置及水面反射为视觉模拟，无精确天文定位。独立预览之外未改动正式首页，真机复核仍待进行。

## 云岛 E15、E16 接入准备
- 基于 `df781ce`，当前本地分支 work。开发参数 `/?island=1` 复用现有三页与首页摘要，只给同源场景花位数、开花数、纪念花状态和可选水色。周期联动本次挂载默认关闭。未改数据结构、仓库、同步或默认首页。另有无数据的离线模拟版，见[接入方案](../../island/INTEGRATION.md)。
- Node 24 运行 island/link.test.mjs，覆盖 2080 种待办组合、纪念窗口、预测排除、授权和四季晴雨。隔离 Chromium 软件渲染运行 island/link.check.mjs，初测发现 Three.Color 混色方法错误，改用颜色加权后重测，通过快速添加、完成返回、三页导航、当天纪念花和周期授权开关。两次独立构建 build.mjs 与 build.mjs --demo 通过。link-demo.check.mjs 验证三组机位及水色切换。截图和离线包在 artifacts/，不入库。
- tsc --noEmit 与关闭云服务的 Vite 应用构建通过，存在体积警告，产物脚本未检出联调入口标记。未连接真实数据、部署或测真机。开发环境仍使用真实写入链，复测使用隔离配置。镜头物件动画、自然奇遇与成功操作的协调、多年保存和多账户回归尚未实施。

## 云岛 E16 待办手账
- 基于 `b24ebf6`，在当前 work 提交。开发入口通过同源手账对象协调 WorldFocusShell 和三维镜头，保留 TodoPage 编辑、分类、筛选和撤销。仅在今日完成保存成功且返回时开花数增长时经过花径。支持开书中途返回、静态模式和超时结束。原业务存储、同步和默认首页保持不变。
- `node island/journal.test.mjs` 覆盖开合反转、重复使用、远端变化、撤销和减少动态，`node island/link.test.mjs` 通过。构建 `node island/build.mjs --journal` 后以本地 Chromium 跑 journal.check.mjs，发现并修复树叶穿页、离线样稿控件被画布遮挡，复测按坐标点开、勾选、返回并检查六张关键帧。离线版仅含内存示例。
- link.check.mjs 初测受开发服务重载影响，关闭测试热更新后隔离软件渲染通过快速添加、编辑、完成、撤销、再次完成、浏览器返回、按钮返回、其他两页与授权开关。应用测试启用减少动态，镜头在离线版分帧验证。tsc --noEmit 和关闭云服务的 Vite 应用构建通过，存在体积警告。未部署、未测真机帧率或安卓手势。后续见[接入方案](../../island/INTEGRATION.md)。

## 云岛全局 UI 规划
- 基于 012b030，复查项目留存的首页、手账、场景截图和 WorldFocusShell、IslandStage、全局样式与功能页结构。发现铺满右页后地标消失，另外两页仍依赖固定背景。新规划先调整阅读态和共用控件，后做水岸、树后物件。仅改文档，未修改运行时代码。
- artifacts/CozyDays-UI.html 与 ui-check.png 是已有实景截图配示例排版的构图提案，不代表实装。Chromium 以页面内容加载，检查 360、390、768、1200 宽度无横向溢出及环境显隐。未测业务、真机、动态光影。规划与验收详见[全局界面规划](../../island/UI-PLAN.md)。
