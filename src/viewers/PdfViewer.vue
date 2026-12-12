<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";

import AppIcon from "../components/AppIcon.vue";
import FloatingBar from "../components/FloatingBar.vue";
import PageHeader from "../components/PageHeader.vue";
import { loadPdf, PdfLoadError } from "../converters/pdf";
import { closeDocument, documentState } from "../stores/document";
import { ensurePdfWorker } from "./pdfWorker";

const container = ref<HTMLDivElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const status = ref<"loading" | "ready" | "error">("loading");
const error = ref("");
const pageCount = ref(0);
const pageNumber = ref(1);
const scale = ref(1);
const renderMs = ref<number | null>(null);
const loadMs = ref<number | null>(null);

let pdf: PDFDocumentProxy | null = null;
let destroyTask: (() => Promise<void>) | null = null;
let renderTask: RenderTask | null = null;
let backListener: { unregister: () => Promise<void> } | undefined;

const zoomLabel = computed(() => `${Math.round(scale.value * 100)}%`);

function backToHome(): void {
  closeDocument();
}

function fitScale(width: number): number {
  const available = (container.value?.clientWidth ?? width) - 48;
  const fitted = available > 0 ? available / width : 1;
  return Math.min(3, Math.max(0.5, Math.round(fitted * 100) / 100));
}

async function render(): Promise<void> {
  if (!pdf || !canvas.value) return;
  renderTask?.cancel();
  const started = globalThis.performance.now();
  const page = await pdf.getPage(pageNumber.value);
  const viewport = page.getViewport({ scale: scale.value });
  const outputScale = Math.min(globalThis.devicePixelRatio || 1, 2);
  const element = canvas.value;
  element.width = Math.floor(viewport.width * outputScale);
  element.height = Math.floor(viewport.height * outputScale);
  element.style.width = `${Math.floor(viewport.width)}px`;
  element.style.height = `${Math.floor(viewport.height)}px`;

  const task = page.render({
    canvas: element,
    viewport,
    transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
  });
  renderTask = task;
  try {
    await task.promise;
    renderMs.value = Math.round(globalThis.performance.now() - started);
  } catch (caught) {
    if ((caught as { name?: string })?.name !== "RenderingCancelledException") throw caught;
  }
}

async function load(): Promise<void> {
  const started = globalThis.performance.now();
  try {
    if (!documentState.data) {
      throw new PdfLoadError("empty", "文件为空，无法打开 PDF。");
    }
    ensurePdfWorker();
    const loaded = await loadPdf(documentState.data);
    pdf = loaded.document;
    destroyTask = loaded.destroy;
    pageCount.value = loaded.pageCount;
    pageNumber.value = 1;
    loadMs.value = Math.round(globalThis.performance.now() - started);
    status.value = "ready";
    await nextTick();
    const probe = await pdf.getPage(1);
    scale.value = fitScale(probe.getViewport({ scale: 1 }).width);
    await render();
  } catch (caught) {
    error.value =
      caught instanceof PdfLoadError
        ? caught.message
        : `无法打开 PDF：${caught instanceof Error ? caught.message : String(caught)}`;
    status.value = "error";
    loadMs.value = Math.round(globalThis.performance.now() - started);
  }
}

async function goTo(target: number): Promise<void> {
  const next = Math.min(pageCount.value, Math.max(1, Math.round(target)));
  if (next === pageNumber.value) return;
  pageNumber.value = next;
  await render();
}

function onPageInput(event: Event): void {
  void goTo(Number((event.target as HTMLInputElement).value));
}

async function zoomBy(delta: number): Promise<void> {
  scale.value = Math.min(3, Math.max(0.5, Math.round((scale.value + delta) * 100) / 100));
  await render();
}

onMounted(async () => {
  await load();
  backListener = await onBackButtonPress(() => {
    backToHome();
  });
});

onUnmounted(() => {
  void backListener?.unregister();
  renderTask?.cancel();
  renderTask = null;
  pdf = null;
  void destroyTask?.().catch(() => undefined);
  destroyTask = null;
});
</script>

<template>
  <main class="pdf-page ui-enter">
    <PageHeader :title="documentState.name" @back="backToHome">
      <template #actions>
        <span class="viewer-tag">浏览</span>
      </template>
    </PageHeader>

    <div v-if="status === 'loading'" class="state">正在加载 PDF…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="pdf-error">
      <p>{{ error }}</p>
      <button type="button" class="ui-text-btn" @click="backToHome">返回首页</button>
    </div>

    <template v-else>
      <div ref="container" class="viewport">
        <canvas ref="canvas"></canvas>
      </div>

      <FloatingBar>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="pageNumber <= 1"
          aria-label="上一页"
          @click="goTo(pageNumber - 1)"
        >
          <AppIcon name="chevron-left" />
        </button>
        <input
          class="page-input"
          type="number"
          min="1"
          :max="pageCount"
          :value="pageNumber"
          aria-label="页码"
          @change="onPageInput"
        />
        <span class="page-total">/ {{ pageCount }}</span>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="pageNumber >= pageCount"
          aria-label="下一页"
          @click="goTo(pageNumber + 1)"
        >
          <AppIcon name="chevron-right" />
        </button>
        <span class="bar-divider"></span>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="scale <= 0.5"
          aria-label="缩小"
          @click="zoomBy(-0.25)"
        >
          <AppIcon name="zoom-out" />
        </button>
        <span class="zoom">{{ zoomLabel }}</span>
        <button
          type="button"
          class="ui-icon-btn"
          :disabled="scale >= 3"
          aria-label="放大"
          @click="zoomBy(0.25)"
        >
          <AppIcon name="zoom-in" />
        </button>
        <span v-if="loadMs !== null" class="bar-meta">
          加载 {{ loadMs }} ms<span v-if="renderMs !== null"> · 渲染 {{ renderMs }} ms</span>
        </span>
      </FloatingBar>
    </template>
  </main>
</template>

<style scoped>
.pdf-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--ui-viewer-bg);
  color: var(--ui-text);
  font-family: var(--font-sans);
}
.pdf-page :deep(.ui-topbar) {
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
.viewport {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 32px 16px 96px;
  text-align: center;
}
.viewport canvas {
  display: inline-block;
  max-width: 100%;
  background: var(--ui-surface);
  border-radius: 2px;
  box-shadow: var(--shadow-page);
}
.page-input {
  width: 42px;
  height: 28px;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: 13px;
  text-align: center;
}
.page-input:hover {
  border-color: var(--ui-border);
}
.page-input:focus {
  border-color: var(--ui-border-strong);
  background: var(--ui-surface);
}
.page-total,
.zoom {
  font-size: 12px;
  color: var(--ui-text-secondary);
}
.bar-divider {
  width: 1px;
  height: 16px;
  margin: 0 var(--space-1);
  background: var(--ui-border);
}
.bar-meta {
  margin-left: var(--space-2);
  font-size: 12px;
  color: var(--ui-text-tertiary);
  white-space: nowrap;
}
@media (max-width: 720px) {
  .bar-meta {
    display: none;
  }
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
