<script setup lang="ts">
import Home from "./pages/Home.vue";
import MarkdownEditor from "./editors/MarkdownEditor.vue";
import TextEditor from "./editors/TextEditor.vue";
import DocxViewer from "./viewers/DocxViewer.vue";
import { documentState } from "./stores/document";
</script>

<template>
  <MarkdownEditor v-if="documentState.active && documentState.format === 'markdown'" />
  <DocxViewer v-else-if="documentState.active && documentState.format === 'docx'" />
  <TextEditor v-else-if="documentState.active" />
  <Home v-else />
</template>
