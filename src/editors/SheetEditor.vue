<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { onBackButtonPress } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ask } from "@tauri-apps/plugin-dialog";
import { createUniver, LocaleType } from "@univerjs/presets";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import PageHeader from "../components/PageHeader.vue";
import StatusLine from "../components/StatusLine.vue";
import SheetsCoreZhCN from "@univerjs/preset-sheets-core/locales/zh-CN";
import "@univerjs/preset-sheets-core/lib/index.css";

import { createEmptyWorkbook, exportXlsx, importXlsx, XlsxParseError } from "../converters/xlsx";
import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import { closeDocument, documentState, markDirty, markSaved } from "../stores/document";

const host = ref<HTMLDivElement | null>(null);
const mode = ref<"preview" | "edit">("preview");
const status = ref<"loading" | "ready" | "error">("loading");
const error = ref("");
const warnings = ref<string[]>([]);
const parseMs = ref<number | null>(null);
const renderMs = ref<number | null>(null);
const saving = ref(false);
const message = ref("");
const unsupportedWarned = ref(false);

type CreatedUniver = ReturnType<typeof createUniver>;
let univer: CreatedUniver["univer"] | null = null;
let workbook: ReturnType<CreatedUniver["univerAPI"]["createWorkbook"]> | null = null;
let backListener: { unregister: () => Promise<void> } | undefined;
let unlistenClose: (() => void) | undefined;
let commandListener: { dispose: () => void } | undefined;
let allowClose = false;
// Univer 初始化阶段会派发内部 mutation，只有用户真正操作过才计入脏标记
let userInteracted = false;
let hostElement: HTMLDivElement | null = null;

function noteInteraction(): void {
  userInteracted = true;
}

function confirmDiscard(messageText: string, okLabel: string): Promise<boolean> {
  return ask(messageText, { title: "未保存", kind: "warning", okLabel, cancelLabel: "取消" });
}

async function backToHome(): Promise<void> {
  if (
    documentState.dirty &&
    !(await confirmDiscard("当前文件有未保存的修改，确定返回？", "返回"))
  ) {
    return;
  }
  closeDocument();
}

