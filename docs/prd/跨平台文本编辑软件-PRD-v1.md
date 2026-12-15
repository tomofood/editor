# 跨平台文本编辑软件 PRD v1.1

- 状态：Final（范围已经用户确认）
- 日期：2026-12-09
- 交付对象：opencode（AI 编程 agent）及人类开发者
- 项目根目录：`editor/`
- 配套文件：`AGENTS.md`（opencode 自动读取的项目入口文件，复制到 `editor/` 根目录使用）
- v1.1 变更：取消新建 PDF 功能（用户 2026-12-09 确认），PDF 仅保留浏览；agent 入口文件由 CLAUDE.md 改为 AGENTS.md；明确项目目录为 editor

---

## 1. 产品概述

一款运行于 **Windows 和 Android** 的本地文件编辑工具，支持 txt、Markdown、Word（docx）、Excel（xlsx）四类文件的新建、浏览、保存，PowerPoint（pptx）与 PDF 仅浏览；其中 txt / Word / Excel 具备基本编辑能力，并支持将 Word 文档另存为 Markdown。

- 目标用户：个人用户，本地单机使用
- 产品形态：离线桌面/移动应用，无后端服务、无账号体系、无云同步
- 平台要求：
  - Windows 10 及以上（依赖系统 WebView2）
  - Android 8.0 及以上（依赖系统 WebView，需较新版本，见 §10 风险）

## 2. 目标与非目标

### 2.1 目标（本期必须实现）

| 格式 | 新建 | 浏览 | 编辑 | 保存 |
|---|---|---|---|---|
| txt | ✅ | ✅ | ✅ 纯文本编辑 | ✅ |
| Markdown (.md) | ✅ | ✅ 渲染预览 | ✅ 源码编辑 | ✅ |
| Word (.docx) | ✅ | ✅ 简化版式 | ✅ 基本富文本 | ✅（有损，见 §10） |
| Excel (.xlsx) | ✅ | ✅ | ✅ 单元格/公式/基本格式 | ✅（有损，见 §10） |
| PowerPoint (.pptx) | ❌（用户 2026-12-12 确认取消） | ✅ 简化浏览（提取文字+图片） | ❌ | ❌（仅浏览） |
| PDF | ❌（已取消） | ✅ 原版式渲染 | ❌ | ❌（仅浏览） |
| Word → Markdown | — | — | — | ✅ 一键另存 |

### 2.2 非目标（明确不做，agent 不得自行实现）

- **Word → PDF 转换：本期不做**（用户 2026-12-09 确认暂缓，列入 V2 规划）
- **PDF 新建/生成：不做**（用户 2026-12-09 确认取消）
- **pptx 新建/生成：不做**（用户 2026-12-12 确认取消；US-012 编号保留不复用）
- PDF 编辑、PPT 编辑
- Office 高保真版式还原（复杂版式、艺术字、SmartArt、文本框、页眉页脚等不保证）
- 旧二进制格式 .doc / .xls / .ppt（仅支持 OOXML：docx / xlsx / pptx；遇到旧格式给出明确提示）
- 多人协作、云同步、账号登录、任何联网功能

### 2.3 V2 规划（仅记录，不进入开发）

Word → PDF 导出、高保真版式、最近文件增强（置顶、搜索、跨设备同步）、深色模式。

## 3. 技术选型（已定，agent 不得擅自更换）

| 层 | 选型 | 说明 |
|---|---|---|
| 应用框架 | Tauri 2.x | 一套代码构建 Windows + Android；系统能力走官方 JS 插件 |
| 前端 | Vue 3 + TypeScript + Vite | 单页应用，运行在系统 WebView |
| txt 编辑 | CodeMirror 6 | 纯文本编辑，支持大文件 |
| Markdown | markdown-it（预览）+ CodeMirror 6（编辑） | 编辑/预览双栏或切换 |
| Word 解析 | mammoth | docx → HTML（浏览与编辑导入） |
| Word 编辑 | Tiptap 2 | 富文本编辑器（段落、加粗斜体、标题、列表、表格、图片） |
| Word 生成 | docx（docx.js） | 内部模型 → docx 导出 |
| Excel 读写 | ExcelJS | xlsx ↔ 内部数据 |
| Excel 编辑 UI | @univerjs/presets + @univerjs/preset-sheets-core（Apache-2.0 开源部分） | 仅用开源表格编辑能力；**不引入任何 Univer 商业包/Server SDK** |
| PPT 生成 | PptxGenJS | **仅测试夹具用途，非运行时依赖**；产品不提供 pptx 新建（US-012 已取消） |
| PPT 浏览 | JSZip + 自研 OOXML 简化解析 | 解压 pptx，按页提取文字与图片渲染为简化视图 |
| PDF 浏览 | pdfjs-dist | 原版式渲染（PDF 仅浏览，不引入任何 PDF 生成库） |
| Word→MD | mammoth + turndown（+ turndown-plugin-gfm） | docx → HTML → Markdown |
| 单元测试 | Vitest | 转换层必须有测试 |

版本规则：以上为主要版本约束。项目初始化时由 agent 解析各库**当时的最新稳定版**，写入 package.json 精确版本并提交 lockfile；所有 `@univerjs/*` 包必须保持同一版本号。禁止使用 alpha/beta/nightly 版本。

## 4. 架构设计

```
┌─────────────────────────────────────────────┐
│ UI 层（Vue 组件）                            │
│  文件首页 / 各格式编辑器 / 预览器 / 转换入口   │
├─────────────────────────────────────────────┤
│ 格式转换层 converters/（纯 TS，可单测）       │
│  每种格式: import(二进制)→内部模型→export     │
│  docx↔HTML  xlsx↔表格快照  md→HTML 等        │
├─────────────────────────────────────────────┤
│ 文件访问抽象层 file/（唯一文件出入口）        │
│  FileAdapter 接口: open/save/create/list     │
│  ├─ Windows 实现: Tauri fs + dialog 插件     │
│  └─ Android 实现: SAF（系统文件选择器授权）   │
└─────────────────────────────────────────────┘
```

核心规则：

1. **业务代码只依赖 FileAdapter 接口，禁止直接调用平台文件 API 或写死路径。** Android 通过 SAF 拿到的是 content URI 且授权可能失效，Windows 是普通路径，差异全部封在适配层内。
2. 转换层不碰文件系统、不碰 DOM，输入输出均为内存数据（ArrayBuffer / string / 快照对象），保证可单测、可在两端复用。
3. 有损转换（docx/xlsx 的导入再导出）必须在 UI 上向用户明示"复杂版式可能丢失"，首次保存时弹确认。

