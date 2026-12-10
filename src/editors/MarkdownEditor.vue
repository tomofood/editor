<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";

import { encodeMarkdown, renderMarkdown } from "../converters/markdown";
import { getFileAdapter } from "../file";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";

const host = ref<HTMLDivElement | null>(null);
const mode = ref<"edit" | "preview">("edit");
const previewHtml = ref("");
const status = ref("");
const saving = ref(false);
const chars = ref(documentState.content.length);
const loadMs = ref<number | null>(null);

let view: EditorView | null = null;
let unlistenClose: (() => void) | undefined;
let backListener: { unregister: () => Promise<void> } | undefined;
let allowClose = false;

async function save(): Promise<void> {
  if (!view || saving.value || !documentState.handle) return;
  saving.value = true;
  status.value = "保存中…";
  try {
    await (
      await getFileAdapter()
    ).save(documentState.handle, encodeMarkdown(view.state.doc.toString()));
    markSaved();
    status.value = `已保存 ${new Date().toLocaleTimeString()}`;
  } catch (error) {
    status.value = `保存失败：${error instanceof Error ? error.message : String(error)}`;
  } finally {
    saving.value = false;
  }
}

function confirmDiscard(message: string, okLabel: string): Promise<boolean> {
  return ask(message, { title: "未保存", kind: "warning", okLabel, cancelLabel: "取消" });
}

async function backToHome(): Promise<void> {
  if (
    documentState.dirty &&
    !(await confirmDiscard("当前文件有未保存的修改，确定返回？", "返回"))
  ) {
    return;
  }
  closeDocument();
}

function showEditor(): void {
  mode.value = "edit";
  void nextTick(() => view?.requestMeasure());
}

function showPreview(): void {
  previewHtml.value = renderMarkdown(view?.state.doc.toString() ?? documentState.content);
  mode.value = "preview";
}

function onPreviewClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("a")) event.preventDefault();
}

onMounted(async () => {
  const started = globalThis.performance.now();
  view = new EditorView({
    doc: documentState.content,
    extensions: [
      basicSetup,
      EditorView.lineWrapping,
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            void save();
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          chars.value = update.state.doc.length;
          markDirty();
        }
      }),
    ],
    parent: host.value!,
  });
  markSaved();
  globalThis.requestAnimationFrame(() => {
    loadMs.value = Math.round(globalThis.performance.now() - started);
  });

  const win = getCurrentWindow();
  unlistenClose = await win.onCloseRequested(async (event) => {
    if (!documentState.dirty || allowClose) return;
    event.preventDefault();
    if (await confirmDiscard("当前文件有未保存的修改，确定关闭应用？", "退出")) {
      allowClose = true;
      await win.destroy();
    }
  });

  backListener = await onBackButtonPress(() => {
    void backToHome();
  });
});

onUnmounted(() => {
  unlistenClose?.();
  void backListener?.unregister();
  view?.destroy();
  view = null;
});
</script>

<template>
  <main class="editor-page">
    <header>
      <button type="button" class="text-button" @click="backToHome">返回</button>
      <strong class="title">
        <span v-if="documentState.dirty" class="dirty" title="未保存">●</span>
        {{ documentState.name }}
      </strong>
      <div class="modes">
        <button type="button" :class="{ active: mode === 'edit' }" @click="showEditor">编辑</button>
        <button type="button" :class="{ active: mode === 'preview' }" @click="showPreview">
          预览
        </button>
      </div>
      <button type="button" :disabled="saving" @click="save">保存</button>
    </header>

    <p class="meta">
      {{ chars }} 字符
      <span v-if="loadMs !== null"> · 加载 {{ loadMs }} ms</span>
      <span v-if="status"> · {{ status }}</span>
    </p>

    <div class="body">
      <div v-show="mode === 'edit'" ref="host" class="host"></div>
      <!-- markdown-it 已设置 html:false，原始 HTML 会被转义 -->
      <!-- eslint-disable vue/no-v-html -->
      <div
        v-show="mode === 'preview'"
        class="preview markdown-body"
        @click="onPreviewClick"
        v-html="previewHtml"
      ></div>
      <!-- eslint-enable vue/no-v-html -->
    </div>
  </main>
</template>

<style scoped>
.editor-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #ffffff;
  color: #1f2328;
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif;
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-bottom: 1px solid #d0d7de;
}
.title {
  flex: 1;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
}
.dirty {
  margin-right: 4px;
  color: #cf222e;
}
button {
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}
button:disabled {
  cursor: default;
  opacity: 0.6;
}
.text-button {
  border: none;
  background: transparent;
  color: #0969da;
}
.modes {
  display: flex;
}
.modes button {
  border: 1px solid #d0d7de;
  background: #f6f8fa;
  color: #24292f;
}
.modes button + button {
  border-left: none;
}
.modes button.active {
  background: #0969da;
  border-color: #0969da;
  color: #ffffff;
}
.meta {
  margin: 0;
  padding: 6px 12px;
  font-size: 12px;
  color: #656d76;
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.host {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.host :deep(.cm-editor) {
  height: 100%;
}
.host :deep(.cm-scroller) {
  overflow: auto;
}
.preview {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 24px 32px 64px;
  line-height: 1.65;
}
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4) {
  margin: 1.2em 0 0.6em;
  font-weight: 600;
  line-height: 1.25;
}
.markdown-body :deep(h1) {
  font-size: 26px;
  border-bottom: 1px solid #d8dee4;
  padding-bottom: 0.3em;
}
.markdown-body :deep(h2) {
  font-size: 21px;
  border-bottom: 1px solid #d8dee4;
  padding-bottom: 0.3em;
}
.markdown-body :deep(h3) {
  font-size: 17px;
}
.markdown-body :deep(p) {
  margin: 0.6em 0;
}
.markdown-body :deep(ul),
.markdown-body :deep(ol) {
  margin: 0.6em 0;
  padding-left: 2em;
}
.markdown-body :deep(li) {
  margin: 0.2em 0;
}
.markdown-body :deep(code) {
  padding: 0.15em 0.35em;
  font-family: "Cascadia Code", Consolas, "Courier New", monospace;
  font-size: 0.9em;
  background: #f2f4f6;
  border-radius: 4px;
}
.markdown-body :deep(pre) {
  margin: 0.8em 0;
  padding: 12px 16px;
  overflow: auto;
  background: #f6f8fa;
  border-radius: 6px;
}
.markdown-body :deep(pre code) {
  padding: 0;
  background: transparent;
  font-size: 13px;
}
.markdown-body :deep(table) {
  margin: 0.8em 0;
  border-collapse: collapse;
}
.markdown-body :deep(th),
.markdown-body :deep(td) {
  border: 1px solid #d0d7de;
  padding: 6px 12px;
}
.markdown-body :deep(th) {
  background: #f6f8fa;
  font-weight: 600;
}
.markdown-body :deep(blockquote) {
  margin: 0.8em 0;
  padding: 0 1em;
  color: #656d76;
  border-left: 3px solid #d0d7de;
}
.markdown-body :deep(img) {
  max-width: 100%;
}
.markdown-body :deep(a) {
  color: #0969da;
  text-decoration: none;
}
.markdown-body :deep(hr) {
  margin: 1.4em 0;
  border: none;
  border-top: 1px solid #d8dee4;
}
</style>
