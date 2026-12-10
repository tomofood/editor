<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";

import { DocxParseError, importDocx } from "../converters/docx";
import { closeDocument, documentState } from "../stores/document";

const status = ref<"loading" | "ready" | "error">("loading");
const html = ref("");
const warnings = ref<string[]>([]);
const error = ref("");
const parseMs = ref<number | null>(null);

let backListener: { unregister: () => Promise<void> } | undefined;

async function parse(): Promise<void> {
  const started = globalThis.performance.now();
  try {
    if (!documentState.data) {
      throw new DocxParseError("empty", "文件内容为空，无法解析 docx。");
    }
    const result = await importDocx(documentState.data);
    html.value = result.html;
    warnings.value = result.warnings;
    status.value = "ready";
  } catch (caught) {
    error.value =
      caught instanceof DocxParseError
        ? caught.message
        : `无法解析 docx：${caught instanceof Error ? caught.message : String(caught)}`;
    status.value = "error";
  } finally {
    parseMs.value = Math.round(globalThis.performance.now() - started);
  }
}

function backToHome(): void {
  closeDocument();
}

function onContentClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("a")) event.preventDefault();
}

onMounted(async () => {
  await parse();
  backListener = await onBackButtonPress(() => {
    backToHome();
  });
});

onUnmounted(() => {
  void backListener?.unregister();
});
</script>

<template>
  <main class="docx-page">
    <header>
      <button type="button" class="text-button" @click="backToHome">返回</button>
      <strong class="title">{{ documentState.name }}</strong>
      <span class="badge">浏览</span>
    </header>

    <p class="meta">
      <span v-if="status === 'loading'">解析中…</span>
      <span v-else-if="status === 'ready'">
        加载 {{ parseMs }} ms
        <span v-if="warnings.length"> · {{ warnings.length }} 条解析提示</span>
      </span>
      <span v-else
        >解析失败<span v-if="parseMs !== null"> · {{ parseMs }} ms</span></span
      >
    </p>

    <div v-if="status === 'loading'" class="state">正在解析 docx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="docx-error">
      <p>{{ error }}</p>
      <button type="button" @click="backToHome">返回首页</button>
    </div>

    <!-- mammoth 已转义正文文本，并过滤 javascript: 链接；图片转为 data URI -->
    <!-- eslint-disable vue/no-v-html -->
    <div v-else class="docx-body" @click="onContentClick" v-html="html"></div>
    <!-- eslint-enable vue/no-v-html -->
  </main>
</template>

<style scoped>
.docx-page {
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
.badge {
  padding: 2px 8px;
  font-size: 12px;
  color: #656d76;
  background: #f6f8fa;
  border: 1px solid #d0d7de;
  border-radius: 999px;
}
button {
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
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
.state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: #656d76;
  font-size: 14px;
}
.state.error {
  color: #cf222e;
}
.state.error p {
  max-width: 560px;
  margin: 0;
  text-align: center;
  line-height: 1.6;
}
.docx-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 24px 40px 64px;
  line-height: 1.7;
}
.docx-body :deep(h1),
.docx-body :deep(h2),
.docx-body :deep(h3),
.docx-body :deep(h4) {
  margin: 1.2em 0 0.6em;
  font-weight: 600;
  line-height: 1.25;
}
.docx-body :deep(h1) {
  font-size: 26px;
}
.docx-body :deep(h2) {
  font-size: 21px;
}
.docx-body :deep(h3) {
  font-size: 17px;
}
.docx-body :deep(p) {
  margin: 0.6em 0;
}
.docx-body :deep(ul),
.docx-body :deep(ol) {
  margin: 0.6em 0;
  padding-left: 2em;
}
.docx-body :deep(li) {
  margin: 0.2em 0;
}
.docx-body :deep(table) {
  margin: 0.8em 0;
  border-collapse: collapse;
}
.docx-body :deep(th),
.docx-body :deep(td) {
  border: 1px solid #d0d7de;
  padding: 6px 12px;
}
.docx-body :deep(th) {
  background: #f6f8fa;
  font-weight: 600;
}
.docx-body :deep(img) {
  max-width: 100%;
  height: auto;
}
.docx-body :deep(a) {
  color: #0969da;
  text-decoration: none;
}
</style>