### 数据流示例（打开并保存 docx）

打开：FileAdapter.open → ArrayBuffer → converters/docx.import（mammoth → HTML）→ Tiptap 加载 → 用户编辑 → converters/docx.export（内部模型 → docx.js 生成 ArrayBuffer）→ FileAdapter.save。

## 5. 目录结构（agent 按此创建，可微调但需在提交说明中注明）

```
editor/
├─ AGENTS.md                  # opencode 入口文件（已提供模板）
├─ package.json / tsconfig.json / vite.config.ts
├─ src/
│  ├─ main.ts / App.vue
│  ├─ file/
│  │  ├─ adapter.ts           # FileAdapter 接口与类型
│  │  ├─ adapter.desktop.ts   # Windows 实现
│  │  └─ adapter.android.ts   # Android SAF 实现
│  ├─ converters/
│  │  ├─ txt.ts  ├─ markdown.ts
│  │  ├─ docx.ts  ├─ xlsx.ts
│  │  ├─ pptx.ts
│  │  └─ docxToMarkdown.ts
│  ├─ editors/
│  │  ├─ TextEditor.vue  ├─ MarkdownEditor.vue
│  │  ├─ DocxEditor.vue  ├─ SheetEditor.vue
│  │  └─ viewers/ (PdfViewer.vue / PptxViewer.vue)
│  ├─ pages/ (Home.vue 文件列表与新建入口)
│  └─ stores/ (当前文档状态、未保存标记)
├─ src-tauri/
│  ├─ tauri.conf.json  ├─ Cargo.toml  ├─ src/
│  └─ gen/android/            # tauri android init 生成
├─ tests/
│  ├─ converters/*.test.ts
│  └─ samples/                # 验收样例文件（见 §8）
└─ docs/prd/跨平台文本编辑软件-PRD-v1.md
```

## 6. 用户故事与验收标准

执行规则：按 priority 顺序执行；每个故事独立可验收、可在一个上下文窗口内完成；每完成一个故事提交一次 git；`passes` 由 agent 在验收通过后置 true，`notes` 记录实现要点。所有故事的验收都隐含两条通用项：**TypeScript 类型检查通过；Windows 端运行验证通过**（涉及 Android 差异的故事额外要求 Android 真机/模拟器验证）。已取消的故事编号保留不复用。

### M0 双平台骨架

**US-001 项目脚手架与双平台启动**（priority 1）
作为开发者，我需要一个能在 Windows 和 Android 上运行的 Tauri 2 + Vue 3 空壳工程，以便后续功能有统一地基。
验收：
- `npm run tauri dev` 在 Windows 打开窗口显示首页占位
- `npm run tauri android dev` 在模拟器/真机启动成功
- 依赖版本已锁定并提交 lockfile；Typecheck 通过
- README 记录双平台环境准备步骤（见 §9）

**US-002 文件访问抽象层**（priority 2）
作为开发者，我需要统一的 FileAdapter 接口，使业务代码不感知平台差异。
验收：
- 接口含 open（返回 ArrayBuffer + 文件句柄）、save、create、以及句柄持久化策略说明
- Windows：系统对话框选择/保存文件，读写任意用户授权路径
- Android：通过 SAF 打开与保存，重启应用后对已授权 URI 的失效有兜底（提示重新授权，不崩溃）
- 权限被拒绝、文件不存在均有明确错误返回；Typecheck 通过；双端验证

> **US-002 notes（2026-12-09）**
>
> - 清单外依赖：Rust crate `tauri-plugin-android-fs` 与 npm 包 `tauri-plugin-android-fs-api`，均锁定 **31.0.1**（精确一致）。引入理由：Tauri 官方无 SAF 插件，`plugin-fs` 无法读写 `content://` URI；Android 必须通过 SAF 访问用户文件，自研 Kotlin 插件在 4 GB 开发机上调试成本不可控。用户 2026-12-09 确认采用。
> - 该插件的所有调用只允许出现在 `src/file/adapter.android.ts`，业务代码不得直接引用。
> - 权限注意：`android-fs:default` 等同 `all-without-delete`，**不包含写命令**；必须显式追加 `android-fs:allow-write-file`，否则写入会返回 `write_file not allowed`。
> - 验证（2026-12-10）：Windows 打开/写回/新建保存通过；Android 真机 MTN-AN00（Android 16）打开、新建、应用重启、**设备重启**后写回均通过；撤销持久化授权后返回 `permission-denied` 并提示重新选择。临时自检 UI 已移除。
> - 待真机验证：`persistPickerUriPermission`（takePersistableUriPermission）与 `checkPersistedPickerUriPermission` 在设备重启后的行为；授权失效时适配器返回 `permission-denied`，UI 提示重新选择保存位置。
> - Windows 端使用官方 `@tauri-apps/plugin-dialog` 2.9.0 + `@tauri-apps/plugin-fs` 2.8.0。

### M1 纯文本能力

**US-003 txt 新建/浏览/编辑/保存**（priority 3）
验收：新建→输入中文→保存→重新打开内容一致；1MB 文本打开不卡死；未保存关闭有提示；UTF-8 编码处理正确；Typecheck 通过。

**US-004 Markdown 编辑与预览**（priority 4）
验收：编辑/预览可切换；标题、列表、代码块、表格渲染正确；保存的 .md 源码与编辑内容一致；Typecheck 通过。

> **US-004 notes（2026-12-10）**
>
> - 预览：`markdown-it@15.0.3`（精确版本，自带类型），`html:false` 转义原始 HTML，`javascript:` 链接被过滤；渲染集中在 `src/converters/markdown.ts`。
> - 编辑：`MarkdownEditor.vue` 复用 CodeMirror 6，编辑/预览切换，保存用 `encodeMarkdown`；首页新增“新建/打开 Markdown”，按 `.md`/`.markdown` 路由到该编辑器。
> - 样例：`tests/samples/markdown/sample.md`（多级标题、列表、代码块、表格、图片引用）与 `logo.png`。
> - 验证（Windows，Tauri dev + WebView2）：首页入口显示正常；注入 89 字符文档后编辑区加载 81 ms，追加中文/emoji 后 dirty 出现、字符数 89→97；预览中 `h1/h2/ul/pre code/table/th/td` 均存在；保存到应用数据目录后文件 141 字节，内容与编辑器一致，dirty 清除。截图见 `docs/notes/2026-12-10-us-004-*.png`。
> - 说明：原生“保存/打开”文件对话框的完整人工点选未自动化，沿用 US-002 已验收的 dialog+fs 链路；本地相对图片在预览中暂不解析。**承接项**：US-013 必须让含相对图片的 md 在预览中正常显示，方案与验收见 `docs/notes/2026-12-10-us-004-markdown.md`。

