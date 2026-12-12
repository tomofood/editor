<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";

import PageHeader from "../components/PageHeader.vue";
import StatusLine from "../components/StatusLine.vue";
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
  <main class="editor-page ui-enter">
    <PageHeader :title="documentState.name" :dirty="documentState.dirty" @back="backToHome">
      <template #actions>
        <button type="button" class="ui-text-btn" :disabled="saving" @click="save">保存</button>
      </template>
    </PageHeader>

    <div class="editor-body">
      <div class="editor-column">
        <div ref="host" class="host"></div>
      </div>
    </div>

    <StatusLine>
      {{ chars }} 字符
      <template v-if="loadMs !== null"> · 加载 {{ loadMs }} ms</template>
      <template v-if="status"> · {{ status }}</template>
    </StatusLine>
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
.editor-body {
  flex: 1;
  min-height: 0;
  display: flex;
  justify-content: center;
}
.editor-column {
  width: min(var(--editor-max), 100%);
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.host {
  height: 100%;
}
.host :deep(.cm-editor) {
  height: 100%;
  background: transparent;
}
.host :deep(.cm-editor.cm-focused) {
  outline: none;
}
.host :deep(.cm-scroller) {
  overflow: auto;
  padding: 56px 24px 96px;
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.7;
}
.host :deep(.cm-content) {
  caret-color: var(--ui-text);
}
.host :deep(.cm-gutters) {
  border-right: none;
  background: transparent;
  color: var(--ui-text-tertiary);
  opacity: 0.55;
}
.host :deep(.cm-lineNumbers .cm-gutterElement) {
  min-width: 24px;
}
.host :deep(.cm-activeLine) {
  background: #f7f7f5;
}
.host :deep(.cm-activeLineGutter) {
  background: transparent;
}
.host :deep(.cm-selectionBackground) {
  background: var(--ui-selection) !important;
}
@media (max-width: 600px) {
  .host :deep(.cm-scroller) {
    padding: 32px 16px 72px;
  }
}
</style>
