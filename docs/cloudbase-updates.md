# CloudBase 轻量更新镜像

## 当前布局

固定环境 vicarious-cardinal-d6c5m0ec4d9c0、PG桶 cozy-days-updates，公开根地址：
https://vicarious-cardinal-d6c5m0ec4d9c0.api.tcloudbasegateway.com/v1/storages/object/public/cozy-days-updates/

- objects/file-<SHA256>：跨版本共享的内容对象，同哈希只保存一份。远端存在时完整读取并核对长度与 SHA-256，正确则复用；不一致立即停止，不覆盖。
- shell-3/web-<N>/web-manifest.json 与 web-manifest.sig：保持 GitHub 原始签名字节。
- 同目录 latest.json：保留原 schema/shell/web/bytes/sha256，增加 objectLayout=sha256-v1 标记。此标记只选择固定对象目录，不接受任意URL。
- 同目录 provenance.json：每版本独立来源描述。

CloudBase 上传清单是上述共享对象与四个元数据文件的明确白名单。禁止将完整 .cozyupdate、download.html 或整个版本目录复制到 CloudBase。历史 web-13 的完整包与历史资产保留，不删除或覆盖。

首次共享池迁移：先检查当前版本、基线版本及已知 web-13 旧目录下的同哈希对象，完整校验后使用官方 storage objects cp 服务端复制，不重新上传这些对象字节。只有共享池及可复用旧目录均缺失的对象才上传。复制后再次匿名核对；所有写入均不使用 upsert。

## 手机端下载路径

已有正式 APK 默认仍走 GitHub；它的更新根地址属于原生 BuildConfig，网页内容不能更改。GitHub 更新源的旧行为保持兼容。

配置 CloudBase 根地址的新原生代码：版本发现读取 shell-<VERSION_CODE>/latest.json，增量元数据读取同 shell/web 版本目录，共享文件读取根下 objects/file-<SHA256>。无 objectLayout 的历史元数据仍读取原版本目录文件；未知布局拒绝。

完整包仅从固定地址兜底：
https://github.com/yez780055-cell/cozy-days-app/releases/download/android-web-shell-<shell>-web-<web>/Cozy-Days-Web-<shell>-<web>.cozyupdate

路径由受限 shell/web 推导，不信任云端提供的下载URL。GitHub重定向仍限既有 release-assets.githubusercontent.com / objects.githubusercontent.com 白名单，HTTPS、大小/时间/SHA-256和原证书COZ1校验保留。Manifest依旧先验签并绑定完整包身份，再复用/下载文件。准备失败才尝试完整包；激活、启动令牌/超时和失败回滚保持原流程。

此原生改造需要未来原证书签名新 APK 才会在设备生效；本批不构建或发布 APK。新 versionCode 与签名包 shell 的一致性仍须后续独立批准。本批永不写活动 shell/latest.json。

## 发布与凭证

GitHub保留完整包及全部原始资产，既有Pages→验证→签名→公开链后调用镜像。显式开关 CLOUDBASE_UPDATE_MIRROR_ENABLED 控制自动镜像；2026-12-01按用户新要求暂时关闭旧逻辑，待轻量流程验收后恢复。

环境级API Key通过每层具名workflow_call传递，仅镜像作业使用。GitHub Environment cloudbase-updates 的Secret名 CLOUDBASE_UPDATES_API_KEY；180天凭证到期为北京时间2027-05-30 09:37，密钥值未输出或本机持久化。

手动工作流默认只读verify；批准补传时 upload=true 并指定既有公开tag。普通上传用于新增对象，避开之前失败的TUS完整包路径；每个CLI操作3分钟有界，CloudBase子进程清除代理环境变量，不改系统代理。读端原生HTTPS直连，Range分段、有限传输重试、TLS与完整哈希核对保持开启。

## 验证与计量

按用户要求不做本地验证；PR运行远端对象复用/跨版本/零上传/错误哈希/完整包白名单用例，保留旧版本云端字节核验。Android ART覆盖新路由、共享对象、增量缺失/验签失败/坏哈希/断流/禁止云端重定向时的独立完整包兜底，以及完整包损坏后的稳定版本保护；既有WebBundles激活与回滚断言继续运行。

报告 artifacts/cloudbase-update-evidence/objects.json 分列 uploadedObjectBytes、uploadedMetadataBytes、reusedObjectBytes、copiedObjectBytes（服务端复制），以及每个已核验对象身份。上传字节统计为CLI已确认成功的制品有效载荷，不含HTTP头或失败重试流量；失败报告不能算上传验收完成。完整包上传量必须为0。

历史CI与传输失败、用户授权及后续实际结果见 ISSUE_LEDGER.md；不得把源码实现或模拟器通过称为已有手机已升级。
