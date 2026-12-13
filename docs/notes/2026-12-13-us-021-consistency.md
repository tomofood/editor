# 2026-12-13 US-021 全站一致性检查与修正

范围：只检查与修正，不引入新设计；xlsx 窄屏标签问题在本故事定案。

## 检查清单（Windows 1000×720 + 真机 369×812 / 812×369）

| 项目 | 结论 | 证据 |
| --- | --- | --- |
| 对比度 | **修正（改 token 值，不改用途）** | `--ui-text-tertiary` 当前值 **#76746F**（原 #9B9A97），背景 #FBFBFA 上 **4.51:1**、白底 4.67:1；用途不变：行号槽、首页页脚/格式说明、PDF 标签。`--ui-danger` 当前值 **#CC3E39**（原 #D44C47），**4.70:1**。正文 11.84、次级 4.93、警告 5.0 原本达标 |
| 44px 触控 | 通过（自有控件） | 首页 10 个按钮、PDF 5 个、pptx 3 个、txt 2 个全部 ≥44；docx 胶囊/浮动条见 US-019；分段控件视觉 26、热区 44（US-018）。`sidebar 关闭 24px` 等 Univer 内部按钮是**引擎既有行为**（库自带尺寸，本次重设计未改其 DOM/样式），不属于本次引入的回归 |
| 焦点环 | 通过 | `base.css` 全局 `:focus-visible { outline: 2px solid var(--ui-focus) }`；`outline: none` 仅出现在 CodeMirror / Tiptap 编辑区，不作用于按钮 |
| 横向滚动 | 通过 | Windows 7 页 `scrollWidth == clientWidth`；Android 首页/txt/pdf/pptx/xlsx 均无页面级横滚；xlsx 内 1 个 Univer 表格自身横向滚动容器属正常 |
| 安全区 | 通过 | `PageHeader` 的 `padding-top: env(safe-area-inset-top)`、`StatusLine`/`FloatingBar` 的 `env(safe-area-inset-bottom)`；竖屏与横屏截图中状态栏/手势区均未遮挡内容 |
| 浮层不遮挡内容 | 通过 | docx 滚到底间距 44–72px；PDF 滚到底 43px；pptx 单页不触底 |
| 双端字体/间距 | 通过 | 同一套 token；Android 系统字体缩放 1.15 导致计算字号 ×1.15（16→18.4），属设备设置而非样式偏差 |
| 无残留旧布局/旧按钮 | 通过 | `.modes` / `.text-button` / `.meta` 静态扫描 + 运行时 DOM 扫描均为 0 |
| data-testid | 通过 | `segmenter-status`、`pptx-badge`、`pptx-notice`、`pptx-slide`、`docx-error`、`xlsx-warning`、`xlsx-error` 均保留 |
| xlsx header:false | 确认 | 维持 `header:false`、无工具栏/公式栏，属 US-007 既有决策，本次重设计未改变，避免后续被误判为遗漏 |

## xlsx 窄屏标签：结论与决策

**变量分离**

1. 横屏（812×369）：三个标签可见、点按切换成功（销售数据 → 统计，`aria-selected` 同步）。
2. 竖屏（369×812）、未改动时：底部栏被缩放/计数/网格线三组控件挤压，标签只剩 1 个可见，点按命中的是缩放按钮，无法切换。
3. 竖屏、运行时注入「隐藏标签组之外的 footer 分组」后：三个标签恢复可见，点按切换成功（销售数据 → 说明 → 统计）。

**结论**：是**控件挤压**（宽度不变，去掉三组控件即恢复），不是宽度不足或触摸事件故障。

**决策：修**。成本等级 **1（纯 CSS）**，未使用配置 API，未触碰 Univer 源码。

- 实现：`SheetEditor.vue` 在 `@media (max-width: 600px)` 下隐藏 `footer > section` 里除标签组之外的 `div` / `section`。
- 代价：窄屏不显示缩放滑块、选区统计、网格线开关；≥601px 与横屏自动恢复。
- 未选方案：`footer: { zoomSlider/statisticBar/menus: false }` 属初始化时静态配置，旋转后不会恢复，且要为窄屏单独分叉初始化参数；改源码/patch 未批准且无必要。
- 风险：选择器依赖 Univer footer 层级与 `role="tab"`，升级 Univer 需回归此页。

## 脏标记标准（沿用 SheetEditor 的修复模式）

- 规则：打开文件后 `dirty` 必须为 false；初始化阶段的内部变更不得计脏；只有用户交互后的变更才置脏。
- TextEditor / MarkdownEditor：挂载后 `markSaved()`，仅在 CodeMirror `docChanged` 时置脏。
- DocxEditor：`editorReady` 门控 Tiptap `onUpdate`，加载完成后再 `markSaved()`。
- SheetEditor：`markSaved()` + 宿主 `pointerdown`/`keydown` 门控。
- 实测：txt / md / docx / xlsx 打开后均为 `dirty=false`（Windows；xlsx 另在真机复测）。

## 修正清单

1. `src/styles/tokens.css`：`--ui-text-tertiary` → #76746F，`--ui-danger` → #CC3E39。
2. `src/editors/SheetEditor.vue`：窄屏隐藏 footer 非标签分组。

## 验证

- typecheck、lint、79 个单测通过。
- 成品 e2e APK 复测：三个标签可见，点按切换成功；状态栏「解析 91 ms · 渲染 100 ms」。
- 截图：`2026-12-13-us-021-xlsx-tabs-fixed.png`（切换前）、`...-xlsx-tabs-switched.png`（切到统计）、`...-xlsx-landscape.png`（横屏对照）。

## 状态

- 通过（双端）。已知限制：窄屏无缩放/统计/网格线控件（决策记录如上）。
