<script setup lang="ts">
import Home from "./pages/Home.vue";
import TextEditor from "./editors/TextEditor.vue";
import { documentState } from "./stores/document";
</script>

<template>
  <TextEditor v-if="documentState.active" />
  <Home v-else />
</template>