async function load(): Promise<void> {
  const started = globalThis.performance.now();
  try {
    let snapshot;
    if (documentState.data) {
      const result = await importXlsx(documentState.data);
      snapshot = result.snapshot;
      warnings.value = result.warnings;
      mode.value = "preview";
    } else {
      // 新建空白 xlsx
      snapshot = createEmptyWorkbook(documentState.name);
      mode.value = "edit";
    }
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
          toolbar: true,
          formulaBar: true,
        }),
      ],
    });
    univer = created.univer;
    workbook = created.univerAPI.createWorkbook(snapshot);
    workbook.setEditable(mode.value === "edit");
    commandListener = created.univerAPI.addEvent(
      created.univerAPI.Event.CommandExecuted,
      (event) => {
        if (userInteracted && event.id.startsWith("sheet.mutation.")) markDirty();
      },
    );
    // 初始化阶段的内部命令会触发 mutation，打开后先清一次脏标记
    markSaved();
    hostElement = host.value;
    hostElement?.addEventListener("pointerdown", noteInteraction, true);
    hostElement?.addEventListener("keydown", noteInteraction, true);
    if (import.meta.env.DEV || import.meta.env.MODE === "e2e") {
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

function showEdit(): void {
  workbook?.setEditable(true);
  mode.value = "edit";
}

function showPreview(): void {
  workbook?.setEditable(false);
  mode.value = "preview";
}

async function save(): Promise<void> {
  if (saving.value || status.value !== "ready" || !documentState.handle || !workbook) return;

  if (warnings.value.length > 0 && !unsupportedWarned.value) {
    const confirmed = await ask("检测到不支持的高级特性，保存后将丢失且不可恢复，确定继续？", {
      title: "保存 xlsx",
      kind: "warning",
      okLabel: "保存",
      cancelLabel: "取消",
    });
    if (!confirmed) return;
    unsupportedWarned.value = true;
  }

  saving.value = true;
  message.value = "保存中…";
  try {
    const bytes = await exportXlsx(workbook.save());
    await (await getFileAdapter()).save(documentState.handle, bytes);
    markSaved();
    message.value = `已保存 ${new Date().toLocaleTimeString()}`;
  } catch (caught) {
    message.value = `保存失败：${toUserMessage(caught)}`;
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  await load();

  const win = getCurrentWindow();
  unlistenClose = await win.onCloseRequested(async (event) => {
    if (!documentState.dirty || allowClose) return;
    event.preventDefault();
    if (await confirmDiscard("当前文件有未保存的修改，确定关闭应用？", "退出")) {
      allowClose = true;
      await win.destroy();
    }
  });

  backListener = await onBackButtonPress(() => {
    void backToHome();
  });
});

onUnmounted(() => {
  unlistenClose?.();
  commandListener?.dispose();
  hostElement?.removeEventListener("pointerdown", noteInteraction, true);
  hostElement?.removeEventListener("keydown", noteInteraction, true);
  hostElement = null;
  void backListener?.unregister();
  if (import.meta.env.DEV || import.meta.env.MODE === "e2e") {
    delete (window as unknown as { __univerAPI?: unknown }).__univerAPI;
  }
  univer?.dispose();
  univer = null;
  workbook = null;
});
</script>


<template>
  <main class="sheet-page ui-enter">
    <PageHeader :title="documentState.name" :dirty="documentState.dirty" @back="backToHome">
      <template #actions>
        <div class="ui-segmented" role="group" aria-label="模式">
          <button
            type="button"
            :disabled="status !== 'ready'"
            :class="{ active: mode === 'preview' }"
            @click="showPreview"
          >
            浏览
          </button>
          <button
            type="button"
            :disabled="status !== 'ready'"
            :class="{ active: mode === 'edit' }"
            @click="showEdit"
          >
            编辑
          </button>
        </div>
        <button
          type="button"
          class="ui-text-btn"
          :disabled="saving || status !== 'ready'"
          @click="save"
        >
          保存
        </button>
      </template>
    </PageHeader>

    <p v-if="warnings.length" class="ui-notice" data-testid="xlsx-warning">
      {{ warnings.join(" ") }}
    </p>

    <div v-if="status === 'loading'" class="state">正在解析 xlsx…</div>

    <div v-else-if="status === 'error'" class="state error" data-testid="xlsx-error">
      <p>{{ error }}</p>
      <button type="button" class="ui-text-btn" @click="backToHome">返回首页</button>
    </div>

    <div v-show="status === 'ready'" ref="host" class="sheet-host"></div>

    <StatusLine>
      <template v-if="status === 'loading'">解析中…</template>
      <template v-else-if="status === 'ready'">
        解析 {{ parseMs }} ms<template v-if="renderMs !== null"> · 渲染 {{ renderMs }} ms</template>
        <template v-if="message"> · {{ message }}</template>
      </template>
      <template v-else>
        解析失败<template v-if="parseMs !== null"> · {{ parseMs }} ms</template>
      </template>
    </StatusLine>
  </main>
</template>

<style scoped>
.sheet-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--ui-bg);
  color: var(--ui-text);
  font-family: var(--font-sans);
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
.sheet-host {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
  background: var(--ui-bg);
}

/* Univer 宿主：去外框、跟随页面底色；不触碰内部 DOM 结构与命令 */
.sheet-host :deep(.univer-container),
.sheet-host :deep(.univer) {
  height: 100%;
  background: transparent;
}
/* Univer 自带的底部标签栏（内联 height:36px）：只换底色与分隔线，不改高度 */
.sheet-host :deep(footer section) {
  background: var(--ui-surface);
  border-top: 1px solid var(--ui-border);
  box-shadow: none;
  color: var(--ui-text-secondary);
}
/*
 * 窄屏（≤600px）下 Univer 底部栏被缩放、计数、网格线三组控件挤压，
 * 工作表标签只剩 1 个可见且无法点按；横屏（812px）正常，属控件挤压而非宽度不足。
 * 这里隐藏标签组之外的三个分组，把宽度让给标签；桌面与横屏不受影响。
 * 代价：窄屏下不显示缩放滑块、选区统计与网格线开关。
 * 选择器只依赖 footer 结构与 role，属于纯 CSS 覆盖，不改 Univer 源码与命令。
 */
@media (max-width: 600px) {
  .sheet-host :deep(footer > section > div:not(:has([role="tab"]))),
  .sheet-host :deep(footer > section > section:not(:has([role="tab"]))) {
    display: none;
  }
}
</style>
