<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { Editor, type JSONContent } from "@tiptap/core";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";

import {
  DocxExportError,
  DocxParseError,
  docxHtmlToJson,
  exportDocx,
  importDocx,
} from "../converters/docx";
import { tiptapExtensions } from "../converters/tiptapExtensions";
import { convertHtmlToMarkdown, toAssetFolderName } from "../converters/docxToMarkdown";
import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import EditorToolbar from "../components/EditorToolbar.vue";
import FloatingBar from "../components/FloatingBar.vue";
import PageHeader from "../components/PageHeader.vue";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";
import { touchRecent } from "../stores/recent";
import { showToast } from "../stores/toast";
import { confirmUnsaved } from "../stores/unsaved";

const host = ref<HTMLDivElement | null>(null);
const mode = ref<"preview" | "edit">("preview");
const status = ref<"loading" | "ready" | "error">("loading");
const previewHtml = ref("");
const error = ref("");
const warnings = ref<string[]>([]);
const saving = ref(false);
const exporting = ref(false);

let editor: Editor | null = null;
let initialJson: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
let editorReady = false;
let layoutWarningShown = false;
let unlistenClose: (() => void) | undefined;
let backListener: { unregister: () => Promise<void> } | undefined;
let allowClose = false;

function ensureEditor(): void {
  if (editor || !host.value) return;
  editorReady = false;
  editor = new Editor({
    element: host.value,
    content: initialJson,
    extensions: tiptapExtensions,
    onUpdate: () => {
      if (editorReady) markDirty();
    },
  });
  editorReady = true;
}

async function load(): Promise<void> {
  try {
    if (documentState.data) {
      const result = await importDocx(documentState.data);
      previewHtml.value = result.html;
      warnings.value = result.warnings;
      initialJson = docxHtmlToJson(result.html);
      markSaved();
      mode.value = "preview";
    } else {
      // 新建空白 docx
      initialJson = { type: "doc", content: [{ type: "paragraph" }] };
      previewHtml.value = "";
      mode.value = "edit";
    }
    status.value = "ready";
  } catch (caught) {
    error.value =
      caught instanceof DocxParseError
        ? caught.message
        : `无法解析 docx：${caught instanceof Error ? caught.message : String(caught)}`;
    status.value = "error";
  }
  if (status.value === "ready" && mode.value === "edit") {
    await nextTick();
    ensureEditor();
  }
}

async function showEdit(): Promise<void> {
  mode.value = "edit";
  await nextTick();
  ensureEditor();
}

function showPreview(): void {
  if (editor) previewHtml.value = editor.getHTML();
  mode.value = "preview";
}

function setMode(next: "edit" | "preview"): void {
  if (next === "edit") void showEdit();
  else showPreview();
}

function onPreviewClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("a")) event.preventDefault();
}

/** 返回 true 表示可以关闭（已保存或不保存）；false 表示用户取消或保存失败。 */
async function closeIfSaved(): Promise<boolean> {
  if (!documentState.dirty) return true;
  const choice = await confirmUnsaved(documentState.name);
  if (choice === "cancel") return false;
  if (choice === "save") return save();
  return true;
}

async function backToHome(): Promise<void> {
  if (!(await closeIfSaved())) return;
  closeDocument();
}

async function save(): Promise<boolean> {
  if (saving.value || status.value !== "ready" || !documentState.handle) return false;

  if (!layoutWarningShown) {
    const confirmed = await ask("复杂版式（页眉页脚、分栏、精确排版等）可能丢失，确定保存？", {
      title: "保存 docx",
      kind: "warning",
      okLabel: "保存",
      cancelLabel: "取消",
    });
    if (!confirmed) return false;
    layoutWarningShown = true;
  }

  saving.value = true;
  try {
    const json = editor?.getJSON() ?? initialJson;
    const bytes = await exportDocx(json);
    await (await getFileAdapter()).save(documentState.handle, bytes);
    if (editor) previewHtml.value = editor.getHTML();
    markSaved();
    touchRecent(documentState.handle);
    showToast("已保存", "success");
    return true;
  } catch (caught) {
    showToast(
      caught instanceof DocxExportError && caught.code === "remote-image"
        ? "文档中的网络图片暂时无法保存，请先另存为本地图片后重新插入。"
        : `保存失败：${toUserMessage(caught)}`,
      "error",
    );
    return false;
  } finally {
    saving.value = false;
  }
}

async function exportMarkdown(): Promise<void> {
  if (exporting.value || status.value !== "ready") return;
  exporting.value = true;
  try {
    const html = editor?.getHTML() ?? previewHtml.value;
    if (!html.trim()) throw new Error("文档内容为空");

    const base = documentState.name.replace(/\.docx?$/i, "") || "document";
    const folder = toAssetFolderName(base);
    const converted = convertHtmlToMarkdown(html, folder);
    const adapter = await getFileAdapter();
    const dir = await adapter.pickDirectory();
    if (!dir) return;

    const encoder = new TextEncoder();
    await adapter.writeInDirectory(dir, `${base}.md`, encoder.encode(converted.markdown));
    for (const asset of converted.assets) {
      await adapter.writeInDirectory(dir, asset.path, asset.data);
    }
    const note = converted.warnings.length ? ` · ${converted.warnings.length} 条提示` : "";
    showToast(`已导出 ${base}.md（${converted.assets.length} 张图片）${note}`, "success");
  } catch (caught) {
    showToast(`导出失败：${caught instanceof Error ? caught.message : String(caught)}`, "error");
  } finally {
    exporting.value = false;
  }
}