> **US-003 notes（2026-12-10）**
>
> - 编辑器 CodeMirror 6，精确版本：`codemirror@6.0.2`、`@codemirror/view@6.44.2`、`@codemirror/state@6.7.6`（lockfile 已提交）。
> - 实现：`src/converters/txt.ts`（严格 UTF-8，非法字节报错、去 BOM）、`src/editors/TextEditor.vue`、`src/stores/document.ts`；首页提供“新建 txt / 打开 txt”。
> - 1MB 样例（`tests/samples/txt/large-1mb.txt`，1.32 MB / 615,944 字符）：Windows 首次 246 ms、复测 34 ms；Android 真机 30 ms，无卡死。
> - 未保存：Windows 关闭窗口与返回均确认；Android 返回键弹出中文“取消 / 返回”，确认后回首页，首页再返回退出应用。
> - 往返：Windows 与 Android 均验证新建→输入中文→保存→重开内容一致；中文/emoji 正常。

### M2 Word 能力

**US-005 docx 浏览**（priority 5）
验收：mammoth 解析含中文、标题、列表、表格、内嵌图片的样例 docx，文字与图片完整显示；解析失败（损坏文件/旧 .doc）给出明确提示不崩溃；Typecheck 通过。

> **US-005 notes（2026-12-10）**
>
> - `mammoth@1.13.1` 解析，图片经 `mammoth.images.dataUri` 转 data URI；`docx@9.16.2` 仅用于生成样例（US-006 复用）。
> - 样例构造：`tests/samples/docx/generate.mjs` 生成 `sample.docx`（中文、多级标题、列表、表格、内嵌图）；`corrupted.docx` 为前 512 B 截断；`legacy.doc` 为 OLE2 魔数 + 零填充的合成文件。
> - 验证（Windows，Tauri dev + CDP）：样例 193 ms 加载，h1/h2/h3、列表、3 行表格、data URI 图片均正常；损坏文件 1 ms、旧 .doc 0 ms 给出中文错误。
> - 内存：sample.docx 应用内 JS heap 增量约 1.0 MB；0.83 MB 合成 docx 在 Node 侧峰值工作集 138.5 MB、RSS +37.3 MB、耗时 743 ms。US-006 编辑需继续观察多 MB 文档的内存叠加。
> - 限制：原生打开对话框人工点选未自动化；US-005 无 Android 差异，未做真机验证。详见 `docs/notes/2026-12-10-us-005-docx-浏览.md`。

**US-006 docx 基本编辑与保存**（priority 6）
验收：
- 浏览视图可切入编辑（Tiptap），支持段落、标题 1-3、加粗/斜体、有序/无序列表、表格、图片
- 新建空白 docx、编辑后保存，用 Microsoft Word 或 WPS 打开无损坏提示
- 打开→修改文字→保存→再打开，修改保留；首次保存弹出"复杂版式可能丢失"确认
- 往返测试（tests/samples 的 docx 样例）通过；Typecheck 通过

> **US-006 notes（2026-12-10）**
>
> - Tiptap 固定 **2.27.3**，10 个 `@tiptap/*` 包全部精确同版本；`tests/tiptap-version.test.ts` 断言版本一致。HTML 导入用 `@tiptap/html` 的 `generateJSON`，与编辑器共用 `src/converters/tiptapExtensions.ts`。
> - 导出：Tiptap JSON → docx.js（段落/标题 1–3/加粗斜体/嵌套列表/表格/图片），图片仅支持 data URI。
> - 往返：自动化 3 项通过（含改字导出再解析）；应用内导出 10,720 B 的 `roundtrip-output.docx`，mammoth 再解析修改/表格/图片均在；已用本机 WPS 12.1.0.20305 实际打开，窗口标题为 `roundtrip-output.docx - WPS Office`。
> - 首次保存：点击保存弹出原生“复杂版式可能丢失”确认；自动化无法点击确认按钮，取消会中止保存，最终确认需人工。
> - 内存（同一份 `large-0.83mb.docx`，888,782 B）：应用内预览 690 ms / 47,573,783 B；Tiptap 初始化 1,572 ms、峰值 50,734,060 B（+3.16 MB）；导出峰值 76,675,186 B（+24.06 MB）；Node 峰值工作集 105.8 MiB。详见 `docs/notes/2026-12-10-us-006-docx-编辑.md`。
> - 限制：WPS 无修复提示已由用户 2026-12-12 目视确认；Android 含图 docx 打开→编辑→保存→再打开已通过（2026-12-12，B1 关闭）。
> - 2026-12-14 扩展：编辑区新增格式栏与页内查找，导出映射字体/字号/下划线/对齐/行距，见 US-022「后续调整」。
> - 承接：远程图片导出的错误文案在 US-014 统一为用户可读提示；Android 验证为临时豁免，真机恢复后补含图 docx 编辑往返抽查（见 `docs/notes/2026-12-10-us-006-docx-编辑.md`）。

### M3 Excel 能力

**US-007 xlsx 导入与浏览**（priority 7）
验收：ExcelJS 读取样例 xlsx（多 sheet、中文、公式、合并单元格、基本样式）转为 Univer 快照并正确显示；公式计算结果与 Excel 一致（抽样 SUM/AVERAGE/IF）；Typecheck 通过。

