# CloudBase 更新制品镜像

2026-12-01：用户授权核对已有上传、接入镜像流水线及远端 CI；不运行本地验证。正式更新入口、新 APK 构建与发布须后续单独批准。

固定环境 `vicarious-cardinal-d6c5m0ec4d9c0`，PG 桶 `cozy-days-updates`。公开 HTTPS 根地址：

`https://vicarious-cardinal-d6c5m0ec4d9c0.api.tcloudbasegateway.com/v1/storages/object/public/cozy-days-updates/`

首次镜像是 `shell-3/web-13/`，原始源码 `500f5adb13d4452aa782a89b4d750990e9f0c215`。目录中的 latest.json 是版本资产；根下 `shell-3/latest.json` 才是原生客户端读取的活动入口。本批流水线永不写活动入口。

## 验证与自动镜像

PR 的 CloudBase signed mirror verification 在镜像实现变化时，从已有 GitHub Release 下载原始字节，校验固定原证书、Manifest、COZ1 和全部内容寻址文件，再逐一匿名下载 CloudBase 文件核对长度及 SHA-256。实际结果以对应 CI 及 evidence artifact 为准。

`cloudbase-update-mirror.yml` 手动运行默认只核对指定公开 shell 3 Release，不上传。自动路径由 `android-web-auto.yml` 在 GitHub 发布与匿名复核成功后调用，且仅在仓库变量 `CLOUDBASE_UPDATE_MIRROR_ENABLED=true` 时开启。当前不配置该变量，默认关闭。

将来启用前，在 GitHub Environment `cloudbase-updates` 设置 Secret `CLOUDBASE_UPDATES_API_KEY`；使用指定 CloudBase 环境的官方 API Key，按实际能力收紧权限。此凭证可能具有环境管理权限，须用户批准创建并亲自配置，不复制本机 CLI 登录态，不提交凭证或在聊天中收集。CLI 固定 `@cloudbase/cli@3.9.5`。官方说明：<https://docs.cloudbase.net/cli-v1/login>、<https://docs.cloudbase.net/en/cli-v1/storage>。

自动路径仅补缺失对象，不使用 upsert，已有字节不一致立即失败并保留现场。上传后匿名下载核对所有字节；断点使用官方 resumable 上传（runner 失效后断点缓存不保证保留）。镜像故障会使镜像作业失败，但已完成的 GitHub 发布保持原样。修复可通过重新运行原发布任务恢复，不能改写公开历史制品。

## APK 迁移依赖

当前 `OnlineWebUpdates` 已实现非空 `BuildConfig.WEB_UPDATE_ROOT` 时从 `shell-<VERSION_CODE>/latest.json` 发现版本。`DeltaWebUpdates` 继续从同版本目录获取已签 Manifest 和 file-*，完整包与回滚逻辑保留。已有 APK 内配置无法通过网页内容修改。

新 APK 需要递增 versionCode，并用原证书签名；其 shell 数与包内签名 shell 必须一致，因此 shell 3 制品不能直接给 shell 4 使用。现有自动规划器和打包流程锁定 shell 3，本批保持其协议，尚未声明 shell 4 可发布。

正式迁移另批处理：先批准新的 shell 和兼容发布规则，扩展现有打包/验证/ART 流程，配置 HTTPS 更新源，远端构建并完成设备升级与增量/完整包/失败回滚验收，然后才批准活动入口。不能把本批镜像完成当成现有 APK 已切换云端下载。

网络核验采用原生 HTTPS 直连（忽略代理环境变量），1 MiB Range 分段、每段 45 秒和最多三次传输尝试、四个只读下载 worker。严格要求 206、精确 Content-Range、段长度及完整 SHA-256；TLS 校验保持开启。CI 首轮网络中断记录见台账。

2026-12-01 进展：web-13 的46项完整字节/签名已通过远端验收（46552558389）；PR #43 已合并6cf6c0c。用户已批准并开启镜像变量，配置180天环境Key（2027-05-30 09:37北京时间到期），原始密钥只经进程内存写GitHub Secret。web-14在GitHub已公开；镜像在Secret注入处失败，当前补齐每一层workflow_call声明与具名传递，尚未宣称web-14镜像成功。官方嵌套规则：https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows 。

定点恢复：手动运行 CloudBase immutable update mirror，指定已有公开 tag；默认 upload=false 只核验。只有批准补传时才设置 upload=true，恢复该版本原字节后补缺，不更新活动入口。自动调用使用 from_artifact=true，避免从触发事件推断来源。
