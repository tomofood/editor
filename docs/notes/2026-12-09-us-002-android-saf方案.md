# US-002 Android SAF 实现方案（待定）

## 决定

2026-12-09 用户确认采用 **方案 A**（`tauri-plugin-android-fs` / `tauri-plugin-android-fs-api`，均 31.0.1），并要求调用只出现在 `src/file/adapter.android.ts`，真机验证重启后的持久化授权行为。PRD US-002 notes 已记录。

## 现状

- `src/file/adapter.ts`：FileAdapter 接口、句柄/错误类型、句柄持久化策略已定义。
- `src/file/adapter.desktop.ts`：Windows 端用官方 `@tauri-apps/plugin-dialog` + `@tauri-apps/plugin-fs` 实现，8 个单测通过。
- Android 端未实现：Tauri 官方没有 SAF 插件；`plugin-fs` 只接受普通路径，无法读写 `content://` URI。

## 方案 A：引入社区插件 tauri-plugin-android-fs

- 能力：SAF 打开/创建/读写 + takePersistableUriPermission。
- 优点：工作量小、成熟度较高、直接满足“重启后授权失效有兜底”。
- 代价：属于 PRD §3 清单之外的第三方依赖，按 AGENTS.md 红线须先经用户确认；需锁定版本并审查许可证（MIT）。

## 方案 B：自研本地 Kotlin SAF 插件

- 在 `src-tauri/gen/android` 内用 Kotlin 实现 `@TauriPlugin`（ActivityResultContracts.OpenDocument/CreateDocument、ContentResolver 流、持久化权限），Rust/JS 侧只做薄封装。
- 优点：零第三方依赖，完全可控。
- 代价：Kotlin + Rust + JS 三层代码，需真机验证授权拒绝、重启失效、取消等路径；工作量明显大于方案 A。

## 建议

先用方案 A 快速打通，适配层隔离第三方 API，后续可替换为方案 B。**需用户确认后才能安装该依赖。**

## 其余验收待办

- Windows：真实对话框手工走查（打开/保存/取消/无权限）。
- Android：真机 + adb；当前 `adb devices` 无设备在线，需连接后验证。