> **US-007 notes（2026-12-10）**
>
> - Univer 固定 **1.6.3**（core/presets/preset-sheets-core）；功能包 21 个全部 1.6.3。`@univerjs/icons` / `icons-svg` 为官方独立版本 **1.50.0**，用户 2026-12-10 确认例外；`tests/univer-version.test.ts` 锁定。
> - Univer preset 需要 React peer，用户 2026-12-10 确认采用 **React 18.3.1**；ExcelJS **4.4.0**；rxjs **7.8.2**。
> - 实现：`src/converters/xlsx.ts`（ExcelJS → Univer 快照，含多 sheet/中文/公式/合并/基础样式）；`src/editors/SheetEditor.vue`（Univer zh-CN，只读 `setEditable(false)`）。
> - 验证：解析 69–123 ms，渲染 37–137 ms；3 个 sheet 标签正常；Univer 计算结果 D3=50/D4=80/D5=90/D6=220/C7=4/D8=达标，统计 B2=220/B3=4/B4=达标；损坏 xlsx 与旧 .xls 均 1 ms 内给出中文提示；WPS 已实际打开样例。
> - 渲染后 JS heap 约 209 MB；前端主包约 8.6 MB。
> - 承接：US-008 编辑/保存与高级特性丢失提示；Android 真机恢复后补 xlsx 打开与公式渲染抽查，并在 US-014 双端走查前完成。详见 `docs/notes/2026-12-10-us-007-xlsx.md`。

**US-008 xlsx 编辑与保存**（priority 8）
验收：
- 单元格编辑、增删行列、基本格式（加粗/背景色/数字格式）、公式输入可用
- 新建空白 xlsx、编辑保存后 Excel/WPS 打开无损坏提示
- 打开→改单元格→保存→再打开，修改保留；不支持的高级特性（图表、透视表等）在导入时提示"将丢失"
- 往返测试通过；Typecheck 通过

> **US-008 notes（2026-12-10）**
>
> - ExcelJS 4.4.0 无图表/透视表 API（`WorksheetProtection.pivotTables` 仅为保护开关，chartsheet 被忽略）。用户 2026-12-10 确认改用 **JSZip 3.10.2** 检查 `xl/charts`、`xl/pivotTables`、`xl/pivotCache`、`xl/slicers`、`xl/media` 等 OOXML 部件；导入即显示“将丢失”警告，保存前再次确认。
> - 编辑：Univer 快照 → `exportXlsx` → ExcelJS Workbook；新建空白 xlsx 走 `createEmptyWorkbook`；首页新增“新建 xlsx”。
> - 往返：sample.xlsx 改 B3=11 → D3=55、D6=225；合并/表头样式保留；`roundtrip-output.xlsx` 与 `new-blank-output.xlsx` 均由 WPS 12.1.0.20305 实际打开。
> - 内存（同一份 sample.xlsx）：US-007 纯浏览 209 MB；US-008 只读（含 toolbar/formulaBar）325.7 MB；编辑 327.8 MB（+2.1 MB）；修改后 330.1 MB。**结论基于两口径对照推断**：页内 `performance.memory.usedJSHeapSize` 与 CDP `Runtime.getHeapUsage.usedSize` 同时采样、趋势一致，才判定增量来自编辑 UI 而非工作簿数据；单一口径不足以区分。
> - 高级特性检测范围（明确边界）：**已覆盖四类** —— 图表（`xl/charts`、`xl/chartsheets`）、透视表（`xl/pivotTables`、`xl/pivotCache`）、切片器（`xl/slicers`、`xl/slicerCaches`）、图片（`xl/media`）。**已知不检测**：条件格式、数据验证、批注、宏（VBA），以及图表/透视表之外的其它 OOXML 扩展；这些特性保存后同样可能丢失，当前不会提示，US-014 走查时按已知限制记录，不视为回归。
> - 限制：Android 打开/编辑/保存已通过（2026-12-12，B3 关闭）；WPS 无修复提示已由用户 2026-12-12 目视确认；未保存关闭拦截留到 US-014。详见 `docs/notes/2026-12-10-us-008-xlsx.md`。

### M4 PDF 与 PPT

**US-009 PDF 浏览**（priority 9）
验收：pdfjs-dist 渲染多页中文 PDF，支持翻页/缩放；加密或损坏文件给出明确提示；Android 端验证通过；Typecheck 通过。

> **US-009 notes（2026-12-10）**
>
> - `pdfjs-dist` 精确 **6.5.438**，使用 **legacy 构建**。依据是 PRD 的 **Android 8.0+ 向下兼容**承诺与 §10「Android WebView 版本参差」风险，而非当前测试设备（Android 16 / Chrome 138）需要；legacy 同时兼容 Node/Vitest。worker 通过 `pdf.worker.min.mjs?url` 由 Vite 输出独立 asset，不硬编码路径。
> - build 产物验证：`dist/assets/pdf.worker.min-B5Yc7dP4.mjs`（1.3 MB），preview 下直接请求 200/text/javascript，CDP 出现 worker target，渲染“第 1/3 页”成功，无 5173 请求。
> - 样例：Edge 134 `--print-to-pdf` 生成 3 页中文 PDF（字体内嵌）；pypdf 生成 RC4-128 加密文件；截断并破坏 startxref 生成损坏文件。工具仅用于造夹具，PDF 已提交。
> - Windows：加载 676 ms、渲染 214 ms；翻页/页码跳转/缩放 50%–300% 正常；加密与损坏文案明确。
> - Android 真机：HONOR MTN-AN00，Android 16（SDK 36），WebView Chrome 138；3 页渲染、翻页、缩放正常，worker 从 `tauri.localhost` 加载；加密/损坏提示一致。
> - 限制：无文本选择层/搜索/连续滚动；加密仅提示不支持密码输入；>50MB 提示留 US-014；Android 仅验证 debug dev 构建，release APK 内嵌 worker 未单独验证。详见 `docs/notes/2026-12-10-us-009-pdf-浏览.md`。

**US-010 PDF 新建**（已取消，2026-12-09 用户确认）
本故事取消，编号保留不复用，agent 跳过，不得实现任何 PDF 生成能力。

**US-011 pptx 简化浏览**（priority 10）
验收：解析样例 pptx，按页顺序显示每页文字与图片（简化排版）；不保证原版式；损坏/旧 .ppt 明确提示；Typecheck 通过。

