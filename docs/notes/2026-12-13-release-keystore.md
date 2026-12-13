# 2026-12-13 Android release 签名与真机冒烟

## Keystore

- 路径：**E:\keys\editor-release.jks**（项目目录之外，未入 Git）
- 别名：`editor`；类型 PKCS12；RSA 2048；有效期 10000 天
- 证书 SHA-256：`51:0C:D6:6E:63:D2:68:B2:39:E4:F7:5B:AB:5D:B0:59:6A:65:90:DF:24:02:5E:C1:E8:72:64:30:28:9D:7D:BC`
- **口令不记录在本文档**，写在 `src-tauri/gen/android/keystore.properties`（本地文件，已 gitignore）。

## 忽略规则

- `src-tauri/gen/android/.gitignore`：`keystore.properties`、`*.jks`、`*.keystore`
- 根 `.gitignore`：同上（兜底，防止 keystore 被拷进仓库）
- `git check-ignore` 验证：`keystore.properties` 命中 gen/android/.gitignore；`fake.jks` 同时命中两处规则。

## 构建配置

- `app/build.gradle.kts`：读取 `rootProject.file("keystore.properties")`，仅当文件存在时创建 `release` signingConfig 并挂到 release buildType；文件缺失时退回未签名构建，不阻塞 CI/他人拉取。
- `gradle.properties`：`org.gradle.jvmargs` 由 2048m 降到 **1536m**（4 GB 机器上 rustc 与 Gradle 叠加会逼近上限）。

## 构建与验签

- 命令：`npx tauri android build --apk --target aarch64`（全 ABI 构建在 4 GB 机器上耗时过长且内存吃紧，本次只出 arm64）。
- 产物：`src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`，**实际仅含 `lib/arm64-v8a`**（目录名带 universal 是 Tauri 的固定输出路径）。
- `apksigner verify --print-certs`：证书 DN 与 keytool 一致，SHA-256 摘要 `510cd66e…9d7dbc` 与 keystore 指纹一致。
- `apksigner verify --verbose`：**v2 scheme: true**（v1 false，minSdk 24 无需）。
- 生产资产检查：`dist/assets` 中无 `__e2e`、无 `__univerAPI`。

## 真机冒烟

（待补：解锁后安装启动、首页截图、SAF 打开入口）

## 备份提醒

**必须离线备份 `E:\keys\editor-release.jks` 与 `keystore.properties` 中的口令**。keystore 丢失或口令遗忘后，无法对已发布应用做升级签名，只能更换包名重新发布。建议放到密码管理器 + 离线介质各一份，且不要与代码仓库放在同一磁盘以外的公共位置。

## 状态

- 签名与验签通过；产物仅 arm64；真机冒烟待执行。
