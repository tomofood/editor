<script setup lang="ts">
import { onMounted, ref } from "vue";
import AppIcon, { type IconName } from "../components/AppIcon.vue";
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

interface FormatEntry {
  name: string;
  desc: string;
  icon: IconName;
  open: () => Promise<void>;
  create?: () => Promise<void>;
}

const editableEntries: FormatEntry[] = [
  { name: "txt", desc: "纯文本 · 轻量记录", icon: "file-text", create: createTxt, open: openTxt },
  {
    name: "Markdown",
    desc: "源码编辑 · 渲染预览",
    icon: "markdown",
    create: createMarkdown,
    open: openMarkdown,
  },
  { name: "Word", desc: "富文本 · 基础版式", icon: "docx", create: createDocx, open: openDocx },
  { name: "Excel", desc: "表格 · 公式", icon: "xlsx", create: createXlsx, open: openXlsx },
];

const viewerEntries: FormatEntry[] = [
  { name: "PDF", desc: "原版式浏览", icon: "pdf", open: openPdf },
  { name: "PowerPoint", desc: "简化视图浏览", icon: "pptx", open: openPptx },
];

onMounted(async () => {
  segmenterStatus.value = await ensureIntlSegmenter();
  segmenterOk.value = segmenterWorks();
});
</script>

<template>
  <main class="home ui-enter">
    <header class="home-head">
      <h1>文档</h1>
      <p class="home-sub">本地编辑 · 无需联网</p>
    </header>

    <section class="format-group" aria-labelledby="group-editable">
      <h2 id="group-editable" class="group-label">可编辑</h2>
      <div class="format-list">
        <div v-for="entry in editableEntries" :key="entry.name" class="format-row">
          <AppIcon :name="entry.icon" class="format-icon" />
          <div class="format-text">
            <div class="format-name">{{ entry.name }}</div>
            <div class="format-desc">{{ entry.desc }}</div>
          </div>
          <div class="format-actions">
            <button
              type="button"
              class="ui-text-btn"
              :disabled="busy"
              :aria-label="'新建 ' + entry.name"
              @click="entry.create"
            >
              新建
            </button>
            <button
              type="button"
              class="ui-text-btn"
              :disabled="busy"
              :aria-label="'打开 ' + entry.name"
              @click="entry.open"
            >
              打开
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="format-group" aria-labelledby="group-view">
      <h2 id="group-view" class="group-label">仅浏览</h2>
      <div class="format-list">
        <div v-for="entry in viewerEntries" :key="entry.name" class="format-row">
          <AppIcon :name="entry.icon" class="format-icon" />
          <div class="format-text">
            <div class="format-name">{{ entry.name }}</div>
            <div class="format-desc">{{ entry.desc }}</div>
          </div>
          <div class="format-actions">
            <button
              type="button"
              class="ui-text-btn"
              :disabled="busy"
              :aria-label="'打开 ' + entry.name"
              @click="entry.open"
            >
              打开
            </button>
          </div>
        </div>
      </div>
    </section>

    <p v-if="message" class="home-message" role="status">{{ message }}</p>

    <p class="segmenter" data-testid="segmenter-status">
      <template v-if="segmenterStatus === 'checking'">Intl.Segmenter · 检测中…</template>
      <template v-else>
        Intl.Segmenter ·
        <span v-if="segmenterStatus === 'native'">原生支持</span>
        <span v-else-if="segmenterStatus === 'polyfilled'">已加载 polyfill</span>
        <span v-else>不可用</span>
        ·
        <span>{{ segmenterOk ? "切分自检通过" : "切分自检失败" }}</span>
      </template>
    </p>
  </main>
</template>

<style scoped>
.home {
  max-width: 760px;
  margin: 0 auto;
  padding: 64px 24px 48px;
  color: var(--ui-text);
  font-family: var(--font-sans);
}
.home-head h1 {
  margin: 0;
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.home-sub {
  margin: 4px 0 40px;
  color: var(--ui-text-secondary);
  font-size: 14px;
}
.format-group + .format-group {
  margin-top: var(--space-8);
}
.group-label {
  margin: 0 0 var(--space-1);
  padding: 0 var(--space-2);
  color: var(--ui-text-tertiary);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
}
.format-list {
  border-top: 1px solid var(--ui-border);
}
.format-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  gap: var(--space-3);
  align-items: center;
  padding: 12px var(--space-2);
  border-bottom: 1px solid var(--ui-border);
  border-radius: var(--radius-sm);
  transition: background 120ms ease;
}
.format-row:hover {
  background: var(--ui-hover);
}
.format-icon {
  color: var(--ui-text-secondary);
}
.format-name {
  font-size: 14px;
  font-weight: 500;
}
.format-desc {
  margin-top: 1px;
  color: var(--ui-text-secondary);
  font-size: 12px;
}
.format-actions {
  display: flex;
  gap: 2px;
}
.home-message {
  margin: var(--space-4) 0 0;
  padding: 0 var(--space-2);
  color: var(--ui-danger);
  font-size: 13px;
}
.segmenter {
  margin: var(--space-12) 0 0;
  padding: 0 var(--space-2);
  color: var(--ui-text-tertiary);
  font-size: 12px;
}
@media (max-width: 600px) {
  .home {
    padding: 40px 16px 32px;
  }
  .home-sub {
    margin-bottom: var(--space-6);
  }
  .format-row {
    grid-template-columns: 20px minmax(0, 1fr);
    row-gap: var(--space-2);
    padding: 12px var(--space-2);
  }
  .format-actions {
    grid-column: 2;
    justify-self: start;
  }
  .format-actions .ui-text-btn {
    min-height: 44px;
    padding: 0 14px;
  }
}
</style>