> **US-011 notes（2026-12-10）**
>
> - `pptxgenjs` 精确 **4.0.1**（§3 清单内，**仅测试夹具用途**；US-012 已取消）；样例由 `tests/samples/pptx/generate.mjs` 生成 4 页（封面/要点/表格/图片），另备截断损坏文件与 OLE2 头旧 .ppt。
> - 解析：JSZip 读 OOXML；**页序只认 `presentation.xml` 的 `sldIdLst`**（经 `presentation.xml.rels` 映射 slide），**图文关联走每页 slide rels → media**；图片转 data URI。单测反转 sldIdLst 后页序随之反转，证明不依赖文件名。
> - UI：US-022 起移除页头「简化视图」badge 与说明条，改为直接展示页面内容（简化排版本身不变）。
> - Windows：解析 87 ms；4 页标题/要点/表格文字正确；第 4 页图片 160×100；损坏与旧 .ppt 文案明确。
> - Android 真机：HONOR MTN-AN00 / Android 16 / WebView Chrome 138；4 页、图片 160×100、错误文案一致，解析 36 ms。
> - 限制：不渲染图表/SmartArt/动画/主题字体/精确坐标；无缩略图与缩放；>50MB 提示留 US-014；Android 为 debug dev 构建。详见 `docs/notes/2026-12-10-us-011-pptx.md`。

**US-012 pptx 模板化新建**（已取消，2026-12-12 用户确认）
本故事取消，编号保留不复用，agent 跳过，不得实现任何 pptx 新建/生成能力。
取消原因：产品收敛为“pptx 仅浏览”，不提供模板化生成；PptxGenJS 仅保留为测试夹具用途。

### M5 转换

**US-013 Word → Markdown 另存**（priority 12）
验收：对含标题、列表、表格、图片的样例 docx 一键导出 .md；标题/列表/表格转为对应 Markdown 语法（GFM 表格）；图片导出为同名文件夹内文件并用相对路径引用；转换结果在本应用 Markdown 预览中正常显示；Typecheck 通过。

> **US-013 notes（2026-12-12）**
>
> - `turndown@7.2.5` + `turndown-plugin-gfm@1.0.2`；mammoth/Tiptap HTML → Markdown；mammoth 表格首行 `td` 提升为 `th`、单元格 `<p>` 压平，确保 GFM 表格有效。
> - `FileAdapter` 扩展 `pickDirectory` / `writeInDirectory` / `readRelative` / `readInDirectory`；桌面用递归目录授权 + mkdir，Android 用 SAF tree 授权 + `createNewDir`/`createNewFile`。**SAF 必须在句柄中保留 `documentTopTreeUri`**，否则真机写入报“文件读写失败”（已修复并用单测锁定）。
> - 图片输出到 `<md 名>_files/image-N.<ext>`，md 用相对路径引用；Markdown 预览把相对图片解析为 blob URL，读取失败时提供“选择图片文件夹”。
> - Windows：导出 `sample.md`（396 B）+ `sample_files/image-1.png`（68 B），GFM 表格与相对图片正确；打开导出的 md 预览，表格与图片（blob）正常。
> - Windows `pickDirectory` 为本次新引入能力，**2026-12-12 用户已真实点选目录确认通过**（md 与 `_files` 正常写入）。
> - Android 真机：HONOR MTN-AN00 / Android 16；debug APK 下“新建 docx → 另存为 Markdown”写入 Documents 成功（空文档 0 B）。**含图 docx 的 Android 导出/预览待补**：定性为**测试环境限制**——adb push 文件未经 MediaProvider 扫描，SAF 无法获得 docx MIME；通过系统文件管理器导入即可绕过（若导入后仍不显示才按产品 MIME 问题修复）。
> - **补测若发现问题，重新打开 US-013 修复并重跑验收，不在 US-014 内消化。**
> - 限制：重复导出可能残留旧图片；远程图片保留 URL 并 warning；Android 相对图片需显式选择文件夹。详见 `docs/notes/2026-12-12-us-013-docx-to-md.md`。

### 收尾

**US-014 异常路径与体验统一**（priority 13）
验收：统一处理文件过大（>50MB 提示）、不支持的扩展名、读写失败、Android 授权失效四类异常，均有用户可读提示；所有编辑器未保存关闭统一拦截；首页可新建四种格式（txt/md/docx/xlsx）并打开对应编辑器，pptx 与 PDF 仅提供打开浏览入口；双端手动走查清单（§8）全部通过。

> **US-014 notes（待办输入，2026-12-10）**
>
> - **执行前先读** `docs/notes/2026-12-12-us-014-待办清单.md`：跨故事人工确认、Android 抽查、评估项与实现项已逐条列状态，是 US-014 计划的输入。
> - 承接 US-006：远程图片导出的错误提示统一为用户可读文案。
> - 承接 US-008：浏览/编辑模式分离（只读态不加载 toolbar/formulaBar）——**结论：不实施**（2026-12-12）。依据：US-008 实测只读态 325.7 MB、US-007 纯浏览 209.4 MB，多约 116 MB（`performance.memory` 与 CDP `usedSize` 两口径趋势推断）；但单工作簿 326–330 MB 在 4 GB 机器可接受，实施需切换时重建 Univer、丢失撤销栈与选择状态，并增加 Univer 生命周期复杂度与双端回归风险。已记入 §10 已知限制；仅当出现多工作簿/低内存硬需求时再评估。
> - Android 真机已恢复（HONOR MTN-AN00 / Android 16）：US-014 前先补 US-006 含图 docx 编辑往返、US-007/008 xlsx 打开/编辑/保存抽查，再执行 §8 双端手动走查。
> - **2026-12-12 完成**：A1–A4 人工确认通过；B1–B4 真机通过；C1 结论“不实施模式分离”；C2–C4 实现并验证；C5 四种格式新建→保存→打开由用户走查通过。D1–D5 已逐项记录于 `docs/notes/2026-12-12-us-014-走查.md`。
> - **最终定论（2026-12-12）**：B5 **以 US-002 适配器证据关闭，正式保存路径未复演**；D1/D2 未复现，分别依据 US-008/US-013 记录；正式包真机 xlsx 冒烟通过（解析 94 ms、渲染 121 ms、3 个 sheet、无 e2e 钩子），排除 e2e 包与正式包在 Univer 初始化路径上的差异。

## UI 重设计（US-015 起，2026-12-12 启动）

**US-015 UI token 与基础组件**（priority 14）
验收：token 全局生效（近白背景、#37352F 正文、灰色次要文字、浅灰分隔线、系统字体栈、小圆角），基础组件落地；不引入 UI 组件库、不做深色模式；双端中文正文截图对比通过。

