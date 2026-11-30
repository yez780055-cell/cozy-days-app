# Cozy Days 备份逻辑格式解耦与可校验分卷/附件方案评估（P2-3）

> 评估日期：2026-11-30  
> 适用范围：Web / GitHub Pages / Android Shell 3 备份与恢复系统（`src/data/backupModel.ts`、`src/data/backup.ts`、`src/data/recoveryArchive.ts`、`BackupFilePlugin.java`）

## 1. 当前格式约束与瓶颈

当前备份格式（v1 / v2，[backupModel.ts](file:///d:/AAAAA/xlmu/cozy%20days/src/data/backupModel.ts)）实现了无损 JSON 往返校验、双库中断恢复日志（`restoreJournal`）、替换前自动留存（`previousBackup`）与同步恢复材料保留，但存在两项结构性约束：

1. **逻辑格式与物理库版本硬耦合**：
   - `decodeBackup()` 强校验 `databases.littleDays === 4 && databases.period === 1`。
   - 一旦未来本地 IndexedDB 仅因索引调整或新增表而升版（如 `littleDays: 5`），哪怕业务记录结构完全兼容，历史 v1/v2 备份也会被误判为不兼容。
2. **20 MB 单 JSON 文件上限与内存峰值**：
   - `maxBackupBytes = 20 * 1024 * 1024` 限制了单文件 JSON 体积。
   - 体积增长主要由两类数据驱动：
     - 纪念日背景照片（当前为 Base64 Data URL，单张上限约 600 KB，约 30 张以上照片即逼近 20 MB，且 Base64 膨胀约 33%）；
     - 长期累积的同步恢复材料（`recovery` 含冲突快照与归档）。
   - 在移动端 WebView 中，单次 `JSON.stringify()` + `file.text()` + `JSON.parse()` 同时持有三份全量字符串副本，超 20 MB 易触发 OOM 闪退。

---

## 2. 方案设计一：逻辑格式（v3）与物理库版本解耦

### 2.1 核心原则
- **导出元数据与兼容性判据分离**：
  - 引入独立的 `logicalSchema: number`（初始为 `1`，仅在业务记录语义发生不兼容变化时递增）；
  - 物理库版本 `databases: { littleDays, period }` 降级为诊断元数据（`sourceDatabases`），**不再作为导入拒绝条件**。
- **保留旧版 v1 / v2 只读兼容**：
  - `decodeBackup()` 保留对 `version: 1 | 2` 的全部既有校验与迁移适配（将 v1/v2 归一化为内部 `LogicalBackup`）；
  - 不静默丢弃未知字段（`unknown` 属性原样透传），保留 52 位云端 ID 与原始 `createdAt`/`updatedAt`。

### 2.2 迁移管线
```mermaid
flowchart LR
  V1["旧版 v1 JSON"] --> Adapt["normalizeToLogicalBackup()"]
  V2["现役 v2 JSON (含 recovery)"] --> Adapt
  V3["新版 v3 Bundle / 分卷"] --> Verify["Manifest + SHA-256 校验"] --> Adapt
  Adapt --> Validate["业务结构与历法/引用校验"]
  Validate --> Tx["Web Lock + restoreJournal 原子写入"]
  Tx --> PostCheck["事务后重校验 + 缓存失效自动续接"]
```

---

## 3. 方案设计二：可校验分卷与内容寻址附件（突破 20 MB 上限）

### 3.1 包结构（`.cozybackup` 或多文件分卷目录）
采用标准无压缩/轻压缩归档包（ZIP Store 模式，避免流式解压内存爆炸，且跨平台原生工具可检视），结构如下：

```text
cozy-days-backup-<timestamp>.cozybackup (ZIP, store-only)
├── manifest.json                 # 清单：format, version=3, logicalSchema=1, 总记录数, 所有分卷与附件的 sha256 & bytes
├── parts/
│   ├── records-001.json          # 业务记录分卷（单卷上限 <= 4 MiB），纪念日 backgroundImage 改为 blobRef
│   ├── records-002.json          # 超量记录自动续卷
│   └── recovery-001.json         # 可选同步恢复材料与已解决冲突归档（按需分卷）
└── blobs/
    ├── <sha256-a>.webp           # 去重后的原始二进制图片字节（比 Base64 直接省 ~25% 体积）
    └── <sha256-b>.jpg
```

### 3.2 安全边界与完整性校验
1. **单文件 / 总量硬上限（防 ZIP 炸弹与 DoS）**：
   - `manifest.json` 上限 2 MiB；单个 JSON 分卷上限 4 MiB；单个图片附件上限 512 KiB（且验证魔数仅允许 `image/jpeg` / `image/png` / `image/webp`）；总包大小上限可安全提升至 **200 MiB**（支持 300+ 张纪念日照片与完整恢复归档）。
   - 严禁路径穿越（拒绝 `..`、绝对路径、符号链接与非白名单前缀），拒绝未在 `manifest.json` 登记的冗余条目。
2. **两阶段导入与中断回滚保留**：
   - **阶段 1（只读预检，零库写入）**：流式读取 `manifest.json`，逐个分卷/附件计算 SHA-256 并比对清单摘要与字节数；任一分卷缺失、损坏或超限立即拒绝导入，原数据库毫发无损。
   - **阶段 2（受锁原子落库）**：通过 Web Lock 获取独占访问后，写入 `restoreJournal`（本地双库模式），按分卷写入记录与附件并在最后一个事务原子更新 `restoreRevision`、清除 `restoreJournal`；任何中途异常或杀进程重启，仍由既有 `withDataAccess()` 检测到残留 `restoreJournal` 自动回滚至导入前原状。
3. **兼容小体积场景（零体验退化）**：
   - 当导出总体积 ≤ 15 MiB 且无大量附件时，继续默认支持导出单文件 v2 JSON（兼容老习惯与纯文本审阅）；超过阈值或用户选择「分卷附件包」时自动切换为 v3 可校验分卷包。

---

## 4. 平台适配与分阶段落地建议

| 阶段 | 范围 | 依赖与风险 |
| :--- | :--- | :--- |
| **P2-3（本批已落地）** | 恢复自动闭环协调器（事务后重校验 + 推进当前页 `loadedRevision` + 自动清理 `todoUndo`/`pageSession` + `restoreEpoch` 无刷新续接 + 替换前备份立即可下载），保留跨标签页并发保护。 | 零外部依赖，零 schema 变更，完全兼容 v1/v2 备份与既有回滚机制。 |
| **后续专项（v3-A）** | 前端新增逻辑格式 `logicalSchema` 与 ZIP Store 流式读写器（纯 TypeScript，不引入重型运行时依赖），导入入口同时支持 `.json`（v1/v2）与 `.cozybackup`（v3）。 | 需补全大容量合成压测（如 30 MB+ 合成照片集）与中断回滚测试，走 `ci:full`。 |
| **后续专项（v3-B）** | Android `BackupFilePlugin.java` 新增流式 SAF 读写通道（避免经过 WebView Base64 桥接传递大字符串）。 | 涉及 Android 原生 Java 变更，需配合 APK 升级窗口期与原生 ART/真机验收。 |
