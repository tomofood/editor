<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

import AppIcon, { type IconName } from "../components/AppIcon.vue";
import appIcon from "../assets/app-icon.svg";
import { decodeMarkdown } from "../converters/markdown";
import { decodeText } from "../converters/txt";
import { getFileAdapter } from "../file";
import { FileAccessError, type FileFilter, type FileHandle } from "../file/adapter";
import { assertOpenableSize, toUserMessage } from "../file/errors";
import {
  ALL_OPEN_FILTERS,
  DOCX_CREATE_FILTER,
  MARKDOWN_FILTER,
  TXT_FILTER,
  XLSX_CREATE_FILTER,
} from "../file/filters";
import {
  detectFormat,
  newDocument,
  openBinaryDocument,
  openDocument,
  type DocumentFormat,
} from "../stores/document";
import { getLastDir, rememberLocation } from "../stores/lastDir";
import { clearRecent, recentState, removeRecent, touchRecent } from "../stores/recent";

const busy = ref(false);
const message = ref("");
const menuOpen = ref(false);
const menuRef = ref<HTMLElement | null>(null);

interface CreateEntry {
  label: string;
  desc: string;
  icon: IconName;
  suggestedName: string;
  filters: FileFilter[];
}

const createEntries: CreateEntry[] = [
  {
    label: "txt",
    desc: "纯文本",
    icon: "file-text",
    suggestedName: "未命名.txt",
    filters: TXT_FILTER,
  },
  {
    label: "Markdown",
    desc: "源码编辑与预览",
    icon: "markdown",
    suggestedName: "未命名.md",
    filters: MARKDOWN_FILTER,
  },
  {
    label: "Word",
    desc: "富文本文档",
    icon: "docx",
    suggestedName: "未命名.docx",
    filters: DOCX_CREATE_FILTER,
  },
  {
    label: "Excel",
    desc: "电子表格",
    icon: "xlsx",
    suggestedName: "未命名.xlsx",
    filters: XLSX_CREATE_FILTER,
  },
];

const FORMAT_LABEL: Record<DocumentFormat, string> = {
  txt: "txt",
  markdown: "Markdown",
  docx: "Word",
  xlsx: "Excel",
  pdf: "PDF",
  pptx: "PowerPoint",
};

const FORMAT_ICON: Record<DocumentFormat, IconName> = {
  txt: "file-text",
  markdown: "markdown",
  docx: "docx",
  xlsx: "xlsx",
  pdf: "pdf",
  pptx: "pptx",
};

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

function routeOpen(handle: FileHandle, data: ArrayBuffer): void {
  const format = detectFormat(handle.name);
  if (!format) {
    throw new FileAccessError("unsupported", `不支持的文件类型：${handle.name}`, {
      path: handle.name,
    });
  }
  if (format === "txt") {
    openDocument(handle, decodeText(data));
  } else if (format === "markdown") {
    openDocument(handle, decodeMarkdown(data));
  } else {
    openBinaryDocument(handle, data);
  }
  touchRecent(handle);
  rememberLocation(handle);
}

function openAny(): Promise<void> {
  return run("打开", async () => {
    const lastDir = getLastDir();
    const opened = await (await getFileAdapter()).open({
      filters: ALL_OPEN_FILTERS,
      ...(lastDir ? { defaultPath: lastDir } : {}),
    });
    if (!opened) return;
    assertOpenableSize(opened.data);
    routeOpen(opened.handle, opened.data);
  });
}

async function openRecent(handle: FileHandle): Promise<void> {
  await run("打开", async () => {
    const data = await (await getFileAdapter()).read(handle);
    assertOpenableSize(data);
    routeOpen(handle, data);
  });
}

function create(entry: CreateEntry): Promise<void> {
  menuOpen.value = false;
  return run("新建", async () => {
    const handle = await (
      await getFileAdapter()
    ).create({
      suggestedName: entry.suggestedName,
      filters: entry.filters,
    });
    if (handle) newDocument(handle);
  });
}

function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  return new Date(timestamp).toLocaleDateString("zh-CN");
}

function iconFor(name: string): IconName {
  const format = detectFormat(name);
  return format ? FORMAT_ICON[format] : "file-text";
}

function formatLabel(name: string): string {
  const format = detectFormat(name);
  return format ? FORMAT_LABEL[format] : "文件";
}

function onDocumentPointerDown(event: PointerEvent): void {
  if (!menuOpen.value) return;
  const target = event.target as Node | null;
  if (menuRef.value && target && !menuRef.value.contains(target)) menuOpen.value = false;
}

function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && menuOpen.value) menuOpen.value = false;
}

onMounted(() => {
  document.addEventListener("pointerdown", onDocumentPointerDown);
  document.addEventListener("keydown", onDocumentKeydown);
});

onUnmounted(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  document.removeEventListener("keydown", onDocumentKeydown);
});
</script>