> **US-015 notes（2026-12-12）**
>
> - 新增 `src/styles/tokens.css`、`src/styles/base.css`；新增 `AppIcon`（内联 SVG 方案 B）、`PageHeader`、`FloatingBar`、`StatusLine`。
> - 现有 7 个页面/编辑器/查看器仅替换字体、背景、正文/次要文字、分隔线为 token，布局未改。
> - 79 个单测全部通过，现有测试无 DOM 外观断言；typecheck/lint/build 通过。
> - 截图：`2026-12-12-us-015-windows.png`（1000×720）、`...-android.png`（1203×2643）。
> - **暂停点**：等待 token 与基础组件双端确认后再进入 US-016（查看器）。详见 `docs/notes/2026-12-12-us-015-ui-tokens.md`。

**US-016 PDF / pptx 查看器重设计**（priority 15）
验收：画布与白页层次、透明顶栏、半透明浮层控制条、pptx 灰色「简化视图」标签；翻页/缩放行为不变；首页进入查看器背景过渡自然；双端通过。

> **US-016 notes（2026-12-12）**
>
> - PDF/pptx 改用 `PageHeader` + `FloatingBar`；页码/缩放/翻页移入底部浮层，白页/幻灯片加轻阴影，画布 #F3F3F1。
> - pptx 标签改灰色，保留 `data-testid`；说明文字改 muted 行。
> - Windows：PDF 1/3、缩放 160%；PPTX 翻页 1/4→2/4；`ui-enter` 淡入，背景过渡无闪白。
> - Android：PDF 页码 1→2、缩放 54%→79%；PPTX 1/4→3/4；标签与说明保留。
> - 截图见 `docs/notes/2026-12-12-us-016-viewers.md`。

**US-017 首页重设计**（priority 16）
验收：极简格式入口列表、左对齐留白、可编辑/仅浏览分组、双端 44px 触控与窄屏换行；行为不变。

> **US-017 notes（2026-12-12）**
>
> - 首页改为两组列表；行内新建/打开使用文字按钮，Segmenter 状态降为页脚。
> - Windows 6 行/10 动作；Android 6 行/10 动作，触控高 44px，窄屏动作换行。
> - 截图：`2026-12-12-us-017-home-windows.png`、`...-android.png`。详见 `docs/notes/2026-12-12-us-017-home.md`。

**US-018 txt / md 编辑区重设计**（priority 17）
验收：居中窄栏、去外框、弱化行号、底部状态栏、Notion 风预览；双端通过。

> **US-018 notes（2026-12-13，双端通过）**
>
> - 顶栏改用 `PageHeader`，状态移入 `StatusLine`；txt 700px / md 720px 窄栏，CodeMirror 去边框、行号 opacity .55。
> - Windows：txt 列宽 700、gutter .55、无边框；md 预览 720、h1 28px、表格正常。
> - Android（真机 369×812，系统字体缩放 1.15）：txt/md padding 32/16/72、gutter .55、页面底色 #FBFBFA；md 预览 h1 32.2px、引用 2.77px、代码块 #F7F7F5、表格 hairline。
> - 修正：粗指针下编辑/预览分段按钮视觉 26px，热区经 `::after` 扩到 44px（原先低于触控下限）。
> - 截图 `2026-12-13-us-018-{txt,md}-android.png`。详见 `docs/notes/2026-12-12-us-018-txt-md.md`。

**US-019 docx 编辑区重设计**（priority 18）
验收：顶栏只保留返回/文件名/脏标记，预览/编辑、另存为 Markdown、保存移入底部浮动条；桌面常显、Android 点按展开；滚动到底部最后一行不被遮挡；Android 键盘弹出时浮动条不被顶出屏幕或被键盘盖住；双端通过。

> **US-019 notes（2026-12-13，双端通过）**
>
> - 浮动条改用 `FloatingBar`：桌面常显，Android 默认 58×58 胶囊、点按展开 353×58，正文底留白 120px。
> - Windows：预览 720px、正文 16px；滚到底部最后一行距浮动条 72px。
> - Android：滚到底部间距 56px；键盘弹出时 `innerHeight` 812→422，浮动条距键盘 44px。
> - 键盘避让：Android 15+ 边到边下 `adjustResize`/`visualViewport`/`virtualKeyboard` 三条路径实测均拿不到键盘高度（0 或不变），改由 `MainActivity.kt` 把 IME 高度转为内容区底部 padding；该处理挂在 `android.R.id.content`，全局生效，txt/md 键盘态补测通过（状态栏在键盘之上、可滚动），pdf/pptx 不弹键盘不受影响。
> - 按钮路径：保存停在原生确认弹窗、另存为 Markdown 停在目录选择弹窗（`hasFocus=false`），重组后点击仍绑定原函数；写入正确性仍由往返单测 + US-014 走查覆盖。
> - 截图 `2026-12-13-us-019-docx-{windows,android,android-collapsed,android-bottom,android-keyboard-real}.png`。详见 `docs/notes/2026-12-13-us-019-docx.md`。

**US-020 xlsx 视觉弱化**（priority 19）
验收：顶栏/页脚与全站统一、Univer 宿主去外框、标签栏与页面配色一致；打开、sheet 切换、公式、编辑、保存、警告条双端通过。

> **US-020 notes（2026-12-13，Windows 通过 / Android 视觉通过、标签点按未通过）**
>
> - 维持 `header: false`（US-007 既有决策，Univer 不渲染工具栏/公式栏），本次只统一页面 chrome 与底部标签栏；不改 Univer DOM、命令与交互。
> - Univer 样式为 CSS class + CSS 变量（`--univer-*` 由注入的 `<style>` 提供），无需主题配置；仅标签栏 36px 高度等少数值用内联 style。
> - Windows：header 48 / status 28 / 宿主 644；标签栏 36px 白底 + 1px 上边线；真实点击切换、公式 `=SUM(B3:B5)`=60、编辑置脏、保存弹窗、advanced.xlsx 警告条均通过。
> - Android：header 56 / status 28 / 宿主 728；打开后 `dirty=false`；API 切换工作表正常。369px 宽度下标签栏曾只显示「+」与列表图标、标签点按不切换，已由 **US-021** 判定为控件挤压并用纯 CSS 修复。
> - 修正：打开即误显未保存红点（初始化 mutation 被计脏），改为用户交互后才计脏。
> - 截图 `2026-12-13-us-020-xlsx-{windows,windows-edit,windows-warning,android,android-edit}.png`。详见 `docs/notes/2026-12-13-us-020-xlsx.md`。

**US-021 全站一致性检查与修正**（priority 20）
验收：全站对比度、44px 触控、焦点环、横向滚动、安全区、浮层遮挡、双端字体间距、旧布局残留、data-testid 逐项检查；只修正问题，不引入新设计；xlsx 窄屏标签问题给出结论与决策。

