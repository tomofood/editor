# AGENTS.md — 通用项目规则文件（当前用 CodeBuddy CLI）

> 本文件是仓库的通用项目规则入口，不绑定特定工具；当前由 CodeBuddy CLI 读取。
> 操作约定：新会话开始前先执行 `/init` 或先完整阅读本文件，再动手；需求细节以 PRD 为准。
> 本仓库根目录即项目根（`E:\editor`），文中相对路径均相对仓库根。

## 权威顺序

1. **PRD**（`docs/prd/跨平台文本编辑软件-PRD-v1.md`）是需求的唯一来源，定义功能范围与验收标准。
2. **本文件**定义工程规范、流程与红线。
3. 两者冲突时，按红线**停下记录并询问用户**，不得自行取舍或静默降级。

## 项目简介

跨 Windows / Android 的本地文本编辑软件：支持 txt、Markdown、docx、xlsx 的新建/浏览/保存，pptx 与 PDF 仅浏览（pptx 为简化视图），txt/Word/Excel 基本编辑，Word 另存为 Markdown。**Word→PDF 本期不做；PDF 与 pptx 新建/生成均已取消，不得实现。**

## 技术栈摘要

Tauri 2.x + Vue 3 + TypeScript + Vite；编辑与文档处理：**CodeMirror 6**（txt / Markdown 编辑）/ mammoth / docx.js / Tiptap 2 / ExcelJS / Univer 开源表格预设 / PptxGenJS / JSZip / pdfjs-dist / markdown-it / turndown；测试：Vitest。完整清单见 PRD §3。不引入任何 PDF 生成库。

## 文档位置

- PRD：`docs/prd/跨平台文本编辑软件-PRD-v1.md`（唯一需求来源，v1.1，含用户故事 US-001~US-014 与验收标准；US-010 已取消，编号保留不复用）。
- 开始前先通读 PRD，特别是 §2.2 非目标、§7 红线、§10 风险。

## 关键命令

- 开发（Windows）：`npm run tauri dev`
- 开发（Android）：`npm run tauri android dev`（真机 + adb，不使用模拟器）
- 首次生成 Android 工程：`npm run tauri android init`（未配置 script 时用 `npx tauri android init`，生成 `src-tauri/gen/android/`）
- 构建：`npm run tauri build` / `npm run tauri android build`
- 测试（全部）：`npm run test`
- 测试（单文件）：`npx vitest run tests/converters/docx.test.ts`
- 测试（按用例名过滤）：`npx vitest run -t "往返"`
- 类型检查：`npm run typecheck`

## 架构大图（详见 PRD §4）

三层，业务只依赖中间与上层接口：

- **UI 层（Vue）**：文件首页 / 各格式编辑器 / 预览器 / 转换入口。
- **转换层 `src/converters/`**：每种格式 `import(二进制)→内部模型→export`（docx↔HTML、xlsx↔表格快照、md→HTML 等），纯函数，不碰 DOM / 文件系统，输入输出全为内存数据。
- **文件访问层 `src/file/`**：唯一文件出入口，`FileAdapter` 接口（open/save/create/list）；Windows 用 Tauri fs+dialog，Android 用 SAF。平台差异只允许出现在 `file/` 与构建配置中。

docx 打开/保存链路示例：`FileAdapter.open → ArrayBuffer → converters/docx.import(mammoth→HTML) → Tiptap → converters/docx.export(内部模型→docx.js) → FileAdapter.save`。

## 目录速查（详见 PRD §5）

- `src/file/`：adapter.ts（接口/类型）、adapter.desktop.ts、adapter.android.ts
- `src/converters/`：txt / markdown / docx / xlsx / pptx / docxToMarkdown
- `src/editors/`：TextEditor / MarkdownEditor / DocxEditor / SheetEditor；`viewers/` 下 PdfViewer / PptxViewer
- `src/pages/`（Home 文件列表与新建入口）、`src/stores/`（当前文档状态、未保存标记）
- `src-tauri/`：tauri.conf.json / Cargo.toml / src / gen/android
- `tests/converters/`（单测）、`tests/samples/`（验收样例）

## 环境准备

Windows 开发机前置（Node LTS、Rust+MSVC、VS C++ Build Tools、WebView2、Android Studio+SDK+NDK+JDK）详见 PRD §9；US-001 需把步骤写入 README。

## 开发规范

- 按 PRD 用户故事 priority 顺序执行，一次只做一个故事。
- 每个故事完成：测试通过 → `git commit`（格式 `US-xxx: 标题`）→ 更新 PRD 中该故事的 passes/notes。
- Git：main 分支保持可用；每个故事可在独立分支开发后合入。
- 代码风格：ESLint + Prettier，TypeScript strict 模式。
- 路径写法：统一用**正斜杠 `/`** 与**相对路径**；禁止硬编码绝对路径（含盘符）。

## 通用验收基线（每个 US 隐含）

- TypeScript 类型检查通过（`npm run typecheck`）。
- Windows 端运行验证通过；涉及 Android 差异的故事**额外**需 Android 真机 + adb 验证，不能只验 Windows（2026-12-09 起固定真机，不使用模拟器）。
- docx / xlsx 必须通过"打开→改→保存→再打开"往返测试，测试样例取自 `tests/samples/`，不得依赖开发机个人文件。
- `tests/samples/` 需备齐：txt（UTF-8 中文 + 1MB 大文件）、md（表格/代码块/图片）、docx（中文+多级标题+列表+表格+内嵌图 + 损坏文件 + .doc 旧格式）、xlsx（多 sheet+公式+合并+中文 + 损坏文件）、pptx（≥3 页含图）、pdf（多页中文，仅浏览）。

## 禁止事项

- 不要引入 PRD §3 清单之外的第三方依赖（确有必要先说明理由并等确认）。
- 不要实现 PRD §2.2 非目标功能，尤其 Word→PDF 转换和 PDF 新建/生成。
- **US-010（PDF 新建）已取消：编号保留不复用，直接跳过，不得实现任何 PDF 生成能力。**
- **US-012（pptx 新建）已取消（用户 2026-12-12 确认）：编号保留不复用，直接跳过，不得实现任何 pptx 新建/生成能力；PptxGenJS 仅用于测试夹具。**
- 不要绕过 `src/file/` 的 FileAdapter 直接访问文件系统；平台分支只允许出现在 `file/` 目录与构建配置。
- 不要硬编码绝对路径、密钥或任何凭据。
- 不要在日志中输出文件全文内容。
- 不要使用 alpha/beta/nightly 版本依赖；所有 `@univerjs/*` 包版本必须一致。
- 版本规则：初始化时解析各库**当时最新稳定版**，写入 package.json 精确版本并提交 lockfile；不引入 Univer 商业包或 Server SDK。
- 不要跳过 PRD 定义的验收标准；docx/xlsx 必须通过往返测试。
- 库能力与 PRD 冲突时，停下记录并询问，不得静默降级。

## 开发红线

- 写第一个功能前，先完成 US-001：双平台空壳都能启动，验证 Tauri 2 + Vue + Univer 在两端 WebView 中可运行（含 Intl.Segmenter polyfill 验证）。
- 文件句柄类型、错误类型全局统一定义在 `src/file/adapter.ts`，禁止各处自定义。
- 转换层（`src/converters/`）保持纯函数：不碰 DOM、不碰文件系统，全部可单测。
- 测试样例集中在 `tests/samples/`，测试不得依赖开发机上的个人文件。
- Android 端每个涉及文件读写的故事都必须在真机 + adb 验证，不能只验 Windows；不得使用模拟器。

---

内容由 AI 生成
