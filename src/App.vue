<script setup lang="ts">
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
</script>

<template>
  <MarkdownEditor v-if="documentState.active && documentState.format === 'markdown'" />
  <DocxEditor v-else-if="documentState.active && documentState.format === 'docx'" />
  <SheetEditor v-else-if="documentState.active && documentState.format === 'xlsx'" />
  <PdfViewer v-else-if="documentState.active && documentState.format === 'pdf'" />
  <PptxViewer v-else-if="documentState.active && documentState.format === 'pptx'" />
  <TextEditor v-else-if="documentState.active" />
  <Home v-else />
  <AppToast />
  <UnsavedDialog />
</template>
