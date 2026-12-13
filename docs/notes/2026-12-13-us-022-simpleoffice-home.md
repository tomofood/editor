# US-022 品牌更名与首页 / 工具栏统一

日期：2026-12-13
状态：Windows 通过；Android 真机待补（`adb devices` 无设备）

## 范围

1. 应用更名 `simpleOffice`，更换“蓝色叠页”图标（Windows + Android）。
2. 首页重构：只保留“新建”“打开”，新增“最近”列表。
3. 六种文档工具栏统一到底部浮动条，选中态加强。
4. 移除底部状态提示（字符数 / 加载耗时）、pptx「简化视图」标注、PDF「浏览」标签。
5. 未保存返回 / 关窗统一为“保存 / 不保存 / 取消”三按钮对话框。
6. 保存 / 导出反馈改为顶部 toast。

## 实现要点

### 品牌与图标

- `package.json`、`package-lock.json`、`src-tauri/tauri.conf.json`（`productName`、窗口标题）、
  `index.html`、`README.md`、Android `strings.xml` 统一为 `simpleOffice`。
- 图标源文件 `src/assets/app-icon.svg`（蓝色叠页），通过 `npx tauri icon` 生成
  `src-tauri/icons/*`；Android adaptive icon 同步写入
  `mipmap-*`、`mipmap-anydpi-v26/ic_launcher.xml`、`values/ic_launcher_background.xml`（白底）。
- `identifier` 保持 `com.texteditor.app` 不变。

### 首页与最近文件

- `src/pages/Home.vue`：品牌标题 + “新建”菜单（txt / Markdown / Word / Excel）+
  “打开”（`ALL_OPEN_FILTERS`，按扩展名路由）+ “最近”。
- `src/stores/recent.ts`：`localStorage` 键 `simpleoffice.recent.v1`，最多 8 条；
  `touchRecent` / `removeRecent` / `clearRecent` / `loadRecent`；时间显示“刚刚 / N 分钟前 / N 天前 / 日期”。
- `src/stores/document.ts`：导出 `detectFormat`，未知扩展名在首页给出“不支持的文件类型”提示。
- `src/file/filters.ts`：新增 `ALL_OPEN_FILTERS`；Android MIME 表补 `.doc/.xls/.ppt`。

### 按句柄读取

- `FileAdapter.read(handle)`：
  - 桌面：按路径 `readFile`，错误经 `mapFsError` 映射（删除 → `not-found`）。
  - Android：先查持久化读权限，再查当前授权；均无则抛 `permission-denied`，
    提示“文件授权已失效，请重新选择文件”。
- 单测覆盖：桌面读取 / 文件不存在；Android 持久授权读取 / 授权失效不读取。

### 工具栏与提示

- 新增 `EditorToolbar.vue`（编辑 / 预览分段 + 可选次要按钮 + 保存），
  与 `FloatingBar.vue` 组合使用。
- `TextEditor` / `MarkdownEditor` / `DocxEditor` / `SheetEditor` 全部改为底部浮动条；
  xlsx 使用 `bottom="52px"` 避开 Univer 底部标签栏。
- `.ui-segmented` 选中态改为 `--ui-accent` 深色实底 + 白字，未选中为次要文字色。
- 删除 `StatusLine.vue` 与 `--statusbar-h`；保存 / 导出 / 失败反馈统一走
  `showToast`（`src/stores/toast.ts` + `AppToast.vue`）。
- docx / xlsx 解析警告仍保留顶部提示条；PDF 的加载与渲染耗时保留在其工具栏。

### 未保存退出

- 新增 `src/components/UnsavedDialog.vue` + `src/stores/unsaved.ts` 的
  `confirmUnsaved(name)`，返回 `save | discard | cancel`。
- 四个编辑器统一：
  - `closeIfSaved()`：未修改直接关闭；`save` 分支保存失败返回 false，保持停留；
  - 返回按钮与 `onCloseRequested` 共用；关窗确认后 `allowClose = true` 再 `destroy()`，防重复弹窗。
- 替换原先仅两按钮的 `@tauri-apps/plugin-dialog` `ask`（docx 版式提示与 xlsx 高级特性提示仍保留 `ask`）。

### 清理

- `PptxViewer.vue`：删除页头「简化视图」badge、说明条与 `parseMs`。
- `PdfViewer.vue`：删除页头「浏览」标签。
- 移除 `src-tauri/icons/ios/`（项目仅 Windows / Android）。

## 验证

- `npm run typecheck` 通过。
- `npm run test`：15 个测试文件 / 84 项全部通过。
- `npm run lint` 通过（补充 ESLint 浏览器全局：`PointerEvent`、`Node`、`KeyboardEvent`、
  `HTMLDialogElement`、`HTMLButtonElement`）。
- `npm run build` 通过。
- Windows（Edge headless + CDP 截图核对）：
  - 首页桌面 / 窄屏、最近列表、新建菜单；
  - txt、Markdown（编辑 / 预览）、docx、xlsx 浮动工具栏；
  - PDF、pptx 页头无多余标签；
  - 未保存返回弹出三按钮对话框。

## 待补

- Android 真机：首页最近列表、SAF 最近文件重开（含授权失效提示）、
  三按钮对话框、启动图标与名称显示。当前 `adb devices` 无设备，验证后在本文件与 PRD notes 补记。
