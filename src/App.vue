<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

import AppToast from "./components/AppToast.vue";
import UnsavedDialog from "./components/UnsavedDialog.vue";
import Home from "./pages/Home.vue";
import MarkdownEditor from "./editors/MarkdownEditor.vue";
import TextEditor from "./editors/TextEditor.vue";
import DocxEditor from "./editors/DocxEditor.vue";
import SheetEditor from "./editors/SheetEditor.vue";
import PdfViewer from "./viewers/PdfViewer.vue";
import PptxViewer from "./viewers/PptxViewer.vue";
import { documentState } from "./stores/document";
import { drainStartupOpen, listenStartupOpen } from "./stores/startupOpen";

/** 启动瞬间先处理“打开方式”请求，避免先闪首页再切换。 */
const booting = ref(true);
let unlisten: (() => void) | undefined;

onMounted(async () => {
  try {
    unlisten = await listenStartupOpen();
  } catch {
    // 非 Tauri 环境或事件系统不可用时忽略，启动文件为空即可。
  }
  try {
    await drainStartupOpen();
  } finally {
    booting.value = false;
  }
});

onUnmounted(() => {
  unlisten?.();
  unlisten = undefined;
});
</script>

<template>
  <template v-if="!booting">
    <MarkdownEditor v-if="documentState.active && documentState.format === 'markdown'" />
    <DocxEditor v-else-if="documentState.active && documentState.format === 'docx'" />
    <SheetEditor v-else-if="documentState.active && documentState.format === 'xlsx'" />
    <PdfViewer v-else-if="documentState.active && documentState.format === 'pdf'" />
    <PptxViewer v-else-if="documentState.active && documentState.format === 'pptx'" />
    <TextEditor v-else-if="documentState.active" />
    <Home v-else />
  </template>
  <AppToast />
  <UnsavedDialog />
</template>
