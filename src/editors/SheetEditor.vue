<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { createUniver, LocaleType } from "@univerjs/presets";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import SheetsCoreZhCN from "@univerjs/preset-sheets-core/locales/zh-CN";
import "@univerjs/preset-sheets-core/lib/index.css";

import { importXlsx, XlsxParseError } from "../converters/xlsx";
import { closeDocument, documentState } from "../stores/document";

const host = ref<HTMLDivElement | null>(null);
const status = ref<"loading" | "ready" | "error">("loading");
const error = ref("");
const warnings = ref<string[]>([]);
const parseMs = ref<number | null>(null);
const renderMs = ref<number | null>(null);

let univer: ReturnType<typeof createUniver>["univer"] | null = null;
let backListener: { unregister: () => Promise<void> } | undefined;

function backToHome(): void {
  closeDocument();
}

async function load(): Promise<void> {
  const started = globalThis.performance.now();
  try {
    if (!documentState.data) {
      throw new XlsxParseError("empty", "文件内容为空，无法解析 xlsx。");
    }
    const result = await importXlsx(documentState.data);
    warnings.value = result.warnings;
    parseMs.value = Math.round(globalThis.performance.now() - started);
    status.value = "ready";
    await nextTick();

    const renderStarted = globalThis.performance.now();
    const created = createUniver({
      locale: LocaleType.ZH_CN,
      locales: { [LocaleType.ZH_CN]: SheetsCoreZhCN },
      presets: [
        UniverSheetsCorePreset({
          container: host.value!,
          header: false,
          toolbar: false,
          formulaBar: false,
        }),
      ],
    });
    univer = created.univer;
    const workbook = created.univerAPI.createWorkbook(result.snapshot);
    workbook.setEditable(false);
    if (import.meta.env.DEV) {
      (window as unknown as { __univerAPI?: typeof created.univerAPI }).__univerAPI =
        created.univerAPI;
    }
    renderMs.value = Math.round(globalThis.performance.now() - renderStarted);
  } catch (caught) {
    error.value =
      caught instanceof XlsxParseError
        ? caught.message
        : `无法解析 xlsx：${caught instanceof Error ? caught.message : String(caught)}`;
    status.value = "error";
    parseMs.value = Math.round(globalThis.performance.now() - started);
  }
}

onMounted(async () => {
  await load();
  backListener = await onBackButtonPress(() => {
    backToHome();
  });
});

onUnmounted(() => {
  void backListener?.unregister();
  if (import.meta.env.DEV) {
    delete (window as unknown as { __univerAPI?: unknown }).__univerAPI;
  }
  univer?.dispose();
  univer = null;
});
</script>

<template>
  <main class="sheet-page">
    <header>
      <button type="button" class="text-button" @click="backToHome">返回</button>
      <strong class="title">{{ documentState.name }}</strong>
      <span class="badge">浏览</span>
    </header>

    <p class="meta">
      <span v-if="status === 'loading'">解析中…</span>
      <span v-else-if="status === 'ready'">
        解析 {{ parseMs }} ms<span v-if="renderMs !== null"> · 渲染 {{ renderMs }} ms</span>
        <span v-if="warnings.length"> · {{ warnings.length }} 条提示</span>
      </span>
      <span v-else
        >解析失败<span v-if="parseMs !== null"> · {{ parseMs }} ms</span></span
      >
    </p>

    <div v-if="status === 'loading'" class="state">正在解析 xlsx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="xlsx-error">
      <p>{{ error }}</p>
      <button type="button" @click="backToHome">返回首页</button>
    </div>

    <div v-show="status === 'ready'" ref="host" class="sheet-host"></div>
  </main>
</template>

<style scoped>
.sheet-page {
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
.sheet-host {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
}
.sheet-host :deep(.univer-container),
.sheet-host :deep(.univer) {
  height: 100%;
}
</style>
