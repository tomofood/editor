<script setup lang="ts">
import Home from "./pages/Home.vue";
import MarkdownEditor from "./editors/MarkdownEditor.vue";
import TextEditor from "./editors/TextEditor.vue";
import DocxEditor from "./editors/DocxEditor.vue";
import SheetEditor from "./editors/SheetEditor.vue";
import PdfViewer from "./viewers/PdfViewer.vue";
import { documentState } from "./stores/document";
</script>

<template>
  <MarkdownEditor v-if="documentState.active && documentState.format === 'markdown'" />
  <DocxEditor v-else-if="documentState.active && documentState.format === 'docx'" />
  <SheetEditor v-else-if="documentState.active && documentState.format === 'xlsx'" />
  <PdfViewer v-else-if="documentState.active && documentState.format === 'pdf'" />
  <TextEditor v-else-if="documentState.active" />
  <Home v-else />
</template>