> **US-021 notes（2026-12-13，双端通过）**
>
> - 检查清单全部执行并留证：横向滚动 0、旧布局类 `.modes/.text-button/.meta` 为 0、data-testid 齐全、docx 底距 44–72px、PDF 底距 43px。
> - 修正一：对比度，均为**改 token 值、不改用途**。`--ui-text-tertiary` 当前 **#76746F**（2.72→**4.51:1**，用于行号槽/首页脚注/PDF 标签）；`--ui-danger` 当前 **#CC3E39**（4.12→**4.70:1**）。
> - 修正二：xlsx 窄屏标签。**结论=控件挤压**（横屏正常；竖屏注入隐藏缩放/计数/网格线后标签恢复且可切换）。**决策=修，纯 CSS**：≤600px 隐藏 footer 中标签组之外的 div/section。代价：窄屏不显示缩放、选区统计、网格线开关，≥601px 自动恢复。未用配置 API（静态、旋转不复原），未改 Univer 源码。
> - 脏标记标准：打开后 `dirty` 必须为 false，初始化变更不计脏，仅用户交互后置脏；txt/md/docx/xlsx 实测均为 false。
> - 确认项：xlsx 维持 `header:false`（无工具栏/公式栏）是 US-007 既有决策，本次未改变。
> - 截图 `2026-12-13-us-021-xlsx-{tabs-fixed,tabs-switched,landscape}.png`。详见 `docs/notes/2026-12-13-us-021-consistency.md`。

**US-022 品牌更名与首页/工具栏统一**（priority 21）
验收：应用更名 simpleOffice 并更换图标（Windows/Android）；首页只保留“新建”“打开”两个入口并展示最近文件（上限 8 条、可单条移除与清空、不可用时给出可读提示）；六种文档的工具栏统一为底部浮动条且选中态明显；移除各页底部状态提示（PDF 加载耗时于 2026-12-14 一并移除）；移除 pptx「简化视图」标注与说明条、PDF 顶部「浏览」标签；未保存返回/关窗统一为“保存/不保存/取消”三按钮对话框，保存失败不退出；Typecheck、单测、构建通过。

> **US-022 notes（2026-12-13，Windows 通过 / Android 待补）**
>
> - 品牌：`productName`/窗口标题/README/`index.html`/Android `strings.xml` 统一为 `simpleOffice`；图标为“蓝色叠页”，`npx tauri icon src/assets/app-icon.svg` 生成全套并同步 Android adaptive icon（含 `mipmap-anydpi-v26` 与白色背景 `ic_launcher_background`）；`identifier` 维持 `com.texteditor.app` 不改。
> - 首页：移除能力徽标与说明文案，改为“新建”（txt/Markdown/Word/Excel 菜单）+“打开”（统一过滤器，按扩展名路由）；新增“最近”，`localStorage` 键 `simpleoffice.recent.v1`，最多 8 条，支持单条移除与清空，失败提示不阻塞。
> - 最近文件重开走新增的 `FileAdapter.read(handle)`：桌面按路径读，Android 先校验持久化读授权，失效抛 `permission-denied`，提示重新选择文件；两端均有单测。
> - 工具栏统一为 `EditorToolbar`（编辑/预览分段 + 可选次要按钮 + 保存）并置于 `FloatingBar`；xlsx 浮动条抬高到 `bottom: 52px` 避开 Univer 标签栏；分段选中态改为深色实底白字。
> - 移除 `StatusLine` 与“字符数/加载毫秒”等底部提示；保存/导出反馈改为顶部 toast，解析警告仍在顶部提示条；PDF 的加载/渲染耗时保留在其工具栏。
> - 未保存退出：新增 `UnsavedDialog` + `confirmUnsaved`，三按钮（保存/不保存/取消），返回与关窗共用；保存失败或不支持保存时保持停留，关窗路径用 `allowClose` 防重复弹窗。
> - Windows 验证：首页（桌面/窄屏）、txt/md（编辑/预览）、docx、xlsx、PDF、pptx、未保存对话框截图核对；`npm run typecheck`、`npm run test`（84 项）、`npm run lint`、`npm run build` 通过。
> - Android：当前 `adb devices` 无设备，真机验证（首页最近、SAF 重开、三按钮对话框、图标）待补；代码路径与桌面共用，SAF 读取已有单测覆盖。
> - 详见 `docs/notes/2026-12-13-us-022-simpleoffice-home.md`。

> **后续调整（2026-12-14）**
>
> - PDF 工具栏移除“加载 x ms · 渲染 y ms”，`PdfViewer` 不再记录 `loadMs` / `renderMs`。
> - docx 顶部解析提示条移除：mammoth 的“未识别元素”类提示不再展示；转换层仍返回 `warnings` 供单测。
> - “打开”对话框记忆上次目录：`src/stores/lastDir.ts`（`localStorage` 键 `simpleoffice.lastdir.v1`）+ `OpenFileOptions.defaultPath`；仅桌面生效，SAF 由系统记忆。
> - docx 编辑新增格式栏（字体/字号/加粗/斜体/下划线/标题 1–3/有序无序列表/对齐/行距）与页内查找（Ctrl+F，命中高亮 + 上一个/下一个）；导出同步写入字体、字号、下划线、对齐、行距。
> - 已知限制：mammoth 导入不保留字体族/字号/对齐/行距，因此“设置后保存、在本应用重新打开”看不到这些样式（文件本身有，Word/WPS 正常）。
> - 新增依赖：`@tiptap/extension-text-align`、`@tiptap/extension-underline`（均 2.27.3，官方包）；字体/行距为自研扩展 `src/converters/richText.ts`。
> - 详见 `docs/notes/2026-12-14-docx-格式栏与查找.md`。

**US-023 系统文件关联（默认打开方式）**（priority 22）
验收：安装包在 Windows 注册 txt/md/docx/xlsx/pptx/pdf 的“打开方式”候选（HKCU，无需管理员），用户在“默认应用”里可把
simpleOffice 设为默认；双击已关联文件时应用直接打开该文档（无文件时不闪首页）。Android 端重新构建安装后，文件管理器
“打开方式”出现 simpleOffice，冷启动与已运行两种情况下都能打开 txt/docx 等已关联格式；不支持的类型给出可读提示。
不登记 .doc/.xls/.ppt 旧格式；不引入新依赖；Typecheck、单测、双端构建通过。

