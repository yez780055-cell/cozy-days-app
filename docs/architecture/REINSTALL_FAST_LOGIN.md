# Cozy Days 重装快速免登安全评估与演进方案（P2-1b）

> 评估日期：2026-11-30  
> 适用范围：Android Shell 3 (`com.littledays.app`, `https://localhost`) 与 Web/Pages (`https://yez780055-cell.github.io/cozy-days-app/`)

## 1. 问题定义与安全红线

用户在卸载重装 APK、清理应用数据或更换新设备后，本地 `localStorage` 会话令牌与 IndexedDB 缓存会被清空，重新输入邮箱 + 等邮件 + 输 6 位验证码摩擦较高。

**绝对红线（严禁采用）：**
- **严禁使用裸设备码白名单直接免密签发会话**（包括 `ANDROID_ID`、`x-device-id`、IMEI、MAC、OAID 或本地生成持久化 UUID）：
  1. **可伪造与重放**：设备标识属于静态公开或低熵值，任何获知该值的客户端均可直接冒充成员登录并读取双人共享记录（生理期、纪念日）及私人待办。
  2. **无硬件持有证明**：缺乏非对称私钥签名与单次随机挑战（Challenge），无法防御中间人重放或设备转让/二手回收后的越权访问。
  3. **难以审计与吊销**：设备码既非用户主权凭据，也无法像密钥或会话一样按凭据粒度精确吊销。
- **严禁将 Refresh Token / 密码明文写入外部公共存储**（如 Android 共享目录、下载目录、SD 卡或未加密备份文件）。

---

## 2. 推荐分阶段安全方案

### 阶段一（立即可用，已在 P2-1b 落地）：邮箱 + 密码 + 系统密码库自动填充
- **机制**：P2-1b 已在 `CloudGate` 与 `CloudAccount` 落地标准 `autoComplete="username"` / `"current-password"` / `"new-password"` 表单，复用 CloudBase `POST /auth/v1/signin` 与 `PATCH /auth/v1/user/password`，忘记密码无痛回退邮箱验证码。
- **重装体验**：
  - Web/iOS/桌面端由浏览器密码管理器 / iCloud Keychain 自动填充；
  - Android 端由系统自动填充框架（Google Password Manager / 厂商密码本 / Bitwarden 等）弹出生物识别一键填充，无需等待邮件验证码。
- **安全边界**：凭据由操作系统级加密密钥库管理，应用不自行持久化明文密码；会话仍受 CloudBase Refresh Token 轮换与 401 暂停保护。
- **前置条件**：确认 CloudBase 控制台已开启“用户名密码登录”，若经 Cloudflare Worker 代理使用设密功能需同步部署含 `PATCH /auth/v1/user/password` 白名单的 Worker。

---

### 阶段二（长期最优目标）：Android Credential Manager + Passkey（WebAuthn / FIDO2）

#### 2.1 架构原理
Passkey 基于 FIDO2 / WebAuthn 非对称公钥体系：
1. **私钥不出安全域**：私钥生成并保存在 Android Credential Manager（同步至用户端到端加密的 Google/系统密钥库）或浏览器平台认证器，每次使用必须通过本地生物识别（指纹/面容）或设备锁屏解锁。
2. **重装后自动存在**：卸载重装 APK 不会清除系统 Credential Manager 中的 Passkey；重装后打开登录页点击「指纹/面容一键登录」，系统直接拉起已关联 `com.littledays.app` 与 RP ID（Digital Asset Links `assetlinks.json` 校验）的 Passkey。
3. **无密码、防钓鱼、可吊销**：每次登录由服务端签发一次性随机 `challenge`（短 TTL，如 120 秒），客户端用私钥对 `(challenge, rpId, origin)` 签名，服务端校验签名与计数器后才签发正式会话；支持按 `credentialId` 单独吊销。

#### 2.2 与当前 Cozy Days 架构的集成路径（需新增受控后端能力）
当前 CloudBase HTTP Auth v1 原生支持邮箱验证码与密码登录，但**不直接内置 WebAuthn RP 验签端点**。若后续推进 Passkey，需要一条最小、可审查的受控后端链路：

```mermaid
sequenceDiagram
  participant App as Android / Web 客户端
  participant CM as Android Credential Manager / WebAuthn
  participant RP as 受控 Passkey 验签服务 (CloudBase 云函数)
  participant Auth as CloudBase Auth 自定义登录

  App->>RP: POST /passkey/login/options (无凭据或邮箱提示)
  RP-->>App: challenge (120s TTL) + rpId + allowCredentials
  App->>CM: getCredential(publicKey options)
  CM-->>App: assertion (authenticatorData, clientDataJSON, signature)
  App->>RP: POST /passkey/login/verify (assertion)
  RP->>RP: 校验 challenge 单次消费 + origin/rpId + 公钥验签 + signCount
  RP->>Auth: 签发对应 userId 的受控 Custom Ticket
  RP-->>App: ticket
  App->>Auth: POST /auth/v1/signin/custom (custom ticket)
  Auth-->>App: access_token + refresh_token
```

#### 2.3 Android Shell 3 落地前置清单
1. **Digital Asset Links 与原生 Origin 校验**：在正式站根域发布 `/.well-known/assetlinks.json`，绑定 `com.littledays.app` 与现役 APK 签名证书 SHA-256 指纹（严禁更换证书）；服务端 RP 校验 `clientDataJSON.origin` 时，除 Web 正式站 Origin 外，必须严格白名单校验 Android 原生 Origin 格式 `android:apk-key-hash:<base64url(sha256_cert)>`。
2. **原生插件封装**：在 Android Shell 3 引入 `androidx.credentials:credentials` 与 `credentials-play-services-auth`（需升级 APK 壳版本并走完整 APK 签名与真机验收，不属于普通网页热更范围）。
3. **CloudBase 后端表与云函数**：新增 `passkey_credentials`（存 `user_id`, `credential_id`, `public_key`, `sign_count`, `device_label`, `created_at`）与一次性 `passkey_challenges` 表；注册 Passkey 必须要求当前已通过邮箱验证码/密码登录的有效 JWT；云函数仅通过 CloudBase Custom Login 签发受控票据，不暴露管理员密钥给客户端。
4. **国产无 GMS 机型兜底**：部分未预装 Google Play Services 的 Android 机型无法使用 GMS Passkey 提供方，此时自动无缝回退至阶段一的「系统密码库自动填充」或「邮箱验证码」，不阻断登录。

---

## 3. 方案对比与决策建议

| 方案 | 重装免登体验 | 安全等级 | 是否需要重建 APK / 改服务端 | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| **裸设备码白名单免密** | 自动登录 | 极低（可伪造/越权/难吊销） | 需改服务端 | **严禁采用** |
| **邮箱+密码 + 系统密码库自动填充** | 生物识别一键填充，1 步登录 | 高（系统密钥库加密 + 服务端验密） | **无需重建 APK**（P2-1b 已落地前端与代理契约） | **当前主力方案，立即启用** |
| **Android Credential Manager + Passkey** | 指纹/面容零输入一键登录 | 极高（FIDO2 非对称私钥 + 防钓鱼） | 需新增 `assetlinks.json`、受控验签云函数与新 APK 壳版本 | **下一阶段 APK 升级窗口期推进** |
