<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";

import { encodeMarkdown, renderMarkdown } from "../converters/markdown";
import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import type { DirectoryHandle } from "../file/adapter";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";

const host = ref<HTMLDivElement | null>(null);
const mode = ref<"edit" | "preview">("edit");
const previewHtml = ref("");
const status = ref("");
const saving = ref(false);
const chars = ref(documentState.content.length);
const loadMs = ref<number | null>(null);
const previewRef = ref<HTMLDivElement | null>(null);
const imageDir = ref<DirectoryHandle | null>(null);
const imageWarning = ref("");

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  webp: "image/webp",
};
const objectUrls: string[] = [];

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
    status.value = `保存失败：${toUserMessage(error)}`;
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

function revokeObjectUrls(): void {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.length = 0;
}

/** 把相对图片解析为 blob URL；读取不到时提示用户选择图片所在文件夹。 */
async function resolveImages(): Promise<void> {
  revokeObjectUrls();
  const container = previewRef.value;
  if (!container) return;
  const images = [...container.querySelectorAll("img")];
  const missing: string[] = [];
  const adapter = await getFileAdapter();

  for (const image of images) {
    const src = image.getAttribute("src") ?? "";
    if (!src || /^(https?:|data:|blob:|#)/i.test(src)) continue;
    const relative = src.replace(/^\.\//, "");
    const readImage = async (): Promise<ArrayBuffer | null> => {
      try {
        if (imageDir.value) return await adapter.readInDirectory(imageDir.value, relative);
        if (documentState.handle) {
          return await adapter.readRelative(documentState.handle, relative);
        }
        return null;
      } catch {
        return null;
      }
    };
    const data = await readImage();
    if (!data) {
      missing.push(src);
      continue;
    }
    const extension = relative.split(".").pop()?.toLowerCase() ?? "";
    const url = URL.createObjectURL(
      new Blob([data], { type: IMAGE_MIME[extension] ?? "application/octet-stream" }),
    );
    objectUrls.push(url);
    image.src = url;
  }

  imageWarning.value = missing.length ? `有 ${missing.length} 张相对图片无法读取。` : "";
}

async function chooseImageFolder(): Promise<void> {
  const dir = await (await getFileAdapter()).pickDirectory();
  if (!dir) return;
  imageDir.value = dir;
  await resolveImages();
}

async function showPreview(): Promise<void> {
  previewHtml.value = renderMarkdown(view?.state.doc.toString() ?? documentState.content);
  mode.value = "preview";
  await nextTick();
  await resolveImages();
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
  revokeObjectUrls();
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

    <p v-if="mode === 'preview' && imageWarning" class="image-warning">
      {{ imageWarning }}
      <button type="button" @click="chooseImageFolder">选择图片文件夹</button>
    </p>

    <div class="body">
      <div v-show="mode === 'edit'" ref="host" class="host"></div>
      <!-- markdown-it 已设置 html:false，原始 HTML 会被转义 -->
      <!-- eslint-disable vue/no-v-html -->
      <div
        v-show="mode === 'preview'"
        ref="previewRef"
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
  background: var(--ui-bg);
  color: var(--ui-text);
  font-family: var(--font-sans);
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--ui-border);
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
  color: var(--ui-danger);
}
.image-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding: 6px 12px;
  font-size: 12px;
  color: var(--ui-warning-text);
  background: var(--ui-warning-bg);
  border-bottom: 1px solid var(--ui-warning-border);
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
  color: var(--ui-text);
}
.modes {
  display: flex;
}
.modes button {
  border: 1px solid var(--ui-border);
  background: var(--ui-bg);
  color: var(--ui-text);
}
.modes button + button {
  border-left: none;
}
.modes button.active {
  background: var(--ui-text);
  border-color: var(--ui-text);
  color: var(--ui-surface);
}
.meta {
  margin: 0;
  padding: 6px 12px;
  font-size: 12px;
  color: var(--ui-text-secondary);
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
  border-bottom: 1px solid var(--ui-border-strong);
  padding-bottom: 0.3em;
}
.markdown-body :deep(h2) {
  font-size: 21px;
  border-bottom: 1px solid var(--ui-border-strong);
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
  background: var(--ui-hover);
  border-radius: 4px;
}
.markdown-body :deep(pre) {
  margin: 0.8em 0;
  padding: 12px 16px;
  overflow: auto;
  background: var(--ui-bg);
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
  border: 1px solid var(--ui-border);
  padding: 6px 12px;
}
.markdown-body :deep(th) {
  background: var(--ui-bg);
  font-weight: 600;
}
.markdown-body :deep(blockquote) {
  margin: 0.8em 0;
  padding: 0 1em;
  color: var(--ui-text-secondary);
  border-left: 3px solid var(--ui-border);
}
.markdown-body :deep(img) {
  max-width: 100%;
}
.markdown-body :deep(a) {
  color: var(--ui-text);
  text-decoration: none;
}
.markdown-body :deep(hr) {
  margin: 1.4em 0;
  border: none;
  border-top: 1px solid var(--ui-border-strong);
}
</style>