onMounted(async () => {
  await load();

  const win = getCurrentWindow();
  unlistenClose = await win.onCloseRequested(async (event) => {
    if (allowClose || !documentState.dirty) return;
    event.preventDefault();
    if (!(await closeIfSaved())) return;
    allowClose = true;
    await win.destroy();
  });

  backListener = await onBackButtonPress(() => {
    void backToHome();
  });
});

onUnmounted(() => {
  unlistenClose?.();
  void backListener?.unregister();
  editor?.destroy();
  editor = null;
});
</script>

<template>
  <main class="docx-page ui-enter">
    <PageHeader :title="documentState.name" :dirty="documentState.dirty" @back="backToHome" />

    <p v-if="warnings.length" class="ui-notice">
      解析提示 {{ warnings.length }} 条：{{ warnings.join("；") }}
    </p>

    <div v-if="status === 'loading'" class="state">正在解析 docx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="docx-error">
      <p>{{ error }}</p>
      <button type="button" class="ui-text-btn" @click="backToHome">返回首页</button>
    </div>

    <div v-else class="body">
      <!-- mammoth 已转义正文文本，并过滤 javascript: 链接；图片转为 data URI -->
      <!-- eslint-disable vue/no-v-html -->
      <div
        v-show="mode === 'preview'"
        class="preview docx-body"
        @click="onPreviewClick"
        v-html="previewHtml"
      ></div>
      <!-- eslint-enable vue/no-v-html -->
      <div v-show="mode === 'edit'" ref="host" class="editor-host"></div>
    </div>

    <FloatingBar v-if="status === 'ready'">
      <EditorToolbar
        :mode="mode"
        :saving="saving"
        extra-label="另存为 Markdown"
        :extra-disabled="exporting"
        @update:mode="setMode"
        @extra="exportMarkdown"
        @save="save"
      />
    </FloatingBar>
  </main>
</template>

<style scoped>
.docx-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--ui-bg);
  color: var(--ui-text);
  font-family: var(--font-sans);
}
.state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--ui-text-secondary);
  font-size: 14px;
}
.state.error {
  color: var(--ui-danger);
}
.state.error p {
  max-width: 560px;
  margin: 0;
  text-align: center;
  line-height: 1.6;
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  justify-content: center;
}
.preview,
.editor-host {
  width: min(var(--content-max), 100%);
  min-height: 0;
  overflow: auto;
}
.preview {
  padding: 56px 24px 120px;
  font-size: 16px;
  line-height: 1.7;
}
.editor-host :deep(.tiptap) {
  min-height: 100%;
  padding: 56px 24px 120px;
  outline: none;
  font-size: 16px;
  line-height: 1.7;
}
.docx-body :deep(h1),
.docx-body :deep(h2),
.docx-body :deep(h3),
.editor-host :deep(h1),
.editor-host :deep(h2),
.editor-host :deep(h3) {
  margin: 1.2em 0 0.6em;
  font-weight: 600;
  line-height: 1.25;
}
.docx-body :deep(h1),
.editor-host :deep(h1) {
  font-size: 26px;
}
.docx-body :deep(h2),
.editor-host :deep(h2) {
  font-size: 21px;
}
.docx-body :deep(h3),
.editor-host :deep(h3) {
  font-size: 17px;
}
.docx-body :deep(p),
.editor-host :deep(p) {
  margin: 0.6em 0;
}
.docx-body :deep(ul),
.docx-body :deep(ol),
.editor-host :deep(ul),
.editor-host :deep(ol) {
  margin: 0.6em 0;
  padding-left: 2em;
}
.docx-body :deep(li),
.editor-host :deep(li) {
  margin: 0.2em 0;
}
.docx-body :deep(table),
.editor-host :deep(table) {
  margin: 0.8em 0;
  border-collapse: collapse;
}
.docx-body :deep(th),
.docx-body :deep(td),
.editor-host :deep(th),
.editor-host :deep(td) {
  border: 1px solid var(--ui-border);
  padding: 6px 12px;
}
.docx-body :deep(th),
.editor-host :deep(th) {
  background: var(--ui-bg);
  font-weight: 600;
}
.docx-body :deep(img),
.editor-host :deep(img) {
  max-width: 100%;
  height: auto;
}
.docx-body :deep(a),
.editor-host :deep(a) {
  color: var(--ui-text);
  text-decoration: none;
}
@media (max-width: 600px) {
  .preview {
    padding: 32px 16px 120px;
  }
  .editor-host :deep(.tiptap) {
    padding: 32px 16px 120px;
  }
}
</style>
