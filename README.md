# 跨平台文本编辑（editor）

Tauri 2 + Vue 3 + TypeScript 的 Windows / Android 本地文本编辑软件。
需求来源：`docs/prd/跨平台文本编辑软件-PRD-v1.md`；工程规范：`AGENTS.md`。

## 当前状态

US-001 项目脚手架完成：双平台空壳可启动，首页为占位页，并带 Intl.Segmenter 能力自检。

US-002 文件访问抽象层完成：`src/file/adapter.ts` 定义接口与错误；Windows 用官方 dialog/fs 插件，Android 用 `tauri-plugin-android-fs` 31.0.1（SAF）。Windows 打开/写回/新建保存与 Android 真机（打开、新建、应用重启、设备重启、授权失效兜底）均已验证；单测 20 个通过。

US-003 txt 编辑完成：CodeMirror 6（精确版本锁定）、严格 UTF-8、新建/打开/保存/未保存提示；1MB 样例 Windows 34–246 ms、Android 真机 30 ms。样例见 `tests/samples/txt/`。

US-004 Markdown 编辑与预览完成：CodeMirror 6 编辑 + markdown-it 15.0.3 预览，编辑/预览切换，标题、列表、代码块、表格渲染；保存源码与编辑内容一致。样例见 `tests/samples/markdown/`。

US-005 docx 浏览完成：mammoth 1.13.1 解析中文、多级标题、列表、表格与内嵌图片；损坏 docx / 旧 .doc 给出明确提示。样例与生成脚本见 `tests/samples/docx/`。

US-006 docx 基本编辑与保存完成：Tiptap 2.27.3（10 个包精确同版本）编辑，docx.js 导出；首次保存确认、往返测试、同一份 0.83 MB 样例的编辑态内存峰值已记录。

US-007 xlsx 导入与浏览完成：ExcelJS 4.4.0 读取多 sheet/中文/公式/合并/样式，转 Univer 1.6.3 快照并以只读方式浏览；SUM/AVERAGE/IF 结果与 Excel 一致。样例见 `tests/samples/xlsx/`。

US-008 xlsx 编辑与保存完成：Univer 编辑 + ExcelJS 导出，新建空白 xlsx、往返保存、WPS 实开；图表/透视表等高级特性用 JSZip 检测并在导入/保存时提示将丢失。

US-009 PDF 浏览完成：pdfjs-dist 6.5.438（legacy）渲染多页中文 PDF，翻页/页码跳转/缩放；worker 作为独立 asset 在 build 产物中验证；加密/损坏文件提示明确；Windows 与 Android 真机（HONOR MTN-AN00 / Android 16）均通过。样例见 `tests/samples/pdf/`。

US-011 pptx 简化浏览完成：JSZip 解析 OOXML，按 sldIdLst 定页序、slide rels 关联图文；「简化视图」标注与提示条；PptxGenJS 4.0.1 生成样例；损坏/旧 .ppt 提示明确；Windows 与 Android 真机均通过。样例见 `tests/samples/pptx/`。

US-013 Word → Markdown 另存完成：turndown + GFM，图片导出为同名文件夹并用相对路径引用；Markdown 预览解析相对图片；Windows 与 Android（含图导出/预览）均已通过。

US-014 异常路径与体验统一完成：>50MB/扩展名/IO/SAF 失效统一文案，四种格式未保存关闭拦截；C1 模式分离结论为不实施；双端走查 A1–A4/B1–B5/C1–C7 全部关闭，D1–D5 按已知限制记录。

Android 验证方式：**真机 + adb**（不使用模拟器）。

## 环境准备（Windows 开发机）

### 1. Node.js

安装 Node.js LTS（本项目实测 Node 22.14 + npm 10.9）。

```
node -v
npm -v
```

### 2. Rust 工具链

