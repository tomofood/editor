<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";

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
  <main class="pdf-page">
    <header>
      <button type="button" class="text-button" @click="backToHome">返回</button>
      <strong class="title">{{ documentState.name }}</strong>
      <span class="badge">浏览</span>
    </header>

    <p class="meta">
      <span v-if="status === 'loading'">加载中…</span>
      <span v-else-if="status === 'ready'">
        第 {{ pageNumber }} / {{ pageCount }} 页 · 缩放 {{ zoomLabel }}
        <span v-if="loadMs !== null"> · 加载 {{ loadMs }} ms</span>
        <span v-if="renderMs !== null"> · 渲染 {{ renderMs }} ms</span>
      </span>
      <span v-else>加载失败</span>
    </p>

    <div v-if="status === 'loading'" class="state">正在加载 PDF…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="pdf-error">
      <p>{{ error }}</p>
      <button type="button" @click="backToHome">返回首页</button>
    </div>

    <template v-else>
      <div class="toolbar">
        <button type="button" :disabled="pageNumber <= 1" @click="goTo(pageNumber - 1)">
          上一页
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
        <button type="button" :disabled="pageNumber >= pageCount" @click="goTo(pageNumber + 1)">
          下一页
        </button>
        <span class="spacer"></span>
        <button type="button" :disabled="scale <= 0.5" @click="zoomBy(-0.25)">缩小</button>
        <span class="zoom">{{ zoomLabel }}</span>
        <button type="button" :disabled="scale >= 3" @click="zoomBy(0.25)">放大</button>
      </div>

      <div ref="container" class="viewport">
        <canvas ref="canvas"></canvas>
      </div>
    </template>
  </main>
</template>

<style scoped>
.pdf-page {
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
  color: var(--ui-text-secondary);
  background: var(--ui-bg);
  border: 1px solid var(--ui-border);
  border-radius: 999px;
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
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--ui-surface);
  border-bottom: 1px solid var(--ui-border);
}
.page-input {
  width: 64px;
  padding: 5px 6px;
  font-size: 13px;
  text-align: center;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
}
.page-total,
.zoom {
  font-size: 13px;
  color: var(--ui-text-secondary);
}
.spacer {
  flex: 1;
}
.viewport {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 24px;
  text-align: center;
}
.viewport canvas {
  background: var(--ui-surface);
  box-shadow: 0 1px 6px rgb(31 35 40 / 18%);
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
