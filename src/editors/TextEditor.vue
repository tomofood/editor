<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";

import EditorToolbar from "../components/EditorToolbar.vue";
import FloatingBar from "../components/FloatingBar.vue";
import PageHeader from "../components/PageHeader.vue";
import { encodeText } from "../converters/txt";
import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";
import { touchRecent } from "../stores/recent";
import { showToast } from "../stores/toast";
import { confirmUnsaved } from "../stores/unsaved";

const host = ref<HTMLDivElement | null>(null);
const saving = ref(false);

let view: EditorView | null = null;
let unlistenClose: (() => void) | undefined;
let backListener: { unregister: () => Promise<void> } | undefined;
let allowClose = false;

async function save(): Promise<boolean> {
  if (!view || saving.value || !documentState.handle) return false;
  saving.value = true;
  try {
    await (
      await getFileAdapter()
    ).save(documentState.handle, encodeText(view.state.doc.toString()));
    markSaved();
    touchRecent(documentState.handle);
    showToast("已保存", "success");
    return true;
  } catch (error) {
    showToast(`保存失败：${toUserMessage(error)}`, "error");
    return false;
  } finally {
    saving.value = false;
  }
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

onMounted(async () => {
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
        if (update.docChanged) markDirty();
      }),
    ],
    parent: host.value!,
  });
  markSaved();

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
  view?.destroy();
  view = null;
});
</script>

<template>
  <main class="editor-page ui-enter">
    <PageHeader :title="documentState.name" :dirty="documentState.dirty" @back="backToHome" />

    <div class="editor-body">
      <div class="editor-column">
        <div ref="host" class="host"></div>
      </div>
    </div>

    <FloatingBar>
      <EditorToolbar :saving="saving" @save="save" />
    </FloatingBar>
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