安装 [rustup](https://rustup.rs/)，使用 **MSVC** 工具链（GNU 工具链不受支持）：

```
rustup default stable-msvc
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

### 3. Visual Studio C++ Build Tools（MSVC）

安装 “Visual Studio Build Tools 2022”，勾选 **使用 C++ 的桌面开发** 工作负载即可，
右侧组件保留 **MSVC v143** 与 **一个 Windows SDK**（本机为 Windows 11 SDK 22621），
取消 ARM64 工具与额外 SDK 版本，以便控制体积。

### 4. WebView2 Runtime

Win10/11 通常已内置；缺失时安装 Microsoft Edge WebView2 Runtime。

### 5. Android 开发环境

1. 安装 Android Studio（含 SDK Manager），或单独安装 Android SDK。
2. 用 SDK Manager 安装：Android SDK Platform、Platform-Tools、Build-Tools、NDK (Side by side)、Command-line Tools。
3. 设置环境变量（用户级即可，重开终端生效）：

```
ANDROID_HOME   = <Android SDK 目录>
NDK_HOME       = <ANDROID_HOME>\ndk\<已安装的 NDK 版本>
Path 追加      = %USERPROFILE%\.cargo\bin;<ANDROID_HOME>\platform-tools;<ANDROID_HOME>\cmdline-tools\latest\bin
JAVA_HOME      = <JDK 17 目录>
```

4. 连接 Android 真机（本项目固定使用真机 + adb，不使用模拟器）：

   1. 手机开启“开发者选项 → USB 调试”，用数据线连接电脑，并在手机上允许调试。
   2. 确认设备在线：

```
adb devices
```

   3. `npm run tauri android dev` 会自动部署到在线真机。

NDK 版本说明：tauri-cli 2.13 的缺省 NDK 为 29.x，但未强制校验；本项目实测 28.2.13676358
（r28c）可用。若 Android 构建因 NDK 报错，改装 27.0.12077973 并把 `NDK_HOME` 指向它。

## 常用命令

```
npm install                # 安装依赖（据 package-lock.json 精确还原）
npm run tauri dev          # Windows 开发运行
npm run tauri android dev  # Android 开发运行（需真机在线，adb devices 可见）
npm run typecheck          # TypeScript 类型检查
npm run test               # Vitest 单测
npm run lint               # ESLint
npm run format             # Prettier 格式化
npm run tauri build        # Windows 打包
```

## 目录结构

```
src/
  main.ts / App.vue        入口与根组件
  pages/Home.vue           首页（占位 + 能力自检）
  env/capabilities.ts      运行时能力检测与 Intl.Segmenter polyfill
  file/                    文件访问层（US-002 起）
  converters/              格式转换层（US-003 起）
  editors/                 各格式编辑器（US-003 起）
src-tauri/                 Tauri 工程（Rust）
tests/                     Vitest 单测
docs/prd/                  PRD
```

## Android 构建（Gradle）配置

以下配置已入库，换机器时可复现：

- **并发与缓存**：`src-tauri/gen/android/gradle.properties` 已提交 `org.gradle.workers.max=2`、`org.gradle.caching=true`、`kotlin.incremental=false`（4 GB 机器避免 AAPT2 超时；Kotlin 增量缓存跨 C:/E: 盘会报 different roots）。configuration cache 使用模板默认的 `org.gradle.configuration-cache=true`。
- **国内镜像**：仓库内 `docs/gradle/init.gradle` 为阿里云优先的 Gradle init 脚本。安装到本机：
  ```
  Copy-Item docs/gradle/init.gradle "$env:USERPROFILE\.gradle\init.gradle"
  ```
  该文件不随 Gradle 缓存分发，换机器需重新复制。
- **Gradle 发行包缓存**：wrapper 使用 9.9.2。官方源下载超时时，可从腾讯镜像预下载 `gradle-9.9.2-bin.zip`，放到 `%USERPROFILE%\.gradle\wrapper\dists\gradle-9.9.2-bin\<hash>\` 后重试；该缓存仅存在于本机，不入库。
- Maven 依赖由上面的 init 脚本走镜像；首次构建仍需联网。

### Rust 编译缓存（sccache）

4 GB 机器上建议安装 [sccache](https://github.com/mozilla/sccache)，Android debug APK 冷构建可明显加速（基准见 `docs/notes/2026-12-10-apk-构建加速.md`）：

1. 将官方预编译 `sccache.exe` 放入 `%USERPROFILE%\.cargo\bin`。
2. 设置用户环境变量后重开终端：
   ```
   RUSTC_WRAPPER=sccache
   SCCACHE_DIR=E:\sccache
   SCCACHE_CACHE_SIZE=30G
   ```
3. 用 `sccache --show-stats` 确认 `Cache hits (Rust)` 增长。

`src-tauri/Cargo.toml` 的 `[profile.dev]` 固定 `debug = 1`（只保留行号级调试信息），兼顾构建速度与体积。

## 资源限制（4 GB 内存开发机）

- Rust 并行编译限制为 2：已设置用户环境变量 `CARGO_BUILD_JOBS=2`；已打开的终端需重开生效，也可临时写成 `CARGO_BUILD_JOBS=2 npm run tauri dev`。
- 每次构建/运行结束后清理残留进程（`editor.exe`、`cargo.exe`、所属 `msedgewebview2.exe`）。
- **不要同时进行 Windows dev 与 Android 构建**，先停掉一端并确认进程退出后再启动另一端。
- Android 验证固定使用真机 + adb，不使用模拟器。

## 依赖与版本约定

- package.json 使用精确版本（不带 `^`/`~`），并提交 `package-lock.json`；Rust 侧提交 `Cargo.lock`。
- 所有 `@univerjs/*` 包在 US-007 统一以同一版本引入。
- TypeScript 锁在 6.0.x：typescript-eslint 当前要求 `<6.1`，待其支持后升级。
