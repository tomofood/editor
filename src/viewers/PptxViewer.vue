<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";

import { importPptx, PptxParseError, type PptxPage } from "../converters/pptx";
import { closeDocument, documentState } from "../stores/document";

const status = ref<"loading" | "ready" | "error">("loading");
const error = ref("");
const pages = ref<PptxPage[]>([]);
const warnings = ref<string[]>([]);
const current = ref(0);
const parseMs = ref<number | null>(null);

let backListener: { unregister: () => Promise<void> } | undefined;

const page = computed(() => pages.value[current.value]);
const canPrev = computed(() => current.value > 0);
const canNext = computed(() => current.value < pages.value.length - 1);

function backToHome(): void {
  closeDocument();
}

function go(delta: number): void {
  const next = current.value + delta;
  if (next >= 0 && next < pages.value.length) current.value = next;
}

async function load(): Promise<void> {
  const started = globalThis.performance.now();
  try {
    if (!documentState.data) {
      throw new PptxParseError("empty", "文件为空，无法解析 pptx。");
    }
    const result = await importPptx(documentState.data);
    pages.value = result.pages;
    warnings.value = result.warnings;
    current.value = 0;
    status.value = "ready";
  } catch (caught) {
    error.value =
      caught instanceof PptxParseError
        ? caught.message
        : `无法打开 pptx：${caught instanceof Error ? caught.message : String(caught)}`;
    status.value = "error";
  } finally {
    parseMs.value = Math.round(globalThis.performance.now() - started);
  }
}

function blockClass(fontSize?: number): string {
  if (!fontSize) return "";
  if (fontSize >= 24) return "subheading";
  if (fontSize >= 18) return "large";
  return "";
}

onMounted(async () => {
  await load();
  backListener = await onBackButtonPress(() => {
    backToHome();
  });
});

onUnmounted(() => {
  void backListener?.unregister();
});
</script>

<template>
  <main class="pptx-page">
    <header>
      <button type="button" class="text-button" @click="backToHome">返回</button>
      <strong class="title">{{ documentState.name }}</strong>
      <span class="badge" data-testid="pptx-badge">简化视图</span>
    </header>

    <p class="meta">
      <span v-if="status === 'loading'">解析中…</span>
      <span v-else-if="status === 'ready'">
        第 {{ current + 1 }} / {{ pages.length }} 页
        <span v-if="parseMs !== null"> · 解析 {{ parseMs }} ms</span>
        <span v-if="warnings.length"> · {{ warnings.length }} 条提示</span>
      </span>
      <span v-else
        >解析失败<span v-if="parseMs !== null"> · {{ parseMs }} ms</span></span
      >
    </p>

    <div v-if="status === 'loading'" class="state">正在解析 pptx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="pptx-error">
      <p>{{ error }}</p>
      <button type="button" @click="backToHome">返回首页</button>
    </div>

    <template v-else>
      <p class="notice" data-testid="pptx-notice">
        简化视图：仅按页显示文字与图片，不保证原始版式、字体与位置。
      </p>

      <div class="toolbar">
        <button type="button" :disabled="!canPrev" @click="go(-1)">上一页</button>
        <span class="page-indicator">{{ current + 1 }} / {{ pages.length }}</span>
        <button type="button" :disabled="!canNext" @click="go(1)">下一页</button>
      </div>

      <article class="slide" data-testid="pptx-slide">
        <h2 v-if="page" class="slide-title">{{ page.title }}</h2>
        <template v-if="page">
          <template v-for="(block, index) in page.blocks" :key="index">
            <p v-if="block.type === 'text'" :class="['block-text', blockClass(block.fontSize)]">
              {{ block.text }}
            </p>
            <figure v-else class="block-image">
              <img :src="block.src" :alt="block.alt" />
              <figcaption>{{ block.alt }}</figcaption>
            </figure>
          </template>
          <p v-if="page.blocks.length === 0" class="empty-page">（本页没有可提取的文字或图片）</p>
        </template>
      </article>

      <p v-if="warnings.length" class="warnings">{{ warnings.join("；") }}</p>
    </template>
  </main>
</template>

<style scoped>
.pptx-page {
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
  background: var(--ui-surface);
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
.badge {
  padding: 2px 8px;
  font-size: 12px;
  color: var(--ui-warning-text);
  background: var(--ui-warning-bg);
  border: 1px solid var(--ui-warning-border);
  border-radius: 999px;
  white-space: nowrap;
}
button {
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}
button:disabled {
  cursor: default;
  opacity: 0.5;
}
.text-button {
  border: none;
  background: transparent;
  color: var(--ui-text);
}
.meta {
  margin: 0;
  padding: 6px 12px;
  font-size: 12px;
  color: var(--ui-text-secondary);
  background: var(--ui-surface);
}
.notice {
  margin: 0;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--ui-warning-text);
  background: var(--ui-warning-bg);
  border-bottom: 1px solid var(--ui-warning-border);
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--ui-surface);
  border-bottom: 1px solid var(--ui-border);
}
.page-indicator {
  min-width: 64px;
  text-align: center;
  font-size: 13px;
  color: var(--ui-text-secondary);
}
.slide {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin: 16px auto 24px;
  width: min(860px, calc(100% - 32px));
  padding: 40px 56px 56px;
  background: var(--ui-surface);
  box-shadow: 0 1px 6px rgb(31 35 40 / 12%);
  border-radius: 4px;
  line-height: 1.7;
}
.slide-title {
  margin: 0 0 24px;
  font-size: 28px;
  font-weight: 600;
  line-height: 1.3;
}
.block-text {
  margin: 0 0 14px;
  font-size: 16px;
  white-space: pre-wrap;
  word-break: break-word;
}
.block-text.large {
  font-size: 18px;
}
.block-text.subheading {
  font-size: 22px;
  font-weight: 600;
}
.block-image {
  margin: 8px 0 20px;
}
.block-image img {
  max-width: 100%;
  height: auto;
  border: 1px solid var(--ui-border);
}
.block-image figcaption {
  margin-top: 6px;
  font-size: 12px;
  color: var(--ui-text-secondary);
}
.empty-page {
  margin: 0;
  color: var(--ui-text-secondary);
  font-size: 14px;
}
.warnings {
  margin: 0;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--ui-warning-text);
  background: var(--ui-warning-bg);
  border-top: 1px solid var(--ui-warning-border);
}
.state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--ui-text-secondary);
  font-size: 14px;
}
.state.error {
  color: var(--ui-danger);
}
.state.error p {
  max-width: 560px;
  margin: 0;
  text-align: center;
  line-height: 1.6;
}
</style>