> **US-023 notes（2026-12-14，Windows 程序层通过 / 安装包与 Android 待验）**
>
> - **PRD 归属**：用户 2026-12-14 确认本需求进 PRD，新增 US-023（priority 22），不并入 US-022；US-010/US-012 编号规则不受影响。
> - 注册：`bundle.fileAssociations` 6 条（txt/md/docx/xlsx/pptx/pdf），全部带 `mimeType`；PDF/pptx 为 Viewer。
>   不登记 .doc/.xls/.ppt；Android 的 intent-filter 由 `tauri-build` 在构建期注入（`tauri-file-associations` 标记）。
> - 接收：Windows 走 `std::env::args_os()`（存在 + 受支持扩展名才入队）；Android 走 `RunEvent::Opened` 入同一队列，
>   `take_pending_open` 一次取空；`open-file` 事件只作提示，冷启动不丢请求。
> - **fs scope**：命令行路径不在 fs 插件静态 scope 内，首轮实测 `forbidden path`；改为 setup 中 `app.fs_scope().allow_file(path)`，
>   读写仍复用 `FileAdapter`，不扩大全局 scope。
> - 前端：`stores/openFile.ts`（`routeOpen`/`openByHandle`）由首页与启动打开共用；`stores/startupOpen.ts` 取队列并打开；
>   `App.vue` 先注册监听再取队列，取完才渲染，无首页闪现。
> - Windows 程序层实测（release exe + CDP 读 DOM）：`sample.docx` 直接进 docx 编辑器、`中文.txt` 进文本编辑器、
>   无参数回首页；两个文件均进入“最近”。`npm run typecheck`、`npm run test`（98 项）、`npm run lint` 通过。
> - 安装包：`src-tauri/target/release/bundle/nsis/simpleOffice_0.2.0_x64-setup.exe` 已生成（NSIS 3.13 缓存为手工放置：
>   本机直连 GitHub 仅约 3 KB/s，构建时下载会卡住）。**注册表关联与“默认应用”列表需安装后验证，尚未执行**；
>   安装会写入 HKCU 关联，需用户确认后手动安装。
> - Android：`adb devices` 无设备，intent-filter 注入与真机冷启动/后台打开均待验；代码路径与桌面共用（`resolveStartup` 已有单测）。
> - 已知限制：Windows 需在“设置 → 默认应用”手动选一次；未引入 single-instance，第二个文件会新开进程；
>   Android intent 授权为临时授权，写“最近文件”后重启需重新选择，保存回原文件多为只读（提示另存）。
> - 详见 `docs/notes/2026-12-14-us-023-默认应用.md` 与 `docs/notes/2026-12-14-默认应用方案.md`。

## 7. Agent 开发规范（红线）

1. 严格按 US 顺序执行，一次只做一个故事；每个故事完成后：跑测试 → git commit（信息格式 `US-xxx: 标题`）→ 更新本文档 passes/notes。
2. 禁止引入 §3 清单之外的第三方依赖；确有必要先在 notes 中说明理由并等用户确认。
3. 禁止绕过 FileAdapter 直接访问文件系统；禁止在业务代码中出现平台判断散落（平台分支只允许在 file/ 目录和构建配置中）。
4. 禁止实现 §2.2 非目标功能（尤其 Word→PDF 转换、PDF 新建/生成和 pptx 新建/生成）。
5. 转换层每个模块必须有 Vitest 单测；"打开→改→保存→再打开"往返测试是 docx/xlsx 的硬性验收。
6. 不硬编码绝对路径；不在日志输出文件全文内容。
7. 遇到库能力与 PRD 冲突（如某格式特性无法实现），停下来在 notes 记录并询问用户，不得静默降级。

## 8. 测试样例与双端走查

`tests/samples/` 需准备（agent 生成或用户提供）：
- txt：UTF-8 中文、1MB 大文件
- md：含表格/代码块/图片引用
- docx：中文+多级标题+列表+表格+内嵌图片；一个损坏文件；一个 .doc 旧格式
- xlsx：多 sheet+公式+合并单元格+中文；一个损坏文件
- pptx：3 页以上含图片；pdf：多页中文（仅用于浏览验收）

双端手动走查清单（US-014 验收用）：四种可新建格式（txt/md/docx/xlsx）各走一遍"新建→保存→打开"；pptx 走一遍"打开样例→翻页"；PDF 走一遍"打开样例→翻页/缩放"；docx/xlsx 各走一遍"打开样例→修改→保存→再打开"；Android 端额外验证 SAF 授权拒绝与重启后 URI 失效场景。

## 9. 环境准备（Windows 开发机）

1. Node.js LTS + pnpm/npm
2. Rust 工具链（rustup，含 MSVC target）
3. Visual Studio C++ Build Tools；WebView2 Runtime（Win10/11 一般已内置）
4. Android Studio + Android SDK + NDK + JDK（Tauri Android 构建要求，版本按 Tauri 2 官方 prerequisites 文档）
5. opencode（在 `editor/` 目录内启动，自动读取 AGENTS.md）
6. `npm create tauri-app` 初始化后 `tauri android init`

## 10. 已知风险与边界（向用户透明）

| 风险 | 影响 | 对策 |
|---|---|---|
| docx/xlsx 往返有损 | 复杂版式、图表、透视表丢失 | 首次保存明确提示；PRD 已界定"基本编辑" |
| Android WebView 版本参差 | Univer 编译目标 Chrome 88+，且依赖 Intl.Segmenter | 启动时检测能力，必要时引入 @formatjs/intl-segmenter polyfill；过旧 WebView 提示升级 |
| pptx 无成熟渲染库 | 只能简化浏览 | 已界定为文字+图片提取视图 |
| pptx 新建能力取消 | 无模板化 pptx 生成 | 用户 2026-12-12 确认仅保留简化浏览；US-012 编号保留不复用 |
| xlsx 只读态常驻编辑 UI | 比纯浏览多约 116 MB JS heap（325 MB vs 209 MB，两口径推断） | **不实施模式分离**：单工作簿 326–330 MB 在 4 GB 机器可接受；切换重建 Univer 会丢撤销栈并增加回归风险，详见 US-014 notes |
| Android SAF 授权失效 | 重启后无法直接写回原文件 | 适配层兜底：提示重新选择保存位置 |

---

内容由 AI 生成
