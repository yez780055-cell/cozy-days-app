# 历史工作流退役与 Shell 2 冻结盘点（2026-11-30）

> 本文档记录 P1-02 与一次性历史工作流的依赖盘点、退役依据、恢复办法及 `shell2` 退役前置条件。执行基准提交：`fbf9be40d7ac59d6891f50d267ca14cb5804ffb4`。

## 一、已安全退役的一次性历史工作流

依据 `ISSUE_LEDGER.md`（长期收敛：历史 workflow 须无当前调用、制品/哈希/证书/来源长期留存、恢复责任明确才退役），以下 2 个一次性工作流已于本批次从 `.github/workflows/` 移除：

| 工作流文件 | 原用途 | 依赖核查 | 历史执行与留存证据 | 恢复方式 |
| --- | --- | --- | --- | --- |
| `.github/workflows/android-draft-archive.yml` | 一次性将 2026-10-24 `v0.2.1-android.1` APK 归档至 Draft Release | 仓库内无任何 workflow / script / test 调用；仅监听历史分支 `ops/android-draft-archive` 与手动触发 | Run `40104811391`（2026-10-24 成功）；Draft Release `v0.2.1-android.1` 已长期留存 `cozy-days-v0.2.1-android.1.apk`（`sha256:ccfbc5fa6e98ea442cbc13736039415d9337db24a00cec7f54787e645ca1639a`）、`certificate.txt`、`release.json`、`SHA256SUMS`、`final-validation.json`、`android-api35-upgrade-evidence.zip` | `git show fbf9be4:.github/workflows/android-draft-archive.yml` |
| `.github/workflows/android-device-test.yml` | 一次性在 `release/android-delta-3` 分支为固定基线 `8e8dac775a6b95aa03e3d422b3a0187f10d3dee5` 签名 `app-release-androidTest.apk` | 仓库内无任何 workflow / script / test 调用；引用 `environment: android-release` 全部 4 个签名 Secrets，留在 `main` 仅增加维护面 | Run `44932335116`（2026-11-21 成功）；正式包已发布为 `v0.2.3-android.3`（Shell 3） | `git show fbf9be4:.github/workflows/android-device-test.yml` |

以下现役工作流全部保留：`verify-pr.yml`、`deploy-pages.yml`、`android-web-auto.yml`、`android-web-publish-retry.yml`、`android-web-release.yml`、`android-apk.yml`、`android-delta-tests.yml`、`full-regression.yml`。

## 二、Shell 2（P1-02）正式退役记录（2026-11-30）

2026-11-30 用户已确认两位成员所有已知 Android 设备均已升级至 `v0.2.3-android.3`（Shell 3，`versionCode = 3`）且已完成可验证备份，满足 2026-11-22 授权条款 6 全部前置条件。本批次已完成 `shell2` 发布入口正式退役：

1. **自动发布链路**：`.github/workflows/android-web-auto.yml` 仅发布 `shell 3`（当前最新 `android-web-shell-3-web-9`）。
2. **手动发布入口（已退役 shell 2）**：`.github/workflows/android-web-release.yml` 已将 `shell_code` 收敛为仅 `['3']`，脚本层拒绝 `shell 2` 新包签名。
3. **只读兼容与历史回归测试（继续保留）**：
   - `scripts/ci-plan.mjs` 与 `scripts/ci-plan.test.mjs` 保留只读基线解析函数测试。
   - `scripts/android-web-auto.test.mjs` 保留 shell2 标签隔离断言。
   - `tests/cloud-reconcile.spec.ts` 保留 `git show android-web-shell-2-web-9:src/data/cloudStore.ts` 历史旧端冲突保留测试。
4. **公开历史资产（永久保留，不删不改）**：
   - `android-web-shell-2-web-9`（公开稳定版）、`android-web-shell-2-web-8`（公开稳定版）及其签名包、manifest、证书与哈希。

## 三、Shell 2 退役前置核查清单（2026-11-30 已确认完成）

- [x] 已确认两位成员所有已知 Android 设备已升级至 `v0.2.3-android.3`（Shell 3，`versionCode = 3`）。
- [x] 已确认完成备份，不依赖清库或卸载。
- [x] 公开历史签名资产与标签完整保留，未覆盖或删除。
