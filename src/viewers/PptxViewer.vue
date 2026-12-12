<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";

import AppIcon from "../components/AppIcon.vue";
import FloatingBar from "../components/FloatingBar.vue";
import PageHeader from "../components/PageHeader.vue";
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
  <main class="pptx-page ui-enter">
    <PageHeader :title="documentState.name" @back="backToHome">
      <template #actions>
        <span class="viewer-tag" data-testid="pptx-badge">简化视图</span>
      </template>
    </PageHeader>

    <div v-if="status === 'loading'" class="state">正在解析 pptx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="pptx-error">
      <p>{{ error }}</p>
      <button type="button" class="ui-text-btn" @click="backToHome">返回首页</button>
    </div>

    <template v-else>
      <p class="viewer-note" data-testid="pptx-notice">
        简化视图：仅按页显示文字与图片，不保证原始版式、字体与位置。
      </p>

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

      <FloatingBar>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="!canPrev"
          aria-label="上一页"
          @click="go(-1)"
        >
          <AppIcon name="chevron-left" />
        </button>
        <span class="page-indicator">{{ current + 1 }} / {{ pages.length }}</span>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="!canNext"
          aria-label="下一页"
          @click="go(1)"
        >
          <AppIcon name="chevron-right" />
        </button>
      </FloatingBar>
    </template>
  </main>
</template>

<style scoped>
.pptx-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--ui-viewer-bg);
  color: var(--ui-text);
  font-family: var(--font-sans);
}
.pptx-page :deep(.ui-topbar) {
  background: transparent;
  border-bottom-color: transparent;
}
.viewer-tag {
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--ui-hover);
  color: var(--ui-text-secondary);
  font-size: 12px;
  white-space: nowrap;
}
.viewer-note {
  margin: 0;
  padding: 8px 24px 0;
  color: var(--ui-text-secondary);
  font-size: 12px;
}
.slide {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin: 16px auto 96px;
  width: min(860px, calc(100% - 32px));
  padding: 48px 56px 56px;
  background: var(--ui-surface);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-page);
  line-height: 1.7;
}
.slide-title {
  margin: 0 0 var(--space-6);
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
  border-radius: 2px;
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
.page-indicator {
  min-width: 64px;
  text-align: center;
  font-size: 13px;
  color: var(--ui-text-secondary);
}
.warnings {
  margin: 0;
  padding: 0 24px;
  color: var(--ui-warning-text);
  font-size: 12px;
}
.state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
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