<template>
  <main class="home ui-enter">
    <header class="home-head">
      <img :src="appIcon" class="brand-mark" alt="" />
      <h1>simpleOffice</h1>
    </header>

    <div class="home-actions">
      <div ref="menuRef" class="new-action">
        <button
          type="button"
          class="home-btn is-primary"
          :disabled="busy"
          :aria-expanded="menuOpen"
          aria-haspopup="menu"
          @click="menuOpen = !menuOpen"
        >
          <AppIcon name="plus" :size="18" />
          新建
        </button>
        <div v-if="menuOpen" class="new-menu" role="menu" aria-label="新建格式">
          <button
            v-for="entry in createEntries"
            :key="entry.label"
            type="button"
            role="menuitem"
            class="new-menu-item"
            :disabled="busy"
            @click="create(entry)"
          >
            <AppIcon :name="entry.icon" :size="18" class="new-menu-icon" />
            <span class="new-menu-text">
              <span class="new-menu-name">{{ entry.label }}</span>
              <span class="new-menu-desc">{{ entry.desc }}</span>
            </span>
          </button>
        </div>
      </div>
      <button type="button" class="home-btn" :disabled="busy" @click="openAny">
        <AppIcon name="folder" :size="18" />
        打开
      </button>
    </div>

    <p v-if="message" class="home-message" role="status">{{ message }}</p>

    <section class="recent" aria-labelledby="recent-title">
      <div class="recent-head">
        <h2 id="recent-title">最近</h2>
        <button
          v-if="recentState.entries.length"
          type="button"
          class="ui-text-btn"
          :disabled="busy"
          @click="clearRecent"
        >
          清空
        </button>
      </div>

      <ul v-if="recentState.entries.length" class="recent-list">
        <li v-for="entry in recentState.entries" :key="entry.id" class="recent-row">
          <button
            type="button"
            class="recent-open"
            :disabled="busy"
            @click="openRecent(entry.handle)"
          >
            <AppIcon :name="iconFor(entry.name)" :size="18" class="recent-icon" />
            <span class="recent-text">
              <span class="recent-name">{{ entry.name }}</span>
              <span class="recent-meta">
                {{ formatLabel(entry.name) }} · {{ relativeTime(entry.usedAt) }}
              </span>
            </span>
            <AppIcon name="chevron-right" :size="14" class="recent-chevron" />
          </button>
          <button
            type="button"
            class="ui-icon-btn recent-remove"
            :aria-label="`从最近中移除 ${entry.name}`"
            :disabled="busy"
            @click="removeRecent(entry.id)"
          >
            <AppIcon name="close" :size="14" />
          </button>
        </li>
      </ul>
      <p v-else class="recent-empty">暂无最近文件。新建或打开文档后会显示在这里。</p>
    </section>
  </main>
</template>

<style scoped>
.home {
  max-width: 760px;
  margin: 0 auto;
  padding: 72px 24px 48px;
  color: var(--ui-text);
  font-family: var(--font-sans);
}
.home-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 8px;
}
.home-head h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.home-actions {
  display: flex;
  align-items: stretch;
  gap: 10px;
  margin-top: 36px;
}
.new-action {
  position: relative;
}
.home-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 44px;
  padding: 0 22px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--radius-md);
  background: var(--ui-surface);
  color: var(--ui-text);
  font-size: 14px;
  font-weight: 500;
  transition: background 120ms ease, border-color 120ms ease;
}
.home-btn:hover:not(:disabled) {
  background: var(--ui-hover);
}
.home-btn.is-primary {
  border-color: var(--ui-accent);
  background: var(--ui-accent);
  color: #ffffff;
}
.home-btn.is-primary:hover:not(:disabled) {
  border-color: var(--ui-accent-hover);
  background: var(--ui-accent-hover);
}
.home-btn:disabled {
  opacity: 0.5;
}
.new-menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 30;
  width: 264px;
  padding: 6px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--radius-md);
  background: var(--ui-surface);
  box-shadow: var(--shadow-floating);
}
.new-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: left;
}
.new-menu-item:hover:not(:disabled) {
  background: var(--ui-hover);
}
.new-menu-icon {
  color: var(--ui-text-secondary);
  flex: none;
}
.new-menu-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.new-menu-name {
  font-size: 13px;
  font-weight: 500;
}
.new-menu-desc {
  color: var(--ui-text-secondary);
  font-size: 11.5px;
}
.home-message {
  margin: 18px 0 0;
  color: var(--ui-danger);
  font-size: 13px;
}
.recent {
  margin-top: 44px;
}
.recent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 8px;
}
.recent-head h2 {
  margin: 0;
  color: var(--ui-text-tertiary);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
}
.recent-list {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--ui-border);
}
.recent-row {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--ui-border);
}
.recent-open {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) 16px;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
  min-height: 54px;
  padding: 10px 8px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  text-align: left;
}
.recent-open:hover:not(:disabled) {
  background: var(--ui-hover);
}
.recent-icon,
.recent-chevron {
  color: var(--ui-text-tertiary);
}
.recent-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.recent-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 500;
}
.recent-meta {
  color: var(--ui-text-secondary);
  font-size: 12px;
}
.recent-remove {
  width: 28px;
  height: 28px;
  margin-right: 6px;
  opacity: 0.55;
  flex: none;
}
.recent-remove:hover {
  opacity: 1;
}
.recent-empty {
  margin: 0;
  padding: 22px 8px;
  color: var(--ui-text-secondary);
  font-size: 13px;
}
@media (pointer: coarse) {
  .recent-remove {
    width: 44px;
    height: 44px;
  }
}
@media (max-width: 600px) {
  .home {
    padding: 48px 16px 32px;
  }
  .home-actions {
    gap: 8px;
  }
  .new-action,
  .home-actions > .home-btn {
    flex: 1;
  }
  .new-action .home-btn {
    width: 100%;
  }
  .new-menu {
    width: min(300px, calc(100vw - 32px));
  }
}
</style>
