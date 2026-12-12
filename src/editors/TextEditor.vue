<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";

import { encodeText } from "../converters/txt";
import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";

const host = ref<HTMLDivElement | null>(null);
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
    ).save(documentState.handle, encodeText(view.state.doc.toString()));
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
      <button type="button" :disabled="saving" @click="save">保存</button>
    </header>

    <p class="meta">
      {{ chars }} 字符
      <span v-if="loadMs !== null"> · 加载 {{ loadMs }} ms</span>
      <span v-if="status"> · {{ status }}</span>
    </p>

    <div ref="host" class="host"></div>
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
.meta {
  margin: 0;
  padding: 6px 12px;
  font-size: 12px;
  color: #656d76;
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
</style>
