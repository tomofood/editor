<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ensureIntlSegmenter, segmenterWorks, type SegmenterStatus } from "../env/capabilities";
import { decodeMarkdown } from "../converters/markdown";
import { decodeText } from "../converters/txt";
import { getFileAdapter } from "../file";
import { assertExtension, assertOpenableSize, toUserMessage } from "../file/errors";
import {
  DOCX_CREATE_FILTER,
  DOCX_FILTER,
  MARKDOWN_FILTER,
  PDF_FILTER,
  PPTX_FILTER,
  TXT_FILTER,
  XLSX_CREATE_FILTER,
  XLSX_FILTER,
} from "../file/filters";
import { newDocument, openBinaryDocument, openDocument } from "../stores/document";

const appName = "跨平台文本编辑";
const segmenterStatus = ref<SegmenterStatus | "checking">("checking");
const segmenterOk = ref(false);
const busy = ref(false);
const message = ref("");

async function run(label: string, task: () => Promise<void>): Promise<void> {
  busy.value = true;
  message.value = "";
  try {
    await task();
  } catch (error) {
    message.value = `${label}失败：${toUserMessage(error)}`;
  } finally {
    busy.value = false;
  }
}

function createTxt(): Promise<void> {
  return run("新建", async () => {
    const handle = await (
      await getFileAdapter()
    ).create({
      suggestedName: "未命名.txt",
      filters: TXT_FILTER,
    });
    if (handle) newDocument(handle);
  });
}

function openTxt(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: TXT_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["txt"]);
    assertOpenableSize(opened.data);
    openDocument(opened.handle, decodeText(opened.data));
  });
}

function createDocx(): Promise<void> {
  return run("新建", async () => {
    const handle = await (
      await getFileAdapter()
    ).create({
      suggestedName: "未命名.docx",
      filters: DOCX_CREATE_FILTER,
    });
    if (handle) newDocument(handle);
  });
}

function openDocx(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: DOCX_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["docx", "doc"]);
    assertOpenableSize(opened.data);
    openBinaryDocument(opened.handle, opened.data);
  });
}

function createXlsx(): Promise<void> {
  return run("新建", async () => {
    const handle = await (
      await getFileAdapter()
    ).create({
      suggestedName: "未命名.xlsx",
      filters: XLSX_CREATE_FILTER,
    });
    if (handle) newDocument(handle);
  });
}

function openXlsx(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: XLSX_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["xlsx", "xls"]);
    assertOpenableSize(opened.data);
    openBinaryDocument(opened.handle, opened.data);
  });
}

function openPdf(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: PDF_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["pdf"]);
    assertOpenableSize(opened.data);
    openBinaryDocument(opened.handle, opened.data);
  });
}

function openPptx(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: PPTX_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["pptx", "ppt"]);
    assertOpenableSize(opened.data);
    openBinaryDocument(opened.handle, opened.data);
  });
}

function createMarkdown(): Promise<void> {
  return run("新建", async () => {
    const handle = await (
      await getFileAdapter()
    ).create({
      suggestedName: "未命名.md",
      filters: MARKDOWN_FILTER,
    });
    if (handle) newDocument(handle);
  });
}

function openMarkdown(): Promise<void> {
  return run("打开", async () => {
    const opened = await (await getFileAdapter()).open({ filters: MARKDOWN_FILTER });
    if (!opened) return;
    assertExtension(opened.handle.name, ["md", "markdown"]);
    assertOpenableSize(opened.data);
    openDocument(opened.handle, decodeMarkdown(opened.data));
  });
}

onMounted(async () => {
  segmenterStatus.value = await ensureIntlSegmenter();
  segmenterOk.value = segmenterWorks();
});
</script>

<template>
  <main class="home">
    <h1>{{ appName }}</h1>
    <p class="hint">本地文本编辑 · txt / Markdown</p>

    <dl class="checks">
      <dt>Intl.Segmenter</dt>
      <dd data-testid="segmenter-status">
        <span v-if="segmenterStatus === 'checking'">检测中…</span>
        <span v-else-if="segmenterStatus === 'native'">原生支持</span>
        <span v-else-if="segmenterStatus === 'polyfilled'">已加载 polyfill</span>
        <span v-else>不可用</span>
        <span class="sep">·</span>
        <span>{{ segmenterOk ? "切分自检通过" : "切分自检失败" }}</span>
      </dd>
    </dl>

    <div class="actions">
      <button type="button" :disabled="busy" @click="createTxt">新建 txt</button>
      <button type="button" :disabled="busy" @click="openTxt">打开 txt</button>
      <button type="button" :disabled="busy" @click="createMarkdown">新建 Markdown</button>
      <button type="button" :disabled="busy" @click="openMarkdown">打开 Markdown</button>
      <button type="button" :disabled="busy" @click="createDocx">新建 docx</button>
      <button type="button" :disabled="busy" @click="openDocx">打开 docx</button>
      <button type="button" :disabled="busy" @click="createXlsx">新建 xlsx</button>
      <button type="button" :disabled="busy" @click="openXlsx">打开 xlsx</button>
      <button type="button" :disabled="busy" @click="openPdf">打开 PDF</button>
      <button type="button" :disabled="busy" @click="openPptx">打开 pptx</button>
    </div>
    <p v-if="message" class="message">{{ message }}</p>
  </main>
</template>

<style scoped>
.home {
  max-width: 640px;
  margin: 0 auto;
  padding: 48px 24px;
  text-align: center;
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif;
  color: #1f2328;
}
h1 {
  font-size: 28px;
  font-weight: 600;
  margin: 0 0 12px;
}
.hint {
  color: #656d76;
  margin: 0 0 32px;
}
.checks {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 0 0 36px;
  font-size: 13px;
  color: #656d76;
}
dt {
  font-weight: 600;
}
dd {
  margin: 0;
}
.sep {
  margin: 0 6px;
  color: #d0d7de;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}
.actions button {
  min-width: 120px;
  padding: 10px 18px;
  font-size: 14px;
  cursor: pointer;
}
.actions button:disabled {
  cursor: default;
  opacity: 0.6;
}
.message {
  margin-top: 20px;
  font-size: 13px;
  color: #cf222e;
  word-break: break-all;
}
</style>
